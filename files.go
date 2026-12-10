package main

// The file browser: VPS Control reads a server's files over SFTP, as an SSH client such as Termius does,
// with a key of its own that the owner adds to a user's authorized_keys on each server. Only reading is
// offered: listing folders, viewing and downloading files.

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/pkg/sftp"
	"golang.org/x/crypto/ssh"
)

const (
	viewLimit   = 2 << 20 // the largest file shown in the browser; larger ones can only be downloaded
	idleTimeout = 3 * time.Minute
	dialTimeout = 10 * time.Second
)

var errHostKeyChanged = errors.New("host key changed")

// sshTarget is how VPS Control logs in to one server, kept in ssh.json in the data directory.
type sshTarget struct {
	User string `json:"user"`
	Port int    `json:"port"`
	// HostKey is the server's key in authorized_keys form, trusted on first connection (as OpenSSH's
	// StrictHostKeyChecking=accept-new), for the address in HostKeyFor.
	HostKey    string `json:"hostKey,omitempty"`
	HostKeyFor string `json:"hostKeyFor,omitempty"`
}

type session struct {
	mu     sync.Mutex
	addr   string
	ssh    *ssh.Client
	sftp   *sftp.Client
	lastAt time.Time
}

type fileService struct {
	hub     *url.URL
	httpc   *http.Client
	dir     string
	signer  ssh.Signer
	pubLine string

	mu       sync.Mutex
	targets  map[string]*sshTarget
	sessions map[string]*session
}

func newFileService(hub *url.URL, dir string) (*fileService, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	signer, err := loadOrCreateKey(filepath.Join(dir, "id_ed25519"))
	if err != nil {
		return nil, err
	}
	s := &fileService{
		hub:      hub,
		httpc:    &http.Client{Timeout: 10 * time.Second},
		dir:      dir,
		signer:   signer,
		pubLine:  strings.TrimSpace(string(ssh.MarshalAuthorizedKey(signer.PublicKey()))) + " vps-control",
		targets:  map[string]*sshTarget{},
		sessions: map[string]*session{},
	}
	if b, err := os.ReadFile(s.targetsPath()); err == nil {
		if err := json.Unmarshal(b, &s.targets); err != nil {
			return nil, fmt.Errorf("read %s: %w", s.targetsPath(), err)
		}
	} else if !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	go s.closeIdle()
	return s, nil
}

func loadOrCreateKey(file string) (ssh.Signer, error) {
	if b, err := os.ReadFile(file); err == nil {
		return ssh.ParsePrivateKey(b)
	} else if !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	_, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return nil, err
	}
	block, err := ssh.MarshalPrivateKey(priv, "vps-control")
	if err != nil {
		return nil, err
	}
	if err := os.WriteFile(file, pem.EncodeToMemory(block), 0o600); err != nil {
		return nil, err
	}
	slog.Info("created the SSH key for the file browser", "file", file)
	return ssh.NewSignerFromKey(priv)
}

func (s *fileService) targetsPath() string { return filepath.Join(s.dir, "ssh.json") }

// saveTargets writes ssh.json; the caller holds s.mu.
func (s *fileService) saveTargets() error {
	b, err := json.MarshalIndent(s.targets, "", "  ")
	if err != nil {
		return err
	}
	tmp := s.targetsPath() + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, s.targetsPath())
}

func (s *fileService) target(id string) (sshTarget, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	t, ok := s.targets[id]
	if !ok {
		return sshTarget{}, false
	}
	return *t, true
}

func (s *fileService) closeIdle() {
	for range time.Tick(time.Minute) {
		s.mu.Lock()
		for id, ss := range s.sessions {
			if ss.mu.TryLock() {
				if ss.sftp != nil && time.Since(ss.lastAt) > idleTimeout {
					ss.close()
					delete(s.sessions, id)
				}
				ss.mu.Unlock()
			}
		}
		s.mu.Unlock()
	}
}

func (ss *session) close() {
	if ss.sftp != nil {
		ss.sftp.Close()
	}
	if ss.ssh != nil {
		ss.ssh.Close()
	}
	ss.sftp, ss.ssh = nil, nil
}

