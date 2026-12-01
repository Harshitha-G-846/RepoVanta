import shutil
import subprocess
import logging
from typing import Optional

logger = logging.getLogger(__name__)


class DockerSandboxRuntime:
    """
    Production container-based Python sandbox using hardened Docker isolation:
    - Non-root user (`65534:65534`)
    - Disabled networking (`--network none`)
    - Read-only root filesystem (`--read-only`) + constrained tmpfs
    - Dropped Linux capabilities (`--cap-drop ALL`, `no-new-privileges`)
    - PID limit (`--pids-limit 16`), CPU limit (`--cpus 0.5`), Memory limit (`--memory 128m`)
    - Ephemeral temporary workspace mount only (`-v <tmp_dir>:/workspace:rw`)
    - Automatic container removal (`--rm`) + named kill support for Stop button
    """

    RUNTIME_NAME = "docker_container"
    DEFAULT_IMAGE = "python:3.12-slim"

    @classmethod
    def is_available(cls) -> bool:
        docker_bin = shutil.which("docker")
        if not docker_bin:
            return False
        try:
            res = subprocess.run(
                [docker_bin, "info"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=3,
            )
            return res.returncode == 0
        except Exception:
            return False

    @classmethod
    def spawn_container(
        cls,
        container_name: str,
        workspace_dir: str,
        mode_args: list[str],
        memory_limit_mb: int = 128,
        image: Optional[str] = None,
    ) -> subprocess.Popen:
        docker_bin = shutil.which("docker") or "docker"
        target_image = image or cls.DEFAULT_IMAGE
        cmd = [
            docker_bin,
            "run",
            "--rm",
            "-i",
            "--name",
            container_name,
            "--network",
            "none",
            "--read-only",
            "--tmpfs",
            "/tmp:rw,noexec,nosuid,size=32m",
            "--cap-drop",
            "ALL",
            "--security-opt",
            "no-new-privileges:true",
            "--pids-limit",
            "16",
            "--cpus",
            "0.5",
            "--memory",
            f"{memory_limit_mb}m",
            "--user",
            "65534:65534",
            "-e",
            "PYTHONUNBUFFERED=1",
            "-e",
            "PYTHONNOUSERSITE=1",
            "-e",
            "PYTHONDONTWRITEBYTECODE=1",
            "-e",
            "PYTHONIOENCODING=utf-8",
            "-e",
            "RV_WORKSPACE_DIR=/workspace",
            "-w",
            "/workspace",
            "-v",
            f"{workspace_dir}:/workspace:rw",
            target_image,
            "python",
            "-I",
            "-u",
            "/workspace/_rv_bootstrap.py",
        ] + mode_args

        return subprocess.Popen(
            cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            bufsize=0,
        )

    @staticmethod
    def kill_container(container_name: str, proc: Optional[subprocess.Popen] = None):
        docker_bin = shutil.which("docker")
        if docker_bin:
            try:
                subprocess.run(
                    [docker_bin, "kill", container_name],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=3,
                )
            except Exception:
                pass
        if proc and proc.poll() is None:
            try:
                proc.kill()
            except Exception:
                pass
