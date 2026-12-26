# CLAUDE.md — VectorForge 작업 안내 (Claude Code용)

만든 사람: joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg

## 대화 규칙
- **사용자와의 모든 대화는 한국어로** 합니다.
- 사용자는 AI 영상·3D 프리랜서입니다. 결과는 기술 용어를 줄이고, 무엇이 바뀌었고 어떻게 확인했는지를 짧게 알려 주세요.

## 이 프로젝트가 하는 일
이미지를 **색상별 레이어의 베지어 패스**로 바꿔 Adobe Illustrator `.ai`(및 SVG·PDF·EPS)로 저장합니다. `.ai` 파일을 열면 모양은 그대로 두고 복잡한 점만 같은 규칙으로 정리합니다(AI 불러오기). 같은 엔진을 세 가지 형태로 배포합니다.

| 형태 | 위치 | 힉스필드 연결 방식 |
| - | - | - |
| 단독 실행파일 `VectorForge.exe` (Windows) | `exe/` (Go) + `src/` 화면 | 힉스필드 계정 로그인 (OAuth → 공식 MCP 서버) |
| 일러스트레이터 패널 (CEP) | `plugin/com.vectorforge.panel/` | 같은 방식, Node로 구현 (`js/higgsfield.js`) |
| Claude 아티팩트 (웹 페이지) | `dist/vectorforge-artifact.html` | 보는 사람의 Claude higgsfield 커넥터 |

## 어디를 고치나
- **고치는 곳:** `src/app.template.html`(앱 화면·스크립트), `src/vectorizer.js`(엔진), `src/i18n.js`(한/영), `src/icons.html`, `plugin/com.vectorforge.panel/`(패널; 단, 아래 생성 파일 제외), `exe/*.go`, `build.js`, `tools/stamp.mjs`.
- **생성 파일이라 직접 고치지 않는 곳:** `dist/*`, `exe/web/index.html`, `exe/plugin/**`, `plugin/com.vectorforge.panel/js/vectorizer.js`, `plugin/com.vectorforge.panel/js/i18n.js` → 전부 `node build.js`가 다시 만듭니다.

## 명령
```bash
npm install                      # resedit, pe-library(아이콘·버전 정보), jsdom(패널 테스트)
node build.js                    # 화면 3종 생성 + 엔진·번역을 패널에 복사 + 패널을 exe/plugin에 복사
bash test/run_all.sh             # 전체 검사 (25개 항목, 실제 힉스필드 없이 가능한 모든 것. 리눅스·맥·윈도우 Git Bash)
npm run exe                      # Windows exe 빌드 + 아이콘·버전 정보 → exe/build/VectorForge.exe (tools/exe.mjs)
npm run exe:test                 # 이 컴퓨터용 테스트 서버 (윈도우 vf-test.exe, 그 밖 vf-linux)
```
Go 빌드는 cgo 없이 크로스 컴파일합니다: `GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui"`.
공개 버전은 GitHub 첫 공개(2026-12-26)에 1.0.0으로 다시 시작했습니다(그 전 1.4~1.7.1은 내부 버전, `CHANGELOG.md` 아래쪽). 문서는 한국어 파일이 기본이고 같은 이름의 `.en.md`가 영어본입니다(README, CHANGELOG, `docs/HELP`, `docs/RELEASE-*`): 한쪽을 고치면 다른 쪽도 고칩니다. 프로그램 화면도 한국어가 기본이고 [한국어 | EN] 버튼으로 바꿉니다.
버전을 올릴 때는 `exe/main.go`의 `appVersion`, `package.json`, `npm run exe`의 스탬프 버전, `plugin/.../CSXS/manifest.xml`의 `ExtensionBundleVersion`, `higgsfield.js`의 `VERSION`을 함께 바꿉니다.