func (s *fileService) drop(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if ss, ok := s.sessions[id]; ok {
		ss.mu.Lock()
		ss.close()
		ss.mu.Unlock()
		delete(s.sessions, id)
	}
}

// client returns an SFTP client for the system, connecting when there is none for its address.
func (s *fileService) client(id, host string) (*sftp.Client, error) {
	t, ok := s.target(id)
	if !ok {
		return nil, errNotConfigured
	}
	addr := net.JoinHostPort(host, strconv.Itoa(t.Port))
	s.mu.Lock()
	ss, ok := s.sessions[id]
	if !ok {
		ss = &session{}
		s.sessions[id] = ss
	}
	s.mu.Unlock()

	ss.mu.Lock()
	defer ss.mu.Unlock()
	if ss.sftp != nil && ss.addr == addr+"/"+t.User {
		ss.lastAt = time.Now()
		return ss.sftp, nil
	}
	ss.close()
	cfg := &ssh.ClientConfig{
		User:            t.User,
		Auth:            []ssh.AuthMethod{ssh.PublicKeys(s.signer)},
		HostKeyCallback: s.checkHostKey(id, addr),
		Timeout:         dialTimeout,
	}
	sc, err := ssh.Dial("tcp", addr, cfg)
	if err != nil {
		return nil, err
	}
	fc, err := sftp.NewClient(sc)
	if err != nil {
		sc.Close()
		return nil, fmt.Errorf("start sftp: %w", err)
	}
	ss.ssh, ss.sftp, ss.addr, ss.lastAt = sc, fc, addr+"/"+t.User, time.Now()
	return fc, nil
}

func (s *fileService) checkHostKey(id, addr string) ssh.HostKeyCallback {
	return func(_ string, _ net.Addr, key ssh.PublicKey) error {
		line := strings.TrimSpace(string(ssh.MarshalAuthorizedKey(key)))
		s.mu.Lock()
		defer s.mu.Unlock()
		t, ok := s.targets[id]
		if !ok {
			return errNotConfigured
		}
		if t.HostKey == "" || t.HostKeyFor != addr {
			t.HostKey, t.HostKeyFor = line, addr
			if err := s.saveTargets(); err != nil {
				return err
			}
			slog.Info("trusted a server's SSH host key", "system", id, "addr", addr, "type", key.Type())
			return nil
		}
		if t.HostKey != line {
			return errHostKeyChanged
		}
		return nil
	}
}

var errNotConfigured = errors.New("not configured")

// systemHost asks the hub for the system with the caller's own token, so the hub decides who may see it.
func (s *fileService) systemHost(r *http.Request, id string) (string, int, error) {
	u := s.hub.JoinPath("/api/collections/systems/records/", id)
	u.RawQuery = "fields=id,host"
	var rec struct {
		Host string `json:"host"`
	}
	code, err := s.hubGet(r, u.String(), &rec)
	if err != nil {
		return "", code, err
	}
	if rec.Host == "" {
		return "", http.StatusConflict, errors.New("máy chưa có địa chỉ")
	}
	return rec.Host, 0, nil
}

// signedIn checks the caller's token with the hub.
func (s *fileService) signedIn(r *http.Request) (int, error) {
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, s.hub.JoinPath("/api/collections/users/auth-refresh").String(), nil)
	if err != nil {
		return http.StatusInternalServerError, err
	}
	req.Header.Set("Authorization", r.Header.Get("Authorization"))
	res, err := s.httpc.Do(req)
	if err != nil {
		return http.StatusBadGateway, err
	}
	io.Copy(io.Discard, res.Body)
	res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return http.StatusUnauthorized, errors.New("chưa đăng nhập")
	}
	return 0, nil
}

func (s *fileService) hubGet(r *http.Request, u string, out any) (int, error) {
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, u, nil)
	if err != nil {
		return http.StatusInternalServerError, err
	}
	req.Header.Set("Authorization", r.Header.Get("Authorization"))
	res, err := s.httpc.Do(req)
	if err != nil {
		return http.StatusBadGateway, err
	}
	defer res.Body.Close()
	switch {
	case res.StatusCode == http.StatusOK:
		return 0, json.NewDecoder(res.Body).Decode(out)
	case res.StatusCode == http.StatusUnauthorized || res.StatusCode == http.StatusForbidden:
		return http.StatusUnauthorized, errors.New("chưa đăng nhập")
	case res.StatusCode == http.StatusNotFound:
		// PocketBase answers 404 both for a missing record and for one the caller may not see
		return http.StatusNotFound, errors.New("không thấy máy này")
	default:
		return http.StatusBadGateway, fmt.Errorf("hub trả về %d", res.StatusCode)
	}
}

