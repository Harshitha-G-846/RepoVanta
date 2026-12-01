import ast
import logging
from pathlib import Path
from typing import List, Optional, Dict, Any

logger = logging.getLogger(__name__)

class ParsedSymbol:
    def __init__(
        self,
        name: str,
        symbol_type: str, # "function", "method", "class", "import"
        start_line: int,
        end_line: int,
        signature: Optional[str] = None,
        docstring: Optional[str] = None,
        parameters: Optional[List[Dict[str, Any]]] = None
    ):
        self.name = name
        self.symbol_type = symbol_type
        self.start_line = start_line
        self.end_line = end_line
        self.signature = signature
        self.docstring = docstring
        self.parameters = parameters or []

class SymbolVisitor(ast.NodeVisitor):
    def __init__(self):
        self.symbols: List[ParsedSymbol] = []
        self._class_stack: List[str] = []

    def _extract_parameters(self, node: ast.arguments) -> List[Dict[str, Any]]:
        params = []
        # Normal args
        for arg in node.args:
            annotation_str = None
            if arg.annotation:
                try:
                    annotation_str = ast.unparse(arg.annotation)
                except Exception:
                    annotation_str = None

            params.append({
                "name": arg.arg,
                "annotation": annotation_str
            })
        if node.vararg:
            params.append({"name": f"*{node.vararg.arg}", "annotation": None})
        if node.kwarg:
            params.append({"name": f"**{node.kwarg.arg}", "annotation": None})
        return params

    def _build_function_signature(self, node: ast.FunctionDef | ast.AsyncFunctionDef, is_async: bool = False) -> str:
        prefix = "async def " if is_async else "def "
        try:
            args_str = ast.unparse(node.args)
        except Exception:
            args_str = ", ".join(a.arg for a in node.args.args)

        ret_str = ""
        if node.returns:
            try:
                ret_str = f" -> {ast.unparse(node.returns)}"
            except Exception:
                pass

        return f"{prefix}{node.name}({args_str}){ret_str}"

    def visit_ClassDef(self, node: ast.ClassDef):
        # Build class signature: class Foo(Base1, Base2):
        bases_str = ""
        if node.bases:
            try:
                bases_str = f"({', '.join(ast.unparse(b) for b in node.bases)})"
            except Exception:
                bases_str = ""
        
        signature = f"class {node.name}{bases_str}"
        docstring = ast.get_docstring(node)
        start_line = node.lineno
        end_line = getattr(node, "end_lineno", node.lineno)

        self.symbols.append(ParsedSymbol(
            name=node.name,
            symbol_type="class",
            start_line=start_line,
            end_line=end_line,
            signature=signature,
            docstring=docstring
        ))

        # Push class name onto stack for method tracking
        self._class_stack.append(node.name)
        self.generic_visit(node)
        self._class_stack.pop()

    def visit_FunctionDef(self, node: ast.FunctionDef):
        is_method = len(self._class_stack) > 0
        symbol_type = "method" if is_method else "function"
        signature = self._build_function_signature(node, is_async=False)
        docstring = ast.get_docstring(node)
        params = self._extract_parameters(node.args)
        start_line = node.lineno
        end_line = getattr(node, "end_lineno", node.lineno)

        full_name = f"{self._class_stack[-1]}.{node.name}" if is_method else node.name

        self.symbols.append(ParsedSymbol(
            name=full_name,
            symbol_type=symbol_type,
            start_line=start_line,
            end_line=end_line,
            signature=signature,
            docstring=docstring,
            parameters=params
        ))
        # Recurse inside (e.g. inner functions)
        self.generic_visit(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef):
        is_method = len(self._class_stack) > 0
        symbol_type = "method" if is_method else "function"
        signature = self._build_function_signature(node, is_async=True)
        docstring = ast.get_docstring(node)
        params = self._extract_parameters(node.args)
        start_line = node.lineno
        end_line = getattr(node, "end_lineno", node.lineno)

        full_name = f"{self._class_stack[-1]}.{node.name}" if is_method else node.name

        self.symbols.append(ParsedSymbol(
            name=full_name,
            symbol_type=symbol_type,
            start_line=start_line,
            end_line=end_line,
            signature=signature,
            docstring=docstring,
            parameters=params
        ))
        self.generic_visit(node)

    def visit_Import(self, node: ast.Import):
        names = [alias.name + (f" as {alias.asname}" if alias.asname else "") for alias in node.names]
        signature = f"import {', '.join(names)}"
        start_line = node.lineno
        end_line = getattr(node, "end_lineno", node.lineno)

        for alias in node.names:
            self.symbols.append(ParsedSymbol(
                name=alias.name,
                symbol_type="import",
                start_line=start_line,
                end_line=end_line,
                signature=signature
            ))

    def visit_ImportFrom(self, node: ast.ImportFrom):
        mod = node.module or ""
        dots = "." * (node.level or 0)
        full_mod = f"{dots}{mod}"
        names = [alias.name + (f" as {alias.asname}" if alias.asname else "") for alias in node.names]
        signature = f"from {full_mod} import {', '.join(names)}"
        start_line = node.lineno
        end_line = getattr(node, "end_lineno", node.lineno)

        for alias in node.names:
            self.symbols.append(ParsedSymbol(
                name=f"{full_mod}.{alias.name}" if full_mod else alias.name,
                symbol_type="import",
                start_line=start_line,
                end_line=end_line,
                signature=signature
            ))

class PythonASTParser:
    @staticmethod
    def parse_file(file_path: Path) -> List[ParsedSymbol]:
        """
        Parses a single Python file using the ast module.
        Handles SyntaxError, UnicodeDecodeError, etc. gracefully.
        Returns list of ParsedSymbol objects.
        """
        try:
            with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                code_content = f.read()
        except Exception as e:
            logger.warning(f"Could not read file {file_path}: {e}")
            return []

        try:
            tree = ast.parse(code_content, filename=str(file_path))
            visitor = SymbolVisitor()
            visitor.visit(tree)
            return visitor.symbols
        except SyntaxError as e:
            logger.info(f"Syntax error in {file_path.name} at line {e.lineno}: {e.msg} (ignored)")
            return []
        except Exception as e:
            logger.warning(f"AST parsing failed for {file_path.name}: {e}")
            return []
