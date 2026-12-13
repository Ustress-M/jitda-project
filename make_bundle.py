from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
ARCHIVE = ROOT / "codecheck-project.zip"
FILES = [
    "README.md",
    "DEMO.md",
    "presentation.html",
    "HANDOFF.md",
    "DEPLOYMENT.md",
    "OPERATIONS.md",
    "RUNNER_IMAGE.md",
    "DESIGN.md",
    "package.json",
    "server.js",
    "start-local.js",
    "runner.js",
    "runner-entry.py",
    "runner-entry.integration-test.py",
    "index.html",
    "Dockerfile",
    "Dockerfile.runner-service",
    "Dockerfile.runner",
    "compose.app.yml",
    "compose.local.yml",
    "compose.runner.yml",
    "Caddyfile",
    ".env.example",
    ".runner.env.example",
    ".gitignore",
    ".dockerignore",
    "runner.integration-test.mjs",
    "server.integration-test.mjs",
    "setup.integration-test.mjs",
    "local-start.integration-test.mjs",
    "upstage.integration-test.mjs",
    "public-demo.integration-test.mjs",
    "provider.integration-test.mjs",
    "make_bundle.py",
    "runner.integration-test.mjs",
    "server.integration-test.mjs",
    "local-start.integration-test.mjs",
    "runner-entry.integration-test.py",
]

EXCLUDED = {
    ".env",
    ".runner.env",
    "data/store.json",
    "data/store.previous.json",
}

with ZipFile(ARCHIVE, "w", compression=ZIP_DEFLATED, compresslevel=7) as bundle:
    added = set()
    for relative in FILES:
        if relative in added or relative in EXCLUDED:
            continue
        source = ROOT / relative
        if not source.is_file():
            raise SystemExit(f"배포 파일을 찾지 못했습니다: {relative}")
        bundle.write(source, arcname=relative)
        added.add(relative)

    names = set(bundle.namelist())
    if EXCLUDED.intersection(names):
        raise SystemExit(
            "비밀 설정 또는 평가 저장 데이터가 압축 파일에 포함되었습니다."
        )

print(f"배포 압축 파일 생성: {ARCHIVE.name} ({len(added)}개 파일)")
print("실제 환경 파일, 암호화 키, 학생 명단·답안 및 서버 데이터는 포함하지 않았습니다.")
