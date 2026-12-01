import sys
import os
import json
import time
import shutil
import logging
import subprocess
from pathlib import Path
from typing import List, Dict, Any, Optional
from app.analysis.redactor import redact_secrets

logger = logging.getLogger(__name__)

# Max output size limit in bytes (10MB) to prevent memory exhaustion
MAX_OUTPUT_BYTES = 10 * 1024 * 1024
DEFAULT_TIMEOUT_SECONDS = 60

# Excluded directories for static analysis
EXCLUDE_DIRS = ".git,.venv,venv,node_modules,__pycache__,dist,build,.ruff_cache,.pytest_cache"
EXCLUDED_DIR_NAMES = {".git", ".venv", "venv", "node_modules", "__pycache__", "dist", "build", ".ruff_cache", ".pytest_cache"}

def classify_ruff_rule(rule_code: str, rule_name: str = "") -> Tuple[str, str]:
    """
    Ruff's JSON diagnostics do not provide a native severity field;
    by default, Ruff reports 'error' across all diagnostics regardless of whether
    they are type modernizations or fatal syntax errors.
    
    This function implements a defensible, documented classification mapping Ruff
    rule codes to their true semantic category and severity level:
    
    - 'error': Fatal syntax errors or undefined symbols that break execution at runtime
      (E999, F821 undefined name, F822 undefined __all__, F823 unbound local, PLE)
    - 'warning': Potential logic bugs, blind exception catching, risky defaults, security lints
      (Bugbear B*, Blind Except BLE*, Bandit lints S*, PyLint Warnings PLW*)
    - 'info': Modernization, unused imports, sorting, code simplification, styling
      (UP* PyUpgrade, F401/F841/F811 unused symbols, I001 isort, SIM*, C4*, PIE*, E*, W*, D*, RUF*)
      
    Returns (category_name, severity_level).
    """
    code = (rule_code or "").upper().strip()

    # 1. Fatal Runtime & Syntax Errors
    if code.startswith(("E9", "F821", "F822", "F823", "PLE")):
        return ("Undefined & Syntax", "error")

    # 2. Syntax & Type Modernization (PyUpgrade: UP006, UP035, UP045, etc.)
    if code.startswith("UP"):
        return ("Modernization", "info")

    # 3. Unused Symbols (F401 unused import, F841 unused var, F811 redefined, RUF059)
    if code in ("F401", "F841", "F811", "RUF059") or code.startswith("F4"):
        return ("Unused Symbols", "info")

    # 4. Import Sorting & Organization (I001 isort, PLR0402)
    if code.startswith("I") or code == "PLR0402":
        return ("Import Sorting", "info")

    # 5. Bug Prevention & Exception Handling (Bugbear B*, BLE001, S110, PLW*)
    if code.startswith(("B", "BLE", "S", "PLW")):
        return ("Bug Prevention", "warning")

    # 6. Style, Simplification & Formatting (PEP8 E/W, Docstrings D, Ruff RUF, SIM, C4, PIE, PLC, PLR)
    return ("Style & Formatting", "info")