type apiError struct {
	Code  string `json:"code"`
	Error string `json:"error"`
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, status int, code string, err error) {
	writeJSON(w, status, apiError{Code: code, Error: err.Error()})
}

// sshFail turns a connection or SFTP error into an answer the client can act on.
func sshFail(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, errNotConfigured):
		fail(w, http.StatusConflict, "not_configured", errors.New("chưa cài đặt SSH cho máy này"))
	case errors.Is(err, errHostKeyChanged):
		fail(w, http.StatusBadGateway, "host_key", errors.New("khoá SSH của máy đã đổi so với lần kết nối trước"))
	case strings.Contains(err.Error(), "unable to authenticate"):
		fail(w, http.StatusBadGateway, "auth", errors.New("máy không nhận khoá của VPS Control: hãy thêm khoá vào authorized_keys của user này"))
	case errors.Is(err, fs.ErrNotExist):
		fail(w, http.StatusNotFound, "not_found", errors.New("không có đường dẫn này"))
	case errors.Is(err, fs.ErrPermission):
		fail(w, http.StatusForbidden, "permission", errors.New("user này không có quyền đọc"))
	default:
		var ne net.Error
		var oe *net.OpError
		if errors.As(err, &ne) || errors.As(err, &oe) {
			fail(w, http.StatusBadGateway, "dial", fmt.Errorf("không kết nối được cổng SSH: %v", err))
			return
		}
		fail(w, http.StatusBadGateway, "ssh", err)
	}
}

// isConnErr reports whether err means the session is gone, rather than an answer about a path.
func isConnErr(err error) bool {
	if errors.Is(err, fs.ErrNotExist) || errors.Is(err, fs.ErrPermission) {
		return false
	}
	var st *sftp.StatusError
	return !errors.As(err, &st)
}

type entry struct {
	Name    string `json:"name"`
	Dir     bool   `json:"dir"`
	Link    bool   `json:"link,omitempty"`
	Size    int64  `json:"size"`
	Mode    string `json:"mode"`
	ModTime int64  `json:"modTime"`
}

