import base64
import ast
import contextlib
import io
import json
import os
from pathlib import Path
import sys
import traceback

with open(Path.cwd() / "submission.json", "r", encoding="utf-8") as source_file:
    notebook = json.load(source_file)
input_text = notebook.get("input", "")


def display(*values):
    print(" ".join(repr(value) for value in values))


namespace = {"__name__": "__main__", "display": display}
trusted_write = os.write
outputs = []
sys.stdin = io.StringIO(input_text)
for cell in notebook.get("cells", []):
    stdout = io.StringIO()
    stderr = io.StringIO()
    error = ""
    try:
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            tree = ast.parse(
                cell.get("code", ""), filename=f"<cell:{cell.get('id', '')}>"
            )
            if tree.body and isinstance(tree.body[-1], ast.Expr):
                statements = ast.Module(body=tree.body[:-1], type_ignores=[])
                if statements.body:
                    exec(
                        compile(statements, f"<cell:{cell.get('id', '')}>", "exec"),
                        namespace,
                        namespace,
                    )
                value = eval(
                    compile(
                        ast.Expression(tree.body[-1].value),
                        f"<cell:{cell.get('id', '')}>",
                        "eval",
                    ),
                    namespace,
                    namespace,
                )
                if value is not None:
                    display(value)
            else:
                exec(
                    compile(tree, f"<cell:{cell.get('id', '')}>", "exec"),
                    namespace,
                    namespace,
                )
    except BaseException as exc:
        error = "".join(traceback.format_exception_only(type(exc), exc)).strip()
    outputs.append(
        {
            "id": str(cell.get("id", ""))[:64],
            "stdout": stdout.getvalue()[:800],
            "stderr": stderr.getvalue()[:300],
            "error": error[:400],
            "status": "error"
            if error
            else ("ok" if not stderr.getvalue() else "warning"),
        }
    )
    if error:
        break

payload = {"cells": outputs}
encoded = base64.urlsafe_b64encode(
    json.dumps(payload, ensure_ascii=False).encode()
).decode()
trusted_write(1, f"\n__CODECHECK_NOTEBOOK_RESULT__:{encoded}\n".encode())
sys.exit(1 if any(cell["status"] == "error" for cell in outputs) else 0)
