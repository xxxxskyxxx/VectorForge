"""Stand-in for Higgsfield's MCP server and its OAuth sign-in, for testing VectorForge.

python3 hfmcp_stub.py PORT IMAGE [ACCESS_TTL_SECONDS]
Follows the MCP authorization spec: 401 + resource_metadata, protected resource metadata,
authorization server metadata (issuer with a path), dynamic client registration, PKCE S256,
refresh tokens with rotation, Streamable HTTP with sessions and SSE responses.
Every request is logged to /tmp/hfmcp.log as one JSON line.
Test hooks: /_deny?on=1, /_forget_sessions, /_expire_tokens, /_revoke, /_state."""
import base64, hashlib, json, secrets, sys, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]); IMG = sys.argv[2]; TTL = int(sys.argv[3]) if len(sys.argv) > 3 else 3600
B = 'http://127.0.0.1:%d' % PORT
ISS = B + '/auth'
clients, codes, access, refresh, sessions, uploads = {}, {}, {}, {}, set(), {}
jobs = {}
import os, tempfile
log = open(os.path.join(tempfile.gettempdir(), 'hfmcp.log'), 'w')
DENY = {'on': False}

def rec(**k):
    log.write(json.dumps(k, ensure_ascii=False) + '\n'); log.flush()

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return self.rfile.read(n) if n else b''
    def send(self, code, obj=None, raw=None, ct='application/json', headers=None):
        data = raw if raw is not None else (json.dumps(obj).encode() if obj is not None else b'')
        self.send_response(code)
        if data or ct: self.send_header('Content-Type', ct)
        for k, v in (headers or {}).items(): self.send_header(k, v)
        self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)

    # ---------- OAuth ----------
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = dict(urllib.parse.parse_qsl(u.query))
        rec(m='GET', p=u.path, q={k: (v if k not in ('code_challenge',) else v[:6]) for k, v in q.items()})
        if u.path == '/redir':                                    # for the redirect checks of /api/get and /api/put
            self.send_response(302); self.send_header('Location', q.get('to', '')); self.send_header('Content-Length', '0'); self.end_headers(); return
        if u.path == '/.well-known/oauth-protected-resource/mcp':
            return self.send(200, {'resource': B + '/mcp', 'authorization_servers': [ISS], 'scopes_supported': ['openid', 'profile', 'email'], 'bearer_methods_supported': ['header']})
        if u.path == '/.well-known/oauth-authorization-server/auth':
            return self.send(200, {'issuer': ISS, 'authorization_endpoint': ISS + '/authorize', 'token_endpoint': ISS + '/token', 'registration_endpoint': ISS + '/register',
                                   'scopes_supported': ['openid', 'profile', 'email', 'offline_access'], 'response_types_supported': ['code'],
                                   'grant_types_supported': ['authorization_code', 'refresh_token'], 'code_challenge_methods_supported': ['S256'],
                                   'token_endpoint_auth_methods_supported': ['none']})
        if u.path == '/auth/authorize':
            c = clients.get(q.get('client_id'))
            if not c or q.get('redirect_uri') not in c['redirect_uris']: return self.send(400, raw=b'bad client or redirect_uri', ct='text/plain')
            if q.get('response_type') != 'code' or q.get('code_challenge_method') != 'S256' or not q.get('code_challenge'): return self.send(400, raw=b'pkce required', ct='text/plain')
            if q.get('resource') != B + '/mcp': return self.send(400, raw=b'bad resource', ct='text/plain')
            sep = '&' if '?' in q['redirect_uri'] else '?'
            if DENY['on']:
                loc = q['redirect_uri'] + sep + urllib.parse.urlencode({'error': 'access_denied', 'state': q.get('state', '')})
            else:
                code = secrets.token_urlsafe(16)
                codes[code] = {'client': q['client_id'], 'redirect': q['redirect_uri'], 'challenge': q['code_challenge'], 'scope': q.get('scope', ''), 'exp': time.time() + 60}
                loc = q['redirect_uri'] + sep + urllib.parse.urlencode({'code': code, 'state': q.get('state', '')})
            # a real sign-in page would show the Higgsfield login here; the stand-in approves at once
            return self.send(302, raw=b'', ct='text/plain', headers={'Location': loc})
        if u.path == '/out.png':
            return self.send(200, raw=open(IMG, 'rb').read(), ct='image/png')
        if u.path == '/_deny':
            DENY['on'] = q.get('on') == '1'; return self.send(200, {'deny': DENY['on']})
        if u.path == '/_forget_sessions':
            sessions.clear(); return self.send(200, {'ok': True})
        if u.path == '/_expire_tokens':
            for t in access.values(): t['exp'] = 0
            return self.send(200, {'ok': True})
        if u.path == '/_revoke':
            access.clear(); refresh.clear(); return self.send(200, {'ok': True})
        if u.path == '/_state':
            return self.send(200, {'clients': list(clients.values()), 'access': len(access), 'refresh': len(refresh), 'sessions': len(sessions), 'uploads': uploads})
        return self.send(404, {'error': 'not_found'})

    def do_PUT(self):
        b = self.body(); rec(m='PUT', p=self.path, ct=self.headers.get('Content-Type'), len=self.headers.get('Content-Length'), te=self.headers.get('Transfer-Encoding'), auth=self.headers.get('Authorization'))
        if self.path.startswith('/redir?'):                         # a storage address that tries to send the upload elsewhere
            to = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query)).get('to', '')
            self.send_response(302); self.send_header('Location', to); self.send_header('Content-Length', '0'); self.end_headers(); return
        mid = self.path.split('/upload/')[1].split('.')[0] if '/upload/' in self.path else None
        if not mid or mid not in uploads or not (self.headers.get('Content-Type') or '').startswith('image/'):
            return self.send(403, raw=b'<Error>SignatureDoesNotMatch</Error>', ct='application/xml')
        uploads[mid]['bytes'] = len(b)
        return self.send(200, raw=b'', ct='text/plain')

    def do_POST(self):
        u = urllib.parse.urlparse(self.path); raw = self.body()
        if u.path == '/auth/register':
            j = json.loads(raw or b'{}'); rec(m='POST', p=u.path, body=j)
            uris = j.get('redirect_uris') or []
            if not uris or any(not (x.startswith('http://localhost:') or x.startswith('http://127.0.0.1:')) for x in uris):
                return self.send(400, {'error': 'invalid_redirect_uri'})
            cid = 'cl_' + secrets.token_hex(6)
            clients[cid] = {'client_id': cid, 'redirect_uris': uris, 'token_endpoint_auth_method': 'none', 'client_name': j.get('client_name')}
            return self.send(201, clients[cid])
        if u.path == '/auth/token':
            f = dict(urllib.parse.parse_qsl(raw.decode())); rec(m='POST', p=u.path, form={k: (v[:8] + '…' if k in ('code', 'code_verifier', 'refresh_token') else v) for k, v in f.items()})
            if f.get('resource') != B + '/mcp': return self.send(400, {'error': 'invalid_target'})
            if f.get('grant_type') == 'authorization_code':
                c = codes.pop(f.get('code', ''), None)
                if not c or c['client'] != f.get('client_id') or c['redirect'] != f.get('redirect_uri') or c['exp'] < time.time():
                    return self.send(400, {'error': 'invalid_grant'})
                chal = base64.urlsafe_b64encode(hashlib.sha256(f.get('code_verifier', '').encode()).digest()).rstrip(b'=').decode()
                if chal != c['challenge']: return self.send(400, {'error': 'invalid_grant', 'error_description': 'PKCE verification failed'})
                return self.send(200, self.issue(f['client_id'], c['scope']))
            if f.get('grant_type') == 'refresh_token':
                r = refresh.pop(f.get('refresh_token', ''), None)
                if not r or r['client'] != f.get('client_id'): return self.send(400, {'error': 'invalid_grant'})
                return self.send(200, self.issue(r['client'], r['scope']))
            return self.send(400, {'error': 'unsupported_grant_type'})
        if u.path == '/mcp':
            return self.mcp(raw)
        return self.send(404, {'error': 'not_found'})

    def issue(self, client, scope):
        a, r = 'at_' + secrets.token_hex(12), 'rt_' + secrets.token_hex(12)
        access[a] = {'client': client, 'exp': time.time() + TTL}
        out = {'access_token': a, 'token_type': 'Bearer', 'expires_in': TTL, 'scope': scope}
        if 'offline_access' in scope.split():
            refresh[r] = {'client': client, 'scope': scope}; out['refresh_token'] = r
        return out

    # ---------- MCP ----------
    def mcp(self, raw):
        auth = self.headers.get('Authorization') or ''
        tok = access.get(auth[7:]) if auth.startswith('Bearer ') else None
        try: msg = json.loads(raw)
        except Exception: msg = {}
        rec(m='POST', p='/mcp', method=msg.get('method'), tool=(msg.get('params') or {}).get('name'), args=(msg.get('params') or {}).get('arguments'),
            auth=('ok' if tok and tok['exp'] > time.time() else 'expired' if tok else 'none'), sess=self.headers.get('Mcp-Session-Id'), proto=self.headers.get('MCP-Protocol-Version'), accept=self.headers.get('Accept'))
        if not tok or tok['exp'] < time.time():
            return self.send(401, {'error': 'invalid_token'}, headers={'WWW-Authenticate': 'Bearer error="invalid_token", resource_metadata="%s/.well-known/oauth-protected-resource/mcp"' % B})
        meth = msg.get('method')
        if meth == 'initialize':
            sid = secrets.token_hex(8); sessions.add(sid)
            return self.send(200, {'jsonrpc': '2.0', 'id': msg['id'], 'result': {'protocolVersion': '2025-06-18', 'capabilities': {'tools': {}}, 'serverInfo': {'name': 'higgsfield-stub', 'version': '1'}}}, headers={'Mcp-Session-Id': sid})
        sid = self.headers.get('Mcp-Session-Id')
        if sid not in sessions:
            return self.send(404, {'jsonrpc': '2.0', 'error': {'code': -32001, 'message': 'Session not found'}})
        if self.headers.get('MCP-Protocol-Version') != '2025-06-18':
            return self.send(400, {'error': 'missing protocol version'})
        if meth == 'notifications/initialized':
            return self.send(202, raw=b'', ct='')
        if meth == 'tools/call':
            name = msg['params']['name']; a = msg['params'].get('arguments') or {}
            res = self.tool(name, a)
            # answer as an SSE stream with a progress notification first, like a streaming server
            ev = 'event: message\ndata: ' + json.dumps({'jsonrpc': '2.0', 'method': 'notifications/progress', 'params': {'progress': 1}}) + '\n\n'
            ev += 'event: message\ndata: ' + json.dumps({'jsonrpc': '2.0', 'id': msg['id'], 'result': res}) + '\n\n'
            return self.send(200, raw=ev.encode(), ct='text/event-stream')
        return self.send(200, {'jsonrpc': '2.0', 'id': msg.get('id'), 'error': {'code': -32601, 'message': 'Method not found'}})

    def tool(self, name, a):
        T = lambda s, err=False: {'content': [{'type': 'text', 'text': s}], 'isError': err}
        if name == 'balance':
            return T('Credits: 228.5 | Plan: ultra\nFree generations: none')
        if name == 'estimate_image_cost':
            p = a.get('params') or {}
            return T('Cost preflight for %s: 0.75 credits (0.75 exact). No job submitted.' % p.get('model'))
        if name == 'media_upload':
            mid = secrets.token_hex(4) + '-' + secrets.token_hex(2) + '-4' + secrets.token_hex(2)[1:] + '-8' + secrets.token_hex(2)[1:] + '-' + secrets.token_hex(6)
            uploads[mid] = {'filename': a.get('filename'), 'ct': a.get('content_type'), 'bytes': None, 'confirmed': False}
            url = '%s/upload/%s.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-SignedHeaders=content-type%%3Bhost%%3Bif-none-match&X-Amz-Signature=abc' % (B, mid)
            return T('Generated 1 upload URL. Run the curl command, then call media_confirm with the media_id.\n- %s: Upload the file using: curl -X PUT -H "Content-Type: %s" --data-binary @%s \'%s\'. After upload, call the media_confirm tool with type "image" and media_id "%s". Read url: %s/files/%s.png' % (mid, a.get('content_type'), a.get('filename'), url, mid, B, mid))
        if name == 'media_confirm':
            mid = a.get('media_id')
            if mid not in uploads or uploads[mid]['bytes'] is None: return T('Upload not found for ' + str(mid), True)
            uploads[mid]['confirmed'] = True
            return T('Confirmed 1 upload. Pass media_id as value in the medias array of generation tools.\n- %s (uploaded)' % mid)
        if name == 'generate_image':
            p = a.get('params') or {}
            for m in p.get('medias') or []:
                if not uploads.get(m.get('value'), {}).get('confirmed'): return T('Media %s is not confirmed' % m.get('value'), True)
            if p.get('model') == 'broke':
                return T('Not enough credits: this request needs 3 credits, you have 0.\nRecovery: call show_plans_and_credits', True)
            jid = 'aa' + secrets.token_hex(3) + '-1111-4222-8333-' + secrets.token_hex(6)
            jobs[jid] = 0
            ids = ','.join(m.get('value') for m in p.get('medias') or [])
            return T('jobs[1]{index,job_id,status,model}:\n  0,%s,queued,%s\nmedias: %s\nResults are displayed to the user in an interactive widget.' % (jid, p.get('model'), ids or 'none'))
        if name == 'jobs_wait':
            j = (a.get('jobs') or [{}])[0]; jid = j.get('job_id')
            jobs[jid] = jobs.get(jid, 0) + 1
            if jobs[jid] < 2:
                return T('jobs[1]{index,job_id,status,type,model,result_url}:\n  0,%s,in_progress,image,gpt_image_2_6,\nall_terminal: false\npoll_after_seconds: 1' % jid)
            return T('jobs[1]{index,job_id,status,type,model,result_url}:\n  0,%s,completed,image,gpt_image_2_6,"%s/out.png"\nall_terminal: true' % (jid, B))
        return T('Unknown tool ' + name, True)

ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
