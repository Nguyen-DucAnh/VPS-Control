// Command vps-control serves the macOS-style dashboard and proxies its API calls to a Beszel hub,
// so the browser talks to one origin and the hub can stay bound to 127.0.0.1.
package main

import (
	"embed"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path"
	"strings"
	"time"
)

//go:embed all:web/dist
var dist embed.FS

var version = "dev"

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func main() {
	listen := flag.String("listen", env("LISTEN", "127.0.0.1:18092"), "address to serve on")
	hub := flag.String("hub", env("HUB_URL", "http://127.0.0.1:18091"), "Beszel hub URL")
	// systemd sets STATE_DIRECTORY from the unit's StateDirectory=
	data := flag.String("data", env("DATA_DIR", firstOf(os.Getenv("STATE_DIRECTORY"), "data")), "folder for the file browser's SSH key and settings")
	showVersion := flag.Bool("version", false, "print the version and exit")
	flag.Parse()

	if *showVersion {
		fmt.Println(version)
		return
	}

	handler, err := newHandler(*hub, *data)
	if err != nil {
		slog.Error("bad hub URL", "hub", *hub, "err", err)
		os.Exit(2)
	}

	srv := &http.Server{
		Addr:              *listen,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
	}
	slog.Info("vps-control listening", "addr", *listen, "hub", *hub, "version", version)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		slog.Error("server stopped", "err", err)
		os.Exit(1)
	}
}

// firstOf returns the first of a colon-separated list, or fallback when it is empty.
func firstOf(list, fallback string) string {
	if first, _, _ := strings.Cut(list, ":"); first != "" {
		return first
	}
	return fallback
}

func newHandler(hubURL, dataDir string) (http.Handler, error) {
	target, err := url.Parse(hubURL)
	if err != nil || target.Scheme == "" || target.Host == "" {
		return nil, errors.New("want a URL such as http://127.0.0.1:18091")
	}

	proxy := &httputil.ReverseProxy{
		Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(target)
			r.SetXForwarded()
		},
		// PocketBase's realtime API is a server-sent event stream: pass each event on at once.
		FlushInterval: -1,
	}

	static, err := fs.Sub(dist, "web/dist")
	if err != nil {
		return nil, err
	}
	files := http.FileServerFS(static)

	mux := http.NewServeMux()
	mux.Handle("/api/", proxy)
	if fsvc, err := newFileService(target, dataDir); err != nil {
		slog.Warn("the file browser is off", "data", dataDir, "err", err)
		mux.HandleFunc("/vpsc/", func(w http.ResponseWriter, _ *http.Request) {
			fail(w, http.StatusServiceUnavailable, "off", fmt.Errorf("trình xem tệp đang tắt: %v", err))
		})
	} else {
		mux.Handle("/vpsc/", fsvc.handler())
	}
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		p := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if p == "" {
			p = "index.html"
		}
		if _, err := fs.Stat(static, p); err != nil {
			// an unknown path is the single-page app's, not a missing file
			r.URL.Path = "/"
		}
		if strings.HasPrefix(p, "assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
		files.ServeHTTP(w, r)
	})
	return securityHeaders(mux), nil
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "same-origin")
		h.Set("X-Frame-Options", "DENY")
		next.ServeHTTP(w, r)
	})
}
