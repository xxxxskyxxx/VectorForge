# 소스 복원 기록 (2026-12-25)

Made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg

아래에서 말하는 v1.6은 GitHub 공개 이전의 내부 버전 번호입니다.

작업하던 컴퓨터가 초기화되어 원래 소스 폴더가 사라졌습니다. 아래 재료로 v1.6 소스를 다시 만들었습니다.

| 파일 | 복원 방법 | 원본과 같은가 |
| - | - | - |
| `src/app.template.html`, `src/vectorizer.js`, `src/i18n.js`, `src/icons.html` | 배포한 exe 안의 화면에서 추출 → 빌드 결과가 서버에 올라가 있는 아티팩트(sha256 76d13df0…)와 **바이트 단위로 일치** | 같음 |
| `plugin/com.vectorforge.panel/*` | exe에 묶여 있던 파일 목록(embed)에서 13개 파일 추출 | 같음 |
| `exe/web/index.html` | `node build.js` 결과가 배포한 exe 안의 화면과 **바이트 단위로 일치** | 같음 |
| `icons/*`, `plugin/install-*`, 패널 아이콘 | v1.4 배포 압축본(이후 바뀌지 않음) | 같음 |
| `samples/*`, `release/*` | 바탕화면에 전달했던 v1.6 배포본 | 같음 |
| `exe/higgsfield.go`, `exe/platform_other.go` | 작성 당시 전체 내용과 이후 수정 이력을 그대로 다시 적용 | 같음(서식 gofmt) |
| `exe/main.go`, `exe/platform_windows.go` | 배포한 exe에서 읽은 함수 106개 이름·문구·설정값과 변경 이력으로 다시 작성 (DPAPI·openURL·dataDir은 원문) | 동작 동일, 문장은 새로 씀 |
| `build.js`, `tools/stamp.mjs`, `package.json` | 다시 작성 (결과물이 원본과 일치함을 확인) | 결과 동일 |
| `test/*` | 대화에 남은 원문으로 복원(stub, exe_login_ui, i18n_ui, panel_hf, panel_dom), 사라진 것은 같은 목적으로 새로 씀(run.js, ui.py, hfui.py, run_all.sh) | 일부 새로 씀 |

다시 빌드한 exe의 함수 구성은 배포본과 같습니다. 차이는 Go 컴파일러 버전(1.24 → 1.27)에 따른 인라인 처리뿐입니다. `bash test/run_all.sh` 20개 항목을 모두 통과합니다.
