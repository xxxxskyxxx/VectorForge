// VectorForge.exe — one file, no install.
// Made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg
//
// The program carries the whole app inside it: the page (web/index.html, built by build.js
// from src/), the vector engine inside that page, and the Illustrator panel (plugin/).
// It serves the page on a local web server bound to 127.0.0.1 and opens it in an app window
// of Microsoft Edge (or Chrome), so it looks like a desktop program. The server only answers
// this computer, checks the Host header (DNS rebinding) and Origin, and every API call must
// carry the random token that is written into the page when it is served.
//
// The local server also signs in to Higgsfield with the person's own account and runs
// Higgsfield's tools for the page (see higgsfield.go), and installs the Illustrator panel
// that is built into the program.
//
// Lifetime: the page pings every 2 s while it is open and says goodbye when it closes; the
// program quits a few seconds after the goodbye, or when the pings stop.
//
// NOTE (source recovery, 2026-12-25): the original main.go was lost with the build machine.
// This file was rewritten from the delivered v1.6 binary — its function list, constants and
// messages — and the change history; it serves the same routes and passes the same tests.
package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	appName     = "VectorForge"
	appVersion  = "1.0.0"
	defaultPort = 47310
	maxBody     = 64 << 20 // uploads and downloads through the local server
)

//go:embed web/index.html
var indexHTML []byte

// Without "all:" files whose names start with a dot or an underscore are left out, so a
// developer's .debug file (it opens the panel to remote debugging) can never be shipped.
//
//go:embed plugin
var pluginFS embed.FS

type server struct {
	token     string
	port      int
	hf        *hfLink
	testMode  bool // -hf-mcp given: the stand-in Higgsfield server is plain http on 127.0.0.1
	noBrowser bool // tests: do not open the sign-in page
	client    *http.Client

	mu       sync.Mutex
	lastPing time.Time
	byeAt    time.Time
	quit     chan struct{}
	once     sync.Once
}

func newToken() string {
	b := make([]byte, 24)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

func writeJSON(w http.ResponseWriter, code int, v interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

// hostOK refuses requests whose Host is not this server (a web page that rebinds its own
// domain name to 127.0.0.1 still sends its own name as Host).
func (s *server) hostOK(r *http.Request) bool {
	p := strconv.Itoa(s.port)
	return r.Host == "127.0.0.1:"+p || r.Host == "localhost:"+p || r.Host == "[::1]:"+p
}

// authed guards the API: the right Host, no foreign Origin, and the page's token.
func (s *server) authed(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.hostOK(r) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		if o := r.Header.Get("Origin"); o != "" && o != "http://127.0.0.1:"+strconv.Itoa(s.port) && o != "http://localhost:"+strconv.Itoa(s.port) && o != "http://[::1]:"+strconv.Itoa(s.port) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		if subtle.ConstantTimeCompare([]byte(r.Header.Get("X-VF-Token")), []byte(s.token)) != 1 {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		h(w, r)
	}
}

func (s *server) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/", s.index)
	// another copy of the program asks this before starting a second server
	mux.HandleFunc("/api/hello", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]string{"app": appName, "version": appVersion})
	})
	mux.HandleFunc("/api/ping", s.authed(func(w http.ResponseWriter, r *http.Request) {
		s.touch()
		writeJSON(w, 200, map[string]bool{"ok": true})
	}))
	// sendBeacon cannot set headers, so the goodbye carries the token in the query
	mux.HandleFunc("/api/bye", func(w http.ResponseWriter, r *http.Request) {
		if !s.hostOK(r) || subtle.ConstantTimeCompare([]byte(r.URL.Query().Get("t")), []byte(s.token)) != 1 {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		s.mu.Lock()
		s.byeAt = time.Now()
		s.mu.Unlock()
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("/api/hf/status", s.authed(s.hfStatus))
	mux.HandleFunc("/api/hf/login", s.authed(s.hfLogin))
	mux.HandleFunc("/api/hf/logout", s.authed(s.hfLogout))
	mux.HandleFunc("/api/hf/call", s.authed(s.hfCall))
	// Higgsfield's sign-in page sends the browser back here; the one-time state guards it
	mux.HandleFunc("/oauth/callback", s.hf.callback)
	mux.HandleFunc("/api/put", s.authed(s.putProxy))
	mux.HandleFunc("/api/get", s.authed(s.getProxy))
	mux.HandleFunc("/api/install-plugin", s.authed(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeJSON(w, 405, map[string]string{"error": "POST only"})
			return
		}
		dest, err := installPlugin(pluginFS)
		if err != nil {
			writeJSON(w, 200, map[string]interface{}{"ok": false, "error": err.Error()})
			return
		}
		writeJSON(w, 200, map[string]interface{}{"ok": true, "path": dest})
	}))
	// the credit links in the app; only these two addresses can be opened this way
	mux.HandleFunc("/api/open-link", s.authed(func(w http.ResponseWriter, r *http.Request) {
		links := map[string]string{"cafe": "https://cafe.naver.com/xxxsky", "youtube": "https://youtube.com/joycg"}
		u, ok := links[r.URL.Query().Get("to")]
		if !ok || r.Method != http.MethodPost {
			writeJSON(w, 400, map[string]string{"error": "unknown link"})
			return
		}
		if !s.noBrowser {
			_ = openURL(u)
		}
		writeJSON(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("/api/quit", s.authed(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeJSON(w, 405, map[string]string{"error": "POST only"})
			return
		}
		writeJSON(w, 200, map[string]bool{"ok": true})
		go func() {
			time.Sleep(200 * time.Millisecond)
			s.stop()
		}()
	}))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !s.hostOK(r) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		mux.ServeHTTP(w, r)
	})
}

