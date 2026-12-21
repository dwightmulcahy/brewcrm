package main

import (
	"errors"
	"io"
	"net/mail"
	"os"
	"strings"
	"syscall"
	"unicode"
	"unicode/utf8"
)

const maxSecretBytes = 16384

var secretNames = []string{
	"PB_ADMIN_EMAIL", "PB_ADMIN_PASSWORD", "PB_ENCRYPTION_KEY",
	"CRM_ADMIN_EMAIL", "CRM_ADMIN_PASSWORD", "CRM_TOKEN_ENCRYPTION_KEY", "CRM_TOKEN_PREVIOUS_KEY",
	"BREWFORECAST_WHOLESALE_TOKEN", "LOYVERSE_ACCESS_TOKEN", "GOOGLE_PLACES_API_KEY",
	"GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SMTP_USERNAME", "SMTP_PASSWORD",
}

func readSecretFile(key, path string) (string, error) {
	invalid := errors.New(key + "_FILE must reference a readable, nonempty regular file with one valid UTF-8 line")
	if path == "" {
		return "", invalid
	}
	// Opening in nonblocking mode prevents a misconfigured FIFO from hanging startup.
	f, err := os.OpenFile(path, os.O_RDONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		return "", invalid
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		return "", invalid
	}
	data, err := io.ReadAll(io.LimitReader(f, maxSecretBytes+1))
	if err != nil || len(data) > maxSecretBytes {
		return "", invalid
	}
	value := string(data)
	if strings.HasSuffix(value, "\n") {
		value = strings.TrimSuffix(strings.TrimSuffix(value, "\n"), "\r")
	}
	if !utf8.ValidString(value) || strings.TrimSpace(value) == "" || strings.ContainsFunc(value, unicode.IsControl) {
		return "", invalid
	}
	switch key {
	case "PB_ADMIN_EMAIL", "CRM_ADMIN_EMAIL":
		address, err := mail.ParseAddress(value)
		if err != nil || address.Address != value {
			return "", errors.New(key + "_FILE requires a bare email address")
		}
	case "PB_ADMIN_PASSWORD", "CRM_ADMIN_PASSWORD":
		if utf8.RuneCountInString(value) < 12 {
			return "", errors.New(key + "_FILE requires at least 12 characters")
		}
	case "CRM_TOKEN_ENCRYPTION_KEY", "CRM_TOKEN_PREVIOUS_KEY":
		if len(value) != 32 || strings.IndexFunc(value, func(r rune) bool { return r < 33 || r > 126 }) >= 0 {
			return "", errors.New(key + "_FILE requires 32 printable ASCII characters")
		}
	case "BREWFORECAST_WHOLESALE_TOKEN":
		if len(value) < 32 || strings.ContainsFunc(value, unicode.IsSpace) {
			return "", errors.New(key + "_FILE requires at least 32 bytes without whitespace")
		}
	}
	return value, nil
}

func secretFiles() (map[string]string, error) {
	files := make(map[string]string)
	for _, key := range secretNames {
		if path, ok := os.LookupEnv(key + "_FILE"); ok {
			if _, direct := os.LookupEnv(key); direct {
				return nil, errors.New("set either " + key + " or " + key + "_FILE, not both")
			}
			value, err := readSecretFile(key, path)
			if err != nil {
				return nil, err
			}
			if key == "PB_ENCRYPTION_KEY" {
				// PocketBase's upstream --encryptionEnv interface needs just this key.
				files[key] = value
			} else {
				files[key] = ""
			}
		}
	}
	for _, prefix := range []string{"PB_ADMIN_", "CRM_ADMIN_"} {
		_, emailFile := files[prefix+"EMAIL"]
		_, passFile := files[prefix+"PASSWORD"]
		if (emailFile || passFile) && ((!emailFile && strings.TrimSpace(os.Getenv(prefix+"EMAIL")) == "") ||
			(!passFile && strings.ReplaceAll(os.Getenv(prefix+"PASSWORD"), "\r", "") == "")) {
			return nil, errors.New("set both " + prefix + "EMAIL and " + prefix + "PASSWORD when using credential files")
		}
	}
	return files, nil
}
