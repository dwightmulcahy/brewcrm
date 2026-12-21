package main

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"syscall"
	"time"
)

const binary = "/app/pocketbase"

func env(key, fallback string) string {
	if s := os.Getenv(key); s != "" {
		return s
	}
	return fallback
}

func check(url string) error {
	client := http.Client{Timeout: 2 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	r, err := client.Get(url)
	if err != nil {
		return err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return errors.New("unhealthy")
	}
	return nil
}

func start(run func(...string) error, serve func(string, []string, []string) error) error {
	files, err := secretFiles()
	if err != nil {
		return err
	}
	dir := env("DATA_DIR", "/data")
	args := []string{"--dir=" + dir}
	key := os.Getenv("PB_ENCRYPTION_KEY")
	if fileKey, ok := files["PB_ENCRYPTION_KEY"]; ok {
		key = fileKey
	}
	if key != "" {
		if len(key) != 32 || strings.IndexFunc(key, func(r rune) bool { return r > 127 }) >= 0 {
			return errors.New("PB_ENCRYPTION_KEY requires 32 ASCII characters")
		}
		args = append(args, "--encryptionEnv=PB_ENCRYPTION_KEY")
	}
	email := strings.ToLower(strings.TrimSpace(strings.ReplaceAll(os.Getenv("PB_ADMIN_EMAIL"), "\r", "")))
	password := strings.ReplaceAll(os.Getenv("PB_ADMIN_PASSWORD"), "\r", "")
	if password != "" && len([]rune(password)) < 12 {
		return errors.New("PB_ADMIN_PASSWORD requires at least 12 characters")
	}
	_, emailFile := files["PB_ADMIN_EMAIL"]
	_, passwordFile := files["PB_ADMIN_PASSWORD"]
	if !emailFile {
		os.Setenv("PB_ADMIN_EMAIL", email)
	}
	if !passwordFile {
		os.Setenv("PB_ADMIN_PASSWORD", password)
	}
	// Only the upstream PocketBase encryption key is transported in the child
	// environment. All other file-based credentials stay in their mounts.
	if _, ok := files["PB_ENCRYPTION_KEY"]; ok {
		os.Setenv("PB_ENCRYPTION_KEY", key)
		defer os.Unsetenv("PB_ENCRYPTION_KEY")
	}
	f, err := os.CreateTemp(dir, ".write-test-")
	if err != nil {
		return fmt.Errorf("data directory not writable by uid %d: %w", os.Getuid(), err)
	}
	f.Close()
	if err = os.Remove(f.Name()); err != nil {
		return err
	}
	common := append(args, "--migrationsDir=/app/pb_migrations", "--hooksDir=/app/pb_hooks", "--publicDir=/app/pb_public")
	if run(append([]string{"migrate", "up"}, common...)...) != nil {
		return errors.New("migration failed")
	}
	if !emailFile && !passwordFile && email != "" && password != "" && run(append([]string{"superuser", "upsert", email, password}, args...)...) != nil {
		return errors.New("admin setup failed")
	}
	return serve(binary, append([]string{binary, "serve", "--http=0.0.0.0:" + env("PORT", "8080"), "--hooksWatch=false", "--hooksPool=" + env("PB_HOOKS_POOL", "4")}, common...), os.Environ())
}

var exit = os.Exit

func main() {
	var err error
	if len(os.Args) == 2 && os.Args[1] == "health" {
		err = check("http://127.0.0.1:" + env("PORT", "8080") + "/health")
	} else {
		err = start(func(args ...string) error { return exec.Command(binary, args...).Run() }, syscall.Exec)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		exit(1)
	}
}