// index serves the app page with this run's token written into it.
func (s *server) index(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/" {
		http.NotFound(w, r)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "GET only", http.StatusMethodNotAllowed)
		return
	}
	boot := fmt.Sprintf(`<script>window.VF_HOST="exe";window.VF_TOKEN=%q;window.VF_VERSION=%q;</script>`, s.token, appVersion)
	page := bytes.Replace(indexHTML, []byte("<!--VF_BOOT-->"), []byte(boot), 1)
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Referrer-Policy", "no-referrer")
	_, _ = w.Write(page)
}

// httpsURL accepts only https addresses (in tests also the stand-in server on 127.0.0.1).
func (s *server) httpsURL(raw string) (string, bool) {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || u.User != nil {
		return "", false
	}
	if u.Scheme == "https" || (s.testMode && u.Scheme == "http" && strings.HasPrefix(u.Host, "127.0.0.1:")) {
		return u.String(), true
	}
	return "", false
}

// publicIP reports whether an address is out on the internet: not this computer, not the
// local network, not a link-local or shared (carrier NAT) range.
func publicIP(ip net.IP) bool {
	if ip == nil || ip.IsLoopback() || ip.IsPrivate() || ip.IsUnspecified() || ip.IsMulticast() ||
		ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsInterfaceLocalMulticast() {
		return false
	}
	if v4 := ip.To4(); v4 != nil { // also covers IPv4-mapped IPv6 (::ffff:a.b.c.d)
		switch {
		case v4[0] == 0, v4[0] >= 240: // "this network", reserved, broadcast
		case v4[0] == 100 && v4[1]&0xC0 == 64: // 100.64.0.0/10 shared (carrier NAT)
		case v4[0] == 192 && v4[1] == 0 && (v4[2] == 0 || v4[2] == 2): // 192.0.0.0/24, 192.0.2.0/24
		case v4[0] == 198 && (v4[1]&0xFE == 18 || (v4[1] == 51 && v4[2] == 100)): // 198.18.0.0/15, 198.51.100.0/24
		case v4[0] == 203 && v4[1] == 0 && v4[2] == 113: // 203.0.113.0/24
		default:
			return true
		}
		return false
	}
	// IPv6: only global unicast 2000::/3, minus the prefixes that carry or stand for other
	// addresses (NAT64 64:ff9b::/96 and site-local fec0::/10 are outside 2000::/3 already).
	v6 := ip.To16()
	if v6 == nil || v6[0]&0xE0 != 0x20 {
		return false
	}
	switch {
	case v6[0] == 0x20 && v6[1] == 0x01 && v6[2]&0xFE == 0: // 2001::/23 (Teredo and other protocol assignments)
	case v6[0] == 0x20 && v6[1] == 0x01 && v6[2] == 0x0d && v6[3] == 0xb8: // 2001:db8::/32 documentation
	case v6[0] == 0x20 && v6[1] == 0x02: // 2002::/16 6to4 (an IPv4 address inside)
	case v6[0] == 0x3f && v6[1] == 0xff && v6[2]&0xF0 == 0: // 3fff::/20 documentation
	default:
		return true
	}
	return false
}

