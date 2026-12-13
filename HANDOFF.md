# 코드체크 인수인계: 새 컴퓨터에서 개발·배포하기

## 1. 프로젝트에 포함할 파일

프로젝트 폴더 전체를 복사하거나 버전 관리 저장소로 옮깁니다. 특히 아래 파일과 폴더가 필요합니다.

| 파일 | 역할 |
|---|---|
| `index.html` | 교사용 대시보드, 학생 응시 화면, 채점 기준·검토 UI |
| 학생 Notebook UI | 셀 편집·실행·출력·제출 |
| `server.js` | 교사/학생 API, 저장소 암호화, Upstage 및 Runner 연결 |
| `runner.js`, `runner-entry.py` | 별도 Docker Runner API와 Python 컨테이너 진입점 |
| `runner-entry.integration-test.py` | 셀 변수 공유·출력·오류 정지 동작 테스트 |
| `package.json` | 실행 및 자동 테스트 명령 |
| `Dockerfile`, `Dockerfile.runner-service`, `Dockerfile.runner` | 앱·Runner 이미지와 Python 샌드박스 이미지 |
| `compose.local.yml`, `compose.app.yml`, `compose.runner.yml`, `Caddyfile` | 로컬·운영 Compose와 HTTPS 프록시 설정 |
| `.env.example`, `.runner.env.example` | 비밀값이 비어 있는 환경 변수 양식 |
| `DEPLOYMENT.md`, `RUNNER_IMAGE.md`, `OPERATIONS.md` | 설치·배포·운영 절차 |
| `server.integration-test.mjs`, `runner.integration-test.mjs`, `local-start.integration-test.mjs`, `public-demo.integration-test.mjs`, `upstage.integration-test.mjs`, `provider.integration-test.mjs` | 서버·학생 흐름·가상 Docker·AI provider 자동 시험 |

`.gitignore`와 `.dockerignore`도 함께 가져가세요. `.opencode/`는 개발 도구가 만든 임시 산출물이며 앱 실행에는 필요하지 않습니다. 프로젝트를 복사할 때 `.env`, `.runner.env`, `data/`, CSV 다운로드는 소스 폴더와 별도로 취급합니다.

## 2. 새 컴퓨터에서 빠르게 확인

필요: Node.js 22 이상. 학생 Python 격리 실행까지 필요하면 Docker Desktop/Engine과 Compose v2도 준비합니다.

1. 이 폴더의 프로젝트 파일을 새 컴퓨터에 복사합니다.
2. `.env.example`을 참고해 `.env`를 만듭니다. 기존 `.env`를 덮어쓰지 말고 필요한 값만 보안 도구를 통해 입력합니다.
3. 가상 데이터로 자동 테스트합니다.

```bash
npm test
```

4. UI와 API만 먼저 띄우려면 다음을 실행합니다.

```bash
npm run start:local
```

브라우저에서 `http://127.0.0.1:3000`을 엽니다. 이 방식은 Docker Runner 없이 실행하므로 Python 실행 기능은 안전하게 비활성화된 상태로 오류를 안내합니다.

5. Docker가 설치되어 Runner까지 시험할 경우 `DEPLOYMENT.md`의 “로컬 Docker 전체 흐름”을 따릅니다.

```bash
docker build -f Dockerfile.runner -t codecheck-python-runner:3.12 .
npm run deploy:local
```

종료 시 `npm run stop:local`을 사용하세요. 데이터가 필요하면 `docker compose down -v`를 실행하지 마세요.

가상 학생으로 응시해 볼 주소는 `http://127.0.0.1:3000/?test=1`입니다. 실명·실제 학번 대신 공개 가상 학생을 사용합니다.

## 3. 필요한 서버 설정과 데이터

`.env`에는 아래 설정을 사용합니다.

- `TEACHER_ACCESS_CODE`: 교사용 공용 접근 코드. 학교 계정/SSO 인증이 아닙니다.
- `DATA_ENCRYPTION_KEY`: `data/store.json` 암호화와 학생 PIN 계산에 쓰는 키. 잃거나 함부로 바꾸면 기존 데이터를 복호화하지 못합니다.
- `AI_API_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_PROVIDER_NAME`: 현재 또는 향후 LLM 제공자의 서버 전용 설정.
- `UPSTAGE_API_KEY`, `UPSTAGE_MODEL`: 기존 Upstage 설정용 별칭. `AI_API_KEY`/`AI_MODEL`이 비어 있으면 사용합니다.
- `RUNNER_URL`, `RUNNER_SHARED_KEY`: 전용 Docker Runner의 사설 주소와 상호 인증 키.

실제 응시·제출 자료를 이어서 사용할 때만 암호화된 `data/store.json`과 `data/store.previous.json`을 전달합니다. 아래 조건을 모두 지키세요.

