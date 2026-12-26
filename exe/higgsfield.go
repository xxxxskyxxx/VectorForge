package main

// Higgsfield sign-in for VectorForge.exe.
//
// Higgsfield's supported way for other programs to use an account is its MCP server
// (https://mcp.higgsfield.ai/mcp). It signs people in with their own Higgsfield account
// through standard OAuth 2.1, as the MCP specification lays out:
//
//  1. ask the MCP server which authorization server it trusts (protected resource metadata),
//  2. read that server's endpoints (authorization server metadata),
//  3. register this program there (dynamic client registration, a public client: no secret),
//  4. open Higgsfield's own sign-in page in the browser, with PKCE,
//  5. receive the code on http://localhost:<port>/oauth/callback and trade it for tokens.
//
// Tokens are kept encrypted for this Windows user (DPAPI) and refreshed when they expire.
// Generation then goes through the same MCP tools Claude's Higgsfield connector uses.

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

const hfDefaultMCP = "https://mcp.higgsfield.ai/mcp"

var errLoginRequired = errors.New("login required")

// The tools the app page may call. Anything else is refused.
var hfTools = map[string]bool{
	"balance": true, "generate_image": true, "estimate_image_cost": true, "jobs_wait": true,
	"media_upload": true, "media_confirm": true, "show_generations": true, "show_medias": true,
	"models_explore": true,
}

type asMeta struct {
	Issuer      string   `json:"issuer,omitempty"`
	Authorize   string   `json:"authorization_endpoint"`
	Token       string   `json:"token_endpoint"`
	Register    string   `json:"registration_endpoint,omitempty"`
	Scopes      []string `json:"scopes_supported,omitempty"`
	AuthMethods []string `json:"token_endpoint_auth_methods_supported,omitempty"`
}

type hfClient struct {
	ID         string `json:"client_id"`
	Secret     string `json:"client_secret,omitempty"`
	AuthMethod string `json:"token_endpoint_auth_method,omitempty"`
	Redirect   string `json:"redirect_uri"`
}

type hfToken struct {
	Access  string    `json:"access_token"`
	Refresh string    `json:"refresh_token,omitempty"`
	Expiry  time.Time `json:"expiry,omitempty"`
}

type hfStore struct {
	MCP      string    `json:"mcp"`
	Resource string    `json:"resource,omitempty"`
	Scope    string    `json:"scope,omitempty"`
	AS       asMeta    `json:"as"`
	Client   *hfClient `json:"client,omitempty"`
	Token    *hfToken  `json:"token,omitempty"`
}

type hfPending struct {
	state, verifier, redirect string
	started                   time.Time
	en                        bool // the page was in English: answer the browser in English
}

type mcpError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (e *mcpError) Error() string { return e.Message }

type hfLink struct {
	mcpURL string
	file   string
	client *http.Client
	test   bool // stand-in server on http://127.0.0.1 (tests only)

	mu      sync.Mutex
	st      hfStore
	pending *hfPending
	lastErr string
	lastEN  bool

	sessMu  sync.Mutex
	session string
	proto   string
	ready   bool
	rpcID   int64
}

func newHFLink(mcpURL, dataDir string, test bool) *hfLink {
	l := &hfLink{
		mcpURL: mcpURL,
		file:   filepath.Join(dataDir, "higgsfield.dat"),
		client: &http.Client{Timeout: 90 * time.Second},
		test:   test,
	}
	l.load()
	return l
}

// ---------- storage ----------

func (l *hfLink) load() {
	b, err := os.ReadFile(l.file)
	if err != nil {
		l.st = hfStore{MCP: l.mcpURL}
		return
	}
	plain, err := unprotect(b)
	var st hfStore
	if err != nil || json.Unmarshal(plain, &st) != nil || st.MCP != l.mcpURL {
		l.st = hfStore{MCP: l.mcpURL} // another user's file, damaged, or a different server
		return
	}
	l.st = st
}

// save is called with l.mu held.
func (l *hfLink) save() {
	b, err := json.Marshal(l.st)
	if err != nil {
		return
	}
	enc, err := protect(b)
	if err != nil {
		return // keep the sign-in for this run only rather than writing it unprotected
	}
	_ = os.MkdirAll(filepath.Dir(l.file), 0o700)
	tmp := l.file + ".tmp"
	if os.WriteFile(tmp, enc, 0o600) == nil {
		_ = os.Rename(tmp, l.file)
	}
}