// proxyClient is the client /api/get and /api/put fetch with. The address the page gives is
// checked by httpsURL; this makes sure nothing after that check leads somewhere else:
//   - an upload (PUT) follows no redirect, a download follows at most five and each hop must
//     pass httpsURL again;
//   - a connection is only made to a public address, whatever name it was reached by
//     (checked after DNS, at connect time). Tests talk to the stand-in on 127.0.0.1. The one
//     exception is a connection to the proxy the environment names for that very request
//     (a company proxy is usually on the local network); every direct connection, also to a
//     NO_PROXY host, is checked.
func (s *server) proxyClient() *http.Client {
	var proxies sync.Map // "host:port" of the proxies the environment gave for a request
	proxyFor := func(req *http.Request) (*url.URL, error) {
		u, err := http.ProxyFromEnvironment(req)
		if err == nil && u != nil {
			port := u.Port()
			if port == "" {
				port = map[string]string{"https": "443", "socks5": "1080", "socks5h": "1080"}[u.Scheme]
				if port == "" {
					port = "80"
				}
			}
			proxies.Store(net.JoinHostPort(u.Hostname(), port), true)
		}
		return u, err
	}
	plain := &net.Dialer{Timeout: 20 * time.Second, KeepAlive: 30 * time.Second}
	checked := &net.Dialer{Timeout: 20 * time.Second, KeepAlive: 30 * time.Second}
	checked.Control = func(network, address string, _ syscall.RawConn) error {
		if s.testMode {
			return nil
		}
		host, _, err := net.SplitHostPort(address)
		if err != nil || !publicIP(net.ParseIP(host)) {
			return errors.New("address not allowed: " + address)
		}
		return nil
	}
	dial := func(ctx context.Context, network, addr string) (net.Conn, error) {
		if _, ok := proxies.Load(addr); ok {
			return plain.DialContext(ctx, network, addr)
		}
		return checked.DialContext(ctx, network, addr)
	}
	return &http.Client{
		Timeout: 180 * time.Second,
		Transport: &http.Transport{
			Proxy: proxyFor, DialContext: dial, ForceAttemptHTTP2: true,
			TLSHandshakeTimeout: 15 * time.Second, IdleConnTimeout: 90 * time.Second, MaxIdleConns: 8,
		},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) > 0 && via[0].Method != http.MethodGet {
				return http.ErrUseLastResponse // an upload goes where it was sent, nowhere else
			}
			if _, ok := s.httpsURL(req.URL.String()); !ok || len(via) >= 5 {
				return errors.New("redirect not allowed")
			}
			return nil
		},
	}
}

// putProxy uploads a reference image to Higgsfield's presigned storage address
// (/api/put?u=<url>, headers to send in X-Put-Headers as JSON). The browser cannot do this
// itself (CORS), and storage refuses chunked uploads, so the body is read whole and sent
// with its length.
func (s *server) putProxy(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPut {
		writeJSON(w, 405, map[string]string{"error": "PUT only"})
		return
	}
	u, ok := s.httpsURL(r.URL.Query().Get("u"))
	if !ok {
		writeJSON(w, 400, map[string]string{"error": "bad url"})
		return
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, maxBody+1))
	if err != nil || len(body) == 0 || len(body) > maxBody {
		writeJSON(w, 400, map[string]string{"error": "bad upload"})
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPut, u, bytes.NewReader(body))
	if err != nil {
		writeJSON(w, 400, map[string]string{"error": "bad url"})
		return
	}
	req.ContentLength = int64(len(body))
	if hs := r.Header.Get("X-Put-Headers"); hs != "" {
		var m map[string]string
		if json.Unmarshal([]byte(hs), &m) != nil {
			writeJSON(w, 400, map[string]string{"error": "bad body"})
			return
		}
		for k, v := range m {
			switch strings.ToLower(k) {
			case "host", "content-length", "transfer-encoding", "connection", "authorization", "cookie":
				continue // the request decides these itself; no credentials go to storage
			}
			req.Header.Set(k, v)
		}
	}
	req.Header.Set("User-Agent", appName+"/"+appVersion)
	resp, err := s.client.Do(req)
	if err != nil {
		writeJSON(w, 502, map[string]string{"error": err.Error()})
		return
	}
	s.relay(w, resp)
}