## AI 불러오기 (점 정리)
- 엔진 `src/vectorizer.js`의 `VF.readVector(bytes)`가 파일을 읽고, `VF.simplify(vec, opts)`가 점을 다시 놓습니다. 화면은 `loadVector()` → `run()`.
- 읽는 형식: PDF 호환으로 저장한 `.ai`와 일반 PDF(압축 스트림, 오브젝트 스트림, 폼, `cm` 변환, RGB·CMYK·회색·별색), 구형 PostScript `.ai`(Illustrator 3~8 형식, VectorForge가 저장한 `.ai` 포함).
- **면(채움)과 선(스트로크) 패스**를 읽습니다. 선은 열린 것·닫힌 것 모두 읽고 색과 굵기를 유지합니다(레이어의 `stroke` = 굵기, 열린 패스는 `open: true`). 면과 선이 함께 있는 패스는 면만 읽습니다. 그러데이션·글자·사진은 건너뛰고 화면에 알립니다. 클리핑 마스크, 투명도, 점선, 선 끝 모양은 무시합니다.
- 정리 방식(`choose`): 패스마다 두 가지를 씁니다. 작업 해상도는 **그림 크기**(페이지가 아니라 패스 전체의 범위)의 긴 변을 처리 해상도 값(기본 1536)으로 본 것입니다.
  1. **규칙 맞춤** — 윤곽을 1px 간격의 점으로 풀어 이미지 추적과 같은 `fitPath`에 넣습니다. 점이 원래보다 늘지 않으면 이것을 씁니다(점이 지저분하게 많은 파일).
  2. **점 솎기**(`thinSub`) — 규칙 맞춤이 점을 오히려 늘리면(이미 손으로 잘 그린 패스), 원래 점과 방향을 그대로 두고 필요 없는 점만 뺍니다. 8px 이상 직선은 이어지는 직선끼리만 합쳐서, 직선과 곡선이 만나는 점은 남습니다.
  - 어느 쪽이든 원본에서 `max(2, 곡선 단순화×2.5)`px 넘게 벗어나면 쓰지 않고, 둘 다 안 되면 그 패스는 원본 그대로 둡니다. 점이 원래보다 늘어나는 일은 없습니다.
- **잔굴곡 펴기**(`opts.bump`, 화면 슬라이더 0~6px, 기본 끔, AI 파일에서만 켜짐): 정리 전에 `thinSub(…, bump)`가 짧은 구간(길이 `bump×10`px 이하)을 앞뒤 윤곽에 매끄럽게 이어지는 곡선 하나로 바꿉니다. 그 구간이 곡선에서 `bump`px 넘게 벗어나면 그대로 둡니다. 8px 이상 직선과 그 양끝 점은 건드리지 않습니다. 구간 양끝에서 윤곽 방향이 약 45° 넘게 달라지면(둥근 획 끝, 굽은 곳) 요철이 아니라고 보고 펴지 않습니다. 붓글씨 파일: 4px에서 102점, 6px에서 87점.
- 레이어는 색상별이되 그린 순서를 지킵니다(사이에 다른 색이 겹쳐 있으면 새 레이어). 색상 수·노이즈 완화·겹침 방식은 이 모드에서 쓰지 않아 꺼 둡니다.
- 이웃한 도형끼리 경계를 공유하는 처리(접합부 캐시)는 이미지 추적에만 있습니다. AI 불러오기는 패스마다 따로 맞춥니다.
- 확인: `node test/vec_import.js` (지저분하게 만든 JOYCG 로고 1,998점 → 약 340점, `test/out/vec-before.svg`·`vec-after.svg`로 눈으로 비교).
- 실제 파일 확인: 일러스트레이터 29.8이 Illustrator 3 형식으로 저장한 붓글씨 윤곽선 파일(선 패스 4개, 119점)로 확인했습니다 → 곡선 단순화 0.8에서 112점, 2.5에서 77점. **일러스트레이터가 PDF 호환으로 저장한 최신 `.ai`는 아직 확인하지 못했습니다**(그 형식의 테스트 파일은 같은 구조로 직접 만든 것과 Chrome이 만든 PDF).

## 꼭 지킬 규칙
1. **변환 규칙(사용자가 직접 정한 기준)을 깨지 마세요.**
   - 직선은 직선 그대로, 원은 점 4개, 모서리와 직선·곡선이 만나는 곳에는 반드시 점.
   - 반원 정도의 곡선: 끝점 + 곡선 위 1~2점. 원에 가까운 곡선: 4~6점. 직선이나 곡선에 불필요한 점 금지.
   - 이웃 레이어와 겹치는 경계는 **같은 점, 같은 곡선**(접합부 공유 캐시).
   - 엔진을 바꾸면 `test/out/logo-anchors.svg`(JOYCG 로고, `bash test/run_all.sh`가 생성)를 열어 점 배치를 눈으로 확인하고 `samples/01-logo/JOYCG-anchors.png`와 비교하세요. 기준: layers 2 · paths 37 · anchors 334 (logo 프리셋, 1536px).
