# 코드체크 배포·운영 매뉴얼

현재 구현은 교사 화면, 학생 참여 PIN, 암호화 파일 저장, Upstage 기준·답안 분석·채점 제안, Docker Runner 연결 어댑터와 평가 CSV 흐름을 포함합니다. 이 문서는 이를 두 대의 별도 서버에 배포하는 방법입니다. SSO와 NEIS 직접 연동은 사용하지 않으며, PIN은 학교 계정 본인 인증을 대체하지 않습니다.

## 먼저 한 대의 컴퓨터에서 로컬로 실행

### Node만 있는 빠른 시도

1. Node.js 22 이상을 설치하고 프로젝트 폴더에서 `.env.example`을 참고해 `.env`를 준비합니다. 운영 `.env`가 있으면 덮어쓰지 말고 필요한 변수만 안전하게 설정하세요. `DATA_ENCRYPTION_KEY`는 계속 같은 값을 써야 기존 저장 파일을 열 수 있습니다.
2. PowerShell 또는 터미널에서 아래를 실행합니다.

```bash
npm run check
npm run test
npm run start:local
```

3. 브라우저에서 `http://127.0.0.1:3000`을 엽니다. 기본 포트가 사용 중이면 `PORT=3010 npm run start:local`처럼 다른 포트를 지정하세요. Windows PowerShell에서는 `$env:PORT="3010"; npm run start:local`을 사용합니다.

로컬 Node 방식은 화면과 평가 API를 한 브라우저에서 확인하는 용도입니다. Runner 연결 환경변수 `RUNNER_URL`과 `RUNNER_SHARED_KEY`가 없으면 Python 격리 실행 버튼은 오류를 표시하고 로컬에서 코드를 실행하지 않습니다. Docker를 설치한 한 대 컴퓨터에서 학생 코드 실행도 시험하려면 바로 아래 Compose 방법을 사용하세요.

이 방법은 UI와 Upstage 호출, 암호화 저장, PIN/학생 제출 API를 확인합니다. 학생 화면은 Jupyter형 셀 편집 UI를 보여 주지만, 별도 Docker Runner가 연결되지 않으면 셀 실행 요청은 안전 오류로 끝나며 브라우저 Python으로 우회하지 않습니다.

처음 설정이 빠진 경우 Node 서버는 `http://127.0.0.1:3000`에서 최초 설정 점검 화면으로 시작합니다. 화면은 비밀값을 공개하지 않고 필수 항목 설정 여부와 저장 폴더 쓰기 가능 여부만 표시합니다. `.env`를 준비해 서버를 재시작하면 교사·학생 API가 열립니다. Docker Runner와 AI provider는 선택적으로 붙일 수 있지만 각각 격리 Python 실행, AI 제안 기능을 사용하려면 필요합니다.

### 로컬 Docker 전체 흐름

학생 Python 실행까지 한 컴퓨터에서 시험하려면 Docker Desktop(Windows/macOS) 또는 Docker Engine·Compose v2(Linux)가 필요합니다. Docker daemon과 소켓이 켜져 있고, `docker version` 및 `docker compose version`이 정상이어야 합니다.

1. `.env`에 AI provider 키, `TEACHER_ACCESS_CODE`, `DATA_ENCRYPTION_KEY`, `RUNNER_SHARED_KEY`를 설정합니다. 비밀값은 채팅이나 소스에 적지 않습니다. Upstage 기본값 또는 다른 OpenAI-compatible Chat Completions 제공자를 사용할 수 있습니다.
2. Docker daemon이 실행되는 상태에서 프로젝트 폴더에서 다음을 수행합니다.

```bash
docker build -f Dockerfile.runner -t codecheck-python-runner:3.12 .
npm run deploy:local
docker compose --env-file .env -f compose.local.yml ps
```