// ---------- helpers ----------

func randURL(n int) string {
	b := make([]byte, n)
	if _, err := io.ReadFull(rand.Reader, b); err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

// okURL accepts https endpoints (and, in tests, the stand-in server on 127.0.0.1).
func (l *hfLink) okURL(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || u.User != nil {
		return false
	}
	return u.Scheme == "https" || (l.test && u.Scheme == "http" && strings.HasPrefix(u.Host, "127.0.0.1:"))
}

func origin(raw string) string {
	u, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	return u.Scheme + "://" + u.Host
}

func (l *hfLink) getJSON(ctx context.Context, u string, v interface{}) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", appName+"/"+appVersion)
	resp, err := l.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("%s: HTTP %d", u, resp.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(v)
}

// authParam pulls one parameter out of a WWW-Authenticate: Bearer ... header.
func authParam(h, name string) string {
	i := strings.Index(strings.ToLower(h), strings.ToLower(name)+"=")
	if i < 0 {
		return ""
	}
	v := h[i+len(name)+1:]
	if strings.HasPrefix(v, `"`) {
		if j := strings.Index(v[1:], `"`); j >= 0 {
			return v[1 : j+1]
		}
		return ""
	}
	if j := strings.IndexAny(v, ", "); j >= 0 {
		v = v[:j]
	}
	return v
}

// ---------- discovery and registration ----------

// discover fills l.st.AS / Resource / Scope. Called with l.mu held.
func (l *hfLink) discover(ctx context.Context) error {
	// 1. an unauthenticated request tells us where the resource metadata is
	var prmHint, scopeHint string
	probe := []byte(`{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"VectorForge","version":"` + appVersion + `"}}}`)
	if req, err := http.NewRequestWithContext(ctx, http.MethodPost, l.mcpURL, bytes.NewReader(probe)); err == nil {
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "application/json, text/event-stream")
		if resp, err := l.client.Do(req); err == nil {
			wa := resp.Header.Get("WWW-Authenticate")
			resp.Body.Close()
			prmHint, scopeHint = authParam(wa, "resource_metadata"), authParam(wa, "scope")
		} else {
			return fmt.Errorf("힉스필드에 연결하지 못했습니다: %v", err)
		}
	}
	o := origin(l.mcpURL)
	path := strings.TrimSuffix(strings.TrimPrefix(l.mcpURL, o), "/")
	var prmURLs []string
	if prmHint != "" && l.okURL(prmHint) {
		prmURLs = append(prmURLs, prmHint)
	}
	if path != "" {
		prmURLs = append(prmURLs, o+"/.well-known/oauth-protected-resource"+path)
	}
	prmURLs = append(prmURLs, o+"/.well-known/oauth-protected-resource")

	var prm struct {
		Resource string   `json:"resource"`
		AS       []string `json:"authorization_servers"`
		Scopes   []string `json:"scopes_supported"`
	}
	for _, u := range prmURLs {
		if l.getJSON(ctx, u, &prm) == nil && len(prm.AS) > 0 {
			break
		}
	}
	issuer := o
	if len(prm.AS) > 0 && l.okURL(prm.AS[0]) {
		issuer = strings.TrimSuffix(prm.AS[0], "/")
	}
	l.st.Resource = prm.Resource
	if l.st.Resource == "" {
		l.st.Resource = l.mcpURL
	}
	switch {
	case scopeHint != "":
		l.st.Scope = scopeHint
	case len(prm.Scopes) > 0:
		l.st.Scope = strings.Join(prm.Scopes, " ")
	default:
		l.st.Scope = ""
	}

	// 2. the authorization server's endpoints (RFC 8414, then OpenID Connect discovery)
	iorg, ipath := origin(issuer), strings.TrimPrefix(issuer, origin(issuer))
	var asURLs []string
	if ipath != "" {
		asURLs = []string{iorg + "/.well-known/oauth-authorization-server" + ipath, iorg + "/.well-known/openid-configuration" + ipath, issuer + "/.well-known/openid-configuration"}
	} else {
		asURLs = []string{iorg + "/.well-known/oauth-authorization-server", iorg + "/.well-known/openid-configuration"}
	}
	var as asMeta
	for _, u := range asURLs {
		as = asMeta{}
		if l.getJSON(ctx, u, &as) == nil && as.Authorize != "" && as.Token != "" {
			break
		}
		as = asMeta{}
	}
	if as.Authorize == "" { // servers from before metadata discovery: default paths
		as = asMeta{Issuer: issuer, Authorize: iorg + "/authorize", Token: iorg + "/token", Register: iorg + "/register"}
	}
	if !l.okURL(as.Authorize) || !l.okURL(as.Token) || (as.Register != "" && !l.okURL(as.Register)) {
		return errors.New("힉스필드 로그인 서버 주소가 올바르지 않습니다")
	}
	if l.st.Scope != "" && !strings.Contains(" "+l.st.Scope+" ", " offline_access ") {
		for _, s := range as.Scopes {
			if s == "offline_access" { // ask for a refresh token so the sign-in lasts
				l.st.Scope += " offline_access"
				break
			}
		}
	}
	l.st.AS = as
	return nil
}

