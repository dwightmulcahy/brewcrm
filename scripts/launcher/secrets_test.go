package main

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
	"syscall"
	"testing"
)

func secretFixture(t *testing.T, content string) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), "fixture")
	if err := os.WriteFile(p, []byte(content), 0600); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestReadSecretFiles(t *testing.T) {
	fifo := filepath.Join(t.TempDir(), "fifo")
	if err := syscall.Mkfifo(fifo, 0600); err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{"", t.TempDir(), t.TempDir() + "/absent", fifo,
		secretFixture(t, ""), secretFixture(t, " \r\n"), secretFixture(t, "one\ntwo"),
		secretFixture(t, "\xff"), secretFixture(t, "one\x00"), secretFixture(t, strings.Repeat("a", maxSecretBytes+1))} {
		if _, err := readSecretFile("SMTP_PASSWORD", p); err == nil {
			t.Fatal("accepted invalid secret file")
		}
	}
	for _, c := range []struct {
		key, value string
		valid      bool
	}{
		{"PB_ADMIN_EMAIL", "Example@brewery.test", true},
		{"CRM_ADMIN_EMAIL", "Example <owner@brewery.test>", false},
		{"PB_ADMIN_EMAIL", "not an email", false},
		{"PB_ADMIN_PASSWORD", "morethan12-characters", true},
		{"CRM_ADMIN_PASSWORD", "short", false},
		{"CRM_TOKEN_ENCRYPTION_KEY", strings.Repeat("a", 32), true},
		{"CRM_TOKEN_PREVIOUS_KEY", strings.Repeat("a", 31), false},
		{"CRM_TOKEN_ENCRYPTION_KEY", strings.Repeat("a", 31) + " ", false},
		{"BREWFORECAST_WHOLESALE_TOKEN", strings.Repeat("a", 35), true},
		{"BREWFORECAST_WHOLESALE_TOKEN", strings.Repeat("a", 35) + " b", false},
		{"BREWFORECAST_WHOLESALE_TOKEN", "short", false},
		{"SMTP_PASSWORD", " x x ", true},
		{"SMTP_PASSWORD", "no-control\t", false},
		{"SMTP_PASSWORD", strings.Repeat("x", maxSecretBytes-3), true},
	} {
		p := secretFixture(t, c.value+"\r\n")
		v, err := readSecretFile(c.key, p)
		if c.valid && (err != nil || v != c.value) || !c.valid && err == nil {
			t.Fatalf("unexpected result for %s (expected valid: %t)", c.key, c.valid)
		}
		if err != nil && strings.Contains(err.Error(), p) {
			t.Fatal("error exposed the filename")
		}
	}
}

func TestStartWithCredentialFiles(t *testing.T) {
	t.Setenv("DATA_DIR", t.TempDir())
	t.Setenv("PB_ADMIN_EMAIL_FILE", secretFixture(t, "owner@brewery.test\n"))
	t.Setenv("PB_ADMIN_PASSWORD_FILE", secretFixture(t, "Brew-pw-2027-strong!\n"))
	t.Setenv("PB_ENCRYPTION_KEY_FILE", secretFixture(t, strings.Repeat("x", 32)))
	t.Setenv("LOYVERSE_ACCESS_TOKEN_FILE", secretFixture(t, "loyverse-file-fixture\n"))
	n := 0
	err := start(func(args ...string) error {
		n++
		if !slices.Contains(args, "--encryptionEnv=PB_ENCRYPTION_KEY") ||
			!slices.Contains(args, "migrate") || strings.Contains(strings.Join(args, " "), "Brew-pw") {
			t.Fatal("unexpected migration invocation")
		}
		return nil
	}, func(_ string, args, environment []string) error {
		n++
		if slices.Contains(args, "superuser") || !slices.Contains(environment, "PB_ENCRYPTION_KEY="+strings.Repeat("x", 32)) {
			t.Fatal("wrong launcher command or PocketBase encryption setup")
		}
		for _, x := range environment {
			for _, key := range []string{"LOYVERSE_ACCESS_TOKEN", "PB_ADMIN_EMAIL", "PB_ADMIN_PASSWORD"} {
				if strings.HasPrefix(x, key+"=") {
					t.Fatal("a file credential leaked into the process environment", key)
				}
			}
		}
		return nil
	})
	if n != 2 || err != nil || os.Getenv("PB_ENCRYPTION_KEY") != "" {
		t.Fatalf("file-based startup failed: %v", err)
	}
	t.Setenv("LOYVERSE_ACCESS_TOKEN", "")
	if start(nil, nil) == nil {
		t.Fatal("a conflicting empty env property was accepted")
	}
}

func TestRejectInvalidSecretBeforeDatabaseWrites(t *testing.T) {
	t.Run("missing file", func(t *testing.T) {
		t.Setenv("SMTP_PASSWORD_FILE", "/missing-file-must-not-be-disclosed")
		if err := start(nil, nil); err == nil || strings.Contains(err.Error(), "/missing-file") {
			t.Fatal("missing required file did not fail closed or leaked its path")
		}
	})
	t.Run("missing administrator counterpart", func(t *testing.T) {
		t.Setenv("CRM_ADMIN_PASSWORD_FILE", secretFixture(t, "Brew-pw-2027-strong!"))
		if start(nil, nil) == nil {
			t.Fatal("partial CRM administrator file configuration allowed")
		}
	})
	t.Run("bad PocketBase key length", func(t *testing.T) {
		t.Setenv("PB_ENCRYPTION_KEY_FILE", secretFixture(t, "short"))
		if start(nil, nil) == nil {
			t.Fatal("invalid PocketBase key")
		}
	})
}