3. `http://127.0.0.1:3000`에서 새 평가를 만들고, 가상 명단·PIN으로 학생 입장, 코드 실행·저장·제출과 교사 검토를 시험합니다. Runner 로그나 상태가 정상이어도 프로덕션 보안 승인을 대신하지는 않습니다.
4. 종료할 때는 데이터 볼륨을 보존하도록 다음을 사용합니다.

```bash
npm run stop:local
```

`docker compose down -v`는 로컬 평가 데이터를 영구 삭제할 수 있으므로 사용하지 마세요.

### 가상 테스트 수행평가 링크

앱이 실행 중이면 브라우저에서 `http://127.0.0.1:3000/?test=1`을 엽니다. 앱은 자동으로 추가하는 `PY26-TEST01` 가상 평가로 이동해 가상 학생 계정과 PIN을 채웁니다. 실제 학생 이름·학번 대신 가상 계정만 사용하세요. 연결된 Docker Runner가 없으면 입장·작성·제출 흐름은 시험할 수 있지만 격리 Python 실행은 안내 오류로 중단됩니다.

현재 작업 환경에는 Node는 있으나 Docker와 Docker daemon이 없습니다. 따라서 이 환경에서는 `npm run start:local` 자체는 가능하지만 학생 코드를 실제 Docker에 격리해 실행하는 로컬 배포를 여기서 완료할 수는 없습니다. Docker가 설치된 본인 컴퓨터에서 위 두 번째 절차를 실행해야 합니다.

## 0. 실제 학생 자료를 쓰기 전 확인

실명·학번·코드·점수를 넣기 전에 학교의 개인정보 담당자 및 정보보안 담당자에게 다음 사항을 승인받으세요.

- 학생 코드와 평가 문제가 Upstage API로 전송되는 목적, 범위, 보관 정책
- 개인정보 처리 근거·학생 안내·교사의 접근 권한과 보관/삭제 기간
- 앱 서버·Docker Runner·백업 저장소의 운영 주체, 위치, 접근자와 침해 대응 절차
- PIN이 SSO가 아닌 보조 확인임을 감독 교사와 학생이 이해하는지
- 테스트 채점·결과 수정·최종 승인과 CSV 사용 절차

승인이 완료되기 전에는 가상 학번과 가상 코드만 사용하세요. 이 앱은 NEIS로 점수를 직접 올리지 않습니다.

## 1. 권장 배포 형태

두 서버를 준비합니다.

1. 앱 서버: Node.js 웹/API, 암호화된 평가 저장소, Caddy HTTPS 프록시
2. 전용 Runner 서버: Docker Engine과 Python 실행 서비스. 학생 컨테이너는 네트워크 차단으로 매 실행마다 새로 만들고 폐기합니다.

Runner 서버는 전용으로 운용하세요. `/var/run/docker.sock` 접근은 해당 호스트의 관리자 권한과 사실상 같습니다. Docker 소켓을 공개 인터넷이나 일반 앱 컨테이너에 연결하지 마세요. 두 서버 사이는 VPN/사설 네트워크로 연결하고, Runner의 3001 포트는 앱 서버 주소에서만 접근되도록 방화벽을 설정하세요. 더 높은 보안이 필요하면 Runner 앞에 TLS를 제공하는 사설 게이트웨이를 둡니다.

필요한 외부 연결은 앱 호스트의 사용자 HTTPS(443)와 운영에 필요한 DNS·Upstage HTTPS(443), Runner 호스트의 관리 접속(SSH 등), 앱 호스트에서 Runner 사설 IP의 3001입니다. DB 포트는 외부에 열지 않습니다.

## 2. 앱 서버 준비

Docker Engine과 Docker Compose v2를 설치하고 프로젝트 파일을 앱 서버에 안전한 배포 경로로 복사합니다. `.env`, `data/`, 학생 CSV와 백업을 Git 또는 이미지 빌드에 넣지 마세요.

릴리스 전 프로젝트 파일 검사와 fake Docker/앱 통합 테스트를 실행합니다.

```bash
npm test
```