// register makes this program a known (public) client of Higgsfield's sign-in. l.mu held.
func (l *hfLink) register(ctx context.Context, redirect string) error {
	if l.st.AS.Register == "" {
		return errors.New("힉스필드 로그인 서버가 프로그램 등록을 받지 않습니다")
	}
	alt := strings.Replace(redirect, "//localhost:", "//127.0.0.1:", 1)
	bodies := []map[string]interface{}{
		{
			"client_name": "VectorForge", "redirect_uris": []string{redirect, alt},
			"grant_types": []string{"authorization_code", "refresh_token"}, "response_types": []string{"code"},
			"token_endpoint_auth_method": "none", "software_id": "vectorforge", "software_version": appVersion,
		},
		{ // the plainest form, for servers that refuse any of the above
			"client_name": "VectorForge", "redirect_uris": []string{redirect},
			"grant_types": []string{"authorization_code", "refresh_token"}, "response_types": []string{"code"},
			"token_endpoint_auth_method": "none",
		},
	}
	if l.st.Scope != "" {
		bodies[0]["scope"] = l.st.Scope
	}
	var lastErr error
	for _, b := range bodies {
		raw, _ := json.Marshal(b)
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, l.st.AS.Register, bytes.NewReader(raw))
		if err != nil {
			return err
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "application/json")
		resp, err := l.client.Do(req)
		if err != nil {
			return fmt.Errorf("힉스필드에 연결하지 못했습니다: %v", err)
		}
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		resp.Body.Close()
		if resp.StatusCode/100 != 2 {
			lastErr = fmt.Errorf("힉스필드가 프로그램 등록을 거절했습니다 (HTTP %d): %s", resp.StatusCode, strings.TrimSpace(string(body[:min(len(body), 300)])))
			continue
		}
		var c hfClient
		if json.Unmarshal(body, &c) != nil || c.ID == "" {
			lastErr = errors.New("힉스필드 등록 응답을 읽지 못했습니다")
			continue
		}
		c.Redirect = redirect
		l.st.Client = &c
		l.save()
		return nil
	}
	return lastErr
}

// ---------- sign-in ----------

func (l *hfLink) status() (string, string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	switch {
	case l.st.Token != nil:
		return "in", ""
	case l.pending != nil && time.Since(l.pending.started) < 15*time.Minute:
		return "pending", ""
	default:
		return "out", l.lastErr
	}
}

