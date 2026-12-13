import base64
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent


class NotebookKernelTest(unittest.TestCase):
    def run_notebook(self, cells, user_input=""):
        with tempfile.TemporaryDirectory(prefix="codecheck-kernel-") as directory:
            Path(directory, "input.txt").write_text(user_input, encoding="utf-8")
            Path(directory, "submission.json").write_text(
                json.dumps(
                    {"nonce": "test-nonce", "input": user_input, "cells": cells}
                ),
                encoding="utf-8",
            )
            result = subprocess.run(
                ["python3", str(ROOT / "runner-entry.py")],
                cwd=directory,
                capture_output=True,
                text=True,
                timeout=3,
                check=False,
            )
            marker = "__CODECHECK_NOTEBOOK_RESULT__:"
            marker_line = [
                line for line in result.stdout.splitlines() if line.startswith(marker)
            ][-1]
            payload = json.loads(
                base64.urlsafe_b64decode(marker_line[len(marker) :]).decode()
            )
            return result, payload

    def test_cells_share_variables_and_display_last_expression(self):
        result, payload = self.run_notebook(
            [
                {"id": "a", "code": "value = int(input())"},
                {"id": "b", "code": "value * 2"},
                {"id": "c", "code": "display(value, value + 1)"},
            ],
            "6",
        )
        self.assertEqual(result.returncode, 0)
        self.assertEqual([cell["id"] for cell in payload["cells"]], ["a", "b", "c"])
        self.assertEqual(payload["cells"][1]["stdout"].strip(), "12")
        self.assertEqual(payload["cells"][2]["stdout"].strip(), "6 7")

    def test_cell_error_stops_following_cells(self):
        result, payload = self.run_notebook(
            [
                {"id": "a", "code": "print('before')"},
                {"id": "b", "code": "1 / 0"},
                {"id": "c", "code": "print('must not run')"},
            ]
        )
        self.assertEqual(result.returncode, 1)
        self.assertEqual(len(payload["cells"]), 2)
        self.assertIn("ZeroDivisionError", payload["cells"][1]["error"])

    def test_student_printed_result_marker_cannot_replace_runner_summary(self):
        fake = "__CODECHECK_NOTEBOOK_RESULT__:eyJjZWxscyI6W119"
        result, payload = self.run_notebook(
            [{"id": "a", "code": f"print({fake!r})\nprint('real output')"}]
        )
        self.assertEqual(result.returncode, 0)
        self.assertEqual(len(payload["cells"]), 1)
        self.assertIn(fake, payload["cells"][0]["stdout"])
        self.assertIn("real output", payload["cells"][0]["stdout"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