Runner 통합 테스트는 가짜 Docker API로 프로토콜·제한 설정을 확인하고 `runner-entry.integration-test.py`는 셀 간 변수 공유·출력·오류 처리기를 실행합니다. 실제 Docker 이미지나 컨테이너 격리는 시험하지 않습니다.

프로젝트 디렉터리에서 환경 파일을 준비합니다. 이미 운영용 `.env`가 있다면 덮어쓰지 말고 필요한 항목만 안전하게 추가하세요.

```bash
cp .env.example .env
chmod 600 .env
```

서버의 비밀 저장소나 보안 설정 도구를 통해 `.env`에 값을 입력합니다. 아래 값은 배포 환경마다 새로 생성·검토하세요.

- `APP_DOMAIN`: DNS가 앱 서버를 가리키는 공개 도메인
- `AI_API_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_PROVIDER_NAME`: 선택한 LLM 제공자의 서버 API 주소·키·모델·표시 이름. JSON object `response_format`을 지원하는 OpenAI-compatible Chat Completions API여야 합니다.
- `UPSTAGE_API_KEY`, `UPSTAGE_MODEL`: 기본 Upstage 설정 및 기존 환경 호환용 alias. `AI_API_KEY`/`AI_MODEL`이 비어 있지 않으면 해당 값이 우선합니다.
- `TEACHER_ACCESS_CODE`: 강한 교사 콘솔 공용 코드. 학교 계정 로그인은 아닙니다.
- `DATA_ENCRYPTION_KEY`: 32바이트 이상의 무작위 비밀값
- `RUNNER_SHARED_KEY`: 앱 서버와 Runner 서버가 공유하는 별도 무작위 비밀값
- `RUNNER_URL`: 예: `http://10.0.0.20:3001/execute`처럼 Runner의 사설 주소

교사 로그인 코드는 최소 16자, 데이터 암호화 키는 최소 32자로 지정합니다. 웹 설정 화면에는 비밀값 입력란이 없고, 서버는 값 자체를 반환하지 않습니다. `.env`에 직접 입력하거나 승인된 비밀 저장소를 연결하세요. 필수 설정이 누락되어도 Node 실행은 최초 설정 화면을 제공하지만 교사·학생 API를 막습니다. Docker Compose 운영 설정은 필수 환경변수가 없으면 시작을 거부하며 먼저 Compose의 요구 변수를 채워야 합니다.

무작위 키는 승인된 비밀 저장소에서 생성하고, Runner 공유 키만 안전한 비밀 전달 경로로 두 서버에 전달하세요. 키 값을 채팅·문서·명령 기록·소스 저장소에 붙여 넣지 마세요. `.env`와 암호화 키 백업은 데이터 백업과 서로 다른 접근 권한으로 보관해야 합니다. `DATA_ENCRYPTION_KEY`를 잃으면 평가 저장 파일을 복호화할 수 없습니다.

나중에 채점 LLM을 교체할 때는 앱 서버의 `.env`에서 `AI_API_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_PROVIDER_NAME`을 새 제공자 값으로 설정합니다. 현재 adapter는 OpenAI-compatible Chat Completions 요청과 `{type:"json_object"}` 응답 형식을 기대합니다. 새 제공자가 이 형식이나 JSON 응답을 지원하지 않으면 `server.js`의 `callModel()`에 provider 전용 요청·응답 변환기를 추가하고 `.env`만 바꾸는 것으로 끝내지 마세요. 실행 중인 앱을 재시작한 다음 가상 데이터로 채점 기준·답안 분석·다회 재채점 통합 테스트를 수행하고, 배포 후 AI 전송 확인을 다시 받아야 합니다.

개발 환경의 암호화 저장 파일을 다른 서버로 옮길 때는 승인된 보안 채널을 이용해 `data/store.json`과 함께 `data/store.previous.json`을 옮기세요. 새 서버 `.env`에는 기존 파일을 암호화했던 동일한 `DATA_ENCRYPTION_KEY`가 필요합니다. 키가 다르면 복호화할 수 없습니다. 개발 환경에 남은 임시 평가·응시 자료를 운영 서버에 옮기기 전에 먼저 보관 필요성을 검토하고, 불필요한 자료는 개발 환경에서 삭제하세요.

