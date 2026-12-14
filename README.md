# 코드체크

교사의 Python 수행평가 생성, 학생 코드 제출, Upstage 기준·채점 제안과 교사 검토를 지원하는 웹 앱입니다.

## 내 컴퓨터에서 빠르게 실행

1. Node.js 22 이상을 설치합니다.
2. `.env.example`을 `.env`로 복사합니다. Linux/macOS에서는 `chmod 600 .env`로 파일 접근을 제한합니다.
3. 서버 비밀 저장소에서 `TEACHER_ACCESS_CODE`(16자 이상)와 `DATA_ENCRYPTION_KEY`(32자 이상)를 `.env`에 지정합니다. 암호화 키는 안전하게 백업하고 기존 데이터가 있는 서버에서는 절대 바꾸지 않습니다. 학생 Python 실행과 AI 기능은 각각 Runner 설정과 AI 제공자 설정이 있어야 작동합니다.
4. 터미널에서 실행합니다.

```bash
npm run start:local
```

5. 브라우저에서 `http://127.0.0.1:3000`을 엽니다. 필수 설정이 비어 있어도 서버는 최초 설정 안내 화면으로 시작하며, 교사·학생 API는 키를 설정하기 전까지 잠겨 있습니다.

로그인 화면의 ‘서버 최초 설정 점검’은 비밀값을 표시하지 않고 Node 버전, 필수 키 설정 여부, 저장 폴더 쓰기 권한과 선택 기능 설정 여부만 보여줍니다. `.env` 수정 후 서버를 재시작하고 ‘설정 상태 다시 확인’을 누르세요. 전체 Docker 설치는 `DEPLOYMENT.md`의 로컬 Docker 또는 운영 배포 절차를 따릅니다.

이 실행 방식은 앱 UI와 API를 로컬로 실행합니다. Docker가 없거나 Runner를 설정하지 않은 상태에서는 서버 Python 격리 실행이 비활성 상태로 남으며, 브라우저 Python 실행으로 대체하지 않습니다.

## Docker로 로컬 학생 실행까지 시험

Docker Engine/Desktop가 설치된 컴퓨터에서는 `DEPLOYMENT.md`의 “로컬 Docker 전체 흐름” 절차를 사용합니다. Docker 소켓을 연결하는 Runner는 강한 권한이 있으므로 신뢰할 수 있는 개발 컴퓨터에서만 실행하세요.

## 배포

- 새 컴퓨터로 이전 및 개발 이어가기: `HANDOFF.md`
- 다른 컴퓨터에 설치: `DEPLOYMENT.md`
- 전용 Python Runner: `RUNNER_IMAGE.md`
- 운영 제한과 보안: `OPERATIONS.md`
- 자동 테스트: `npm test`
- 5분 시연 순서: `DEMO.md`
- 발표용 슬라이드: `presentation.html` (키보드 화살표로 이동, `F` 전체 화면, `O` 목차, `N` 발표자 노트, `P` 인쇄/PDF, 휴대전화는 세로 스크롤 지원)
- 메인 입구는 데모 우선입니다. 학생용은 `/?student=1`, 교사용은 `/?teacher=1`, 가상 데모는 `/?test=1`로 분리되어 있습니다.

실제 운영 전에는 학교의 학생 정보 처리 승인과 가상 데이터 기반 배포 시험을 완료해야 합니다.

학생 코딩 화면은 셀 단위 Python Notebook UI입니다. 셀을 실행하면 1번부터 요청한 셀까지 같은 Python namespace로 다시 실행해 이전 셀 변수를 사용합니다. 장시간 유지되는 Jupyter Server/JupyterHub 커널은 아니며, 요청마다 폐기형 Docker 컨테이너를 사용합니다.