// startLogin returns Higgsfield's sign-in page address for this program.
func (l *hfLink) startLogin(ctx context.Context, port int, en bool) (string, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.lastEN = en
	if l.st.AS.Authorize == "" {
		if err := l.discover(ctx); err != nil {
			return "", err
		}
	}
	redirect := fmt.Sprintf("http://localhost:%d/oauth/callback", port)
	if l.st.Client == nil || l.st.Client.Redirect != redirect {
		if err := l.register(ctx, redirect); err != nil {
			// a stale discovery may be the cause: look again once
			if derr := l.discover(ctx); derr != nil {
				return "", err
			}
			if err = l.register(ctx, redirect); err != nil {
				return "", err
			}
		}
	}
	verifier := randURL(48)
	sum := sha256.Sum256([]byte(verifier))
	p := &hfPending{state: randURL(24), verifier: verifier, redirect: redirect, started: time.Now(), en: en}
	q := url.Values{}
	q.Set("response_type", "code")
	q.Set("client_id", l.st.Client.ID)
	q.Set("redirect_uri", redirect)
	q.Set("code_challenge", base64.RawURLEncoding.EncodeToString(sum[:]))
	q.Set("code_challenge_method", "S256")
	q.Set("state", p.state)
	if l.st.Scope != "" {
		q.Set("scope", l.st.Scope)
	}
	if l.st.Resource != "" {
		q.Set("resource", l.st.Resource)
	}
	sep := "?"
	if strings.Contains(l.st.AS.Authorize, "?") {
		sep = "&"
	}
	l.pending, l.lastErr = p, ""
	return l.st.AS.Authorize + sep + q.Encode(), nil
}

func (l *hfLink) cancelLogin() {
	l.mu.Lock()
	l.pending = nil
	l.mu.Unlock()
}