DNS에서 `APP_DOMAIN`이 앱 서버의 공개 주소를 가리키게 하고, 방화벽에서 TCP 80/443을 허용합니다. Caddy가 HTTPS 인증서를 자동으로 발급하려면 공개 DNS가 올바르고 80/443에 도달 가능해야 합니다.

## 3. 전용 Runner 서버 준비

별도의 전용 Docker 호스트에 같은 승인된 릴리스 파일을 복사합니다. 앱의 `.env` 전체를 Runner 호스트로 복사하지 않습니다. `.runner.env.example`을 `.runner.env`로 복사하고 Runner 전용 값만 설정합니다.

```bash
cp .runner.env.example .runner.env
chmod 600 .runner.env
```

- 앱 서버와 동일한 `RUNNER_SHARED_KEY`
- `RUNNER_BIND_IP`: Runner 서버의 앱 서버에서 접근 가능한 사설 인터페이스 주소
- `RUNNER_HOST=0.0.0.0`
- `RUNNER_PORT=3001`
- `DOCKER_SOCKET_PATH=/var/run/docker.sock`
- `PYTHON_RUNNER_IMAGE=codecheck-python-runner:3.12`

앱의 `RUNNER_SHARED_KEY`와 Runner의 `.runner.env` 키만 비밀 저장소에서 개별 입력하세요. 앱의 `AI_API_KEY`, `UPSTAGE_API_KEY`, `DATA_ENCRYPTION_KEY`, `TEACHER_ACCESS_CODE`는 Runner 호스트에 복사하지 마세요. 전체 파일을 보안되지 않은 채널로 전송하지 마세요. Docker 소켓을 쓸 서비스는 호스트 운영자 권한으로 취급하고, 이 호스트에 다른 민감 서비스를 함께 올리지 않는 편이 안전합니다.

Runner 서버에서 다음을 실행합니다.

```bash
docker build -f Dockerfile.runner -t codecheck-python-runner:3.12 .
docker compose --env-file .runner.env -f compose.runner.yml up -d --build
docker compose --env-file .runner.env -f compose.runner.yml ps
```

Runner 서비스 Compose가 Python 실행 이미지를 자동 빌드하지는 않습니다. 반드시 위 `docker build -f Dockerfile.runner ...`가 성공한 뒤 Runner 서비스를 시작하세요. 앱 서버에서는 전용 사설 Runner 주소와 공유 키를 설정해야 하고, 이 개발 컨테이너에는 Docker CLI/daemon이 없으므로 실제 Docker 실행 여부는 Runner 호스트에서 별도 확인해야 합니다.

Runner 서비스는 3001 포트를 `RUNNER_BIND_IP`에만 바인딩합니다. Runner 서버 방화벽은 앱 서버의 사설 IP만 허용해야 합니다. 앱 서버에서 다음 주소가 HTTP 200과 `ok: true`, `dockerReady: true`, `imageAvailable: true`를 반환하는지 운영자가 확인합니다.

```text
http://<RUNNER_BIND_IP>:3001/health
```

`ok: false`이면 앱에서 코드를 실행하지 마세요. Docker Engine, 이미지, 공유 키, 사설 라우팅과 방화벽부터 점검합니다. health 응답은 서버 상태를 보여줄 뿐 학생 코드 실행의 보안 인증서는 아닙니다. 앱 `.env`의 `RUNNER_URL`도 이 Runner 사설 주소의 `/execute`를 가리켜야 합니다.

## 4. 앱 배포

앱 서버에서 `.env`에 위 `APP_DOMAIN`, Upstage 키, 교사 코드, 암호화 키, Runner 사설 URL과 Runner 공유 키가 있는지 확인한 뒤 실행합니다.

```bash
docker compose --env-file .env -f compose.app.yml up -d --build
docker compose --env-file .env -f compose.app.yml ps
```

