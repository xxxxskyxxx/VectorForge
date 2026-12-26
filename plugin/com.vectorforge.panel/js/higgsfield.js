/* VectorForge — made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg
 * Higgsfield for the VectorForge panel: sign in with the person's own Higgsfield account and run
 * Higgsfield's MCP tools (https://mcp.higgsfield.ai/mcp), the route Higgsfield supports for
 * other programs. Standard OAuth 2.1 as the MCP specification lays out: discover the sign-in
 * server, register this panel (dynamic client registration, public client), open Higgsfield's
 * own sign-in page in the default browser with PKCE, receive the code on
 * http://localhost:<port>/oauth/callback, trade it for tokens, refresh them when they expire.
 * Needs Node (CEP panels run with --enable-nodejs). The sign-in is stored for this user only:
 * on Windows encrypted with DPAPI, elsewhere in a file only this user can read. */
(function (root) {
  'use strict';
  var nodeRequire = (typeof require === 'function' && require) || (root.cep_node && root.cep_node.require) || null;
  var MCP_URL = 'https://mcp.higgsfield.ai/mcp';
  var VERSION = '1.0.0';
  var PORT = 47311;

  function HFError(code, message, status) { this.code = code; this.message = message; this.status = status; }
  HFError.prototype.toString = function () { return this.message; };
  function need() { if (!nodeRequire) throw new HFError('nonode', '이 환경에서는 힉스필드에 연결할 수 없습니다 (Node 비활성).'); return nodeRequire; }

  /* ---------- HTTP (Node) ---------- */
  /* → Promise<{status, headers, bytes, text(), json()}> ; http: only for the test stand-in on 127.0.0.1 */
  function request(method, url, headers, body, opts) {
    var req_ = need(), U = new (req_('url').URL)(url), Buffer = req_('buffer').Buffer;
    var lib = U.protocol === 'https:' ? req_('https') : U.protocol === 'http:' && U.hostname === '127.0.0.1' ? req_('http') : null;
    if (!lib) return Promise.reject(new HFError('unavailable', 'blocked address: ' + U.protocol + '//' + U.host));
    var data = body == null ? null : typeof body === 'string' ? Buffer.from(body, 'utf8') : Buffer.isBuffer(body) ? body : Buffer.from(body);
    return new Promise(function (resolve, reject) {
      var h = {}; for (var k in (headers || {})) h[k] = headers[k];
      h['User-Agent'] = 'VectorForge-Panel/' + VERSION;
      if (data) h['Content-Length'] = data.length;
      var r = lib.request({ method: method, hostname: U.hostname, port: U.port || (U.protocol === 'https:' ? 443 : 80), path: U.pathname + U.search, headers: h }, function (res) {
        var chunks = [];
        res.on('data', function (c) { chunks.push(c); });
        res.on('end', function () {
          var buf = Buffer.concat(chunks);
          resolve({ status: res.statusCode, headers: res.headers, bytes: buf, text: function () { return buf.toString('utf8'); }, json: function () { try { return JSON.parse(buf.toString('utf8')); } catch (e) { return null; } } });
        });
        res.on('error', reject);
      });
      r.setTimeout((opts && opts.timeout) || 90000, function () { r.destroy(new Error('timeout')); });
      r.on('error', function (e) { reject(new HFError('unavailable', '힉스필드에 연결하지 못했습니다: ' + e.message)); });
      if (data) r.write(data);
      r.end();
    });
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function b64url(buf) { return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function rand(n) { return b64url(need()('crypto').randomBytes(n)); }
  function origin(u) { var x = new (need()('url').URL)(u); return x.protocol + '//' + x.host; }
  function authParam(h, name) {
    var m = new RegExp(name + '="([^"]*)"', 'i').exec(h || '') || new RegExp(name + '=([^,\\s]+)', 'i').exec(h || '');
    return m ? m[1] : '';
  }

  /* ---------- storage ---------- */
  function Store(file, test) { this.file = file; this.test = test; }
  Store.prototype.ps = function (script, input) {
    var cp = need()('child_process');
    return new Promise(function (resolve, reject) {
      // the full path, and the system folder as working folder: a file of the same name planted elsewhere is never run
      var sys = need()('path').join(process.env.SystemRoot || 'C:\\Windows', 'System32');
      var p = cp.execFile(need()('path').join(sys, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 20000, maxBuffer: 4 << 20, cwd: sys }, function (err, out) {
        if (err) reject(err); else resolve(String(out));
      });
      p.stdin.end(input);
    });
  };
  var PS_ENC = "Add-Type -AssemblyName System.Security; $i=[Console]::In.ReadToEnd(); $e=[Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($i),[Text.Encoding]::UTF8.GetBytes('VectorForge/panel/1'),'CurrentUser'); [Console]::Out.Write([Convert]::ToBase64String($e))";
  var PS_DEC = "Add-Type -AssemblyName System.Security; $i=[Console]::In.ReadToEnd().Trim(); $b=[Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($i),[Text.Encoding]::UTF8.GetBytes('VectorForge/panel/1'),'CurrentUser'); [Console]::Out.Write([Convert]::ToBase64String($b))";
  Store.prototype.win = function () { return !this.test && need()('os').platform() === 'win32'; };
  Store.prototype.load = function () {
    var fs = need()('fs'), self = this, raw;
    try { raw = fs.readFileSync(this.file, 'utf8'); } catch (e) { return Promise.resolve(null); }
    if (raw.indexOf('VFD1:') === 0) {
      return this.ps(PS_DEC, raw.slice(5)).then(function (b64) { return JSON.parse(need()('buffer').Buffer.from(b64.trim(), 'base64').toString('utf8')); }, function () { return null; });
    }
    if (raw.indexOf('VFP1:') === 0 && !self.win()) { try { return Promise.resolve(JSON.parse(raw.slice(5))); } catch (e) {} }
    return Promise.resolve(null);
  };
  Store.prototype.save = function (obj) {
    var r = need(), fs = r('fs'), path = r('path'), file = this.file, json = JSON.stringify(obj);
    function write(txt) {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file + '.tmp', txt, { mode: 384 }); fs.renameSync(file + '.tmp', file);
      } catch (e) {}
    }
    if (this.win()) return this.ps(PS_ENC, json).then(function (b64) { write('VFD1:' + b64.trim()); }, function () { /* keep it for this session only */ });
    write('VFP1:' + json);
    return Promise.resolve();
  };

  /* ---------- the link ---------- */
  function Link(opts) {
    opts = opts || {};
    var r = need();
    this.mcp = opts.mcp || MCP_URL;
    this.test = !!opts.mcp;
    this.port = opts.port || PORT;
    var base = r('os').platform() === 'win32' ? (r('process').env.APPDATA || r('os').homedir()) : r('path').join(r('os').homedir(), 'Library', 'Application Support');
    this.store = new Store(opts.file || r('path').join(base, 'VectorForge', 'panel-higgsfield.dat'), this.test);
    this.st = { mcp: this.mcp };
    this.pending = null; this.lastError = '';
    this.session = ''; this.proto = ''; this.ready = false; this.rpcId = 0;
    this.server = null;
  }
  Link.prototype.ok = function (u) {
    try { var x = new (need()('url').URL)(u); return x.protocol === 'https:' || (this.test && x.protocol === 'http:' && x.hostname === '127.0.0.1'); } catch (e) { return false; }
  };
  Link.prototype.init = function () {
    var self = this;
    return this.store.load().then(function (st) { if (st && st.mcp === self.mcp) self.st = st; return self.status(); });
  };
  Link.prototype.save = function () { return this.store.save(this.st); };
  Link.prototype.status = function () { return this.st.token ? 'in' : this.pending ? 'pending' : 'out'; };

  Link.prototype.getJSON = function (u) {
    return request('GET', u, { Accept: 'application/json' }).then(function (r) { if (r.status !== 200) throw new Error('HTTP ' + r.status); var j = r.json(); if (!j) throw new Error('bad json'); return j; });
  };
  Link.prototype.discover = function () {
    var self = this, o = origin(this.mcp), path = this.mcp.slice(o.length).replace(/\/$/, '');
    var probe = JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'VectorForge Panel', version: VERSION } } });
    return request('POST', this.mcp, { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, probe).then(function (r) {
      var wa = r.headers['www-authenticate'] || '', hint = authParam(wa, 'resource_metadata'), scope = authParam(wa, 'scope');
      var urls = [];
      if (hint && self.ok(hint)) urls.push(hint);
      if (path) urls.push(o + '/.well-known/oauth-protected-resource' + path);
      urls.push(o + '/.well-known/oauth-protected-resource');
      function tryPrm(i) { if (i >= urls.length) return Promise.resolve({}); return self.getJSON(urls[i]).then(function (j) { return j.authorization_servers && j.authorization_servers.length ? j : tryPrm(i + 1); }, function () { return tryPrm(i + 1); }); }
      return tryPrm(0).then(function (prm) {
        var issuer = prm.authorization_servers && self.ok(prm.authorization_servers[0]) ? prm.authorization_servers[0].replace(/\/$/, '') : o;
        self.st.resource = prm.resource || self.mcp;
        self.st.scope = scope || (prm.scopes_supported || []).join(' ');
        var io = origin(issuer), ip = issuer.slice(io.length);
        var asUrls = ip ? [io + '/.well-known/oauth-authorization-server' + ip, io + '/.well-known/openid-configuration' + ip, issuer + '/.well-known/openid-configuration']
          : [io + '/.well-known/oauth-authorization-server', io + '/.well-known/openid-configuration'];
        function tryAs(i) { if (i >= asUrls.length) return Promise.resolve(null); return self.getJSON(asUrls[i]).then(function (j) { return j.authorization_endpoint && j.token_endpoint ? j : tryAs(i + 1); }, function () { return tryAs(i + 1); }); }
        return tryAs(0).then(function (as) {
          as = as || { authorization_endpoint: io + '/authorize', token_endpoint: io + '/token', registration_endpoint: io + '/register' };
          if (!self.ok(as.authorization_endpoint) || !self.ok(as.token_endpoint) || (as.registration_endpoint && !self.ok(as.registration_endpoint))) throw new HFError('login', '힉스필드 로그인 서버 주소가 올바르지 않습니다.');
          if (self.st.scope && (' ' + self.st.scope + ' ').indexOf(' offline_access ') < 0 && (as.scopes_supported || []).indexOf('offline_access') >= 0) self.st.scope += ' offline_access';
          self.st.as = { authorize: as.authorization_endpoint, token: as.token_endpoint, register: as.registration_endpoint || '' };
        });
      });
    });
  };
  Link.prototype.register = function (redirect) {
    var self = this;
    if (!this.st.as.register) return Promise.reject(new HFError('login', '힉스필드 로그인 서버가 프로그램 등록을 받지 않습니다.'));
    var bodies = [
      { client_name: 'VectorForge for Illustrator', redirect_uris: [redirect, redirect.replace('//localhost:', '//127.0.0.1:')], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', software_id: 'vectorforge-panel', software_version: VERSION },
      { client_name: 'VectorForge for Illustrator', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }
    ];
    if (this.st.scope) bodies[0].scope = this.st.scope;
    function attempt(i, last) {
      if (i >= bodies.length) return Promise.reject(last);
      return request('POST', self.st.as.register, { 'Content-Type': 'application/json', Accept: 'application/json' }, JSON.stringify(bodies[i])).then(function (r) {
        var j = r.json();
        if (r.status >= 300 || !j || !j.client_id) return attempt(i + 1, new HFError('login', '힉스필드가 프로그램 등록을 거절했습니다 (HTTP ' + r.status + '): ' + r.text().slice(0, 200)));
        self.st.client = { id: j.client_id, secret: j.client_secret || '', method: j.token_endpoint_auth_method || 'none', redirect: redirect };
        return self.save();
      });
    }
    return attempt(0);
  };
  Link.prototype.tokenRequest = function (form) {
    var c = this.st.client, h = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
    form.client_id = c.id;
    if (this.st.resource) form.resource = this.st.resource;
    if (c.secret) { if (c.method === 'client_secret_post') form.client_secret = c.secret; else h.Authorization = 'Basic ' + need()('buffer').Buffer.from(encodeURIComponent(c.id) + ':' + encodeURIComponent(c.secret)).toString('base64'); }
    var body = Object.keys(form).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(form[k]); }).join('&');
    return request('POST', this.st.as.token, h, body).then(function (r) {
      var j = r.json() || {};
      if (r.status !== 200 || !j.access_token) { var e = new HFError(r.status === 400 || r.status === 401 ? 'grant' : 'unavailable', j.error_description || j.error || ('HTTP ' + r.status), r.status); throw e; }
      return { access: j.access_token, refresh: j.refresh_token || '', expiry: j.expires_in ? Date.now() + j.expires_in * 1000 : 0 };
    });
  };

  /* Opens Higgsfield's sign-in page; resolves when the browser comes back signed in.
     onUrl(url) gets the address to show (and to reopen it if the browser did not appear). */
  Link.prototype.login = function (openUrl, onUrl) {
    var self = this, http = need()('http'), crypto = need()('crypto');
    this.cancel();
    return (this.st.as ? Promise.resolve() : this.discover()).then(function () {
      return new Promise(function (resolve, reject) {
        var srv = http.createServer(), done = false, timer = null, Buffer = need()('buffer').Buffer;
        function finish(err) {
          if (done) return; done = true; clearTimeout(timer);
          if (self.server === srv) { self.pending = null; self.server = null; }
          try { srv.close(); if (srv.closeAllConnections) srv.closeAllConnections(); } catch (e) {} if (err) { self.lastError = err.message; reject(err); } else { self.lastError = ''; resolve('in'); } }
        function listen(port) {
          function onErr(e) {
            srv.removeListener('listening', onListen);
            if (port !== 0 && e.code === 'EADDRINUSE') listen(0); // taken: any free port (registered again)
            else finish(new HFError('login', '로그인 응답을 받을 포트를 열지 못했습니다: ' + e.message));
          }
          function onListen() { srv.removeListener('error', onErr); start(srv.address().port); }
          srv.once('error', onErr); srv.once('listening', onListen);
          srv.listen(port, '127.0.0.1');
        }
        function start(port) {
          var redirect = 'http://localhost:' + port + '/oauth/callback';
          (self.st.client && self.st.client.redirect === redirect ? Promise.resolve() : self.register(redirect)).then(function () {
            var verifier = rand(48), state = rand(24), challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
            var q = { response_type: 'code', client_id: self.st.client.id, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: 'S256', state: state };
            if (self.st.scope) q.scope = self.st.scope;
            if (self.st.resource) q.resource = self.st.resource;
            var url = self.st.as.authorize + (self.st.as.authorize.indexOf('?') >= 0 ? '&' : '?') + Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&');
            var mine = { state: state, verifier: verifier, redirect: redirect, url: url, cancel: function () { finish(new HFError('canceled', '로그인을 취소했습니다.')); } };
            self.pending = mine;
            srv.on('request', function (req, res) {
              var u = new (need()('url').URL)(req.url, 'http://localhost');
              var en = !!(root.VFI18N && root.VFI18N.lang === 'en'), L = function (ko, eng) { return en ? eng : ko; };
              function page(code, title, text) {
                res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Connection': 'close' });
                var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
                res.end('<!doctype html><html lang="' + L('ko', 'en') + '"><head><meta charset="utf-8"><title>VectorForge</title><style>body{font:15px/1.6 "Segoe UI","Malgun Gothic",system-ui,sans-serif;background:#F4F4F4;color:#1D1D1D;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#FFF;border:1px solid #E1E1E1;border-radius:10px;padding:32px 36px;max-width:440px}h1{font-size:19px;margin:0 0 8px}p{margin:0;color:#505050}@media (prefers-color-scheme:dark){body{background:#1E1E1E;color:#EEE}main{background:#2C2C2C;border-color:#3D3D3D}p{color:#BDBDBD}}</style></head><body><main><h1>' + esc(title) + '</h1><p>' + esc(text) + '</p></main></body></html>');
              }
              var host = String(req.headers.host || '');
              if (u.pathname !== '/oauth/callback' || (host !== 'localhost:' + port && host !== '127.0.0.1:' + port)) { res.writeHead(404); return res.end(); }
              var p = done ? null : mine, st = u.searchParams.get('state') || '';
              if (!p || st.length !== p.state.length || !crypto.timingSafeEqual(Buffer.from(st), Buffer.from(p.state))) return page(400, L('로그인 요청을 찾지 못했습니다', 'Sign-in request not found'), L('일러스트레이터의 VectorForge 패널에서 다시 로그인하세요.', 'Sign in again from the VectorForge panel in Illustrator.'));
              var err = u.searchParams.get('error');
              if (err) { page(200, L('로그인하지 않았습니다', 'Not signed in'), L('일러스트레이터로 돌아가 다시 시도할 수 있습니다.', 'You can go back to Illustrator and try again.')); return finish(new HFError('login', err === 'access_denied' ? '로그인을 취소했습니다.' : (u.searchParams.get('error_description') || err))); }
              self.tokenRequest({ grant_type: 'authorization_code', code: u.searchParams.get('code') || '', redirect_uri: p.redirect, code_verifier: p.verifier }).then(function (t) {
                self.st.token = t; self.ready = false; self.session = '';
                return self.save().then(function () { page(200, L('힉스필드에 로그인했습니다', 'Signed in to Higgsfield'), L('이 창을 닫고 일러스트레이터로 돌아가세요.', 'Close this window and go back to Illustrator.')); finish(null); });
              }, function (e) { page(502, L('로그인하지 못했습니다', 'Sign-in failed'), L('토큰을 받지 못했습니다: ', "Didn't get a token: ") + e.message); finish(new HFError('login', '토큰을 받지 못했습니다: ' + e.message)); });
            });
            if (onUrl) onUrl(url);
            if (openUrl) { try { openUrl(url); } catch (e) {} }
            timer = setTimeout(function () { finish(new HFError('login', '로그인 시간이 지났습니다. 다시 누르세요.')); }, 15 * 60 * 1000);
          }, function (e) { finish(e); });
        }
        self.server = srv;
        listen(self.port);
      });
    });
  };
  Link.prototype.cancel = function () { if (this.pending && this.pending.cancel) this.pending.cancel(); this.pending = null; };
  Link.prototype.logout = function () { this.cancel(); delete this.st.token; this.session = ''; this.ready = false; return this.save(); };

  Link.prototype.accessToken = function (force) {
    var self = this, t = this.st.token;
    if (!t) return Promise.reject(new HFError('login_required', '힉스필드 로그인이 필요합니다.'));
    if (!force && (!t.expiry || t.expiry - Date.now() > 60000)) return Promise.resolve(t.access);
    if (!t.refresh) { delete this.st.token; return this.save().then(function () { throw new HFError('login_required', '로그인이 만료됐습니다.'); }); }
    return this.tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh }).then(function (nt) {
      if (!nt.refresh) nt.refresh = t.refresh;
      self.st.token = nt; return self.save().then(function () { return nt.access; });
    }, function (e) {
      if (e.code === 'grant') { delete self.st.token; return self.save().then(function () { throw new HFError('login_required', '로그인이 만료됐습니다.'); }); }
      throw e;
    });
  };

  /* one JSON-RPC message over Streamable HTTP → {status, result} */
  Link.prototype.post = function (tok, method, params, notify) {
    var self = this, msg = { jsonrpc: '2.0', method: method }, id = notify ? null : ++this.rpcId;
    if (params) msg.params = params;
    if (!notify) msg.id = id;
    var h = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + tok };
    if (this.session) h['Mcp-Session-Id'] = this.session;
    if (this.proto && method !== 'initialize') h['MCP-Protocol-Version'] = this.proto;
    return request('POST', this.mcp, h, JSON.stringify(msg), { timeout: 120000 }).then(function (r) {
      if (method === 'initialize' && r.headers['mcp-session-id']) self.session = r.headers['mcp-session-id'];
      if (r.status === 401 || r.status === 403 || r.status === 404) return { status: r.status };
      if (notify && r.status < 300) return { status: r.status };
      if (r.status >= 300) throw new HFError('unavailable', 'HTTP ' + r.status + ': ' + r.text().slice(0, 200), r.status);
      var msgs = [], ct = String(r.headers['content-type'] || '').toLowerCase();
      if (ct.indexOf('text/event-stream') === 0) {
        r.text().split(/\r?\n\r?\n/).forEach(function (ev) {
          var data = ev.split(/\r?\n/).filter(function (l) { return l.indexOf('data:') === 0; }).map(function (l) { return l.slice(5).replace(/^ /, ''); }).join('\n');
          if (data) { try { msgs.push(JSON.parse(data)); } catch (e) {} }
        });
      } else { var j = r.json(); msgs = Array.isArray(j) ? j : j ? [j] : []; }
      for (var i = 0; i < msgs.length; i++) {
        if (msgs[i] && String(msgs[i].id) === String(id)) {
          if (msgs[i].error) throw new HFError('mcp_error', msgs[i].error.message || 'MCP error');
          return { status: r.status, result: msgs[i].result };
        }
      }
      throw new HFError('unavailable', '힉스필드 응답을 읽지 못했습니다.');
    });
  };
  Link.prototype.ensure = function (tok) {
    var self = this;
    if (this.ready) return Promise.resolve({ status: 200 });
    return this.post(tok, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'VectorForge Panel', version: VERSION } }).then(function (r) {
      if (r.status !== 200 && r.status !== 202) return r;
      self.proto = (r.result && r.result.protocolVersion) || '';
      return self.post(tok, 'notifications/initialized', null, true).then(function (n) { if (n.status === 401) return n; self.ready = true; return { status: 200 }; });
    });
  };
  /* run one tool → result object; a tool error rejects with code 'tool_error' and its text */
  Link.prototype.call = function (tool, args) {
    var self = this, force = false;
    function attempt(n) {
      return self.accessToken(force).then(function (tok) {
        return self.ensure(tok).then(function (r) {
          if (r.status !== 200) return r;
          return self.post(tok, 'tools/call', { name: tool, arguments: args || {} });
        });
      }).then(function (r) {
        if (r.status === 401) {
          self.ready = false; self.session = '';
          if (n >= 1) { delete self.st.token; return self.save().then(function () { throw new HFError('login_required', '로그인이 만료됐습니다.'); }); }
          force = true; return attempt(n + 1);
        }
        if (r.status === 404) { self.ready = false; self.session = ''; if (n >= 2) throw new HFError('unavailable', '힉스필드 세션을 열지 못했습니다.'); return attempt(n + 1); }
        if (r.status === 403) throw new HFError('mcp_error', '이 힉스필드 계정으로는 이 기능을 쓸 수 없습니다 (구독이 필요할 수 있습니다).');
        var res = r.result || {};
        if (res.isError) throw new HFError('tool_error', text(res));
        return res;
      });
    }
    return attempt(0);
  };
  function text(r) {
    var t = [];
    ((r && r.content) || []).forEach(function (b) { if (b && b.type === 'text' && typeof b.text === 'string') t.push(b.text); });
    if (r && r.structuredContent) { try { t.push(JSON.stringify(r.structuredContent)); } catch (e) {} }
    return t.join('\n');
  }
  /* presigned storage upload: no Higgsfield credentials on that URL */
  Link.prototype.put = function (url, headers, bytes) {
    if (!this.ok(url)) return Promise.reject(new HFError('upload', '업로드 주소가 올바르지 않습니다.'));
    return request('PUT', url, headers, bytes, { timeout: 120000 }).then(function (r) { if (r.status >= 300) throw new HFError('upload', '레퍼런스를 올리지 못했습니다 (HTTP ' + r.status + ')'); return true; });
  };
  Link.prototype.download = function (url) {
    if (!this.ok(url)) return Promise.reject(new HFError('failed', '결과 주소가 올바르지 않습니다.'));
    return request('GET', url, {}, null, { timeout: 120000 }).then(function (r) {
      if (r.status >= 300) throw new HFError('failed', '결과 이미지를 내려받지 못했습니다 (HTTP ' + r.status + ')');
      return { bytes: r.bytes, type: String(r.headers['content-type'] || 'image/png').split(';')[0] };
    });
  };

  root.Higgsfield = { Link: Link, HFError: HFError, text: text, sleep: sleep, nodeRequire: nodeRequire };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Higgsfield;
})(typeof window !== 'undefined' ? window : this);