2. **화면 문구는 한국어로 쓰고, 새 한국어 문구마다 `src/i18n.js`에 영어를 추가**합니다.
   - 고정 문구는 `EN` 사전에, 숫자·이름이 들어가는 문구는 `RX` 패턴에 넣습니다.
   - 확인: `test/i18n_ui.py`(앱), `node test/panel_dom.js en`(패널)이 "Korean left: none"이어야 합니다.
3. **힉스필드**
   - API 키는 쓰지 않습니다. 공식 MCP 서버(`https://mcp.higgsfield.ai/mcp`)에 표준 OAuth 2.1로 로그인합니다: PRM → AS 메타데이터 → 동적 클라이언트 등록 → PKCE → `http://localhost:<port>/oauth/callback`.
   - exe가 페이지에 허용하는 도구는 `exe/higgsfield.go`의 `hfTools`뿐입니다.
   - 생성은 `use_unlim:false`(크레딧)로 보냅니다. 비용은 `estimate_image_cost`로 봅니다(`get_cost`는 힉스필드가 없앴습니다).
   - 작업 번호 읽기는 `hfJobIds()`가 맡습니다(구조화 응답 → TOON 표 → 본문 순서).
   - 레퍼런스 업로드: `media_upload` → 미리 서명된 주소에 PUT(Content-Type만 보냄) → `media_confirm`.
4. **보안**
   - 로컬 서버는 127.0.0.1에만 열고 Host·Origin·토큰을 모두 검사합니다. `/oauth/callback`은 일회용 state로 지킵니다.
   - `/api/get`·`/api/put`은 https 주소만 받습니다. `/api/open-link`는 정해 둔 두 주소만 엽니다.
   - 중계 클라이언트(`proxyClient`)는 리다이렉트마다 주소를 다시 검사하고(업로드는 리다이렉트를 따르지 않음) 공인 주소로만 연결합니다.
   - 패널에 `.debug` 같은 숨김 파일을 넣지 않습니다(원격 디버깅 통로가 열립니다). 빌드·내장·설치 모두 숨김 파일을 건너뜁니다.
   - 시스템 프로그램(`reg`, `rundll32`, `powershell`)은 전체 경로로 실행합니다.
   - 로그인 정보는 Windows DPAPI로 암호화해 저장합니다.
5. **크레딧 표기를 지우지 마세요.** "Made by joycg (joycg@naver.com)", https://cafe.naver.com/xxxsky, https://youtube.com/joycg 를 앱 하단·패널 하단·exe 속성·안내문에 유지합니다.
6. **아티팩트 다시 올리기:** slug `f2508f94-0697-4448-bbda-ba6fae9ccf90`에 `dist/vectorforge-artifact.html`을 index.html로 올립니다. mcp 권한 목록에 쓰는 도구가 모두 있어야 합니다: balance, generate_image, estimate_image_cost, jobs_wait, sandbox_exec, show_medias, show_generations.

## 아직 실제 환경에서 확인하지 못한 것
- 실제 힉스필드 서버와의 OAuth(동적 등록, localhost 콜백 허용 여부). 가짜 서버(`test/hfmcp_stub.py`)는 MCP 인증 규격대로 만들었고, 그 서버로는 모두 통과합니다. 실패하면 브라우저에 뜬 오류 문구부터 확인하세요.
- Windows에서 실제 실행: Edge 앱 창, DPAPI 저장, 플러그인 설치(레지스트리), SmartScreen 경고.
- 실제 일러스트레이터 안의 패널 동작(테스트는 jsdom + Node로 CEP를 흉내 냄).

## 소스 복원 메모 (2026-12-25)
작업하던 컴퓨터가 초기화되어 소스를 배포본에서 되살렸습니다. 자세한 내용은 `docs/SOURCE-RECOVERY.md`를 보세요. 요약하면 다음과 같습니다.
- **원본과 바이트 단위로 같음:** `src/*`, `plugin/com.vectorforge.panel/*`, `icons/*`, `samples/*`, `exe/higgsfield.go`, `exe/platform_other.go`.
- **동작 기준으로 다시 작성:** `exe/main.go`, `exe/platform_windows.go`(DPAPI 부분은 원문), `build.js`, `tools/stamp.mjs`, 일부 테스트.