// tokenRequest posts to the token endpoint. l.mu held.
func (l *hfLink) tokenRequest(ctx context.Context, form url.Values) (*hfToken, int, error) {
	c := l.st.Client
	form.Set("client_id", c.ID)
	if l.st.Resource != "" {
		form.Set("resource", l.st.Resource)
	}
	basic := false
	if c.Secret != "" {
		if c.AuthMethod == "client_secret_post" {
			form.Set("client_secret", c.Secret)
		} else {
			basic = true
		}
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, l.st.AS.Token, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")
	if basic {
		req.SetBasicAuth(url.QueryEscape(c.ID), url.QueryEscape(c.Secret))
	}
	resp, err := l.client.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	var t struct {
		Access    string      `json:"access_token"`
		Refresh   string      `json:"refresh_token"`
		ExpiresIn json.Number `json:"expires_in"`
		Err       string      `json:"error"`
		ErrDesc   string      `json:"error_description"`
	}
	_ = json.Unmarshal(body, &t)
	if resp.StatusCode != 200 || t.Access == "" {
		msg := t.ErrDesc
		if msg == "" {
			msg = t.Err
		}
		if msg == "" {
			msg = fmt.Sprintf("HTTP %d", resp.StatusCode)
		}
		return nil, resp.StatusCode, errors.New(msg)
	}
	tok := &hfToken{Access: t.Access, Refresh: t.Refresh}
	if n, err := t.ExpiresIn.Int64(); err == nil && n > 0 {
		tok.Expiry = time.Now().Add(time.Duration(n) * time.Second)
	}
	return tok, 200, nil
}

const pageCSS = `body{font:15px/1.6 "Segoe UI","Malgun Gothic",system-ui,sans-serif;background:#F4F4F4;color:#1D1D1D;display:grid;place-items:center;min-height:100vh;margin:0}
main{background:#FFF;border:1px solid #E1E1E1;border-radius:10px;padding:32px 36px;max-width:440px}h1{font-size:19px;margin:0 0 8px}p{margin:0;color:#505050}
@media (prefers-color-scheme:dark){body{background:#1E1E1E;color:#EEE}main{background:#2C2C2C;border-color:#3D3D3D}p{color:#BDBDBD}}`

// pick returns the English text when en is set.
func pick(en bool, ko, eng string) string {
	if en {
		return eng
	}
	return ko
}

func callbackPage(w http.ResponseWriter, code int, en bool, title, text string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.WriteHeader(code)
	fmt.Fprintf(w, `<!doctype html><html lang="%s"><head>`, pick(en, "ko", "en"))
	fmt.Fprintf(w, `<meta charset="utf-8"><title>VectorForge</title><style>%s</style></head><body><main><h1>%s</h1><p>%s</p></main></body></html>`,
		pageCSS, html.EscapeString(title), html.EscapeString(text))
}

// callback receives the browser back from Higgsfield's sign-in page.
func (l *hfLink) callback(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	l.mu.Lock()
	defer l.mu.Unlock()
	p := l.pending
	if p == nil || subtle.ConstantTimeCompare([]byte(q.Get("state")), []byte(p.state)) != 1 {
		en := l.lastEN
		callbackPage(w, 400, en, pick(en, "로그인 요청을 찾지 못했습니다", "Sign-in request not found"),
			pick(en, "VectorForge에서 [힉스필드 로그인]을 다시 눌러 주세요.", "Press [Sign in to Higgsfield] in VectorForge again."))
		return
	}
	en := p.en
	l.pending = nil
	if e := q.Get("error"); e != "" {
		msg := q.Get("error_description")
		if e == "access_denied" {
			msg = "로그인을 취소했습니다."
		} else if msg == "" {
			msg = e
		}
		l.lastErr = msg
		if e == "access_denied" && en {
			msg = "Sign-in canceled."
		}
		callbackPage(w, 200, en, pick(en, "로그인하지 않았습니다", "Not signed in"), msg+pick(en, " VectorForge로 돌아가 다시 시도할 수 있습니다.", " You can go back to VectorForge and try again."))
		return
	}
	code := q.Get("code")
	if code == "" || l.st.Client == nil {
		l.lastErr = "로그인 응답에 코드가 없습니다."
		callbackPage(w, 400, en, pick(en, "로그인하지 못했습니다", "Sign-in failed"), pick(en, l.lastErr, "The sign-in answer had no code."))
		return
	}
	form := url.Values{}
	form.Set("grant_type", "authorization_code")
	form.Set("code", code)
	form.Set("redirect_uri", p.redirect)
	form.Set("code_verifier", p.verifier)
	tok, _, err := l.tokenRequest(r.Context(), form)
	if err != nil {
		l.lastErr = "토큰을 받지 못했습니다: " + err.Error()
		callbackPage(w, 502, en, pick(en, "로그인하지 못했습니다", "Sign-in failed"), pick(en, l.lastErr, "Didn't get a token: "+err.Error()))
		return
	}
	l.st.Token, l.lastErr = tok, ""
	l.save()
	l.resetSession()
	callbackPage(w, 200, en, pick(en, "힉스필드에 로그인했습니다", "Signed in to Higgsfield"), pick(en, "이 창을 닫고 VectorForge로 돌아가세요.", "Close this window and go back to VectorForge."))
}

func (l *hfLink) logout() {
	l.mu.Lock()
	l.st.Token, l.pending, l.lastErr = nil, nil, ""
	l.save()
	l.mu.Unlock()
	l.resetSession()
}

// accessToken returns a usable access token, refreshing it when it is (nearly) expired or
// the server just refused it.
func (l *hfLink) accessToken(ctx context.Context, force bool) (string, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	t := l.st.Token
	if t == nil {
		return "", errLoginRequired
	}
	if !force && (t.Expiry.IsZero() || time.Until(t.Expiry) > time.Minute) {
		return t.Access, nil
	}
	if t.Refresh == "" || l.st.Client == nil {
		if force || !t.Expiry.IsZero() {
			l.st.Token = nil
			l.save()
			return "", errLoginRequired
		}
		return t.Access, nil
	}
	form := url.Values{}
	form.Set("grant_type", "refresh_token")
	form.Set("refresh_token", t.Refresh)
	nt, code, err := l.tokenRequest(ctx, form)
	if err != nil {
		if code == 400 || code == 401 { // refresh token revoked or expired: sign in again
			l.st.Token = nil
			l.lastErr = "로그인이 만료됐습니다."
			l.save()
			return "", errLoginRequired
		}
		return "", fmt.Errorf("힉스필드에 연결하지 못했습니다: %v", err)
	}
	if nt.Refresh == "" {
		nt.Refresh = t.Refresh
	}
	l.st.Token = nt
	l.save()
	return nt.Access, nil
}

// ---------- MCP (Streamable HTTP) ----------

func (l *hfLink) resetSession() {
	l.sessMu.Lock()
	l.session, l.proto, l.ready = "", "", false
	l.sessMu.Unlock()
}

type rpcMsg struct {
	ID     json.RawMessage `json:"id"`
	Result json.RawMessage `json:"result"`
	Error  *mcpError       `json:"error"`
}

// post sends one JSON-RPC message. It returns the HTTP status for 401/404 handling.
func (l *hfLink) post(ctx context.Context, tok, method string, params interface{}, notify bool) (json.RawMessage, int, error) {
	msg := map[string]interface{}{"jsonrpc": "2.0", "method": method}
	if params != nil {
		msg["params"] = params
	}
	var id int64
	if !notify {
		id = atomic.AddInt64(&l.rpcID, 1)
		msg["id"] = id
	}
	raw, _ := json.Marshal(msg)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, l.mcpURL, bytes.NewReader(raw))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json, text/event-stream")
	req.Header.Set("Authorization", "Bearer "+tok)
	req.Header.Set("User-Agent", appName+"/"+appVersion)
	l.sessMu.Lock()
	sess, proto := l.session, l.proto
	l.sessMu.Unlock()
	if sess != "" {
		req.Header.Set("Mcp-Session-Id", sess)
	}
	if proto != "" && method != "initialize" {
		req.Header.Set("MCP-Protocol-Version", proto)
	}
	resp, err := l.client.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()
	if method == "initialize" {
		if s := resp.Header.Get("Mcp-Session-Id"); s != "" {
			l.sessMu.Lock()
			l.session = s
			l.sessMu.Unlock()
		}
	}
	if resp.StatusCode == 401 || resp.StatusCode == 403 || resp.StatusCode == 404 {
		return nil, resp.StatusCode, nil
	}
	if notify && resp.StatusCode/100 == 2 {
		return nil, resp.StatusCode, nil
	}
	if resp.StatusCode/100 != 2 {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 600))
		return nil, resp.StatusCode, fmt.Errorf("HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	want := fmt.Sprint(id)
	match := func(m rpcMsg) (json.RawMessage, bool, error) {
		if strings.Trim(string(m.ID), `"`) != want {
			return nil, false, nil
		}
		if m.Error != nil {
			return nil, true, m.Error
		}
		return m.Result, true, nil
	}
	ct := strings.ToLower(resp.Header.Get("Content-Type"))
	if strings.HasPrefix(ct, "text/event-stream") {
		sc := bufio.NewScanner(resp.Body)
		sc.Buffer(make([]byte, 64<<10), 16<<20)
		var data strings.Builder
		for sc.Scan() {
			line := sc.Text()
			if line == "" {
				if data.Len() > 0 {
					var m rpcMsg
					if json.Unmarshal([]byte(data.String()), &m) == nil {
						if res, ok, err := match(m); ok {
							return res, resp.StatusCode, err
						}
					}
					data.Reset()
				}
				continue
			}
			if strings.HasPrefix(line, "data:") {
				if data.Len() > 0 {
					data.WriteByte('\n')
				}
				data.WriteString(strings.TrimPrefix(strings.TrimPrefix(line, "data:"), " "))
			}
		}
		if data.Len() > 0 {
			var m rpcMsg
			if json.Unmarshal([]byte(data.String()), &m) == nil {
				if res, ok, err := match(m); ok {
					return res, resp.StatusCode, err
				}
			}
		}
		return nil, resp.StatusCode, errors.New("힉스필드 응답이 중간에 끊겼습니다")
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 32<<20))
	if err != nil {
		return nil, resp.StatusCode, err
	}
	var one rpcMsg
	if json.Unmarshal(body, &one) == nil && one.ID != nil {
		res, _, err := match(one)
		return res, resp.StatusCode, err
	}
	var many []rpcMsg
	if json.Unmarshal(body, &many) == nil {
		for _, m := range many {
			if res, ok, err := match(m); ok {
				return res, resp.StatusCode, err
			}
		}
	}
	return nil, resp.StatusCode, errors.New("힉스필드 응답을 읽지 못했습니다")
}

