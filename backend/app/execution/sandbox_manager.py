import os
import sys
import uuid
import time
import json
import shutil
import tempfile
import threading
import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional

from sqlalchemy.orm import Session

from app.models.workspace import PythonExecution
from app.execution.bootstrap_runner import BOOTSTRAP_SOURCE
from app.execution.windows_sandbox import WindowsSandboxRuntime
from app.execution.docker_runtime import DockerSandboxRuntime
from app.execution.diagnostics import parse_python_diagnostics

logger = logging.getLogger(__name__)

MAX_ACTIVE_SESSIONS = 10
MAX_OUTPUT_CHARS = 128_000
DEFAULT_EXECUTION_TIMEOUT = 12.0  # seconds for non-interactive CPU/wall runs
MAX_INTERACTIVE_TIMEOUT = 45.0    # max lifetime for interactive input() sessions
MEMORY_LIMIT_MB = 128


@dataclass
class ExecutionSession:
    execution_id: str
    workspace_id: int
    entry_file: str
    mode: str
    runtime_used: str
    temp_dir: str
    files_map: Dict[str, str]
    proc: Any = None
    job_handle: Optional[int] = None
    container_name: Optional[str] = None
    status: str = "running"  # running | waiting_for_input | completed | failed | timeout | stopped
    stdout_chunks: List[str] = field(default_factory=list)
    stderr_chunks: List[str] = field(default_factory=list)
    stdout_len: int = 0
    stderr_len: int = 0
    exit_code: Optional[int] = None
    timed_out: bool = False
    started_at: float = field(default_factory=time.monotonic)
    last_output_at: float = field(default_factory=time.monotonic)
    finished_at: Optional[float] = None
    lock: threading.Lock = field(default_factory=threading.Lock)
    cleaned: bool = False