이 Compose 구성은 앱을 공개 포트로 직접 노출하지 않고 Caddy가 80/443에서 받아 HTTPS로 전달합니다. Caddy의 인증서 발급이 완료된 뒤 `https://<APP_DOMAIN>/`에서 로그인 화면을 확인합니다. 서버 health 주소는 다음과 같습니다.

```text
https://<APP_DOMAIN>/api/health
```

서버 health는 Upstage·저장 키가 설정됐는지 표시합니다. Docker Runner의 실제 도달 가능 여부는 교사 로그인 뒤 ‘학생 명단’ 화면의 저장·Runner 상태 카드에서 확인합니다.

## 5. 첫 평가 전 점검

1. 교사 코드로 로그인합니다. 로그인 코드를 학생과 공유하지 마세요.
2. 임시 평가를 만들고 시작/종료 시간, 문제, 붙여넣기 설정을 확인합니다.
3. TXT·MD·텍스트 PDF·HWPX 가져오기 후 문제·수식·표가 누락되지 않았는지 직접 검토합니다. 스캔 PDF OCR은 지원되지 않습니다.
4. 응시 대상 CSV를 불러와 명단을 저장합니다. PIN 안내 CSV는 민감 자료이므로 파일을 보호하고 해당 학생에게 개별 전달합니다.
5. 가상 학생으로 코드·학번·이름·PIN 참여, 자동 저장, 격리 실행, 출력, 제출, 제출 후 수정 제한을 시험합니다.
6. 모니터링에서 접속·실행·저장·제출과 0.5초 간격 실시간 노트북 타일을 확인하고, 타일을 눌러 학생 한 명의 화면을 확대합니다. 접속 문제가 있는 미제출 학생은 ‘접속 초기화’로 재입장을 도울 수 있으며, 서버 저장 답안은 보존됩니다. 기기 전체 화면 공유가 아니라 평가 노트북의 코드·입력·출력만 표시합니다.
7. Upstage 채점 기준 초안을 만들고, 총점과 기준을 검토한 뒤 기준을 확정합니다. AI 제안은 자동 성적이 아닙니다.
8. 학생 답안 분석·AI 채점·점수 수정·수정 사유·교사 최종 확정·CSV 다운로드를 가상 자료로 검증합니다.
9. 실제 시험 종료 뒤 미제출자·검토 대상을 확인하고, 승인된 자료 보관 기간과 삭제 절차를 적용합니다.

학생에게 문제지는 교사가 출력물로 배부합니다. 학생용 API와 응시 화면은 문제 설명과 채점 기준을 내려보내지 않으므로, 별도 출력물에 요구 조건·예시·입출력 안내가 들어 있는지 평가 전에 확인하세요.

학생 응시 화면은 Jupyter Notebook 스타일의 코드 셀 UI입니다. 셀 하나를 실행하면 1번부터 해당 셀까지 같은 Python 실행에서 다시 실행하므로, 윗 셀의 변수와 함수를 다음 셀에서 사용할 수 있습니다. 실제 Jupyter Server/kernel을 오래 실행하지 않고, 요청마다 폐기형 Docker 컨테이너를 사용합니다. 전체 20셀·코드 30,000자 제한이 있고 셀 실행은 이전 셀의 부작용도 다시 일으킬 수 있으므로, 과제를 설계할 때 외부 효과를 최소화하세요.

학생 입장 확인란은 교사가 평가 노트북의 코드·입력·출력을 볼 수 있음을 안내합니다. 실시간 뷰어 스냅샷은 0.5초 간격으로 반영되고 서버 메모리에만 일시 보관되며, 기기 전체 화면·카메라·다른 앱은 캡처하지 않습니다. 실제 운영 전 학교의 개인정보 담당자 승인을 받으세요.

