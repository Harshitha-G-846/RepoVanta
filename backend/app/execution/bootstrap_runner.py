"""
Isolated Sandbox Bootstrap Script (executed ONLY inside the child sandbox process).
Never imported by FastAPI.
"""

BOOTSTRAP_SOURCE = r'''
import sys
import os
import io
import json
import runpy
import builtins
import traceback

WORKSPACE_DIR = os.path.realpath(os.environ.get("RV_WORKSPACE_DIR", os.getcwd()))
PYTHON_PREFIXES = tuple(
    p for p in (
        os.path.realpath(sys.prefix),
        os.path.realpath(sys.exec_prefix),
        os.path.realpath(sys.base_prefix),
        os.path.realpath(sys.base_exec_prefix),
    )
    if p
)

# Restrict sys.path to workspace + stdlib only (no host backend app or user site-packages)
sys.path = [WORKSPACE_DIR] + [
    p for p in sys.path
    if p and os.path.realpath(p).startswith(PYTHON_PREFIXES)
]


def _is_within_workspace(raw_path) -> bool:
    if isinstance(raw_path, int):
        return raw_path in (0, 1, 2)
    try:
        p_str = os.fspath(raw_path)
        if isinstance(p_str, bytes):
            p_str = p_str.decode("utf-8", errors="ignore")
        if not os.path.isabs(p_str):
            real = os.path.realpath(os.path.join(WORKSPACE_DIR, p_str))
        else:
            real = os.path.realpath(p_str)
        return real == WORKSPACE_DIR or real.startswith(WORKSPACE_DIR + os.sep)
    except Exception:
        return False


def _is_stdlib_read(raw_path, mode: str) -> bool:
    if isinstance(raw_path, int):
        return False
    write_flags = ("w", "a", "+", "x")
    if any(ch in (mode or "r") for ch in write_flags):
        return False
    try:
        p_str = os.fspath(raw_path)
        if isinstance(p_str, bytes):
            p_str = p_str.decode("utf-8", errors="ignore")
        real = os.path.realpath(p_str)
        return any(real == pref or real.startswith(pref + os.sep) for pref in PYTHON_PREFIXES)
    except Exception:
        return False


def _is_write_flags(flags: int) -> bool:
    write_mask = getattr(os, "O_WRONLY", 1) | getattr(os, "O_RDWR", 2) | getattr(os, "O_CREAT", 0) | getattr(os, "O_APPEND", 0) | getattr(os, "O_TRUNC", 0)
    return bool(flags & write_mask)


BLOCKED_MODULES = {"ctypes", "_ctypes", "winreg", "_winreg", "msvcrt", "subprocess", "multiprocessing", "socket", "_socket"}


def _sandbox_audit(event: str, args):
    if event == "import":
        mod_name = str(args[0] or "").split(".")[0]
        if mod_name in BLOCKED_MODULES:
            raise PermissionError(f"Sandbox policy blocked restricted module '{args[0]}'")
        return

    if event == "open":
        path_arg, mode_arg, flags_arg = args[0], args[1], args[2]
        if isinstance(path_arg, int):
            if path_arg in (0, 1, 2):
                return
            raise PermissionError("Sandbox restricted raw file descriptor access")
        if _is_within_workspace(path_arg):
            return
        mode_str = str(mode_arg or "")
        is_write = any(ch in mode_str for ch in ("w", "a", "+", "x")) or (
            isinstance(flags_arg, int) and _is_write_flags(flags_arg)
        )
        if not is_write and _is_stdlib_read(path_arg, mode_str):
            return
        raise PermissionError(f"Sandbox filesystem access denied outside workspace: '{path_arg}'")

    if event in ("os.listdir", "os.scandir", "os.stat"):
        target = args[0] if args else "."
        if target is None:
            return
        if _is_within_workspace(target):
            return
        if event == "os.stat" and _is_stdlib_read(target, "r"):
            return
        raise PermissionError(f"Sandbox directory access denied outside workspace: '{target}'")

    if event in ("os.remove", "os.unlink", "os.rmdir", "os.mkdir", "os.makedirs", "os.rename", "os.replace", "os.chdir", "shutil.rmtree", "shutil.copyfile", "shutil.move"):
        for arg in args:
            if isinstance(arg, (str, bytes, os.PathLike)) and not _is_within_workspace(arg):
                raise PermissionError(f"Sandbox write/modify operation denied outside workspace: '{arg}'")
        return

    if event.startswith("socket.") or event.startswith("urllib.") or event.startswith("http."):
        raise PermissionError("Sandbox network policy: network access is disabled")

    if event in ("subprocess.Popen", "os.system", "os.posix_spawn", "os.spawn", "os.fork", "os.exec", "ctypes.dlopen", "ctypes.dlsym"):
        raise PermissionError(f"Sandbox process policy: '{event}' is disabled")


# Wrap input() so prompts flush immediately over pipes for interactive terminal UX
_orig_input = builtins.input


def _flushing_input(prompt=""):
    if prompt:
        sys.stdout.write(str(prompt))
    sys.stdout.flush()
    line = sys.stdin.readline()
    if line == "":
        raise EOFError("EOF when reading a line")
    return line.rstrip("\r\n")


builtins.input = _flushing_input

os.chdir(WORKSPACE_DIR)
sys.addaudithook(_sandbox_audit)


def _format_clean_traceback(exc_type, exc_val, exc_tb) -> str:
    tb_lines = traceback.format_exception(exc_type, exc_val, exc_tb)
    cleaned = []
    prefix_fwd = WORKSPACE_DIR.replace("\\", "/") + "/"
    prefix_bck = WORKSPACE_DIR + os.sep
    for line in tb_lines:
        if "_rv_bootstrap.py" in line:
            continue
        line = line.replace(prefix_bck, "").replace(prefix_fwd, "")
        cleaned.append(line)
    return "".join(cleaned)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "run"
    if mode == "run":
        entry_rel = sys.argv[2] if len(sys.argv) > 2 else "main.py"
        entry_abs = os.path.realpath(os.path.join(WORKSPACE_DIR, entry_rel))
        if not _is_within_workspace(entry_abs) or not os.path.isfile(entry_abs):
            sys.stderr.write(f"FileNotFoundError: Workspace entry file '{entry_rel}' not found.\n")
            sys.exit(1)
        try:
            runpy.run_path(entry_abs, run_name="__main__")
        except SystemExit as se:
            code = se.code if isinstance(se.code, int) else (0 if se.code is None else 1)
            sys.exit(code)
        except BaseException as exc:
            sys.stderr.write(_format_clean_traceback(type(exc), exc, exc.__traceback__))
            sys.exit(1)

    elif mode == "eval":
        # Runs hidden/visible test cases inside isolated sandbox against user solution.py
        spec_path = os.path.join(WORKSPACE_DIR, "_rv_eval_spec.json")
        with open(spec_path, "r", encoding="utf-8") as sf:
            spec = json.load(sf)

        solution_file = os.path.join(WORKSPACE_DIR, spec.get("solution_file", "solution.py"))
        results = []
        namespace = {}
        real_stdout = sys.stdout
        captured_buf = io.StringIO()
        sys.stdout = captured_buf

        try:
            namespace = runpy.run_path(solution_file, run_name="solution")
        except BaseException as exc:
            sys.stdout = real_stdout
            sys.stdout.write(json.dumps({
                "compile_error": _format_clean_traceback(type(exc), exc, exc.__traceback__),
                "results": [],
                "user_stdout": captured_buf.getvalue()[:4000],
            }))
            sys.exit(0)

        callables = [
            v for k, v in namespace.items()
            if callable(v) and not k.startswith("_") and not isinstance(v, type)
        ]
        target_name = spec.get("target_function")
        target_fn = namespace.get(target_name) if target_name else (callables[0] if callables else None)

        test_cases = spec.get("test_cases", [])
        for idx, tc in enumerate(test_cases):
            name = tc.get("name", f"Test {idx + 1}")
            is_hidden = bool(tc.get("hidden", False))
            if "args" in tc and "expected" in tc:
                if target_fn is None:
                    results.append({
                        "name": name,
                        "hidden": is_hidden,
                        "passed": False,
                        "detail": "No callable function found in solution."
                    })
                    continue
                try:
                    actual = target_fn(*tc["args"])
                    passed = (actual == tc["expected"])
                    results.append({
                        "name": name,
                        "hidden": is_hidden,
                        "passed": passed,
                        "detail": "Passed" if passed else (
                            "Hidden test case failed." if is_hidden else f"Expected {tc['expected']!r}, got {actual!r}"
                        ),
                    })
                except BaseException as exc:
                    results.append({
                        "name": name,
                        "hidden": is_hidden,
                        "passed": False,
                        "detail": f"{type(exc).__name__}: {exc}" if not is_hidden else "Hidden test raised an exception.",
                    })
            elif "expected_token" in tc:
                token = str(tc["expected_token"])
                with open(solution_file, "r", encoding="utf-8") as sf:
                    src = sf.read()
                passed = token in src
                results.append({
                    "name": name,
                    "hidden": is_hidden,
                    "passed": passed,
                    "detail": "Token verified" if passed else f"Missing expected pattern '{token}'",
                })

        sys.stdout = real_stdout
        sys.stdout.write(json.dumps({
            "compile_error": None,
            "results": results,
            "user_stdout": captured_buf.getvalue()[:4000],
        }))


if __name__ == "__main__":
    main()
'''
