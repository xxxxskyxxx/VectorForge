//go:build windows

// Windows parts of VectorForge.exe: the app window, the default browser, the Illustrator
// panel install, the encrypted Higgsfield sign-in (DPAPI) and error boxes.
//
// NOTE (source recovery, 2026-12-25): rewritten from the delivered v1.6 binary (function list,
// constants, messages) and the change history; the DPAPI, openURL and dataDir parts are the
// original text.
package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"unsafe"
)

const createNoWindow = 0x08000000

// sysExe gives the full path of a Windows system program, so that a file of the same name
// planted in the working folder or on PATH is never run in its place.
func sysExe(name string) string {
	root := os.Getenv("SystemRoot")
	if root == "" {
		root = `C:\Windows`
	}
	return filepath.Join(root, "System32", name)
}

// browserCandidates lists Edge first (it ships with Windows), then Chrome.
func browserCandidates() []string {
	var out []string
	add := func(base, rel string) {
		if base != "" {
			out = append(out, filepath.Join(base, rel))
		}
	}
	for _, rel := range []string{`Microsoft\Edge\Application\msedge.exe`, `Google\Chrome\Application\chrome.exe`} {
		add(os.Getenv("ProgramFiles(x86)"), rel)
		add(os.Getenv("ProgramFiles"), rel)
		add(os.Getenv("LOCALAPPDATA"), rel)
	}
	return out
}

// openWindow opens the page as an app window (no tabs or address bar) with its own browser
// profile, so it behaves like a program. Without Edge or Chrome it opens the default browser
// and returns false.
func openWindow(url string) bool {
	profile := filepath.Join(dataDir(), "Browser")
	for _, exe := range browserCandidates() {
		if _, err := os.Stat(exe); err != nil {
			continue
		}
		cmd := exec.Command(exe,
			"--app="+url,
			"--user-data-dir="+profile,
			"--window-size=1400,920",
			"--no-first-run",
			"--no-default-browser-check",
			// the page's pings must keep running while the window is in the background
			"--disable-background-timer-throttling",
			"--disable-renderer-backgrounding",
			"--disable-backgrounding-occluded-windows",
			"--disable-features=Translate",
		)
		if cmd.Start() == nil {
			go func() { _ = cmd.Wait() }()
			return true
		}
	}
	_ = openURL(url)
	return false
}

// openURL opens a page in the default browser, where the person is usually already signed in
// to higgsfield.ai.
func openURL(u string) error {
	cmd := exec.Command(sysExe("rundll32.exe"), "url.dll,FileProtocolHandler", u)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	return cmd.Start()
}

func dataDir() string {
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		base, _ = os.UserConfigDir()
	}
	return filepath.Join(base, appName)
}

// installPlugin copies the embedded panel to %APPDATA%\Adobe\CEP\extensions and allows
// unsigned panels (PlayerDebugMode) for CEP 9–13. No administrator rights are needed.
func installPlugin(fsys fs.FS) (string, error) {
	appdata := os.Getenv("APPDATA")
	if appdata == "" {
		return "", errors.New("APPDATA 폴더를 찾지 못했습니다")
	}
	dest := filepath.Join(appdata, "Adobe", "CEP", "extensions", "com.vectorforge.panel")
	if err := os.RemoveAll(dest); err != nil {
		return "", fmt.Errorf("이전 패널을 지우지 못했습니다 (일러스트레이터를 닫고 다시 시도하세요): %v", err)
	}
	const root = "plugin/com.vectorforge.panel"
	err := fs.WalkDir(fsys, root, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		target := filepath.Join(dest, filepath.FromSlash(strings.TrimPrefix(strings.TrimPrefix(p, root), "/")))
		if strings.HasPrefix(d.Name(), ".") { // never a developer's .debug or other hidden file
			if d.IsDir() {
				return fs.SkipDir
			}
			return nil
		}
		if d.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		b, err := fs.ReadFile(fsys, p)
		if err != nil {
			return err
		}
		return os.WriteFile(target, b, 0o644)
	})
	if err != nil {
		return "", fmt.Errorf("패널 파일을 쓰지 못했습니다: %v", err)
	}
	for v := 9; v <= 13; v++ {
		cmd := exec.Command(sysExe("reg.exe"), "add", fmt.Sprintf(`HKCU\Software\Adobe\CSXS.%d`, v), "/v", "PlayerDebugMode", "/t", "REG_SZ", "/d", "1", "/f")
		cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
		if err := cmd.Run(); err != nil {
			return dest, fmt.Errorf("패널은 복사했지만 PlayerDebugMode 설정에 실패했습니다: %v", err)
		}
	}
	return dest, nil
}

// The Higgsfield sign-in is stored encrypted with DPAPI: only this Windows user on this PC
// can read it back.
type dataBlob struct {
	size uint32
	data *byte
}

func blobOf(b []byte) *dataBlob {
	if len(b) == 0 {
		return &dataBlob{}
	}
	return &dataBlob{size: uint32(len(b)), data: &b[0]}
}

var (
	crypt32       = syscall.NewLazyDLL("crypt32.dll")
	procProtect   = crypt32.NewProc("CryptProtectData")
	procUnprotect = crypt32.NewProc("CryptUnprotectData")
	procLocalFree = syscall.NewLazyDLL("kernel32.dll").NewProc("LocalFree")
	dpapiEntropy  = []byte("VectorForge/higgsfield/1")
	storeMagic    = []byte("VFD1")
	errNotOurs    = errors.New("not a VectorForge store")
)

const cryptprotectUIForbidden = 0x1

func dpapi(proc *syscall.LazyProc, in []byte) ([]byte, error) {
	var out dataBlob
	inb, ent := blobOf(in), blobOf(dpapiEntropy)
	r, _, err := proc.Call(uintptr(unsafe.Pointer(inb)), 0, uintptr(unsafe.Pointer(ent)), 0, 0, cryptprotectUIForbidden, uintptr(unsafe.Pointer(&out)))
	runtime.KeepAlive(in)
	runtime.KeepAlive(inb)
	runtime.KeepAlive(ent)
	if r == 0 {
		return nil, err
	}
	defer procLocalFree.Call(uintptr(unsafe.Pointer(out.data)))
	res := make([]byte, out.size)
	copy(res, unsafe.Slice(out.data, out.size))
	return res, nil
}

func protect(plain []byte) ([]byte, error) {
	enc, err := dpapi(procProtect, plain)
	if err != nil {
		return nil, err
	}
	return append(append([]byte{}, storeMagic...), enc...), nil
}

func unprotect(b []byte) ([]byte, error) {
	if len(b) < len(storeMagic) || string(b[:len(storeMagic)]) != string(storeMagic) {
		return nil, errNotOurs
	}
	return dpapi(procUnprotect, b[len(storeMagic):])
}

func messageBox(title, text string) {
	t, _ := syscall.UTF16PtrFromString(title)
	m, _ := syscall.UTF16PtrFromString(text)
	const mbIconError = 0x10
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), mbIconError)
}