class SandboxManager:
    """
    Separate execution session orchestrator.
    Selects Docker container runtime when Docker daemon is available, otherwise
    uses the Windows Job-Object + stripped-env + `-I` audit-isolated runtime.
    Never executes arbitrary user code inside the FastAPI application process.
    """

    def __init__(self):
        self._sessions: Dict[str, ExecutionSession] = {}
        self._lock = threading.Lock()
        self._docker_checked: Optional[bool] = None
        self._docker_checked_at: float = 0.0

    def is_docker_available(self) -> bool:
        now = time.monotonic()
        # Cache docker probe for 30s to keep endpoints fast
        if self._docker_checked is not None and (now - self._docker_checked_at) < 30.0:
            return self._docker_checked
        avail = DockerSandboxRuntime.is_available()
        self._docker_checked = avail
        self._docker_checked_at = now
        return avail

    def get_capabilities(self) -> Dict[str, Any]:
        docker_ok = self.is_docker_available()
        with self._lock:
            active = sum(
                1 for s in self._sessions.values()
                if s.status in ("running", "waiting_for_input")
            )

        if docker_ok:
            notes = [
                "Executing inside ephemeral rootless/non-root Docker containers (--network none, --read-only, --cap-drop ALL).",
                "Memory (128 MB), CPU (0.5 vCPU), PID (16), and execution timeout limits enforced by Linux cgroups.",
            ]
        else:
            notes = [
                "Docker daemon not detected on this Windows host; using Windows Job Object + isolated Python (-I) runtime.",
                "Kernel Job Object enforces ActiveProcessLimit=1 (blocks subprocesses), 128 MB RAM cap, and tree kill on close/timeout.",
                "Backend environment variables, MySQL credentials, and Groq API keys are stripped before process spawn.",
                "Isolated process runtime audit hook confines filesystem paths to the ephemeral session directory and disables sockets/ctypes.",
                "For full OS-namespace & hardware containerization in production, enable Docker with DockerSandboxRuntime.",
            ]

        return {
            "runtime_name": DockerSandboxRuntime.RUNTIME_NAME if docker_ok else WindowsSandboxRuntime.RUNTIME_NAME,
            "python_version": f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}",
            "container_isolated": docker_ok,
            "docker_available": docker_ok,
            "os_job_isolated": sys.platform == "win32" or docker_ok,
            "network_isolated": True,
            "filesystem_isolated": True,
            "max_memory_mb": MEMORY_LIMIT_MB,
            "timeout_seconds": DEFAULT_EXECUTION_TIMEOUT,
            "active_sessions": active,
            "max_sessions": MAX_ACTIVE_SESSIONS,
            "security_notes": notes,
        }

    def _cleanup_abandoned_sessions_locked(self):
        """Reaps finished sessions older than 5 minutes to prevent unbounded memory growth."""
        now = time.monotonic()
        to_delete = [
            sid for sid, sess in self._sessions.items()
            if sess.status not in ("running", "waiting_for_input")
            and sess.finished_at is not None
            and (now - sess.finished_at) > 300.0
        ]
        for sid in to_delete:
            sess = self._sessions.pop(sid, None)
            if sess and not sess.cleaned:
                shutil.rmtree(sess.temp_dir, ignore_errors=True)
                sess.cleaned = True

    def _prepare_temp_workspace(self, files_map: Dict[str, str]) -> str:
        temp_dir = tempfile.mkdtemp(prefix="rv_ws_")
        for rel_path, content in files_map.items():
            safe_rel = rel_path.replace("\\", "/").lstrip("/")
            dest = os.path.realpath(os.path.join(temp_dir, safe_rel))
            temp_real = os.path.realpath(temp_dir)
            if not (dest == temp_real or dest.startswith(temp_real + os.sep)):
                shutil.rmtree(temp_dir, ignore_errors=True)
                raise ValueError(f"Illegal workspace path '{rel_path}'")
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(dest, "w", encoding="utf-8") as f:
                f.write(content or "")

        # Write isolated bootstrap entrypoint
        bootstrap_path = os.path.join(temp_dir, "_rv_bootstrap.py")
        with open(bootstrap_path, "w", encoding="utf-8") as bf:
            bf.write(BOOTSTRAP_SOURCE)
        return temp_dir

    def _terminate_session(self, sess: ExecutionSession, target_status: str):
        with sess.lock:
            if sess.status in ("completed", "failed", "timeout", "stopped"):
                return
            sess.status = target_status
            if target_status == "timeout":
                sess.timed_out = True
            sess.finished_at = time.monotonic()

        if sess.runtime_used == DockerSandboxRuntime.RUNTIME_NAME and sess.container_name:
            DockerSandboxRuntime.kill_container(sess.container_name, sess.proc)
        else:
            WindowsSandboxRuntime.terminate_process(sess.proc, sess.job_handle)

        shutil.rmtree(sess.temp_dir, ignore_errors=True)
        sess.cleaned = True

    def start_execution(
        self,
        db: Session,
        workspace_id: int,
        entry_file: str,
        files_map: Dict[str, str],
        initial_stdin: Optional[str] = None,
        mode: str = "independent",
    ) -> Dict[str, Any]:
        """Launches an isolated Python execution session and persists metadata."""
        with self._lock:
            self._cleanup_abandoned_sessions_locked()
            active_count = sum(
                1 for s in self._sessions.values()
                if s.status in ("running", "waiting_for_input")
            )
            if active_count >= MAX_ACTIVE_SESSIONS:
                raise RuntimeError("Maximum concurrent execution sessions reached. Stop an active session or retry shortly.")

        temp_dir = self._prepare_temp_workspace(files_map)
        exec_id = uuid.uuid4().hex
        docker_ok = self.is_docker_available()
        runtime_name = DockerSandboxRuntime.RUNTIME_NAME if docker_ok else WindowsSandboxRuntime.RUNTIME_NAME

        db_exec = PythonExecution(
            id=exec_id,
            workspace_id=workspace_id,
            entry_file=entry_file,
            mode=mode,
            runtime_used=runtime_name,
            status="running",
        )
        db.add(db_exec)
        db.commit()

        sess = ExecutionSession(
            execution_id=exec_id,
            workspace_id=workspace_id,
            entry_file=entry_file,
            mode=mode,
            runtime_used=runtime_name,
            temp_dir=temp_dir,
            files_map=dict(files_map),
        )

        try:
            if docker_ok:
                cname = f"rv_sandbox_{exec_id[:12]}"
                sess.container_name = cname
                sess.proc = DockerSandboxRuntime.spawn_container(
                    container_name=cname,
                    workspace_dir=temp_dir,
                    mode_args=["run", entry_file],
                    memory_limit_mb=MEMORY_LIMIT_MB,
                )
            else:
                bootstrap_path = os.path.join(temp_dir, "_rv_bootstrap.py")
                sess.proc, sess.job_handle = WindowsSandboxRuntime.spawn_isolated_process(
                    workspace_dir=temp_dir,
                    bootstrap_path=bootstrap_path,
                    mode_args=["run", entry_file],
                    memory_limit_mb=MEMORY_LIMIT_MB,
                )
        except Exception as exc:
            shutil.rmtree(temp_dir, ignore_errors=True)
            db_exec.status = "failed"
            db_exec.error_summary = str(exc)[:900]
            db_exec.finished_at = datetime.now(timezone.utc)
            db.commit()
            raise

        with self._lock:
            self._sessions[exec_id] = sess

        # Write pre-supplied stdin if provided (e.g. non-interactive or automated tests)
        if initial_stdin:
            try:
                payload = initial_stdin if initial_stdin.endswith("\n") else (initial_stdin + "\n")
                if sess.proc.stdin:
                    sess.proc.stdin.write(payload.encode("utf-8"))
                    sess.proc.stdin.flush()
            except Exception:
                pass

        # Spawn lightweight stdout/stderr stream readers + process reaper
        def _read_stream(pipe, is_err: bool):
            try:
                while True:
                    chunk = pipe.read(4096)
                    if not chunk:
                        break
                    text = chunk.decode("utf-8", errors="replace")
                    with sess.lock:
                        sess.last_output_at = time.monotonic()
                        if is_err:
                            if sess.stderr_len < MAX_OUTPUT_CHARS:
                                allowed = MAX_OUTPUT_CHARS - sess.stderr_len
                                sess.stderr_chunks.append(text[:allowed])
                                sess.stderr_len += len(text[:allowed])
                        else:
                            if sess.stdout_len < MAX_OUTPUT_CHARS:
                                allowed = MAX_OUTPUT_CHARS - sess.stdout_len
                                sess.stdout_chunks.append(text[:allowed])
                                sess.stdout_len += len(text[:allowed])
            except Exception:
                pass

        def _monitor_process():
            t_out = threading.Thread(target=_read_stream, args=(sess.proc.stdout, False), daemon=True)
            t_err = threading.Thread(target=_read_stream, args=(sess.proc.stderr, True), daemon=True)
            t_out.start()
            t_err.start()

            while sess.proc.poll() is None:
                elapsed = time.monotonic() - sess.started_at
                # If no stdin written and idle output for > DEFAULT_EXECUTION_TIMEOUT,
                # or total interactive runtime exceeds MAX_INTERACTIVE_TIMEOUT, terminate
                limit = MAX_INTERACTIVE_TIMEOUT if sess.stdout_len > 0 else DEFAULT_EXECUTION_TIMEOUT
                if elapsed > limit or elapsed > MAX_INTERACTIVE_TIMEOUT:
                    with sess.lock:
                        if sess.stderr_len < MAX_OUTPUT_CHARS:
                            sess.stderr_chunks.append(
                                f"\nTimeoutError: Execution terminated after {elapsed:.1f}s sandbox time limit.\n"
                            )
                    self._terminate_session(sess, "timeout")
                    break
                time.sleep(0.05)

            t_out.join(timeout=1.0)
            t_err.join(timeout=1.0)

            rc = sess.proc.poll()
            with sess.lock:
                if sess.status in ("running", "waiting_for_input"):
                    sess.exit_code = rc
                    sess.status = "completed" if rc == 0 else "failed"
                    sess.finished_at = time.monotonic()

            if not sess.cleaned:
                if sess.runtime_used != DockerSandboxRuntime.RUNTIME_NAME:
                    WindowsSandboxRuntime.terminate_process(sess.proc, sess.job_handle)
                shutil.rmtree(sess.temp_dir, ignore_errors=True)
                sess.cleaned = True

        threading.Thread(target=_monitor_process, daemon=True).start()

        # Brief initial settle (350ms) so fast non-interactive scripts finish in a single round trip
        deadline = time.monotonic() + 0.35
        while time.monotonic() < deadline:
            if sess.status not in ("running", "waiting_for_input"):
                break
            time.sleep(0.02)

        return self.get_execution_status(db, exec_id, expected_workspace_id=workspace_id)

    def write_stdin(
        self,
        db: Session,
        execution_id: str,
        input_data: str,
        expected_workspace_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            sess = self._sessions.get(execution_id)
        if not sess:
            raise ValueError("Execution session not found or already expired.")
        if expected_workspace_id is not None and sess.workspace_id != expected_workspace_id:
            raise PermissionError("Execution session does not belong to this workspace.")
        if sess.status not in ("running", "waiting_for_input") or not sess.proc or sess.proc.poll() is not None:
            raise ValueError("Execution is no longer active.")

        payload = input_data if input_data.endswith("\n") else (input_data + "\n")
        try:
            if sess.proc.stdin:
                sess.proc.stdin.write(payload.encode("utf-8"))
                sess.proc.stdin.flush()
                with sess.lock:
                    # Echo user's interactive input in terminal stream cleanly
                    if sess.stdout_len < MAX_OUTPUT_CHARS:
                        sess.stdout_chunks.append(payload)
                        sess.stdout_len += len(payload)
                    sess.status = "running"
                    sess.last_output_at = time.monotonic()
        except Exception as exc:
            raise RuntimeError(f"Failed to send input to process: {exc}")

        # Wait briefly so short programs finish immediately after input
        deadline = time.monotonic() + 0.25
        while time.monotonic() < deadline:
            if sess.status not in ("running", "waiting_for_input"):
                break
            time.sleep(0.02)

        return self.get_execution_status(db, execution_id, expected_workspace_id=sess.workspace_id)

    def stop_execution(
        self,
        db: Session,
        execution_id: str,
        expected_workspace_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            sess = self._sessions.get(execution_id)
        if not sess:
            raise ValueError("Execution session not found.")
        if expected_workspace_id is not None and sess.workspace_id != expected_workspace_id:
            raise PermissionError("Execution session does not belong to this workspace.")

        with sess.lock:
            if sess.stderr_len < MAX_OUTPUT_CHARS:
                sess.stderr_chunks.append("\n[Execution stopped by user]\n")
        self._terminate_session(sess, "stopped")
        return self.get_execution_status(db, execution_id, expected_workspace_id=sess.workspace_id)

    def get_execution_status(
        self,
        db: Session,
        execution_id: str,
        expected_workspace_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            sess = self._sessions.get(execution_id)

        if sess:
            if expected_workspace_id is not None and sess.workspace_id != expected_workspace_id:
                raise PermissionError("Execution session does not belong to this workspace.")

            with sess.lock:
                stdout_str = "".join(sess.stdout_chunks)
                stderr_str = "".join(sess.stderr_chunks)
                now = time.monotonic()
                duration = round((sess.finished_at or now) - sess.started_at, 3)

                # Heuristic: if process is still alive after 150ms without exiting and has flushed stdout,
                # surface `waiting_for_input` so the terminal enables live stdin input immediately.
                waiting = False
                if sess.status == "running" and (now - sess.started_at) >= 0.15:
                    waiting = True

                status_val = "waiting_for_input" if waiting else sess.status
                diagnostics = parse_python_diagnostics(
                    sess.files_map,
                    stderr=stderr_str if sess.status in ("failed", "timeout") else "",
                    entry_file=sess.entry_file,
                )

                err_summary = None
                if stderr_str.strip():
                    err_lines = [l.strip() for l in stderr_str.strip().splitlines() if l.strip()]
                    err_summary = err_lines[-1][:950] if err_lines else None

                payload = {
                    "execution_id": sess.execution_id,
                    "workspace_id": sess.workspace_id,
                    "entry_file": sess.entry_file,
                    "mode": sess.mode,
                    "runtime_used": sess.runtime_used,
                    "status": status_val,
                    "stdout": stdout_str,
                    "stderr": stderr_str,
                    "exit_code": sess.exit_code,
                    "execution_duration": duration,
                    "timed_out": sess.timed_out,
                    "waiting_for_input": waiting,
                    "error_summary": err_summary,
                    "diagnostics": diagnostics,
                }

            # Sync terminal execution metadata to MySQL
            if sess.status not in ("running", "waiting_for_input"):
                db_exec = db.query(PythonExecution).filter(PythonExecution.id == execution_id).first()
                if db_exec and db_exec.status != sess.status:
                    db_exec.status = sess.status
                    db_exec.exit_code = sess.exit_code
                    db_exec.execution_duration = payload["execution_duration"]
                    db_exec.timed_out = sess.timed_out
                    db_exec.error_summary = payload["error_summary"]
                    db_exec.finished_at = datetime.now(timezone.utc)
                    db.commit()

            return payload

        # Fallback to DB metadata if server restarted / session was evicted
        db_exec = db.query(PythonExecution).filter(PythonExecution.id == execution_id).first()
        if not db_exec:
            raise ValueError(f"Execution {execution_id} not found.")
        if expected_workspace_id is not None and db_exec.workspace_id != expected_workspace_id:
            raise PermissionError("Execution session does not belong to this workspace.")

        return {
            "execution_id": db_exec.id,
            "workspace_id": db_exec.workspace_id,
            "entry_file": db_exec.entry_file,
            "mode": db_exec.mode,
            "runtime_used": db_exec.runtime_used,
            "status": db_exec.status,
            "stdout": "",
            "stderr": db_exec.error_summary or "",
            "exit_code": db_exec.exit_code,
            "execution_duration": db_exec.execution_duration or 0.0,
            "timed_out": db_exec.timed_out,
            "waiting_for_input": False,
            "error_summary": db_exec.error_summary,
            "diagnostics": [],
        }

    def evaluate_exercise_in_sandbox(
        self,
        code: str,
        test_cases: List[Dict[str, Any]],
        file_name: str = "solution.py",
        target_function: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Runs Learning Path exercise test cases inside the isolated sandbox runtime.
        Hidden test cases remain server-side only.
        """
        files_map = {
            file_name: code,
            "_rv_eval_spec.json": json.dumps({
                "solution_file": file_name,
                "target_function": target_function,
                "test_cases": test_cases,
            }),
        }
        temp_dir = self._prepare_temp_workspace(files_map)
        docker_ok = self.is_docker_available()
        start = time.monotonic()
        proc = None
        job = None
        cname = f"rv_eval_{uuid.uuid4().hex[:10]}"

        try:
            if docker_ok:
                proc = DockerSandboxRuntime.spawn_container(
                    container_name=cname,
                    workspace_dir=temp_dir,
                    mode_args=["eval"],
                    memory_limit_mb=MEMORY_LIMIT_MB,
                )
            else:
                bootstrap_path = os.path.join(temp_dir, "_rv_bootstrap.py")
                proc, job = WindowsSandboxRuntime.spawn_isolated_process(
                    workspace_dir=temp_dir,
                    bootstrap_path=bootstrap_path,
                    mode_args=["eval"],
                    memory_limit_mb=MEMORY_LIMIT_MB,
                )

            out_b, err_b = proc.communicate(timeout=10.0)
            duration = round(time.monotonic() - start, 3)
            out_s = out_b.decode("utf-8", errors="replace").strip()
            err_s = err_b.decode("utf-8", errors="replace").strip()

            if not out_s:
                return {
                    "compile_error": err_s or "Evaluation produced no output.",
                    "results": [],
                    "stdout": out_s,
                    "stderr": err_s,
                    "duration": duration,
                }

            parsed = json.loads(out_s)
            parsed["stdout"] = parsed.get("user_stdout", "")
            parsed["stderr"] = err_s
            parsed["duration"] = duration
            return parsed

        except Exception as exc:
            if docker_ok:
                DockerSandboxRuntime.kill_container(cname, proc)
            else:
                WindowsSandboxRuntime.terminate_process(proc, job)
            return {
                "compile_error": f"Sandbox evaluation interrupted: {exc}",
                "results": [],
                "stdout": "",
                "stderr": str(exc),
                "duration": round(time.monotonic() - start, 3),
            }
        finally:
            if not docker_ok:
                WindowsSandboxRuntime.terminate_process(proc, job)
            shutil.rmtree(temp_dir, ignore_errors=True)


sandbox_manager = SandboxManager()
