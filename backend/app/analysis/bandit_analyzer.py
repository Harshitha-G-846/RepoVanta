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

MAX_OUTPUT_BYTES = 10 * 1024 * 1024
DEFAULT_TIMEOUT_SECONDS = 60

# Excluded directories for static analysis
EXCLUDE_DIRS = "*.git*,*.venv*,*venv*,*node_modules*,*__pycache__*,*dist*,*build*,*.ruff_cache*,*.pytest_cache*"
EXCLUDED_DIR_NAMES = {".git", ".venv", "venv", "node_modules", "__pycache__", "dist", "build", ".ruff_cache", ".pytest_cache"}

class BanditAnalyzer:
    """
    Executes Bandit static security analysis on a repository directory using controlled subprocess invocation.
    Guarantees that repository code, scripts, or setup routines are never executed.
    """

    @classmethod
    def get_command_args(cls, repo_dir: Path) -> List[str]:
        """Resolves the safe subprocess argument list for Bandit."""
        bandit_bin = shutil.which("bandit")
        if bandit_bin:
            cmd = [bandit_bin]
        else:
            cmd = [sys.executable, "-m", "bandit"]

        cmd.extend([
            "-r",
            str(repo_dir),
            "-f",
            "json",
            "-q", # Quiet mode: outputs only JSON to stdout
            "-x",
            EXCLUDE_DIRS
        ])
        return cmd

    @classmethod
    def analyze(cls, repo_dir: Path, timeout: int = DEFAULT_TIMEOUT_SECONDS) -> Dict[str, Any]:
        """
        Runs Bandit security analysis against repo_dir.
        Returns a normalized dictionary containing security findings and execution metadata.
        """
        start_time = time.time()
        resolved_repo_dir = repo_dir.resolve()

        if not resolved_repo_dir.exists() or not resolved_repo_dir.is_dir():
            return {
                "success": False,
                "tool": "bandit",
                "findings": [],
                "total_findings": 0,
                "error": f"Repository directory does not exist: {repo_dir}",
                "execution_time": round(time.time() - start_time, 3)
            }

        cmd = cls.get_command_args(resolved_repo_dir)
        logger.info(f"Running Bandit security analysis: {' '.join(cmd)}")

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
            logger.error(f"Bandit analysis timed out after {timeout} seconds on {repo_dir}")
            return {
                "success": False,
                "tool": "bandit",
                "findings": [],
                "total_findings": 0,
                "error": f"Bandit security analysis timed out after {timeout} seconds.",
                "execution_time": round(time.time() - start_time, 3)
            }
        except FileNotFoundError as fnf:
            logger.error(f"Bandit executable not found: {fnf}")
            return {
                "success": False,
                "tool": "bandit",
                "findings": [],
                "total_findings": 0,
                "error": "Bandit executable could not be found. Please ensure 'bandit' is installed.",
                "execution_time": round(time.time() - start_time, 3)
            }
        except Exception as e:
            logger.error(f"Unexpected error running Bandit: {e}", exc_info=True)
            return {
                "success": False,
                "tool": "bandit",
                "findings": [],
                "total_findings": 0,
                "error": f"Failed to execute Bandit: {str(e)}",
                "execution_time": round(time.time() - start_time, 3)
            }

        stdout = process.stdout or ""
        stderr = process.stderr or ""

        # Enforce output limit
        if len(stdout.encode("utf-8")) > MAX_OUTPUT_BYTES:
            logger.warning(f"Bandit output exceeded {MAX_OUTPUT_BYTES} bytes. Truncating.")
            stdout = stdout[:MAX_OUTPUT_BYTES]

        # Bandit returns 0 when no issues are found, and 1 when security issues are discovered.
        # Exit code > 1 indicates an error.
        if process.returncode not in [0, 1]:
            err_msg = stderr.strip() or stdout.strip() or f"Bandit exited with code {process.returncode}"
            logger.warning(f"Bandit error output: {err_msg}")
            return {
                "success": False,
                "tool": "bandit",
                "findings": [],
                "total_findings": 0,
                "error": f"Bandit execution error: {err_msg}",
                "execution_time": round(time.time() - start_time, 3)
            }

        # Parse JSON output
        try:
            # Bandit may print warnings before JSON if non-fatal issues occur; locate first '{'
            json_start = stdout.find("{")
            if json_start != -1:
                json_str = stdout[json_start:]
                data = json.loads(json_str)
            else:
                data = {"results": []}
        except json.JSONDecodeError as jde:
            logger.error(f"Failed to parse Bandit JSON output: {jde}. Raw: {stdout[:300]}")
            return {
                "success": False,
                "tool": "bandit",
                "findings": [],
                "total_findings": 0,
                "error": f"Invalid JSON returned by Bandit: {str(jde)}",
                "execution_time": round(time.time() - start_time, 3)
            }

        raw_results = data.get("results") or []
        normalized_findings: List[Dict[str, Any]] = []

        for item in raw_results:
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

            start_line = item.get("line_number")
            line_range = item.get("line_range") or []
            end_line = line_range[-1] if line_range else start_line
            col_offset = item.get("col_offset")

            severity = str(item.get("issue_severity") or "medium").lower()
            confidence = str(item.get("issue_confidence") or "medium").lower()

            rule_code = str(item.get("test_id") or "SECURITY")
            rule_name = str(item.get("test_name") or "")
            raw_message = item.get("issue_text") or "Potential security issue detected."
            message = redact_secrets(raw_message)

            raw_code = item.get("code") or ""
            code_snippet = redact_secrets(raw_code.strip()) if raw_code else None

            normalized_findings.append({
                "tool": "bandit",
                "finding_type": "security",
                "rule_code": rule_code,
                "rule_name": rule_name,
                "category": "Security",
                "file_path": norm_rel_path,
                "line_number": start_line,
                "end_line_number": end_line,
                "column_number": col_offset,
                "severity": severity,
                "confidence": confidence,
                "message": message,
                "code_snippet": code_snippet
            })

        duration = round(time.time() - start_time, 3)
        logger.info(f"Bandit completed in {duration}s with {len(normalized_findings)} findings.")

        return {
            "success": True,
            "tool": "bandit",
            "findings": normalized_findings,
            "total_findings": len(normalized_findings),
            "error": None,
            "execution_time": duration
        }
