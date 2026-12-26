# Changelog

[한국어](CHANGELOG.md) | **English**

Made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg

## 1.0.0 (2026-12-26) — first public release on GitHub
- Public version numbers start again at 1.0.0. The features are those of internal version 1.7.1.
- The program starts in Korean. The [한국어 | EN] button at the top right switches to English and the choice is remembered (it used to follow the Windows language).
- Documents are now in Korean and English: README, help (`docs/HELP.en.md`), release notes (`docs/RELEASE-v1.0.0.en.md`). Switch language at the top of each document.
- Security: the developer debug file (`.debug`) is no longer shipped with the panel. The download/upload relay re-checks redirected addresses and does not connect to local-network addresses. Windows system programs are run by full path.
- Details: [release notes](docs/RELEASE-v1.0.0.en.md)

## Before the public release

Versions 1.0 to 1.7.1 were internal numbers used before the project went on GitHub. Their history is kept in the [Korean changelog](CHANGELOG.md). In short:

- **1.7.1**: anchors shown on the preview; wheel zoom, drag to pan.
- **1.7**: opening `.ai` files and tidying their anchors (fills and strokes), "Smooth small bumps", builds and tests on Windows.
- **1.6**: Higgsfield account sign-in instead of an API key; Korean/English switch; save menu.
- **1.5 and earlier**: the conversion engine and its anchor rules, Illustrator panel, single-file Windows app, Higgsfield image generation.
