# Docker Runner 빠른 배포

전체 앱 배포 절차는 `DEPLOYMENT.md`를 따르세요. 이 파일은 Runner 서버 작업 순서만 간단히 안내합니다.

1. Runner 전용 서버에 Docker Engine과 Compose v2를 설치하고, 프로젝트 파일을 승인된 배포 경로로 복사합니다.
2. `codecheck-python-runner:3.12` 이미지를 빌드합니다.

```bash
docker build -f Dockerfile.runner -t codecheck-python-runner:3.12 .
```

3. Runner 서버에 `.env`를 만들고 비밀 저장소에서 다음 값을 입력합니다. 앱 서버와 Runner의 `RUNNER_SHARED_KEY`는 동일해야 합니다. 비밀값은 채팅·문서·명령행에 붙여 넣지 마세요.

```text
RUNNER_SHARED_KEY=<비밀 저장소에서 안전하게 설정>
RUNNER_BIND_IP=<앱 서버가 접근할 Runner 사설 인터페이스 IP>
```

`RUNNER_HOST=0.0.0.0`, `RUNNER_PORT=3001`, `DOCKER_SOCKET_PATH=/var/run/docker.sock`, `PYTHON_RUNNER_IMAGE=codecheck-python-runner:3.12`는 Compose가 설정합니다.

4. 설정 파일 권한을 제한하고 Runner 서비스를 시작합니다.

```bash
chmod 600 .env
docker compose --env-file .env -f compose.runner.yml up -d --build
docker compose --env-file .env -f compose.runner.yml ps
```

5. 앱 서버 `.env`에 같은 `RUNNER_SHARED_KEY`와 `RUNNER_URL=http://<Runner 사설 IP>:3001/execute`를 설정하고 방화벽에서 앱 서버 주소만 3001에 접근하도록 허용합니다. 공유 네트워크가 암호화되지 않으면 VPN이나 TLS 사설 프록시를 사용하세요.

6. 앱 서버에서 `http://<Runner 사설 IP>:3001/health`를 확인합니다. `ok: true`, `dockerReady: true`, `imageAvailable: true`가 아니면 학생 코드 실행을 시작하지 마세요.

Runner 서비스 컨테이너는 Docker 소켓에 접근하기 위해 호스트 관리자 권한으로 동작합니다. 전용 호스트를 사용하고 방화벽에서 Runner 포트를 공개 인터넷에 노출하지 마세요. 실행 컨테이너 자체는 네트워크 없음, 읽기 전용 루트, 임시 `/tmp`, 비특권 사용자, CPU·메모리·PID 제한과 5초 제한으로 생성됩니다.

각 실행은 선택 셀까지 노트북 코드를 한 번에 전송하고 동일 Python namespace에서 순서대로 실행합니다. 앞서 선언한 변수는 뒤 셀에서 사용할 수 있으며, 셀 실행 시 앞 셀들도 다시 실행됩니다.

개발 환경에서는 Docker daemon에 접근할 수 없으므로 실제 이미지 빌드와 샘플 코드 실행은 이 환경에서 검증하지 못했습니다. Runner 호스트에서 여러 셀 변수 공유, input/stdout, SyntaxError, 무한 루프 시간 초과, 네트워크 차단, 컨테이너 삭제와 자원 제한을 시험한 뒤에만 학생 평가에 사용하세요.