class RuffAnalyzer:
    """
    Executes Ruff static analysis on a repository directory using controlled subprocess invocation.
    Guarantees that repository code is never executed.
    """

    @classmethod
    def get_command_args(cls, repo_dir: Path) -> List[str]:
        """Resolves the safe subprocess argument list for Ruff."""
        # Prefer system ruff binary if available in PATH, otherwise use python -m ruff
        ruff_bin = shutil.which("ruff")
        if ruff_bin:
            cmd = [ruff_bin]
        else:
            cmd = [sys.executable, "-m", "ruff"]

        cmd.extend([
            "check",
            str(repo_dir),
            "--output-format=json",
            "--no-fix",
            "--exclude",
            EXCLUDE_DIRS
        ])
        return cmd

    @classmethod
    def analyze(cls, repo_dir: Path, timeout: int = DEFAULT_TIMEOUT_SECONDS) -> Dict[str, Any]:
        """
        Runs Ruff static code quality analysis against repo_dir.
        Returns a normalized dictionary containing findings and execution metadata.
        """
        start_time = time.time()
        resolved_repo_dir = repo_dir.resolve()

        if not resolved_repo_dir.exists() or not resolved_repo_dir.is_dir():
            return {
                "success": False,
                "tool": "ruff",
                "findings": [],
                "total_findings": 0,
                "error": f"Repository directory does not exist: {repo_dir}",
                "execution_time": round(time.time() - start_time, 3)
            }

        cmd = cls.get_command_args(resolved_repo_dir)
        logger.info(f"Running Ruff analysis: {' '.join(cmd)}")

        try:
            # Safe subprocess execution with argument list (shell=False)
            process = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=timeout,
                shell=False,
                cwd=str(resolved_repo_dir)
            )
        except subprocess.TimeoutExpired:
            logger.error(f"Ruff analysis timed out after {timeout} seconds on {repo_dir}")
            return {
                "success": False,
                "tool": "ruff",
                "findings": [],
                "total_findings": 0,
                "error": f"Ruff analysis timed out after {timeout} seconds.",
                "execution_time": round(time.time() - start_time, 3)
            }
        except FileNotFoundError as fnf:
            logger.error(f"Ruff executable not found: {fnf}")
            return {
                "success": False,
                "tool": "ruff",
                "findings": [],
                "total_findings": 0,
                "error": "Ruff executable could not be found. Please ensure 'ruff' is installed.",
                "execution_time": round(time.time() - start_time, 3)
            }
        except Exception as e:
            logger.error(f"Unexpected error running Ruff: {e}", exc_info=True)
            return {
                "success": False,
                "tool": "ruff",
                "findings": [],
                "total_findings": 0,
                "error": f"Failed to execute Ruff: {str(e)}",
                "execution_time": round(time.time() - start_time, 3)
            }

        stdout = process.stdout or ""
        stderr = process.stderr or ""

        # Enforce output limit
        if len(stdout.encode("utf-8")) > MAX_OUTPUT_BYTES:
            logger.warning(f"Ruff output exceeded {MAX_OUTPUT_BYTES} bytes. Truncating.")
            stdout = stdout[:MAX_OUTPUT_BYTES]

        # Ruff returns exit code 0 when no violations exist, and 1 when violations are detected.
        # Exit code > 1 indicates a tool/configuration error.
        if process.returncode not in [0, 1]:
            err_msg = stderr.strip() or stdout.strip() or f"Ruff exited with code {process.returncode}"
            logger.warning(f"Ruff error output: {err_msg}")
            return {
                "success": False,
                "tool": "ruff",
                "findings": [],
                "total_findings": 0,
                "error": f"Ruff execution error: {err_msg}",
                "execution_time": round(time.time() - start_time, 3)
            }

        # Parse JSON output
        try:
            raw_findings = json.loads(stdout) if stdout.strip() else []
        except json.JSONDecodeError as jde:
            logger.error(f"Failed to parse Ruff JSON output: {jde}. Raw: {stdout[:300]}")
            return {
                "success": False,
                "tool": "ruff",
                "findings": [],
                "total_findings": 0,
                "error": f"Invalid JSON returned by Ruff: {str(jde)}",
                "execution_time": round(time.time() - start_time, 3)
            }

        normalized_findings: List[Dict[str, Any]] = []

        for item in raw_findings:
            raw_filename = item.get("filename", "")
            if not raw_filename:
                continue

            file_path_obj = Path(raw_filename).resolve()

            # Path traversal prevention: verify the reported file is within the repository
            try:
                rel_path = file_path_obj.relative_to(resolved_repo_dir)
                norm_rel_path = str(rel_path).replace("\\", "/")
            except ValueError:
                logger.warning(f"Skipping finding outside repository root: {raw_filename}")
                continue

            # Ensure files inside excluded directories are completely ignored
            if any(part in EXCLUDED_DIR_NAMES for part in rel_path.parts):
                continue

            loc = item.get("location") or {}
            end_loc = item.get("end_location") or {}

            start_line = loc.get("row")
            start_col = loc.get("column")
            end_line = end_loc.get("row") or start_line

            rule_code = str(item.get("code") or "UNKNOWN")
            rule_name = str(item.get("name") or "")
            message = redact_secrets(item.get("message") or "Code quality issue detected.")

            # Apply defensible classification: map Ruff rules to real severity and category
            category, severity = classify_ruff_rule(rule_code, rule_name)

            # Extract snippet from source file if available and safe
            snippet = None
            if file_path_obj.is_file() and start_line:
                try:
                    with open(file_path_obj, "r", encoding="utf-8", errors="replace") as sf:
                        all_lines = sf.readlines()
                        s_idx = max(0, start_line - 1)
                        e_idx = min(len(all_lines), end_line or start_line)
                        raw_snippet = "".join(all_lines[s_idx:e_idx]).strip()
                        snippet = redact_secrets(raw_snippet)
                except Exception:
                    snippet = None

            normalized_findings.append({
                "tool": "ruff",
                "finding_type": "quality",
                "rule_code": rule_code,
                "rule_name": rule_name,
                "category": category,
                "file_path": norm_rel_path,
                "line_number": start_line,
                "end_line_number": end_line,
                "column_number": start_col,
                "severity": severity,
                "confidence": None,
                "message": message,
                "code_snippet": snippet
            })

        duration = round(time.time() - start_time, 3)
        logger.info(f"Ruff completed in {duration}s with {len(normalized_findings)} findings.")

        return {
            "success": True,
            "tool": "ruff",
            "findings": normalized_findings,
            "total_findings": len(normalized_findings),
            "error": None,
            "execution_time": duration
        }
