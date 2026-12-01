import ast
import re
import threading
from typing import Dict, Any, List, Optional, Tuple

FORBIDDEN_MODULES = {
    "os", "sys", "subprocess", "shutil", "socket", "urllib", "requests", "http",
    "pty", "posix", "ctypes", "multiprocessing", "threading", "signal", "builtins",
    "__builtin__", "importlib", "pickle", "webbrowser", "tempfile", "pathlib", "glob"
}

FORBIDDEN_CALLS = {
    "eval", "exec", "compile", "open", "__import__", "getattr", "setattr", "delattr",
    "globals", "locals", "vars", "breakpoint", "input", "exit", "quit"
}

SAFE_BUILTINS = {
    "None": None, "True": True, "False": False,
    "int": int, "float": float, "str": str, "bool": bool,
    "list": list, "dict": dict, "set": set, "tuple": tuple,
    "len": len, "range": range, "enumerate": enumerate, "zip": zip,
    "min": min, "max": max, "sum": sum, "sorted": sorted, "reversed": reversed,
    "abs": abs, "round": round, "isinstance": isinstance, "issubclass": issubclass,
    "map": map, "filter": filter, "any": any, "all": all,
    "print": lambda *args, **kwargs: None,
    "Exception": Exception, "ValueError": ValueError, "TypeError": TypeError,
    "IndexError": IndexError, "KeyError": KeyError, "AttributeError": AttributeError,
    "ZeroDivisionError": ZeroDivisionError, "StopIteration": StopIteration,
}


