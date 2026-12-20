package main

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestStartup(t *testing.T) {
	dir := t.TempDir() + "/a b"
	t.Setenv("DATA_DIR", dir)
	t.Setenv("PB_ADMIN_EMAIL", " A@B.COM\r ")
	t.Setenv("PB_ADMIN_PASSWORD", "1234567890abc\r")
	t.Setenv("PB_ENCRYPTION_KEY", strings.Repeat("a", 32))
	var steps []string
	run := func(a ...string) error { steps = append(steps, strings.Join(a, "|")); return nil }
	serve := func(b string, a, e []string) error { return run(a...) }
	if start(run, serve) == nil {
		t.Fatal("missing directory")
	}
	t.Setenv("DATA_DIR", t.TempDir())
	if start(run, serve) != nil || len(steps) != 3 || !strings.HasPrefix(steps[0], "migrate|up|") || !strings.Contains(steps[1], "a@b.com|1234567890abc|") || !strings.Contains(steps[2], "--http=0.0.0.0:8080") {
		t.Fatal(steps)
	}
	for _, s := range steps {
		if !strings.Contains(s, "--encryptionEnv=PB_ENCRYPTION_KEY") {
			t.Fatal(s)
		}
	}
	for _, at := range []int{1, 2} {
		n := 0
		err := start(func(...string) error {
			n++
			if n == at {
				return errors.New("secret")
			}
			return nil
		}, serve)
		if err == nil || strings.Contains(err.Error(), "secret") || n != at {
			t.Fatal("failure handling")
		}
	}
	t.Setenv("PB_ADMIN_PASSWORD", "short")
	if start(run, serve) == nil {
		t.Fatal("short password")
	}
	t.Setenv("PB_ENCRYPTION_KEY", "bad")
	if start(run, serve) == nil {
		t.Fatal("bad key")
	}
}
func TestHealth(t *testing.T) {
	for _, code := range []int{200, 302, 503} {
		s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if code == 302 {
				w.Header().Set("Location", "/unexpected")
			}
			w.WriteHeader(code)
		}))
		if (check(s.URL) == nil) != (code == 200) {
			t.Fatal(code)
		}
		s.Close()
		if check(s.URL) == nil {
			t.Fatal("offline")
		}
	}
}

func TestCommand(t *testing.T) {
	old, argv := exit, os.Args
	defer func() { exit = old; os.Args = argv }()
	code := 0
	exit = func(c int) { code = c }
	t.Setenv("PORT", "1")
	os.Args = []string{"launcher", "health"}
	main()
	if code != 1 {
		t.Fatal("unreachable health endpoint")
	}
	code = 0
	t.Setenv("PB_ENCRYPTION_KEY", "bad")
	os.Args = []string{"launcher"}
	main()
	if code != 1 {
		t.Fatal("invalid startup")
	}
}
