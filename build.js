// VectorForge build — made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg
//
// node build.js   (no dependencies)
//
// From src/ it writes:
//   dist/vectorforge-artifact.html  the page published as the Claude artifact (Claude's server adds
//                                   its own <!doctype>…<body> frame around it)
//   dist/VectorForge.html           the same page as a stand-alone file (opens offline in a browser)
//   exe/web/index.html              the page VectorForge.exe serves: no web fonts (works offline),
//                                   Windows font stacks, and the <!--VF_BOOT--> slot the program
//                                   fills with its token
// and copies the engine and the translator into the Illustrator panel, then the panel into
// exe/plugin (VectorForge.exe embeds it and installs it from the app).
'use strict';
const fs = require('fs');
const path = require('path');
const R = (p) => path.join(__dirname, p);
const read = (p) => fs.readFileSync(R(p), 'utf8');
const write = (p, s) => { fs.mkdirSync(path.dirname(R(p)), { recursive: true }); fs.writeFileSync(R(p), s); };

const tpl = read('src/app.template.html');
const engine = read('src/vectorizer.js');
const icons = read('src/icons.html');
const i18n = read('src/i18n.js');
for (const k of ['/*__ENGINE__*/', '/*__ICONS__*/', '/*__I18N__*/', '<!--VF_BOOT-->']) {
  if (!tpl.includes(k)) throw new Error('src/app.template.html is missing ' + k);
}
// function replacements, so "$" in the code is never read as a replacement pattern
const page = tpl.replace('/*__ENGINE__*/', () => engine).replace('/*__ICONS__*/', () => icons).replace('/*__I18N__*/', () => i18n);

// 1) Claude artifact
write('dist/vectorforge-artifact.html', page);

// 2) stand-alone page, with the 64 px app icon as its favicon
const favicon = 'data:image/png;base64,' + fs.readFileSync(R('icons/vectorforge-icon-64.png')).toString('base64');
const RESET = '<style>body{margin:0}[hidden]{display:none!important}img{max-width:100%}</style>';
const frame = (viewport, body) => '<!doctype html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="' + viewport +
  '"><link rel="icon" type="image/png" href="' + favicon + '">' + RESET + '</head><body>\n' + body + '\n</body></html>\n';
write('dist/VectorForge.html', frame('width=device-width,initial-scale=1,viewport-fit=cover', page));

// 3) the page inside VectorForge.exe
const FONT_LINK = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Source+Code+Pro:wght@400;500&family=Source+Sans+3:wght@400;600;700&display=swap">';
const swaps = [
  ['\n' + FONT_LINK, ''],
  ['  --font: "Source Sans 3", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif;',
   '  --font: "Segoe UI", "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif;'],
  ['  --mono: "Source Code Pro", ui-monospace, Menlo, Consolas, monospace;',
   '  --mono: Consolas, ui-monospace, Menlo, monospace;'],
];
let exePage = page;
for (const [a, b] of swaps) {
  if (!exePage.includes(a)) throw new Error('exe page: expected text not found: ' + a.slice(0, 60));
  exePage = exePage.replace(a, () => b);
}
write('exe/web/index.html', frame('width=device-width,initial-scale=1', exePage));

// 4) the panel shares the engine and the translator with the app
const panel = 'plugin/com.vectorforge.panel';
fs.copyFileSync(R('src/vectorizer.js'), R(panel + '/js/vectorizer.js'));
fs.copyFileSync(R('src/i18n.js'), R(panel + '/js/i18n.js'));
fs.rmSync(R('exe/' + panel), { recursive: true, force: true });
// hidden files stay out: a .debug file would open the installed panel to remote debugging
fs.cpSync(R(panel), R('exe/' + panel), { recursive: true, filter: (src) => !require('path').basename(src).startsWith('.') });

console.log('built dist/vectorforge-artifact.html, dist/VectorForge.html, exe/web/index.html; copied the panel into exe/plugin');
