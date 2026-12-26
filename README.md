# VectorForge

**한국어** | [English](README.en.md)

**Made by joycg (joycg@naver.com)**
https://cafe.naver.com/xxxsky
https://youtube.com/joycg

이미지를 색상별 레이어의 벡터 패스로 바꿔 일러스트레이터 `.ai` 파일로 저장해 주는 Windows 프로그램입니다. 현재 버전 **1.0.0**.

![JOYCG 로고를 변환한 결과의 점 배치](samples/01-logo/JOYCG-anchors.png)

## 무엇을 하나요

- **이미지 → 벡터**: PNG · JPG · WebP · GIF를 색상마다 레이어가 나뉜 베지어 패스로 바꿉니다.
- **깔끔한 점 배치**: 직선은 직선으로, 원은 네 점으로 남기고, 모서리와 직선·곡선이 만나는 곳에 정확히 점을 둡니다.
- **AI 파일 점 정리**: 점이 복잡하게 찍힌 `.ai` 파일을 열면 모양은 그대로 두고 점만 같은 규칙으로 다시 놓습니다.
- **점 보기와 확대**: 미리보기에서 결과의 점을 확인하고, 휠로 확대·축소, 드래그로 이동합니다.
- **저장**: Adobe Illustrator(`.ai`) · SVG · PDF · EPS, 또는 네 형식을 한 번에(`.zip`).
- **힉스필드 연결**: 힉스필드 계정으로 로그인해 이미지를 만들고 곧바로 벡터로 바꿉니다. API 키가 필요 없습니다.
- **일러스트레이터 플러그인**이 함께 들어 있고, 화면은 **한국어·영어**를 지원합니다.

## 내려받아 쓰기