평가 목록에서 종료된 평가는 ‘재개’를 눌러 새 종료 시간을 지정할 수 있습니다. 재개 창에서 미제출 학생의 세션 초기화를 선택할 수 있으며, 기존 답안·제출·채점 기록은 보존됩니다. 학생이 다시 입장하면 저장본을 이어 씁니다. 평가명을 누르면 수정 창이 열립니다. 학생 입장 기록이 있는 평가의 문제·일부 설정 수정은 제한됩니다.

격리 Runner가 실제 실행 서비스로 확인된 뒤에는 다음 두 셀을 가상 학생으로 시험하세요.

```python
value = int(input())
print(value * 2)
```

위 코드를 `value = int(input())`과 `print(value * 2)` 두 셀로 나누어 입력하고, 입력값 `6`으로 실행해 `12`가 나오는지 확인합니다. 두 번째 셀을 실행하면 첫 번째 셀부터 다시 실행해 변수 상태를 구성합니다. 제출 뒤 승인 테스트의 기대 출력과 실제 셀 출력을 비교하는지도 가상 자료로 확인하세요. `while True: pass` 코드는 5초 후 `시간 초과`로 중지되는지 확인하세요. 출력은 학생 노트북과 제한된 실행 이력에 표시되며 자동 점수로 간주하지 않습니다.

교사의 수동 Python 실행 결과가 채점에 자동 반영되지는 않습니다. 현재 AI 자동 채점은 승인 기준에 따른 코드 분석 제안입니다. 실행 기반 테스트 케이스 채점을 실제 성적에 쓰려면 출력 비교 규칙과 학교의 승인된 평가 정책을 추가로 검증해야 합니다.

## 6. 백업과 복구

- 교사 화면의 저장 상태 카드에서 수동 스냅샷을 만듭니다. 자동 이전본은 같은 데이터 볼륨의 복구용 사본이며 별도 장애 대비 백업이 아닙니다.
- 정기적으로 Compose의 데이터 볼륨을 암호화된 별도 저장소에 복사하고, `DATA_ENCRYPTION_KEY`를 별도 비밀 저장소에 보관합니다. 서버에서 안전하게 복사할 때는 아래와 같이 데이터 파일만 보안 백업 디렉터리로 내보낼 수 있습니다. 이 파일은 이미 애플리케이션 수준에서 암호화되어 있지만 접근 권한을 제한하세요.

```bash
umask 077
docker compose --env-file .env -f compose.app.yml exec -T codecheck-app sh -c 'cat /app/data/store.json' > /secure-backup/codecheck-store-$(date +%F-%H%M).enc
```

`/secure-backup`은 예시입니다. 서버 밖의 승인된 백업 저장소로 설정하고, 보존 정책에 따라 자동 이전본도 별도로 보관해야 합니다.
- 복구 시험은 운영 서버가 아닌 격리된 테스트 환경에서 먼저 수행합니다. 데이터와 백업 파일을 교체할 때 앱을 멈추고, 백업이 암호화 형식인지 확인한 다음 동일한 데이터 키로 재시작합니다.
- 암호화 키 분실·변경 상태로는 데이터를 읽을 수 없습니다. 단순 키 교체를 하지 마세요. 현재 키 회전 자동화는 구현되지 않았습니다.
- 개별 평가 삭제는 서버에서 해당 평가의 명단·제출·채점 기록을 제거하고 동일 디스크의 자동 이전본도 제거합니다. 단, 교사가 내려받은 CSV, 별도 백업과 백업 시스템의 보존본은 별도로 삭제해야 합니다.
- 현재 저장소는 암호화된 단일 JSON 파일입니다. 앱 인스턴스를 여러 개로 수평 확장하거나 같은 저장 파일을 여러 서버에서 동시에 수정하는 구성은 지원하지 않습니다. 여러 교사·서버 동시 운영이 필요하면 동시성 제어와 권한 모델을 갖춘 관리형 DB로 이전해야 합니다.

## 7. 업데이트와 장애 대응

백업을 만들고 버전을 기록한 뒤 변경된 파일을 검토하고 배포합니다.

