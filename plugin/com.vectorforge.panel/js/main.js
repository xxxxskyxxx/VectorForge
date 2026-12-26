/* VectorForge panel logic: Higgsfield generation → vectorize → place as layers in Illustrator. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cep = window.__adobe_cep__ || null;
  var nodeRequire = window.Higgsfield.nodeRequire;
  var fs = nodeRequire ? nodeRequire('fs') : null, os = nodeRequire ? nodeRequire('os') : null, path = nodeRequire ? nodeRequire('path') : null;
  var S = { refs: [], results: [], src: null, srcName: 'image', doc: null, link: null, busy: false, timer: null };
  var STYLE = ', flat vector illustration, solid flat color shapes, crisp clean edges, limited color palette, no gradients, no texture, no noise, no photo realism';

  /* ---------- host bridge ---------- */
  function jsx(script) {
    return new Promise(function (resolve) {
      if (!cep) return resolve('ERR|nohost|');
      cep.evalScript(script, function (r) { resolve(String(r)); });
    });
  }
  function lit(v) { // JSON → ExtendScript-safe literal (non-ASCII as \u escapes)
    return JSON.stringify(v).replace(/[\u007f-￿]/g, function (c) { return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4); });
  }
  function tmpFile(name) { return path.join(os.tmpdir(), 'vectorforge-' + Date.now() + '-' + name); }
  function say(id, text, cls) { var m = $(id); m.textContent = text; m.className = 'msg' + (cls ? ' ' + cls : ''); }
  var HOST_ERR = {
    nohost: '일러스트레이터 안에서 패널을 열어야 합니다.', nodoc: '열려 있는 문서가 없습니다. 문서를 열고 다시 누르세요.',
    nofile: '임시 파일을 만들지 못했습니다. 디스크 공간과 임시 폴더 권한을 확인하세요.',
    nogroups: '가져온 SVG에서 색상 그룹을 찾지 못했습니다. 배치 위치를 "새 문서로 열기"로 바꿔 다시 시도하세요.'
  };
  function hostError(r) { var p = r.split('|'); return HOST_ERR[p[1]] || ('일러스트레이터 오류: ' + (p.slice(2).join('|') || r)); }

  /* ---------- tabs ---------- */
  function showTab(t) {
    $('pane-gen').hidden = t !== 'gen'; $('pane-vec').hidden = t !== 'vec';
    $('tab-gen').setAttribute('aria-pressed', String(t === 'gen')); $('tab-vec').setAttribute('aria-pressed', String(t === 'vec'));
  }
  $('tab-gen').onclick = function () { showTab('gen'); };
  $('tab-vec').onclick = function () { showTab('vec'); };

  /* ---------- account: the person's own Higgsfield sign-in ---------- */
  var HF = window.Higgsfield, T = HF.text;
  try { S.link = new HF.Link(); } catch (e) { S.link = null; }
  function pill(text, cls) { var p = $('acct-state'); p.textContent = text; p.className = 'pill' + (cls ? ' ' + cls : ''); }
  function openBrowser(url) {
    try { if (window.cep && window.cep.util && window.cep.util.openURLInDefaultBrowser) { window.cep.util.openURLInDefaultBrowser(url); return; } } catch (e) {}
    var cp = nodeRequire && nodeRequire('child_process');
    if (!cp) return;
    if (os.platform() === 'win32') {                           // full path: a planted rundll32 is never run
      var sys = nodeRequire('path').join(process.env.SystemRoot || 'C:\\Windows', 'System32');
      cp.execFile(nodeRequire('path').join(sys, 'rundll32.exe'), ['url.dll,FileProtocolHandler', url], { windowsHide: true, cwd: sys }, function () {});
    } else cp.execFile('/usr/bin/open', [url], function () {});
  }
  function signedIn() {
    $('hf-wait').hidden = true; $('hf-logout').hidden = false; $('hf-login-t').textContent = '크레딧 새로 고침';
    $('acct-note').textContent = '힉스필드 계정으로 로그인돼 있습니다. 생성 크레딧은 이 계정에서 차감됩니다.';
    pill('연결됨', 'ok'); balance();
  }
  function signedOut(why) {
    $('hf-wait').hidden = true; $('hf-logout').hidden = true; $('hf-login-t').textContent = '힉스필드 로그인'; $('acct').open = true;
    pill(why ? '로그인 필요' : '로그인 전', why ? 'bad' : '');
    $('acct-note').textContent = why || '힉스필드 계정으로 로그인합니다. 버튼을 누르면 브라우저에 힉스필드 로그인 창이 열리고, higgsfield.ai에 이미 로그인돼 있으면 허용만 누르면 됩니다. API 키는 필요 없고, 크레딧은 그 계정에서 차감됩니다.';
  }
  function balance() {
    return S.link.call('balance', {}).then(function (r) {
      var t = T(r), c = /credits?\W+([\d.,]+)/i.exec(t);
      pill(c ? c[1] + ' 크레딧' : '연결됨', 'ok');
    }, function (e) { if (e.code === 'login_required') signedOut('로그인이 만료됐습니다. 다시 로그인하세요.'); else pill('연결 실패', 'bad'); });
  }
  function login() {
    if (!S.link) return signedOut('이 환경에서는 힉스필드에 로그인할 수 없습니다 (Node 비활성).');
    pill('로그인 중…'); $('hf-wait').hidden = false; $('hf-authurl').value = '';
    S.link.login(openBrowser, function (url) { $('hf-authurl').value = url; }).then(function () {
      signedIn(); $('acct').open = false;
    }, function (e) {
      if (e && e.code === 'canceled') return signedOut('');
      signedOut('로그인하지 못했습니다: ' + ((e && e.message) || e));
    });
  }
  $('hf-login').onclick = function () { if (S.link && S.link.status() === 'in') balance(); else login(); };
  $('hf-reopen').onclick = login;
  $('hf-cancel').onclick = function () { if (S.link) S.link.cancel(); };
  $('hf-authurl').onfocus = function () { this.select(); };
  $('hf-logout').onclick = function () { S.link.logout().then(function () { signedOut(''); }); };

  /* ---------- model options ---------- */
  var MODELS = {
    gpt_image_2_6: { refs: 10, res: ['1k', '2k', '4k'], quality: true }, nano_banana_2_1: { refs: 10, res: ['1k', '2k', '4k'] },
    nano_banana_pro: { refs: 10, res: ['1k', '2k', '4k'] }, seedream_5_5: { refs: 10, res: ['1k', '2k', '4k'] },
    recraft_v4_1: { refs: 0, res: ['1k', '2k'] }, custom: { refs: 10, res: null }
  };
  function spec() { return MODELS[$('model').value] || MODELS.custom; }
  function syncModel() {
    var m = spec(), sel = $('hres'), keep = sel.value;
    $('endpoint').hidden = $('model').value !== 'custom';
    $('hres-wrap').hidden = !m.res; $('quality-wrap').hidden = !m.quality;
    if (m.res) { sel.innerHTML = ''; m.res.forEach(function (r) { var o = document.createElement('option'); o.value = r; o.textContent = r.toUpperCase(); sel.appendChild(o); }); sel.value = m.res.indexOf(keep) >= 0 ? keep : m.res[0]; }
    renderRefs();
  }
  $('model').onchange = syncModel;
  function refsAllowed() { return spec().refs > 0; }

  /* ---------- references ---------- */
  function renderRefs() {
    var box = $('refs'); box.innerHTML = '';
    S.refs.forEach(function (r, i) {
      var t = document.createElement('div'), im = new Image(), x = document.createElement('button');
      t.className = 't'; im.src = r.url; im.alt = r.name; x.className = 'x'; x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', r.name + ' 빼기');
      x.onclick = function () { S.refs.splice(i, 1); renderRefs(); };
      t.appendChild(im); t.appendChild(x); box.appendChild(t);
    });
    $('ref-count').textContent = refsAllowed() ? S.refs.length + ' / 10' : '이 모델은 레퍼런스를 받지 않습니다';
  }
  function addRef(bytes, type, name) {
    if (S.refs.length >= 10) { say('gen-msg', '레퍼런스는 10장까지 넣을 수 있습니다.', 'err'); return; }
    S.refs.push({ bytes: bytes, type: type, name: name, url: URL.createObjectURL(new Blob([bytes], { type: type })), mediaId: null });
    renderRefs();
  }
  $('ref-file').onchange = function () {
    Array.prototype.forEach.call(this.files, function (f) {
      var fr = new FileReader();
      var type = f.type === 'image/jpg' ? 'image/jpeg' : f.type;
      if (!/^image\/(png|jpeg|webp)$/.test(type)) { say('gen-msg', f.name + ': PNG · JPG · WebP만 넣을 수 있습니다.', 'err'); return; }
      fr.onload = function () { addRef(new Uint8Array(fr.result), type, f.name); };
      fr.readAsArrayBuffer(f);
    });
    this.value = '';
  };
  $('ref-artboard').onclick = function () {
    if (!fs) return say('gen-msg', '이 환경에서는 아트보드 캡처를 쓸 수 없습니다 (Node 비활성).', 'err');
    var p = tmpFile('artboard.png');
    jsx('VF_exportArtboardPNG(' + lit(p) + ', 1536)').then(function (r) {
      if (r.indexOf('OK|') !== 0) return say('gen-msg', hostError(r), 'err');
      try { addRef(new Uint8Array(fs.readFileSync(p)), 'image/png', 'artboard.png'); fs.unlinkSync(p); say('gen-msg', '현재 아트보드를 레퍼런스로 넣었습니다.', 'ok'); }
      catch (e) { say('gen-msg', '캡처한 파일을 읽지 못했습니다: ' + e.message, 'err'); }
    });
  };

  /* ---------- generate (Higgsfield MCP tools) ---------- */
  var UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/ig;
  function params() {
    var m = $('model').value, prompt = $('prompt').value.trim(), sp = spec();
    if (!prompt) throw new Error('프롬프트를 입력하세요.');
    if ($('vecstyle').checked) prompt += STYLE;
    var model = m === 'custom' ? $('endpoint').value.trim() : m;
    if (!/^[A-Za-z0-9_.\-]{2,64}$/.test(model)) throw new Error('힉스필드 모델 ID를 입력하세요. 예: soul_2');
    // credits, never a free-trial allowance: the panel cannot ask which to spend
    var p = { model: model, prompt: prompt, aspect_ratio: $('aspect').value, count: 1, use_unlim: false };
    if (sp.res) p.resolution = $('hres').value;
    if (sp.quality) p.quality = $('quality').value;
    var extra = $('extra').value.trim();
    if (extra) {
      var e; try { e = JSON.parse(extra); } catch (err) { throw new Error('추가 파라미터가 올바른 JSON이 아닙니다: ' + err.message); }
      for (var k in e) if (k !== 'medias' && k !== 'model' && k !== 'prompt') p[k] = e[k];
    }
    return p;
  }
  function hfMessage(e) {
    var c = e && e.code, m = String((e && e.message) || e);
    if (c === 'login_required') { signedOut('로그인이 만료됐습니다. 다시 로그인하세요.'); return '힉스필드 로그인이 필요합니다. 위의 [힉스필드 로그인]을 누르세요.'; }
    if (c === 'tool_error') {
      if (/recovery|not enough|insufficient/i.test(m) && /credit|plan|top.?up/i.test(m)) return '힉스필드 크레딧이 부족합니다. higgsfield.ai에서 크레딧을 충전한 뒤 다시 누르세요.';
      return '힉스필드가 요청을 거절했습니다: ' + m.replace(/\nRecovery:[\s\S]*$/, '').slice(0, 300);
    }
    if (c === 'unavailable') return '힉스필드에 연결하지 못했습니다. 인터넷 연결을 확인하세요. (' + m.slice(0, 160) + ')';
    return m.slice(0, 300);
  }
  function setBusy(b) { S.busy = b; $('generate').disabled = b; $('estimate').disabled = b; $('hf-login').disabled = b; }
  function needLogin() { if (!S.link || S.link.status() !== 'in') { $('acct').open = true; throw new Error('먼저 힉스필드에 로그인하세요.'); } }

  function parseUpload(r) {
    var txt = T(r), id = (/^\s*-\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/im.exec(txt) || [])[1] || (txt.match(UUID) || [])[0];
    var url = (/'(https?:\/\/[^'\s]+)'/.exec(txt) || [])[1], headers = {}, m, re = /-H\s+"([^":]+):\s*([^"]*)"/g;
    (function walk(o) { if (!o || typeof o !== 'object') return; if (typeof o.upload_url === 'string' && (o.media_id || o.id)) { id = o.media_id || o.id; url = o.upload_url; if (o.upload_headers) headers = o.upload_headers; return; } for (var k in o) walk(o[k]); })(r && r.structuredContent);
    while ((m = re.exec(txt))) headers[m[1]] = m[2];
    if (!id || !url) throw new HF.HFError('upload', '힉스필드 업로드 주소를 받지 못했습니다.');
    if (!Object.keys(headers).some(function (k) { return k.toLowerCase() === 'content-type'; })) headers['Content-Type'] = 'image/png';
    return { id: id, url: url, headers: headers };
  }
  function uploadRefs() {
    var i = 0, ids = [];
    function next() {
      if (i >= S.refs.length) return ids;
      var r = S.refs[i], n = i + 1;
      if (r.mediaId) { ids.push(r.mediaId); i++; return next(); }
      say('gen-msg', '레퍼런스 올리는 중 ' + n + '/' + S.refs.length + '…');
      var ext = r.type === 'image/png' ? 'png' : r.type === 'image/webp' ? 'webp' : 'jpg';
      return S.link.call('media_upload', { filename: 'reference-' + n + '.' + ext, content_type: r.type }).then(function (res) {
        var u = parseUpload(res); u.headers['Content-Type'] = r.type;
        return S.link.put(u.url, u.headers, nodeRequire('buffer').Buffer.from(r.bytes)).then(function () {
          return S.link.call('media_confirm', { type: 'image', media_id: u.id });
        }).then(function () { r.mediaId = u.id; ids.push(u.id); i++; return next(); });
      });
    }
    return Promise.resolve().then(next);
  }
  function waitJob(id) {
    var t0 = Date.now(), fails = 0;
    function step() {
      return S.link.call('jobs_wait', { jobs: [{ index: 0, job_id: id }], timeout_seconds: 15 }).then(function (r) {
        var txt = T(r), line = txt.split('\n').filter(function (l) { return l.toLowerCase().indexOf(id.toLowerCase()) >= 0; })[0] || '';
        var st = (/\b(completed|failed|nsfw|ip_detected|canceled|cancelled|error)\b/i.exec(line) || [])[1], url = (/"(https?:[^"\s]+)"/.exec(line) || /(https?:\/\/\S+)/.exec(line) || [])[1];
        if (st && /completed/i.test(st) && url) return url;
        if (st) throw new Error('생성에 실패했습니다 (' + st + '). 프롬프트나 레퍼런스를 바꿔 다시 시도하세요.');
        if (Date.now() - t0 > 15 * 60 * 1000) throw new Error('15분 안에 끝나지 않았습니다. 힉스필드 생성 기록에서 결과를 확인하세요.');
        say('gen-msg', '생성 중 · ' + Math.round((Date.now() - t0) / 1000) + '초');
        return HF.sleep(1500).then(step);
      }, function (e) { if (e && e.code === 'unavailable' && ++fails <= 3) return HF.sleep(3000).then(step); throw e; });
    }
    return step();
  }
  /* the job id(s) of a generate_image answer: structured fields, a TOON table, or the text */
  function hfJobIds(r, exclude) {
    var ids = [], U1 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    (function walk(o, p) {
      if (o == null) return;
      if (typeof o === 'string') { if (/job/i.test(p) && U1.test(o)) ids.push(o); return; }
      if (typeof o === 'object') for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) walk(o[k], p + '.' + k);
    })(r && r.structuredContent, '');
    var lines = T(r).split('\n'), m;
    for (var i = 0; i < lines.length; i++) {
      var h = /^\s*\w*jobs?\w*\[\d+\]\{([^}]*)\}:\s*$/i.exec(lines[i]);
      if (!h) continue;
      var cols = h[1].split(','), c = cols.indexOf('job_id'); if (c < 0) c = cols.indexOf('id');
      for (var j = i + 1; c >= 0 && j < lines.length && /^\s+\S/.test(lines[j]); j++) { var v = (lines[j].trim().split(',')[c] || '').replace(/"/g, ''); if (U1.test(v)) ids.push(v); }
    }
    var txt = lines.join('\n'), re = /job[_\s-]?ids?\W{0,6}([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/ig;
    while ((m = re.exec(txt))) ids.push(m[1]);
    if (!ids.length) ids = txt.match(UUID) || [];
    return ids.filter(function (x, k) { return exclude.indexOf(x) < 0 && ids.indexOf(x) === k; });
  }
  $('generate').onclick = function () {
    var p;
    try { needLogin(); p = params(); if (S.refs.length && !refsAllowed()) throw new Error('이 모델은 레퍼런스 이미지를 받지 않습니다. 다른 모델을 고르거나 레퍼런스를 빼세요.'); }
    catch (e) { return say('gen-msg', e.message, 'err'); }
    setBusy(true); var mine = [];
    uploadRefs().then(function (ids) {
      mine = ids;
      if (ids.length) p.medias = ids.map(function (id) { return { role: 'image_references', value: id }; });
      say('gen-msg', '생성 요청을 보냈습니다…');
      return S.link.call('generate_image', { params: p, context: 'Generate an illustration in Illustrator that will be converted into layered vector paths.' });
    }).then(function (r) {
      var ids = hfJobIds(r, mine);
      if (!ids.length) throw new Error('힉스필드 응답에서 작업 번호를 찾지 못했습니다: ' + T(r).slice(0, 160));
      return waitJob(ids[0]);
    }).then(function (url) {
      say('gen-msg', '이미지 내려받는 중…');
      return S.link.download(url);
    }).then(function (f) {
      var type = /png|jpe?g|webp|gif/.test(f.type) ? f.type : 'image/png';
      S.results.unshift({ url: URL.createObjectURL(new Blob([f.bytes], { type: type })), name: 'higgsfield-' + (S.results.length + 1) });
      renderResults(); balance();
      say('gen-msg', '생성 완료. 결과를 눌러 벡터로 바꾸세요.', 'ok');
    }).catch(function (e) { say('gen-msg', e instanceof Error && !e.code ? e.message : hfMessage(e), 'err'); })
      .then(function () { setBusy(false); });
  };
  $('estimate').onclick = function () {
    var p; try { needLogin(); p = params(); } catch (e) { return say('gen-msg', e.message, 'err'); }
    say('gen-msg', '예상 크레딧 확인 중…');
    S.link.call('estimate_image_cost', { params: p, context: 'Preflight the credit cost before generating an illustration.' }).then(function (r) {
      var t = T(r), m = /([\d.]+)\s*credits?/i.exec(t);
      say('gen-msg', m ? '예상 ' + m[1] + ' 크레딧 (생성은 하지 않았습니다' + (S.refs.length ? ', 레퍼런스 제외 기준)' : ')') : t.slice(0, 200), 'ok');
    }, function (e) { say('gen-msg', hfMessage(e), 'err'); });
  };
  function renderResults() {
    var box = $('results'); box.innerHTML = '';
    S.results.forEach(function (r) {
      var b = document.createElement('button'), im = new Image();
      b.type = 'button'; b.className = 't'; im.src = r.url; im.alt = r.name; b.appendChild(im);
      b.onclick = function () {
        Array.prototype.forEach.call(box.children, function (x) { x.classList.remove('sel'); }); b.classList.add('sel');
        loadSource(r.url, r.name); showTab('vec');
      };
      box.appendChild(b);
    });
  }

  /* ---------- vectorize ---------- */
  function loadSource(url, name) {
    var img = new Image();
    img.onload = function () { S.src = img; S.srcName = String(name).replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '_').slice(0, 50) || 'image'; $('src-label').textContent = name + ' · ' + img.naturalWidth + '×' + img.naturalHeight; trace(); };
    img.onerror = function () { say('vec-msg', '이미지를 열 수 없습니다.', 'err'); };
    img.src = url;
  }
  $('img-file').onchange = function () { if (this.files[0]) loadSource(URL.createObjectURL(this.files[0]), this.files[0].name); this.value = ''; };
  function outputs() {
    $('o-colors').textContent = $('colors').value + '색'; $('o-tol').textContent = (+$('tol').value).toFixed(1) + 'px';
    $('o-corner').textContent = $('corner').value + '°'; $('o-speck').textContent = $('speck').value + 'px²'; $('o-blur').textContent = $('blur').value;
  }
  function trace() {
    if (!S.src) return;
    var res = +$('res').value, w = S.src.naturalWidth, h = S.src.naturalHeight, k = Math.min(1, res / Math.max(w, h));
    var pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k)), cv = document.createElement('canvas');
    cv.width = pw; cv.height = ph; var g = cv.getContext('2d'); g.drawImage(S.src, 0, 0, pw, ph);
    say('vec-msg', '패스 추적 중…');
    setTimeout(function () {
      try {
        var t0 = Date.now();
        S.doc = window.VF.vectorize(g.getImageData(0, 0, pw, ph), { colors: +$('colors').value, tolerance: +$('tol').value, cornerAngle: +$('corner').value,
          despeckle: +$('speck').value, blur: +$('blur').value, mode: $('mode').value, scale: w / pw, shapes: $('shapes').checked });
        var st = window.VF.stats(S.doc);
        $('st-layers').textContent = st.layers; $('st-paths').textContent = st.paths.toLocaleString(); $('st-anchors').textContent = st.anchors.toLocaleString();
        preview(); say('vec-msg', '추적 완료 · ' + (Date.now() - t0) + 'ms');
      } catch (e) { say('vec-msg', '변환 중 오류가 났습니다: ' + e.message, 'err'); }
    }, 30);
  }
  function preview() {
    if (!S.doc) return;
    var d = S.doc, out = $('outline').checked, sw = (Math.max(d.width, d.height) / 700).toFixed(2);
    var s = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + d.width + ' ' + d.height + '">'];
    d.layers.forEach(function (l) {
      s.push(out ? '<path fill="none" stroke="currentColor" stroke-width="' + sw + '" d="' + window.VF.pathData(l) + '"/>' : '<path fill="' + l.hex + '" d="' + window.VF.pathData(l) + '"/>');
    });
    s.push('</svg>'); $('stage').innerHTML = s.join('');
  }
  function schedule() { outputs(); clearTimeout(S.timer); S.timer = setTimeout(trace, 300); }
  ['colors', 'tol', 'corner', 'speck', 'blur'].forEach(function (id) { $(id).oninput = schedule; });
  $('res').onchange = schedule; $('mode').onchange = schedule; $('shapes').onchange = schedule; $('outline').onchange = preview;

  /* ---------- place & save ---------- */
  $('place').onclick = function () {
    if (!S.doc) return say('vec-msg', '먼저 이미지를 불러와 벡터로 바꾸세요.', 'err');
    if (!fs) return say('vec-msg', '이 환경에서는 파일을 쓸 수 없어 배치할 수 없습니다 (Node 비활성).', 'err');
    var p = tmpFile(S.srcName + '.svg');
    try { fs.writeFileSync(p, window.VF.toSVG(S.doc), 'utf8'); } catch (e) { return say('vec-msg', '임시 파일을 쓰지 못했습니다: ' + e.message, 'err'); }
    say('vec-msg', '일러스트레이터에 배치하는 중…'); $('place').disabled = true;
    var meta = { name: 'VectorForge - ' + S.srcName, newDoc: $('target').value === 'new', w: Math.round(S.doc.width), h: Math.round(S.doc.height) };
    jsx('VF_place(' + lit(p) + ', ' + lit(meta) + ')').then(function (r) {
      $('place').disabled = false;
      try { fs.unlinkSync(p); } catch (e) {}
      if (r.indexOf('OK|') === 0) say('vec-msg', '레이어 ' + r.split('|')[1] + '개로 배치했습니다. 레이어 패널에서 "' + meta.name + '" 아래를 확인하세요.', 'ok');
      else say('vec-msg', hostError(r), 'err');
    });
  };
  Array.prototype.forEach.call(document.querySelectorAll('[data-save]'), function (b) {
    b.onclick = function () {
      jsx('VF_save(' + lit(b.getAttribute('data-save')) + ')').then(function (r) {
        if (r === 'OK|cancel') say('vec-msg', '저장을 취소했습니다.');
        else if (r.indexOf('OK|') === 0) say('vec-msg', '저장됨: ' + r.slice(3), 'ok');
        else say('vec-msg', hostError(r), 'err');
      });
    };
  });

  /* ---------- theme: follow Illustrator's interface brightness ---------- */
  function applyTheme() {
    var dark = true;
    try {
      var env = JSON.parse(cep.getHostEnvironment()), c = env.appSkinInfo.panelBackgroundColor.color;
      dark = (0.299 * c.red + 0.587 * c.green + 0.114 * c.blue) < 128;
    } catch (e) { dark = !(window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches); }
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }
  applyTheme();
  try { if (cep) cep.addEventListener('com.adobe.csxs.events.ThemeColorChanged', applyTheme); } catch (e) {}

  /* ---------- credit links: the default browser, not the panel ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('.credit a[data-link]'), function (a) {
    a.onclick = function (e) { e.preventDefault(); openBrowser(a.href); };
  });

  /* ---------- boot ---------- */
  syncModel(); outputs();
  if (window.VFI18N) window.VFI18N.start();
  if (S.link) S.link.init().then(function (st) { if (st === 'in') signedIn(); else signedOut(''); }, function () { signedOut(''); });
  else signedOut('');
  jsx('VF_info()').then(function (r) {
    if (r.indexOf('OK|') === 0) $('hostinfo').textContent = 'Illustrator ' + r.split('|')[1].split('.')[0];
    else $('hostinfo').textContent = cep ? '' : '미리보기 모드';
  });
})();