- 두 저장 파일은 같은 `DATA_ENCRYPTION_KEY`로 암호화되어 있습니다. 이 키를 비밀 저장소에서 안전하게 전달하지 못하면 데이터 파일을 새 컴퓨터로 복사하지 말고 새 저장소로 시작합니다.
- 저장 파일을 복사할 때는 앱을 정지하고 두 파일 모두를 복사한 뒤 권한을 제한합니다.
- 암호화 키와 데이터 백업은 같은 일반 폴더나 같은 권한 계정에 두지 않습니다.
- 기존 `.env`를 채팅·메일·소스 저장소에 넣지 않습니다. API 키는 프로젝트 코드에 쓰지 않습니다.
- 테스트 자료를 옮길지, 보관·삭제할지는 학교의 자료 보관 정책에 따라 결정합니다.

## 4. 다른 LLM으로 바꾸는 방법

현재 LLM 연결은 서버 코드의 `callModel()` 함수 한 곳에서 관리합니다. `AI_API_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_PROVIDER_NAME`을 OpenAI-compatible Chat Completions 제공자 값으로 설정하면 `server.js`의 채점 기준 제안·답안 분석·자동 채점 경로가 공통 어댑터를 사용합니다. `AI_API_KEY`는 서버에서만 읽고 브라우저로 전달하지 않습니다.

현재 어댑터는 다음 API 계약을 기대합니다.

- `POST <AI_API_URL>`
- `Authorization: Bearer <AI_API_KEY>`
- 요청 본문에 `model`, `messages`, `temperature`, `max_tokens`, `response_format: { type: "json_object" }`
- 응답에 `choices[0].message.content` JSON 문자열, 선택적으로 `model`, `usage`

따라서 다른 LLM이 이 계약의 JSON 모드를 지원하면 보통 `.env` 설정만 바꾸면 됩니다. 지원하지 않거나 인증/요청/응답 형식이 다르면 `server.js`의 `callModel()`에 provider adapter 또는 변환 함수를 추가하고, 해당 제공자용 통합 테스트를 `provider.integration-test.mjs` 패턴으로 만듭니다. 모델 이름만 바꾸고 동작한다고 가정하지 말고, 가상 데이터로 세 AI 기능과 오류 응답을 시험하세요.

LLM 교체 시 학교의 개인정보·데이터 처리 검토와 학생 안내도 다시 확인해야 합니다. 학생 제출 코드가 새 제공자에게 전송되는지 먼저 승인받으세요.

## 5. 현재 범위와 실제 운영 전제

- 학생 화면에는 오프라인으로 배부한 문제지를 보도록 안내하며, 서버는 문제 내용·채점 기준을 학생 세션 응답에 포함하지 않습니다.
- 교사 진행 모니터링은 실시간 학생 노트북 뷰어를 제공합니다. 코드·입력·출력만 반영하며 기기 전체 화면·카메라·다른 앱을 공유하지 않습니다. 브라우저 화면 변화는 약 0.5초마다 감지해 보내고, 교사 뷰어도 0.5초마다 조회합니다. 스냅샷은 서버 메모리에서만 유지하고 갱신이 끊긴 뒤 30초 이내 제거합니다.
- 문제지 업로드는 TXT·MD·텍스트 PDF·HWPX 본문 추출을 지원합니다. 스캔 PDF OCR, HWP, 복잡한 표·도형·수식의 정확한 추출은 보장하지 않습니다.
- 학생 PIN은 SSO가 아닙니다. 실제 학교 운영에서는 감독 절차와 승인된 본인 확인 방법이 필요합니다.
- 저장소는 암호화된 단일 JSON 파일입니다. 여러 앱 서버를 동시에 띄우거나 다중 교사가 동시 수정하는 서비스로 확장할 때는 관리형 데이터베이스·동시성 제어·교사별 권한 모델로 이전해야 합니다.
- NEIS 직접 입력 연동은 없습니다.
- Docker Runner는 전용 서버/컴퓨터의 Docker daemon에서 실제 샘플 코드·시간 초과·네트워크 차단 시험을 통과하기 전까지 운영용으로 간주하지 않습니다. Docker 소켓을 공개 인터넷이나 일반 앱 서버에 연결하지 마세요.
- 코드·AI 점수는 교사 검토와 최종 승인이 필요합니다. 실행 실패·AI 실패는 0점으로 바꾸지 않고 미확인 상태로 남겨야 합니다.

학생 Notebook은 셀 실행 요청 때마다 새 격리 컨테이너를 만듭니다. 1번 셀부터 요청한 셀까지 같은 Python namespace에서 다시 실행해 변수 상태를 구성하므로 셀 간 변수는 공유되지만 실행할 때마다 윗 셀도 다시 돕니다. 장시간 유지되는 Jupyter Server/JupyterHub 커널은 아닙니다.

`DEPLOYMENT.md`는 신규 설치, `RUNNER_IMAGE.md`는 Runner 호스트, `OPERATIONS.md`는 보안·운영 한계를 설명합니다.