```bash
docker compose --env-file .env -f compose.app.yml up -d --build
docker compose --env-file .env -f compose.app.yml ps
docker compose --env-file .env -f compose.app.yml logs --tail=100 codecheck-app caddy
```

Runner 코드 변경 시 Runner 호스트에서 Python 이미지를 먼저 다시 만들고 서비스를 올립니다.

```bash
docker build -f Dockerfile.runner -t codecheck-python-runner:3.12 .
docker compose --env-file .runner.env -f compose.runner.yml up -d --build
```

로그를 외부에 전달하기 전에는 학생 이름·코드·평가 내용 등 개인정보가 포함되지 않았는지 검토하고 필요한 부분을 삭제하세요. `docker compose down -v`는 평가 데이터 볼륨을 지울 수 있으므로 사용하지 마세요.

## 8. 기능 범위와 운영 전제

- 학교 SSO는 요청에 따라 사용하지 않습니다. 학번·이름·개별 PIN은 계정 소유자를 증명하지 않습니다.
- Caddy HTTPS, 교사 공용 코드, PIN, 암호화 저장은 학교 보안 심사나 개인정보 처리 승인을 대체하지 않습니다.
- Runner는 별도 Docker 서비스 어댑터로 구현됐습니다. 현재 개발 환경에는 Docker daemon이 없어 실제 이미지 빌드와 학생 코드 실행 검증은 아직 안 됐습니다.
- Runner는 평가에서 교사가 저장한 테스트 케이스 최대 3개를 제출 코드에 실행하고, stdout을 기대 출력과 비교해 AI 제안에 참고 정보로 제공합니다. Runner가 연결되지 않거나 테스트가 시간 초과·오류이면 실행 결과는 미확인으로 표시하며 점수를 자동 확정하지 않습니다.
- Runner 호스트에서는 한 번에 최대 12개 실행을 처리합니다. 평가마다 최대 80명, 요청당 제출 코드 입력 30KB, 평가 코드 실행 시간 5초 제한을 사용합니다. 여러 클래스의 시험을 동시에 운영할 때 부하 시험과 추가 서버 용량 설정이 필요합니다.
- AI 요청은 교사 세션별 분당 가중 한도가 적용됩니다. 많은 학생의 답안 분석·채점은 Upstage 사용량과 비용을 소모하고, 요청량이 많으면 잠시 기다렸다 재시도해야 할 수 있습니다.

개발 환경에서 Docker daemon 없이 Runner와 Docker Engine API의 요청·인증·설정·시간 초과 처리를 가짜 Docker API로 확인하려면 다음을 실행합니다.

```bash
npm run test:runner
```

이 테스트는 Docker 이미지 내부에서 실제 Python 코드를 실행하지 않습니다. 운영 Runner 호스트의 실제 보안 검증을 대체하지 않습니다.
- 아래 수동 절차는 인프라 준비 방법이며, 실제 배포·방화벽·DNS·백업 복구 훈련은 운영자가 완료해야 합니다.
- 학교별 데이터베이스, 다중 교사 계정·권한, NEIS 연동은 현재 범위에 포함되지 않습니다.

## 빠른 운영 점검표

- [ ] 학교의 학생 데이터·Upstage 전송 검토와 학생 안내를 완료했습니다.
- [ ] 앱 서버와 Runner 서버를 분리하고 Docker 소켓은 전용 Runner만 접근합니다.
- [ ] `.env` 권한, 공유 키 일치, 앱 도메인 DNS, HTTPS 인증서를 확인했습니다.
- [ ] Runner health에서 Docker와 Python 이미지 상태가 모두 정상입니다.
- [ ] 가상 학생 PIN, 저장·복구, 제출 잠금, 5초 실행 제한을 시험했습니다.
- [ ] 암호화된 외부 백업과 격리된 복구 시험을 완료했습니다.
- [ ] 기준 확정, AI 검토, 교사 최종 승인, CSV 내보내기를 가상 자료로 점검했습니다.