func (l *hfLink) ensureSession(ctx context.Context, tok string) (int, error) {
	l.sessMu.Lock()
	ready := l.ready
	l.sessMu.Unlock()
	if ready {
		return 200, nil
	}
	res, code, err := l.post(ctx, tok, "initialize", map[string]interface{}{
		"protocolVersion": "2025-06-18",
		"capabilities":    map[string]interface{}{},
		"clientInfo":      map[string]string{"name": "VectorForge", "version": appVersion},
	}, false)
	if err != nil || code != 200 && code != 202 {
		return code, err
	}
	var init struct {
		Proto string `json:"protocolVersion"`
	}
	_ = json.Unmarshal(res, &init)
	l.sessMu.Lock()
	l.proto = init.Proto
	l.sessMu.Unlock()
	if _, code, err := l.post(ctx, tok, "notifications/initialized", nil, true); err != nil || code == 401 {
		return code, err
	}
	l.sessMu.Lock()
	l.ready = true
	l.sessMu.Unlock()
	return 200, nil
}

// call runs one Higgsfield MCP tool and returns its result object as sent.
func (l *hfLink) call(ctx context.Context, tool string, args json.RawMessage) (json.RawMessage, error) {
	if len(args) == 0 || string(args) == "null" {
		args = json.RawMessage("{}")
	}
	force := false
	for attempt := 0; attempt < 3; attempt++ {
		tok, err := l.accessToken(ctx, force)
		if err != nil {
			return nil, err
		}
		code, err := l.ensureSession(ctx, tok)
		if err == nil && code != 401 && code != 403 && code != 404 {
			var res json.RawMessage
			res, code, err = l.post(ctx, tok, "tools/call", map[string]interface{}{"name": tool, "arguments": args}, false)
			if err == nil && code/100 == 2 {
				return res, nil
			}
		}
		switch {
		case code == 401:
			force = true // expired or revoked token: refresh once, then sign in again
			l.resetSession()
			if attempt == 1 {
				l.mu.Lock()
				l.st.Token, l.lastErr = nil, "로그인이 만료됐습니다."
				l.save()
				l.mu.Unlock()
				return nil, errLoginRequired
			}
		case code == 404:
			l.resetSession() // the server forgot our session: start a new one
		case code == 403:
			return nil, &mcpError{Code: 403, Message: "이 힉스필드 계정으로는 이 기능을 쓸 수 없습니다 (구독이 필요할 수 있습니다)."}
		default:
			return nil, err
		}
	}
	return nil, errors.New("힉스필드에 연결하지 못했습니다")
}

