// Panel's Higgsfield client (plugin js/higgsfield.js) against the stand-in OAuth+MCP server.
// Start the stand-in first: python3 test/hfmcp_stub.py 47398 samples/03-shapes/shapes-source.png
const path = require('path');
const HF = require(path.join(__dirname, '../plugin/com.vectorforge.panel/js/higgsfield.js'));
const http = require('http'), fs = require('fs');
const STUB = 'http://127.0.0.1:47398';
const FILE = path.join(require('os').tmpdir(), 'panel-hf.dat');
const IMG = path.join(__dirname, '../samples/03-shapes/shapes-source.png');
const get = (u) => new Promise((res, rej) => http.get(u, (r) => { let b = ''; r.on('data', (c) => (b += c)); r.on('end', () => res({ status: r.statusCode, location: r.headers.location, body: b })); }).on('error', rej));
// stands in for the person's browser: open the sign-in page, follow it back to the panel
const browser = async (url) => { const a = await get(url); if (a.location) { const b = await get(a.location); return (b.body.match(/<h1>(.*?)<\/h1>/) || [])[1]; } return 'no redirect ' + a.status; };
const T = (r) => HF.text(r);
(async () => {
  const out = {};
  try { fs.unlinkSync(FILE); } catch (e) {}
  let L = new HF.Link({ mcp: STUB + '/mcp', port: 47411, file: FILE });
  out.start = await L.init();
  try { await L.call('balance', {}); } catch (e) { out.before_login = e.code; }
  let page; const shown = [];
  out.login = await L.login((u) => { browser(u).then((h) => (page = h)); }, (u) => shown.push(u.slice(0, 50)));
  await HF.sleep(100);
  out.browser_page = page; out.url_shown = shown[0]; out.status = L.status();
  out.balance = T(await L.call('balance', {})).split('\n')[0];
  const up = T(await L.call('media_upload', { filename: 'reference-1.png', content_type: 'image/png' }));
  const id = /^-\s*([0-9a-f-]{36})/m.exec(up)[1], url = /'(https?:\/\/[^']+)'/.exec(up)[1];
  await L.put(url, { 'Content-Type': 'image/png' }, fs.readFileSync(IMG));
  out.confirm = T(await L.call('media_confirm', { type: 'image', media_id: id })).split('\n')[0];
  const gen = T(await L.call('generate_image', { params: { model: 'gpt_image_2_6', prompt: 'x', aspect_ratio: '1:1', count: 1, use_unlim: false, medias: [{ role: 'image_references', value: id }] } }));
  const job = gen.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)[0];
  let res = '';
  for (let i = 0; i < 5 && !/completed/.test(res); i++) res = T(await L.call('jobs_wait', { jobs: [{ index: 0, job_id: job }], timeout_seconds: 15 }));
  const img = await L.download(/"(https?:[^"]+)"/.exec(res)[1]);
  out.download = [img.type, img.bytes.length];
  try { await L.call('generate_image', { params: { model: 'broke', prompt: 'x' } }); } catch (e) { out.no_credits = [e.code, e.message.split('\n')[0]]; }
  await get(STUB + '/_expire_tokens'); out.after_expiry = T(await L.call('balance', {})).split('\n')[0];
  await get(STUB + '/_forget_sessions'); out.after_session_loss = T(await L.call('balance', {})).split('\n')[0];
  out.file_head = fs.readFileSync(FILE, 'utf8').slice(0, 5) + ' mode ' + (fs.statSync(FILE).mode & 0o777).toString(8);
  L = new HF.Link({ mcp: STUB + '/mcp', port: 47411, file: FILE }); out.restart = await L.init();
  out.restart_balance = T(await L.call('balance', {})).split('\n')[0];
  await get(STUB + '/_revoke');
  try { await L.call('balance', {}); } catch (e) { out.revoked = [e.code, L.status()]; }
  await get(STUB + '/_deny?on=1');
  try { await L.login((u) => browser(u)); } catch (e) { out.denied = [e.code, e.message, L.status()]; }
  await get(STUB + '/_deny?on=0');
  const p2 = L.login(() => {}); await HF.sleep(200); L.cancel();
  try { await p2; } catch (e) { out.cancel = e.message; }
  await L.login((u) => browser(u)); out.again = L.status();
  await L.logout(); out.logout = L.status();
  try { await L.call('balance', {}); } catch (e) { out.after_logout = e.code; }
  // port already taken → another port, registered again
  const blocker = http.createServer().listen(47411, '127.0.0.1');
  await new Promise((r) => setTimeout(r, 100));
  await L.login((u) => browser(u)); out.busy_port = [L.status(), L.st.client.redirect];
  blocker.close();
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
