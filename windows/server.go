// Doc2MD: τοπικός server που δίνει την οθόνη (φάκελος web) στο παράθυρο του προγράμματος.
// Ακούει μόνο στο 127.0.0.1 και απαντά μόνο σε διεύθυνση με το τυχαίο κλειδί της εκτέλεσης.
package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"doc2md"
)

var types = map[string]string{
	".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8", ".png": "image/png", ".wasm": "application/wasm",
}

func dataDir() string {
	d, err := os.UserCacheDir()
	if err != nil {
		d = os.TempDir()
	}
	d = filepath.Join(d, "Doc2MD")
	_ = os.MkdirAll(d, 0o755)
	return d
}

func start() (string, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", err
	}
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	host, prefix := ln.Addr().String(), "/"+hex.EncodeToString(b)+"/"
	web, _ := fs.Sub(doc2md.Files, "web")
	static := http.StripPrefix(prefix, http.FileServer(http.FS(web)))

	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host || !strings.HasPrefix(r.URL.Path, prefix) {
			http.NotFound(w, r)
			return
		}
		path := strings.TrimPrefix(r.URL.Path, prefix)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		if name, ok := strings.CutPrefix(path, "api/"); ok {
			if r.Method != http.MethodPost {
				http.Error(w, "", http.StatusMethodNotAllowed)
				return
			}
			api(w, r, name)
			return
		}
		// Η οθόνη δεν μπορεί να στείλει τίποτα έξω από τον υπολογιστή.
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' data: blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'")
		ext := filepath.Ext(path)
		if path == "" {
			ext = ".html"
		}
		if t := types[ext]; t != "" {
			w.Header().Set("Content-Type", t)
		} else {
			w.Header().Set("Content-Type", "application/octet-stream")
		}
		static.ServeHTTP(w, r)
	})
	go func() { _ = http.Serve(ln, h) }()
	return "http://" + host + prefix + "?native", nil
}

func api(w http.ResponseWriter, r *http.Request, name string) {
	var in struct{ Name, Text, URL, Lang string }
	out := map[string]any{"ok": true}
	fail := func(err error) { out = map[string]any{"error": err.Error()} }
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		http.Error(w, "", http.StatusBadRequest)
		return
	}
	langFile := filepath.Join(dataDir(), "lang.txt")
	switch name {
	case "save":
		p, err := saveDialog(cleanName(in.Name))
		if err == nil && p != "" {
			err = os.WriteFile(p, []byte(in.Text), 0o644)
		}
		if err != nil {
			fail(err)
		} else {
			out["saved"] = p != ""
		}
	case "open":
		if in.URL == "https://kidmedia.eu" || strings.HasPrefix(in.URL, "https://kidmedia.eu/") {
			openURL(in.URL)
		}
	case "lang":
		if in.Lang != "" {
			if len(in.Lang) == 2 {
				_ = os.WriteFile(langFile, []byte(in.Lang), 0o644)
			}
		} else if b, err := os.ReadFile(langFile); err == nil {
			out["lang"] = strings.TrimSpace(string(b))
		}
	default:
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(out)
}

// Βγάζει τους χαρακτήρες που δεν επιτρέπουν τα Windows σε όνομα αρχείου.
func cleanName(s string) string {
	s = strings.Map(func(r rune) rune {
		if r < 32 || strings.ContainsRune(`<>:"/\|?*`, r) {
			return ' '
		}
		return r
	}, s)
	s = strings.TrimSpace(s)
	if r := []rune(strings.TrimSuffix(s, ".md")); len(r) > 120 {
		s = string(r[:120]) + ".md"
	}
	if s == "" || s == ".md" {
		s = "document.md"
	}
	return s
}