func (s *fileService) handler() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /vpsc/key", func(w http.ResponseWriter, r *http.Request) {
		if code, err := s.signedIn(r); err != nil {
			fail(w, code, "auth_hub", err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"publicKey": s.pubLine})
	})

	mux.HandleFunc("GET /vpsc/systems/{id}/ssh", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if _, code, err := s.systemHost(r, id); err != nil {
			fail(w, code, "hub", err)
			return
		}
		t, ok := s.target(id)
		writeJSON(w, http.StatusOK, map[string]any{"configured": ok, "user": t.User, "port": t.Port, "hostKey": t.HostKey})
	})

	mux.HandleFunc("PUT /vpsc/systems/{id}/ssh", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if _, code, err := s.systemHost(r, id); err != nil {
			fail(w, code, "hub", err)
			return
		}
		var in struct {
			User string `json:"user"`
			Port int    `json:"port"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&in); err != nil {
			fail(w, http.StatusBadRequest, "input", err)
			return
		}
		in.User = strings.TrimSpace(in.User)
		if in.Port == 0 {
			in.Port = 22
		}
		if in.User == "" || strings.ContainsAny(in.User, " @:/") || in.Port < 1 || in.Port > 65535 {
			fail(w, http.StatusBadRequest, "input", errors.New("user hoặc cổng không hợp lệ"))
			return
		}
		s.mu.Lock()
		t, ok := s.targets[id]
		if !ok {
			t = &sshTarget{}
			s.targets[id] = t
		}
		t.User, t.Port = in.User, in.Port
		err := s.saveTargets()
		s.mu.Unlock()
		if err != nil {
			fail(w, http.StatusInternalServerError, "save", err)
			return
		}
		s.drop(id)
		writeJSON(w, http.StatusOK, map[string]any{"configured": true, "user": t.User, "port": t.Port})
	})

	// Forgetting the host key lets the next connection trust the server's new key, after the owner has
	// checked that the server was reinstalled rather than impersonated.
	mux.HandleFunc("DELETE /vpsc/systems/{id}/hostkey", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if _, code, err := s.systemHost(r, id); err != nil {
			fail(w, code, "hub", err)
			return
		}
		s.mu.Lock()
		var err error
		if t, ok := s.targets[id]; ok {
			t.HostKey, t.HostKeyFor = "", ""
			err = s.saveTargets()
		}
		s.mu.Unlock()
		if err != nil {
			fail(w, http.StatusInternalServerError, "save", err)
			return
		}
		s.drop(id)
		w.WriteHeader(http.StatusNoContent)
	})

	mux.HandleFunc("GET /vpsc/systems/{id}/ls", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		host, code, err := s.systemHost(r, id)
		if err != nil {
			fail(w, code, "hub", err)
			return
		}
		var out map[string]any
		err = s.withClient(id, host, func(c *sftp.Client) error {
			p, err := cleanPath(c, r.URL.Query().Get("path"))
			if err != nil {
				return err
			}
			infos, err := c.ReadDir(p)
			if err != nil {
				return err
			}
			list := make([]entry, 0, len(infos))
			for _, fi := range infos {
				e := entry{Name: fi.Name(), Dir: fi.IsDir(), Size: fi.Size(), Mode: fi.Mode().String(), ModTime: fi.ModTime().UnixMilli()}
				if fi.Mode()&fs.ModeSymlink != 0 {
					e.Link = true
					if target, err := c.Stat(path.Join(p, fi.Name())); err == nil {
						e.Dir = target.IsDir()
					}
				}
				list = append(list, e)
			}
			sort.Slice(list, func(i, j int) bool { return list[i].Name < list[j].Name })
			out = map[string]any{"path": p, "entries": list}
			return nil
		})
		if err != nil {
			sshFail(w, err)
			return
		}
		writeJSON(w, http.StatusOK, out)
	})

	mux.HandleFunc("GET /vpsc/systems/{id}/read", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		host, code, err := s.systemHost(r, id)
		if err != nil {
			fail(w, code, "hub", err)
			return
		}
		download := r.URL.Query().Get("download") == "1"
		var f *sftp.File
		var fi fs.FileInfo
		err = s.withClient(id, host, func(c *sftp.Client) error {
			p, err := cleanPath(c, r.URL.Query().Get("path"))
			if err != nil {
				return err
			}
			if f, err = c.Open(p); err != nil {
				return err
			}
			if fi, err = f.Stat(); err != nil {
				f.Close()
				return err
			}
			return nil
		})
		if err != nil {
			sshFail(w, err)
			return
		}
		defer f.Close()
		if fi.IsDir() {
			fail(w, http.StatusBadRequest, "is_dir", errors.New("đây là thư mục"))
			return
		}
		if !download && fi.Size() > viewLimit {
			fail(w, http.StatusRequestEntityTooLarge, "too_large", errors.New("tệp lớn quá để xem, hãy tải về"))
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Type", "application/octet-stream")
		if download {
			w.Header().Set("Content-Disposition", "attachment; filename*=UTF-8''"+url.PathEscape(fi.Name()))
		}
		http.ServeContent(w, r, "", fi.ModTime(), f)
	})

	return mux
}

// withClient runs fn with the system's SFTP client, and once more on a fresh connection when the
// cached one turns out to be closed (the server restarted, or the network dropped).
func (s *fileService) withClient(id, host string, fn func(*sftp.Client) error) error {
	for attempt := 0; ; attempt++ {
		c, err := s.client(id, host)
		if err != nil {
			return err
		}
		err = fn(c)
		if err == nil || attempt > 0 || !isConnErr(err) {
			return err
		}
		s.drop(id)
	}
}

// cleanPath resolves the requested path; an empty one is the user's home folder.
func cleanPath(c *sftp.Client, p string) (string, error) {
	if p == "" {
		return c.Getwd()
	}
	if !strings.HasPrefix(p, "/") {
		return "", fmt.Errorf("%w: want an absolute path", fs.ErrInvalid)
	}
	return path.Clean(p), nil
}
