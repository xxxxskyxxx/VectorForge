// The Illustrator panel page (index.html + i18n.js + vectorizer.js + higgsfield.js + main.js) in
// jsdom with Node available, as CEP runs it, against the stand-in Higgsfield OAuth+MCP server.
//   node test/panel_dom.js        (Korean)     node test/panel_dom.js en   (English; fails on any Korean left)
// Start the stand-in first: python3 test/hfmcp_stub.py 47398 samples/03-shapes/shapes-source.png
const { JSDOM } = require('jsdom');
const fs = require('fs'), http = require('http'), path = require('path');
const DIR = path.join(__dirname, '../plugin/com.vectorforge.panel');
const STUB = 'http://127.0.0.1:47398';
const get = (u) => new Promise((res, rej) => http.get(u, (r) => { let b = ''; r.on('data', (c) => (b += c)); r.on('end', () => res({ status: r.statusCode, location: r.headers.location, body: b })); }).on('error', rej));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try { fs.unlinkSync(path.join(require('os').tmpdir(), 'panel-dom.dat')); } catch (e) {}

const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'file://' + DIR + '/index.html' });
const w = dom.window;
let opened = [];
w.require = require;                                  // CEP --enable-nodejs --mixed-context
w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
w.cep = { util: { openURLInDefaultBrowser: (u) => { opened.push(u); get(u).then((a) => a.location && get(a.location)); } } };  // the default browser
w.eval(fs.readFileSync(path.join(DIR, 'js/i18n.js'), 'utf8'));
w.eval(fs.readFileSync(path.join(DIR, 'js/vectorizer.js'), 'utf8'));
// point the panel's client at the stand-in server (same code, test addresses)
w.eval(fs.readFileSync(path.join(DIR, 'js/higgsfield.js'), 'utf8'));
const Real = w.Higgsfield.Link;
w.Higgsfield.Link = function (o) { return new Real(Object.assign({ mcp: STUB + '/mcp', port: 47412, file: path.join(require('os').tmpdir(), 'panel-dom.dat') }, o || {})); };
w.Higgsfield.Link.prototype = Real.prototype;
w.eval(fs.readFileSync(path.join(DIR, 'js/main.js'), 'utf8'));
const $ = (id) => w.document.getElementById(id);
const txt = (id) => $(id).textContent.trim();
async function until(f, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(100); } return false; }

(async () => {
  const out = {}, left = {};
  await sleep(300);
  const EN = process.argv[2] === 'en';
  const H = /[\u3131-\u318E\uAC00-\uD7A3]/;
  const scan = (k) => { if (!EN) return; const found = new Set(); const tw = w.document.createTreeWalker(w.document.body, 4);
    let n; while ((n = tw.nextNode())) { const el = n.parentElement; if (H.test(n.nodeValue) && !el.closest('[data-noi18n],textarea,script,style')) found.add(n.nodeValue.trim().slice(0, 80)); }
    w.document.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach((el) => { if (el.closest('[data-noi18n]')) return; ['placeholder', 'aria-label', 'title', 'alt'].forEach((a) => { const v = el.getAttribute(a); if (v && H.test(v)) found.add(a + ': ' + v); }); });
    if (found.size) left[k] = [...found]; };
  w.document.querySelector('[data-lang=' + (EN ? 'en' : 'ko') + ']').click(); await sleep(100);
  scan('start');
  out.start = { pill: txt('acct-state'), button: txt('hf-login'), keyFields: !!$('hf-id') };
  $('hf-login').click();
  await until(() => /크레딧|credits/.test(txt('acct-state')));
  scan('signed_in');
  out.signedIn = { opened: opened.length, pill: txt('acct-state'), button: txt('hf-login'), logout: !$('hf-logout').hidden, wait: !$('hf-wait').hidden };
  $('model').value = 'nano_banana_2_1'; $('model').onchange();
  out.nb = { res: [...$('hres').options].map((o) => o.value), quality: !$('quality-wrap').hidden };
  $('model').value = 'recraft_v4_1'; $('model').onchange(); await sleep(50); out.recraft = txt('ref-count');
  $('model').value = 'gpt_image_2_6'; $('model').onchange();
  // a reference image the way the file picker hands it over
  const bytes = new Uint8Array(fs.readFileSync(path.join(__dirname, '../samples/03-shapes/shapes-source.png')));
  $('prompt').value = '등대와 갈매기';
  const file = new w.File([bytes], 'ref.png', { type: 'image/png' });
  Object.defineProperty($('ref-file'), 'files', { value: [file], configurable: true });
  $('ref-file').onchange.call($('ref-file'));
  await until(() => txt('ref-count').startsWith('1'));
  out.refs = txt('ref-count');
  $('estimate').click(); await until(() => /(예상|About) [\d.]+/.test(txt('gen-msg'))); out.cost = txt('gen-msg');
  $('generate').click(); await until(() => /완료|못|거절|실패|Done|fail|refused/.test(txt('gen-msg')), 30000);
  out.generate = txt('gen-msg'); scan('generated'); out.results = $('results').querySelectorAll('button').length;
  const st = JSON.parse((await get(STUB + '/_state')).body); out.uploads = Object.values(st.uploads).map((u) => [u.filename, u.bytes, u.confirmed]);
  await get(STUB + '/_revoke'); $('generate').click(); await until(() => /로그인|sign-in/i.test(txt('gen-msg')), 10000);
  scan('revoked');
  out.revoked = { msg: txt('gen-msg'), pill: txt('acct-state'), button: txt('hf-login') };
  $('hf-login').click(); await until(() => /크레딧|credits/.test(txt('acct-state')));
  $('hf-logout').click(); await sleep(300); out.logout = { pill: txt('acct-state'), button: txt('hf-login') };
  scan('logged_out'); out.korean_left = left;
  console.log(JSON.stringify(out, null, 1));
  process.exit(EN && Object.keys(left).length ? 1 : 0);
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
