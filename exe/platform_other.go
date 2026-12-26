//go:build !windows

package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
)

// Outside Windows (used for testing) the app opens in the default browser.
func openWindow(url string) bool {
	_ = openURL(url)
	return false
}

func openURL(u string) error {
	name := "xdg-open"
	if runtime.GOOS == "darwin" {
		name = "open"
	}
	return exec.Command(name, u).Start()
}

func dataDir() string {
	base, err := os.UserConfigDir()
	if err != nil {
		base = os.TempDir()
	}
	return filepath.Join(base, appName)
}

// No DPAPI here: the file is written readable by this user only (0600).
var storeMagic = []byte("VFP1")

func protect(plain []byte) ([]byte, error) {
	return append(append([]byte{}, storeMagic...), plain...), nil
}

func unprotect(b []byte) ([]byte, error) {
	if len(b) < len(storeMagic) || string(b[:len(storeMagic)]) != string(storeMagic) {
		return nil, errors.New("not a VectorForge store")
	}
	return b[len(storeMagic):], nil
}

func installPlugin(fs.FS) (string, error) {
	return "", errors.New("플러그인 설치는 Windows용 VectorForge.exe에서만 됩니다")
}

func messageBox(title, text string) {
	fmt.Fprintln(os.Stderr, title+": "+text)
}