// ---------- local API ----------

func (s *server) hfStatus(w http.ResponseWriter, r *http.Request) {
	st, e := s.hf.status()
	writeJSON(w, 200, map[string]string{"state": st, "error": e})
}

func (s *server) hfLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, 405, map[string]string{"error": "POST only"})
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 45*time.Second)
	defer cancel()
	u, err := s.hf.startLogin(ctx, s.port, r.URL.Query().Get("lang") == "en")
	if err != nil {
		writeJSON(w, 200, map[string]interface{}{"ok": false, "error": err.Error()})
		return
	}
	opened := false
	if !s.noBrowser {
		opened = openURL(u) == nil
	}
	writeJSON(w, 200, map[string]interface{}{"ok": true, "url": u, "opened": opened})
}

func (s *server) hfLogout(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, 405, map[string]string{"error": "POST only"})
		return
	}
	if r.URL.Query().Get("cancel") == "1" {
		s.hf.cancelLogin()
	} else {
		s.hf.logout()
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *server) hfCall(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, 405, map[string]string{"error": "POST only"})
		return
	}
	var in struct {
		Tool string          `json:"tool"`
		Args json.RawMessage `json:"arguments"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&in); err != nil || !hfTools[in.Tool] {
		writeJSON(w, 400, map[string]string{"code": "bad_request", "message": "허용되지 않은 요청입니다"})
		return
	}
	res, err := s.hf.call(r.Context(), in.Tool, in.Args)
	var me *mcpError
	switch {
	case err == nil:
		writeJSON(w, 200, map[string]json.RawMessage{"result": res})
	case errors.Is(err, errLoginRequired):
		writeJSON(w, 401, map[string]string{"code": "login_required", "message": "힉스필드 로그인이 필요합니다"})
	case errors.As(err, &me):
		writeJSON(w, 502, map[string]string{"code": "mcp_error", "message": me.Message})
	default:
		writeJSON(w, 502, map[string]string{"code": "unavailable", "message": err.Error()})
	}
}