// getProxy downloads a generated image (/api/get?u=<url>) for the page.
func (s *server) getProxy(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, 405, map[string]string{"error": "GET only"})
		return
	}
	u, ok := s.httpsURL(r.URL.Query().Get("u"))
	if !ok {
		writeJSON(w, 400, map[string]string{"error": "bad url"})
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, u, nil)
	if err != nil {
		writeJSON(w, 400, map[string]string{"error": "bad url"})
		return
	}
	req.Header.Set("User-Agent", appName+"/"+appVersion)
	resp, err := s.client.Do(req)
	if err != nil {
		writeJSON(w, 502, map[string]string{"error": err.Error()})
		return
	}
	s.relay(w, resp)
}

// relay passes a remote answer back: status, type and at most maxBody bytes.
func (s *server) relay(w http.ResponseWriter, resp *http.Response) {
	defer resp.Body.Close()
	if ct := resp.Header.Get("Content-Type"); ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(resp.StatusCode)
	_, _ = io.Copy(w, io.LimitReader(resp.Body, maxBody))
}

func (s *server) touch() {
	s.mu.Lock()
	s.lastPing = time.Now()
	s.mu.Unlock()
}

func (s *server) stop() {
	s.once.Do(func() { close(s.quit) })
}

// runningInstance tells whether VectorForge already serves this port.
func runningInstance(port int) bool {
	c := &http.Client{Timeout: 800 * time.Millisecond}
	resp, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/api/hello", port))
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	var hello struct {
		App string `json:"app"`
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 4096)).Decode(&hello) == nil && hello.App == appName
}

func fatal(msg string) {
	messageBox(appName, msg)
	os.Exit(1)
}

func main() {
	port := flag.Int("port", defaultPort, "local port")
	noWindow := flag.Bool("no-window", false, "serve only, do not open a window")
	hfMCP := flag.String("hf-mcp", "", "Higgsfield MCP address (tests only; http://127.0.0.1 only)")
	dir := flag.String("data-dir", "", "where the Higgsfield sign-in is kept (tests only)")
	flag.Parse()

	mcpURL := hfDefaultMCP
	if *hfMCP != "" {
		if !strings.HasPrefix(*hfMCP, "http://127.0.0.1:") {
			fatal("-hf-mcp must be a 127.0.0.1 address")
		}
		mcpURL = *hfMCP
	}
	store := dataDir()
	if *dir != "" {
		store = *dir
	}

	// already running: show its window instead of starting a second copy
	if runningInstance(*port) {
		if !*noWindow {
			openWindow(fmt.Sprintf("http://127.0.0.1:%d/", *port))
		}
		return
	}

	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", *port))
	if err != nil { // the port is taken by another program: any free port
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			fatal("VectorForge를 시작하지 못했습니다.\nCould not start VectorForge.\n\n" + err.Error())
		}
	}
	s := &server{
		token:     newToken(),
		port:      ln.Addr().(*net.TCPAddr).Port,
		hf:        newHFLink(mcpURL, store, *hfMCP != ""),
		testMode:  *hfMCP != "",
		noBrowser: *noWindow,
		quit:      make(chan struct{}),
	}
	s.client = s.proxyClient()
	srv := &http.Server{Handler: s.routes(), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			fatal("VectorForge 서버 오류 / VectorForge server error:\n\n" + err.Error())
		}
	}()
	// a browser may try ::1 for "localhost" (the sign-in page returns to localhost) first
	if ln6, err := net.Listen("tcp6", fmt.Sprintf("[::1]:%d", s.port)); err == nil {
		go func() { _ = srv.Serve(ln6) }()
	}
	defer srv.Close()

	appWindow := false
	if !*noWindow {
		appWindow = openWindow(fmt.Sprintf("http://127.0.0.1:%d/", s.port))
	}
	// no page has pinged yet: wait 45 s for an app window, 10 min for a browser tab or tests
	idle := 10 * time.Minute
	if appWindow {
		idle = 45 * time.Second
	}
	started := time.Now()
	tick := time.NewTicker(time.Second)
	defer tick.Stop()
	for {
		select {
		case <-s.quit:
			return
		case now := <-tick.C:
			s.mu.Lock()
			last, bye := s.lastPing, s.byeAt
			s.mu.Unlock()
			switch {
			case !bye.IsZero() && bye.After(last) && now.Sub(bye) > 4*time.Second:
				s.stop() // the window closed (a reload would have pinged again)
			case !last.IsZero() && now.Sub(last) > 3*time.Minute:
				s.stop() // the page went away without saying goodbye
			case last.IsZero() && now.Sub(started) > idle:
				s.stop() // nobody opened the page
			}
		}
	}
}