1. [Releases](https://github.com/xxxxskyxxx/VectorForge/releases)에서 `VectorForge-v1.0.zip`을 내려받아 압축을 풉니다.
2. `VectorForge.exe`를 더블클릭합니다. 설치 과정이 없습니다.
3. Windows "PC 보호" 창이 뜨면 [추가 정보] → [실행]을 누릅니다(코드 서명 인증서가 없는 프로그램이라 나오는 경고입니다).

지원 환경: Windows 10·11 (64비트), Microsoft Edge 또는 Chrome.

## 문서

| 문서 | 내용 |
| - | - |
| [도움말](docs/HELP.md) | 사용 설명서: 변환, 설정, 점 보기, AI 파일 점 정리, 저장, 힉스필드, 플러그인, 문제 해결 |
| [릴리즈 정보 1.0.0](docs/RELEASE-v1.0.0.md) | 이번 버전의 기능과 알려진 한계 |
| [변경 내역](CHANGELOG.md) | 버전별 변경 |
| [플러그인 안내](plugin/README.md) | 일러스트레이터 패널 수동 설치 |
| [소스 복원 기록](docs/SOURCE-RECOVERY.md) | 공개 이전에 소스를 되살린 과정 |

## 변환 규칙

- 직선은 직선 그대로, 원은 점 네 개.
- 모서리, 그리고 직선과 곡선이 만나는 곳에는 꼭 점.
- 반원 정도의 곡선은 끝점 + 곡선 위 1~2점, 원에 가까운 곡선은 4~6점.
- 겹치는 경계는 이웃 레이어와 같은 점, 같은 곡선.

`samples/` 폴더에 원본 · `.ai` · `.svg` · 점 표시 그림이 있습니다.

---

## 개발자용

### 폴더 구성

```
vectorforge/
├─ README.md / README.en.md  이 문서 (한국어 / 영어)
├─ CHANGELOG.md              버전별 변경 내역
├─ CLAUDE.md                 Claude Code 작업 안내
├─ docs/                     도움말, 릴리즈 정보, 소스 복원 기록
├─ package.json              npm 스크립트, 개발용 의존성
├─ build.js                  src/ → dist/ · exe/web · 패널 복사
├─ src/
│  ├─ app.template.html      앱 화면 + 스크립트
│  ├─ vectorizer.js          변환 엔진 (양자화 → 경계 추적 → 직선·원·곡선 맞춤 → .ai/.svg/.pdf/.eps/.zip, AI 파일 읽기·점 정리)
│  ├─ i18n.js                한국어/영어 전환
│  └─ icons.html             아이콘 스프라이트
├─ exe/                      Windows 실행파일 (Go, 표준 라이브러리만)
│  ├─ main.go                로컬 서버(127.0.0.1:47310), 보안 검사, 업로드·다운로드 중계, 수명 관리
│  ├─ higgsfield.go          힉스필드 OAuth 로그인 + MCP 클라이언트
│  ├─ platform_windows.go    Edge 앱 창, 기본 브라우저, 플러그인 설치, DPAPI, 오류 창
│  ├─ platform_other.go      리눅스/맥 (테스트용)
│  ├─ web/index.html         (생성) exe에 들어가는 화면
│  └─ plugin/                (생성) exe에 들어가는 패널
├─ plugin/
│  ├─ com.vectorforge.panel/ 일러스트레이터 CEP 패널
│  ├─ install-windows.bat    패널 수동 설치
│  ├─ install-mac.command
│  └─ README.md              패널 안내
├─ tools/                    exe 빌드(exe.mjs), 아이콘·버전 정보 넣기(stamp.mjs)
├─ icons/                    앱 아이콘
├─ samples/                  JOYCG 로고, 힉스필드 등대, 도형 테스트
├─ test/                     자동 검사 (run_all.sh 하나로 전부)
├─ dist/                     (생성) Claude 아티팩트 페이지, 단독 실행 HTML
└─ release/                  배포 폴더 (샘플 + 읽어주세요.txt; 실행파일은 저장소에 넣지 않고 Releases에 올립니다)
```

### 빌드

준비물: Go 1.24 이상, Node 18 이상, (테스트) Python 3 + Playwright + Pillow, Google Chrome.

```bash
npm install
node build.js          # 화면 생성
npm run exe            # exe/build/VectorForge.exe (윈도우용, 아이콘·버전 정보 포함)
npm run exe:test       # 테스트용 같은 서버 (윈도우 exe/build/vf-test.exe, 그 밖 exe/build/vf-linux)
```

`exe`는 cgo 없이 리눅스·맥에서도 윈도우용으로 크로스 컴파일됩니다. 아이콘과 버전 정보는 Go 빌드 뒤에 `tools/stamp.mjs`가 넣습니다(Wine 불필요).

`dist/*`, `exe/web/index.html`, `exe/plugin/**`, 패널의 `js/vectorizer.js`·`js/i18n.js`는 `node build.js`가 만드는 파일이라 직접 고치지 않습니다.

### 검사

```bash
bash test/run_all.sh   # 25개 항목 (리눅스 · 맥 · 윈도우 Git Bash)
```

| 검사 | 파일 | 내용 |
| - | - | - |
| 엔진 | `test/run.js`, `test/to_rgba.py` | JOYCG 로고를 변환해 .svg/.ai/점 표시 그림 생성 |
| AI 불러오기 | `test/vec_import.js` | 점을 6배로 늘린 로고를 PDF형·PostScript형 .ai로 저장 → 다시 읽기 → 점 정리 → 모양 유지 확인, 선 패스, 잔굴곡 펴기 |
| 보안 | `run_all.sh` | 남의 Host·Origin·토큰 없는 요청 거부, https 외 주소 거부, 허용 목록 밖 도구 거부 |
| 앱 + 힉스필드 | `test/exe_login_ui.py` | 로그인 → 크레딧 → 레퍼런스 업로드 → 생성 → 벡터 변환 → .ai 저장 → 토큰 갱신 → 강제 만료 → 로그아웃 |
| 영어 모드 | `test/i18n_ui.py` | 모든 상태에서 한국어가 남지 않는지, 저장 메뉴(Ctrl+S, Esc) |
| 패널 | `test/panel_hf.js`, `test/panel_dom.js` | 패널 로그인 클라이언트, 패널 화면(한/영) |
| 오프라인 화면 | `test/ui.py` | 단독 HTML, 저장 메뉴, 휴대폰 폭, AI 파일 열기(한/영), 점 보기·확대·이동 |
| Claude 아티팩트 | `test/hfui.py` | Claude 커넥터 경로(비용 확인 = estimate_image_cost) |

힉스필드는 `test/hfmcp_stub.py`(MCP 인증 규격을 따르는 가짜 로그인·MCP 서버)로 대신합니다. 실행파일은 `-hf-mcp http://127.0.0.1:<port>/mcp -data-dir <폴더> -no-window` 옵션으로 이 가짜 서버에 붙습니다(127.0.0.1만 허용).

### 동작 방식 요약

- **실행파일:** 127.0.0.1:47310에 로컬 서버를 열고 Edge(없으면 Chrome)를 `--app` 창으로 띄웁니다.
  - 페이지를 보낼 때 토큰을 심고, 모든 API 요청은 그 토큰과 Host·Origin 검사를 통과해야 합니다.
  - 창을 닫으면 몇 초 뒤 스스로 종료합니다. 이미 실행 중이면 새로 띄우지 않고 기존 창을 엽니다.
- **힉스필드 로그인:** 공식 MCP 서버(`mcp.higgsfield.ai/mcp`)의 표준 OAuth를 따릅니다.
  - 순서: 메타데이터 탐색 → 동적 등록 → PKCE로 기본 브라우저에 힉스필드 로그인 창 → localhost 콜백 → 토큰 교환.
  - 토큰은 DPAPI로 암호화해 `%LOCALAPPDATA%\VectorForge\higgsfield.dat`에 두고, 만료되면 자동으로 갱신합니다.
  - 생성: `generate_image` → `jobs_wait` → 결과 다운로드 → 바로 벡터 변환.
- **패널:** 같은 로그인을 Node(CEP)로 구현했습니다. 로그인 정보는 `%APPDATA%\VectorForge\panel-higgsfield.dat`에 둡니다(DPAPI는 PowerShell 경유).
- **저장:** 상단 [저장]을 누르면 형식 메뉴가 열립니다(Ctrl+S). Chromium의 "다른 이름으로 저장" 창(showSaveFilePicker)으로 바로 저장합니다.
- **AI 불러오기:** `VF.readVector`가 `.ai`/PDF의 면·선 패스를 읽고 `VF.simplify`가 점을 다시 놓습니다. 점이 많은 패스는 변환 규칙대로 다시 맞추고, 이미 잘 그린 패스는 원래 점에서 필요 없는 것만 뺍니다.
- **한/영:** `src/i18n.js`가 화면에 나타나는 한국어를 사전(`EN`)과 패턴(`RX`)으로 바꿉니다. 한국어로 시작하고, 고른 언어는 기억됩니다.

### 아직 실제 환경에서 확인하지 못한 것

- 실제 힉스필드 서버와의 로그인(자동 검사는 규격대로 만든 가짜 서버를 씁니다).
- 실제 일러스트레이터 안의 패널 동작, 저장한 `.ai`를 일러스트레이터에서 여는 것.
- 일러스트레이터가 "PDF 호환"으로 저장한 최신 형식 `.ai` 읽기(같은 구조의 테스트 파일로만 확인).

## 라이선스

아직 정하지 않았습니다. 정해지기 전까지 모든 권리는 만든 사람(joycg)에게 있습니다.
