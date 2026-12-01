import os
import sys
import ctypes
from ctypes import wintypes
import subprocess
import logging
from typing import Dict, Any, Optional, Tuple

logger = logging.getLogger(__name__)

# Win32 Constants for Job Object Isolation
CREATE_SUSPENDED = 0x00000004
CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)

JobObjectExtendedLimitInformation = 9
JOB_OBJECT_LIMIT_ACTIVE_PROCESS = 0x00000008
JOB_OBJECT_LIMIT_PROCESS_MEMORY = 0x00000100
JOB_OBJECT_LIMIT_JOB_MEMORY = 0x00000200
JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION = 0x00000400
JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x00002000


class IO_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("ReadOperationCount", ctypes.c_uint64),
        ("WriteOperationCount", ctypes.c_uint64),
        ("OtherOperationCount", ctypes.c_uint64),
        ("ReadTransferCount", ctypes.c_uint64),
        ("WriteTransferCount", ctypes.c_uint64),
        ("OtherTransferCount", ctypes.c_uint64),
    ]


class JOBOBJECT_BASIC_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", ctypes.c_int64),
        ("PerJobUserTimeLimit", ctypes.c_int64),
        ("LimitFlags", wintypes.DWORD),
        ("MinimumWorkingSetSize", ctypes.c_size_t),
        ("MaximumWorkingSetSize", ctypes.c_size_t),
        ("ActiveProcessLimit", wintypes.DWORD),
        ("Affinity", ctypes.c_size_t),
        ("PriorityClass", wintypes.DWORD),
        ("SchedulingClass", wintypes.DWORD),
    ]


class JOBOBJECT_EXTENDED_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("BasicLimitInformation", JOBOBJECT_BASIC_LIMIT_INFORMATION),
        ("IoInfo", IO_COUNTERS),
        ("ProcessMemoryLimit", ctypes.c_size_t),
        ("JobMemoryLimit", ctypes.c_size_t),
        ("PeakProcessMemoryUsed", ctypes.c_size_t),
        ("PeakJobMemoryUsed", ctypes.c_size_t),
    ]


class WindowsSandboxRuntime:
    """
    Windows isolated Python execution runtime using:
    1. Separate OS Python `-I` (isolated mode) child process — never runs inside FastAPI.
    2. Windows Job Object enforced before main thread resumes (`CREATE_SUSPENDED` -> `AssignProcessToJobObject` -> `NtResumeProcess`):
       - ActiveProcessLimit = 1 (kernel-level fork/subprocess prevention)
       - Process & Job MemoryLimit = 128 MB (kernel-level memory bomb prevention)
       - KILL_ON_JOB_CLOSE (guaranteed immediate cleanup)
    3. Stripped minimal environment variables (zero backend `.env`, MySQL, or Groq secrets).
    4. Runtime `sys.addaudithook` bootstrap inside isolated process confining filesystem to temp workspace, blocking sockets, blocking ctypes/subprocess.
    """

    RUNTIME_NAME = "windows_job_isolated"

    @staticmethod
    def build_sanitized_env(workspace_dir: str) -> Dict[str, str]:
        """Creates a minimal, secret-free environment dictionary for the sandboxed process."""
        env = {
            "RV_WORKSPACE_DIR": workspace_dir,
            "PYTHONUNBUFFERED": "1",
            "PYTHONNOUSERSITE": "1",
            "PYTHONDONTWRITEBYTECODE": "1",
            "PYTHONIOENCODING": "utf-8",
            "TEMP": workspace_dir,
            "TMP": workspace_dir,
        }
        # Windows requires SystemRoot for Winsock/DLL loading during Python runtime initialization
        sys_root = os.environ.get("SystemRoot") or os.environ.get("SYSTEMROOT")
        if sys_root:
            env["SystemRoot"] = sys_root
        return env

    @staticmethod
    def create_restricted_job(memory_limit_mb: int = 128) -> Optional[int]:
        """Creates and configures a Windows Job Object with strict resource and process limits."""
        if sys.platform != "win32":
            return None
        k32 = ctypes.windll.kernel32
        k32.CreateJobObjectW.restype = wintypes.HANDLE
        k32.SetInformationJobObject.argtypes = [
            wintypes.HANDLE,
            wintypes.INT,
            ctypes.c_void_p,
            wintypes.DWORD,
        ]
        k32.SetInformationJobObject.restype = wintypes.BOOL

        job = k32.CreateJobObjectW(None, None)
        if not job:
            return None

        limit_bytes = memory_limit_mb * 1024 * 1024
        info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
        info.BasicLimitInformation.LimitFlags = (
            JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
            | JOB_OBJECT_LIMIT_ACTIVE_PROCESS
            | JOB_OBJECT_LIMIT_PROCESS_MEMORY
            | JOB_OBJECT_LIMIT_JOB_MEMORY
            | JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION
        )
        info.BasicLimitInformation.ActiveProcessLimit = 1
        info.ProcessMemoryLimit = limit_bytes
        info.JobMemoryLimit = limit_bytes

        ok = k32.SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            ctypes.byref(info),
            ctypes.sizeof(info),
        )
        if not ok:
            k32.CloseHandle(job)
            logger.warning("Failed to configure extended Job Object limits.")
            return None
        return int(job)

    @classmethod
    def spawn_isolated_process(
        cls,
        workspace_dir: str,
        bootstrap_path: str,
        mode_args: list[str],
        memory_limit_mb: int = 128,
    ) -> Tuple[subprocess.Popen, Optional[int]]:
        """Spawns an isolated Python process attached cleanly to a Win32 Job Object."""
        cmd = [sys.executable, "-I", "-u", bootstrap_path] + mode_args
        env = cls.build_sanitized_env(workspace_dir)

        if sys.platform == "win32":
            job = cls.create_restricted_job(memory_limit_mb=memory_limit_mb)
            proc = subprocess.Popen(
                cmd,
                cwd=workspace_dir,
                env=env,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                bufsize=0,
                creationflags=CREATE_SUSPENDED | CREATE_NO_WINDOW,
            )
            if job:
                k32 = ctypes.windll.kernel32
                nt = ctypes.windll.ntdll
                k32.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
                k32.AssignProcessToJobObject.restype = wintypes.BOOL
                assigned = k32.AssignProcessToJobObject(wintypes.HANDLE(job), wintypes.HANDLE(int(proc._handle)))
                if not assigned:
                    logger.warning("Could not assign process to Win32 Job Object (nested job policy).")
                nt.NtResumeProcess(wintypes.HANDLE(int(proc._handle)))
            return proc, job

        # POSIX fallback (still separate `-I` process with stripped env & bootstrap isolation)
        proc = subprocess.Popen(
            cmd,
            cwd=workspace_dir,
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            bufsize=0,
        )
        return proc, None

    @staticmethod
    def terminate_process(proc: Optional[subprocess.Popen], job_handle: Optional[int]):
        """Immediately terminates the isolated process tree and closes the Job Object."""
        if sys.platform == "win32" and job_handle:
            try:
                k32 = ctypes.windll.kernel32
                k32.TerminateJobObject(wintypes.HANDLE(job_handle), 1)
                k32.CloseHandle(wintypes.HANDLE(job_handle))
            except Exception:
                pass
        if proc and proc.poll() is None:
            try:
                proc.kill()
            except Exception:
                pass