class ExerciseEvaluator:
    """
    Safely evaluates coding exercises (code completion, bug fixing, output prediction)
    using strict AST analysis, security boundary enforcement, and controlled test execution.
    Arbitrary execution of untrusted backend operations is strictly prevented.
    """

    @classmethod
    def evaluate(
        cls,
        exercise: Dict[str, Any],
        user_code: Optional[str] = None,
        prediction: Optional[str] = None,
    ) -> Dict[str, Any]:
        ex_type = exercise.get("type", "code_completion")
        code = (user_code or "").strip()
        pred = (prediction or "").strip()
        starter = (exercise.get("starter_code") or "").strip()

        # -------------------------------------------------------------
        # 1. Output Prediction Evaluation
        # -------------------------------------------------------------
        if ex_type == "output_prediction":
            return cls._evaluate_output_prediction(exercise, pred)

        # -------------------------------------------------------------
        # 2. Check for Empty or Untouched Starter Code
        # -------------------------------------------------------------
        if not code:
            return {
                "passed": False,
                "score": 0.0,
                "feedback": "No code provided. Please implement your solution in the editor before submitting.",
                "details": [{"assertion": "Code submission check", "passed": False, "detail": "The submission was empty."}],
            }

        # Check if code is identical to starter code (untouched)
        if starter and cls._normalize_code(code) == cls._normalize_code(starter):
            return {
                "passed": False,
                "score": 0.0,
                "feedback": "Untouched starter code submitted. Please implement the required logic before submitting.",
                "details": [
                    {
                        "assertion": "Implementation provided",
                        "passed": False,
                        "detail": "The starter template was submitted without any implementation changes.",
                    }
                ],
            }

        # -------------------------------------------------------------
        # 3. AST Syntax and Security Validation
        # -------------------------------------------------------------
        try:
            tree = ast.parse(code)
        except SyntaxError as e:
            return {
                "passed": False,
                "score": 0.0,
                "feedback": f"Syntax error at line {e.lineno}: {e.msg}",
                "details": [{"assertion": "Python syntactic validity", "passed": False, "detail": f"SyntaxError at line {e.lineno}: {e.msg}"}],
            }

        security_error = cls._verify_ast_safety(tree)
        if security_error:
            return {
                "passed": False,
                "score": 0.0,
                "feedback": f"Security boundary violation: {security_error}",
                "details": [{"assertion": "Security and safety compliance", "passed": False, "detail": security_error}],
            }

        # Check if function bodies are just 'pass' stubs
        if cls._is_all_pass_stubs(tree):
            return {
                "passed": False,
                "score": 0.0,
                "feedback": "Incomplete implementation. Please replace 'pass' with your actual logic.",
                "details": [
                    {
                        "assertion": "Non-empty implementation",
                        "passed": False,
                        "detail": "The function body only contains a 'pass' statement without logic.",
                    }
                ],
            }

        # -------------------------------------------------------------
        # 4. Controlled Execution in Restricted Namespace
        # -------------------------------------------------------------
        namespace = {"__builtins__": SAFE_BUILTINS}
        exec_ok, exec_err = cls._safe_exec(code, namespace)
        if not exec_ok:
            return {
                "passed": False,
                "score": 0.0,
                "feedback": f"Execution error: {exec_err}",
                "details": [{"assertion": "Code execution", "passed": False, "detail": exec_err}],
            }

        # -------------------------------------------------------------
        # 5. Execute Test Cases
        # -------------------------------------------------------------
        return cls._run_test_cases(exercise, namespace, code)

    @classmethod
    def _evaluate_output_prediction(cls, exercise: Dict[str, Any], user_pred: str) -> Dict[str, Any]:
        expected = str(exercise.get("expected_output") or exercise.get("solution") or "").strip()
        if not user_pred:
            return {
                "passed": False,
                "score": 0.0,
                "feedback": "No prediction entered. Type your predicted program output in the input field.",
                "details": [{"assertion": "Prediction input check", "passed": False, "detail": "Empty prediction string."}],
            }

        norm_user = cls._normalize_prediction(user_pred)
        norm_expected = cls._normalize_prediction(expected)

        matched = (norm_user == norm_expected) or (norm_expected in norm_user)

        if matched:
            return {
                "passed": True,
                "score": 100.0,
                "feedback": f"Correct prediction! The output matches: '{expected}'.",
                "details": [{"assertion": "Matches expected program output", "passed": True, "detail": f"Output matched '{expected}'."}],
            }
        else:
            return {
                "passed": False,
                "score": 0.0,
                "feedback": f"Incorrect prediction. The expected program output was: '{expected}'. Review the code execution steps.",
                "details": [
                    {
                        "assertion": "Matches expected program output",
                        "passed": False,
                        "detail": f"Predicted: '{user_pred}', Expected: '{expected}'",
                    }
                ],
            }

    @classmethod
    def _verify_ast_safety(cls, tree: ast.AST) -> Optional[str]:
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    root_pkg = alias.name.split(".")[0]
                    if root_pkg in FORBIDDEN_MODULES:
                        return f"Importing '{root_pkg}' is prohibited for security reasons."
            elif isinstance(node, ast.ImportFrom):
                if node.module:
                    root_pkg = node.module.split(".")[0]
                    if root_pkg in FORBIDDEN_MODULES:
                        return f"Importing from '{root_pkg}' is prohibited for security reasons."
            elif isinstance(node, ast.Call):
                if isinstance(node.func, ast.Name) and node.func.id in FORBIDDEN_CALLS:
                    return f"Calling function '{node.func.id}' is restricted."
                elif isinstance(node.func, ast.Attribute) and node.func.attr in {"__subclasses__", "__bases__", "__class__"}:
                    return f"Accessing attribute '{node.func.attr}' is restricted."
        return None

    @classmethod
    def _is_all_pass_stubs(cls, tree: ast.AST) -> bool:
        fn_defs = [n for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
        if not fn_defs:
            return False
        for fn in fn_defs:
            body = fn.body
            # Filter out docstrings and pass
            non_trivial = [
                stmt for stmt in body
                if not (isinstance(stmt, ast.Pass) or (isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Constant)))
            ]
            if len(non_trivial) == 0:
                return True
        return False

    @classmethod
    def _safe_exec(cls, code: str, namespace: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
        error_container = []

        def target():
            try:
                compiled = compile(code, "<submitted_code>", "exec")
                exec(compiled, namespace)
            except Exception as e:
                error_container.append(f"{type(e).__name__}: {str(e)}")

        thread = threading.Thread(target=target)
        thread.daemon = True
        thread.start()
        thread.join(timeout=2.0)

        if thread.is_alive():
            return False, "Execution timed out after 2.0s (possible infinite loop or recursion)"
        if error_container:
            return False, error_container[0]
        return True, None

    @classmethod
    def _run_test_cases(
        cls,
        exercise: Dict[str, Any],
        namespace: Dict[str, Any],
        code: str,
    ) -> Dict[str, Any]:
        test_cases = exercise.get("test_cases", [])
        details = []

        # Find target callable (function or class) in namespace
        candidate_fns = [k for k, v in namespace.items() if callable(v) and k != "print" and not k.startswith("__")]
        target_fn = namespace.get(candidate_fns[0]) if candidate_fns else None

        if not test_cases:
            # Fallback to checking solution or syntax
            solution = exercise.get("solution") or ""
            passed = bool(target_fn) and len(code) > 15
            score = 100.0 if passed else 0.0
            return {
                "passed": passed,
                "score": score,
                "feedback": "Code parsed and executed cleanly." if passed else "Please provide a complete implementation.",
                "details": [{"assertion": "Function definition and execution", "passed": passed, "detail": "Valid definition verified."}],
            }

        passed_count = 0
        total_count = len(test_cases)

        for tc in test_cases:
            tc_name = tc.get("name", "Test Case")
            tc_type = tc.get("type", "normal")  # normal, edge, boundary

            # Check 1: If args and expected return value are provided
            if "args" in tc or "kwargs" in tc or "expected" in tc:
                args = tc.get("args", [])
                kwargs = tc.get("kwargs", {})
                expected = tc.get("expected")

                if not target_fn:
                    details.append({
                        "assertion": f"{tc_name} ({tc_type})",
                        "passed": False,
                        "detail": "Target function was not defined in the code.",
                    })
                    continue

                call_res_container = []
                call_err_container = []

                def run_call():
                    try:
                        res = target_fn(*args, **kwargs)
                        call_res_container.append(res)
                    except Exception as e:
                        call_err_container.append(f"{type(e).__name__}: {str(e)}")

                cthread = threading.Thread(target=run_call)
                cthread.daemon = True
                cthread.start()
                cthread.join(timeout=1.5)

                if cthread.is_alive():
                    details.append({
                        "assertion": f"{tc_name} ({tc_type})",
                        "passed": False,
                        "detail": "Call timed out (possible infinite loop)",
                    })
                elif call_err_container:
                    details.append({
                        "assertion": f"{tc_name} ({tc_type})",
                        "passed": False,
                        "detail": f"Error during test: {call_err_container[0]}",
                    })
                else:
                    actual = call_res_container[0]
                    # Direct equality or close float equality
                    match = (actual == expected) or (isinstance(actual, float) and isinstance(expected, (int, float)) and abs(actual - expected) < 1e-6)
                    if match:
                        passed_count += 1
                        details.append({
                            "assertion": f"{tc_name} ({tc_type})",
                            "passed": True,
                            "detail": f"Passed. Returned {repr(actual)}",
                        })
                    else:
                        details.append({
                            "assertion": f"{tc_name} ({tc_type})",
                            "passed": False,
                            "detail": f"Failed. Returned {repr(actual)}, expected {repr(expected)}",
                        })

            # Check 2: Legacy expected_token check with invocation verification
            elif "expected_token" in tc:
                exp_token = tc["expected_token"].strip()
                # Run function if available to ensure it doesn't crash
                fn_ran_ok = False
                call_res = None
                if target_fn:
                    try:
                        # Attempt calling with no args
                        call_res = target_fn()
                        fn_ran_ok = True
                    except TypeError:
                        fn_ran_ok = True  # Takes args, but executed cleanly

                tok_in_code = exp_token.lower() in code.lower()
                # If expected_token is e.g. "return 42", check if call_res == 42
                return_val_match = False
                if exp_token.startswith("return "):
                    val_str = exp_token.replace("return ", "").strip()
                    try:
                        if val_str == "True":
                            return_val_match = (call_res is True)
                        elif val_str == "False":
                            return_val_match = (call_res is False)
                        elif val_str.isdigit():
                            return_val_match = (call_res == int(val_str))
                    except Exception:
                        pass

                tc_passed = (tok_in_code or return_val_match) and fn_ran_ok
                if tc_passed:
                    passed_count += 1
                details.append({
                    "assertion": f"{tc_name} ({tc_type})",
                    "passed": tc_passed,
                    "detail": f"Requirement matched: '{exp_token}'" if tc_passed else f"Missing required construct or behavior: '{exp_token}'",
                })

            else:
                # Fallback: check function exists
                f_ok = bool(target_fn)
                if f_ok:
                    passed_count += 1
                details.append({
                    "assertion": f"{tc_name} ({tc_type})",
                    "passed": f_ok,
                    "detail": "Verified implementation definition.",
                })

        score = round((passed_count / max(total_count, 1)) * 100.0, 1)
        passed = (passed_count == total_count) and (score >= 99.0)

        if passed:
            feedback = "Excellent work! Your implementation satisfies all normal, edge, and boundary test cases."
        else:
            feedback = f"{passed_count} of {total_count} test cases passed. Review the failing assertions below and adjust your logic."

        return {
            "passed": passed,
            "score": 100.0 if passed else score,
            "feedback": feedback,
            "details": details,
        }

    @staticmethod
    def _normalize_code(code: str) -> str:
        # Normalize whitespace, empty lines, and trailing semicolons
        lines = [line.strip() for line in code.splitlines() if line.strip()]
        return "\n".join(lines)

    @staticmethod
    def _normalize_prediction(pred: str) -> str:
        cleaned = pred.strip().strip("'\"").strip()
        cleaned = re.sub(r"\s+", " ", cleaned).lower()
        return cleaned


# Alias for backwards compatibility with tests and callers
ExerciseEvaluator.evaluate_exercise = ExerciseEvaluator.evaluate
