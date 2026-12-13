# 코드체크

교사의 Python 수행평가 생성, 학생 코드 제출, Upstage 기준·채점 제안과 교사 검토를 지원하는 웹 앱입니다.

## 내 컴퓨터에서 빠르게 실행

1. Node.js 22 이상을 설치합니다.
2. 이 프로젝트 폴더에서 `.env.example`을 참고해 `.env`를 만들고, 비밀값을 안전하게 설정합니다.
3. 터미널에서 실행합니다.

```bash
npm run start:local
```

4. 브라우저에서 `http://127.0.0.1:3000`을 엽니다.

이 실행 방식은 앱 UI와 API를 로컬로 실행합니다. Docker가 없거나 Runner를 설정하지 않은 상태에서는 서버 Python 격리 실행이 비활성 상태로 남으며, 브라우저 Python 실행으로 대체하지 않습니다.

## Docker로 로컬 학생 실행까지 시험

Docker Engine/Desktop가 설치된 컴퓨터에서는 `DEPLOYMENT.md`의 “로컬 Docker 전체 흐름” 절차를 사용합니다. Docker 소켓을 연결하는 Runner는 강한 권한이 있으므로 신뢰할 수 있는 개발 컴퓨터에서만 실행하세요.

## 배포

- 새 컴퓨터로 이전 및 개발 이어가기: `HANDOFF.md`
- 다른 컴퓨터에 설치: `DEPLOYMENT.md`
- 전용 Python Runner: `RUNNER_IMAGE.md`
- 운영 제한과 보안: `OPERATIONS.md`
- 자동 테스트: `npm test`

실제 운영 전에는 학교의 학생 정보 처리 승인과 가상 데이터 기반 배포 시험을 완료해야 합니다.

학생 코딩 화면은 셀 단위 Python Notebook UI입니다. 셀을 실행하면 1번부터 요청한 셀까지 같은 Python namespace로 다시 실행해 이전 셀 변수를 사용합니다. 장시간 유지되는 Jupyter Server/JupyterHub 커널은 아니며, 요청마다 폐기형 Docker 컨테이너를 사용합니다.
