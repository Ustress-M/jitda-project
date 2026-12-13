import runpy
import sys

sys.stdin = open("/tmp/input.txt", "r", encoding="utf-8")
runpy.run_path("/tmp/submission.py", run_name="__main__")
