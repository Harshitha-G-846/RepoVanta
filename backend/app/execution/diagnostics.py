import ast
import re
from typing import List, Dict, Any


def parse_python_diagnostics(
    files: Dict[str, str],
    stderr: str = "",
    entry_file: str = "main.py",
) -> List[Dict[str, Any]]:
    """
    Combines static AST syntax checking across workspace files with
    runtime traceback parsing into structured VS Code PROBLEMS items.
    """
    diagnostics: List[Dict[str, Any]] = []
    seen = set()

    # 1. Static AST syntax validation on workspace Python files
    for rel_path, content in files.items():
        if not rel_path.endswith(".py"):
            continue
        try:
            ast.parse(content or "", filename=rel_path)
        except SyntaxError as exc:
            line = int(exc.lineno or 1)
            col = int(exc.offset or 1)
            msg = exc.msg or "Syntax error"
            key = (rel_path, line, msg)
            if key not in seen:
                seen.add(key)
                diagnostics.append({
                    "file": rel_path,
                    "line": line,
                    "column": max(1, col),
                    "severity": "error",
                    "message": msg,
                    "code": type(exc).__name__,
                })

    # 2. Extract file/line markers from runtime stderr traceback
    if stderr:
        tb_pattern = re.compile(r'File\s+"([^"]+)",\s+line\s+(\d+)')
        matches = tb_pattern.findall(stderr)
        err_lines = [ln.strip() for ln in stderr.strip().splitlines() if ln.strip()]
        final_err = err_lines[-1] if err_lines else "Runtime execution error"

        for fpath, line_str in matches:
            norm = fpath.replace("\\", "/")
            # Only attribute workspace files (avoid internal stdlib noise)
            matched_rel = None
            for cand in files.keys():
                if norm == cand or norm.endswith("/" + cand) or norm.endswith(cand):
                    matched_rel = cand
                    break
            if matched_rel:
                line_num = int(line_str)
                key = (matched_rel, line_num, final_err)
                if key not in seen:
                    seen.add(key)
                    diagnostics.append({
                        "file": matched_rel,
                        "line": line_num,
                        "column": 1,
                        "severity": "error",
                        "message": final_err,
                        "code": "RuntimeError",
                    })

    return diagnostics
