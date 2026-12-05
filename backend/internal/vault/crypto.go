package vault

// Envelope encryption, in the smallest form that is still correct.
//
//   passphrase --Argon2id(salt)--> KEK (32 bytes, memory only)
//   random DEK (32 bytes) --AES-256-GCM(KEK)--> wrapped_dek  (stored in SQLite)
//   file bytes            --AES-256-GCM(DEK)--> blob          (stored on disk)
//
// The passphrase is never stored. Losing it (with no recovery key) means the
// files cannot be read — that is stated in the UI on purpose.

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"errors"
	"os"
	"path/filepath"

	"golang.org/x/crypto/argon2"
)

const (
	keyLen  = 32
	saltLen = 16
)

var (
	ErrBadPassphrase = errors.New("vault: wrong passphrase")
	ErrLocked        = errors.New("vault: locked")
)

// deriveKEK turns a passphrase + salt into a key. Parameters match the auth
// package so a reviewer only has to check one set of numbers.
func deriveKEK(passphrase string, salt []byte) []byte {
	return argon2.IDKey([]byte(passphrase), salt, 3, 64*1024, 2, keyLen)
}

// EnsureSalt creates keys/kdf-salt.bin on first run and returns it. A salt is
// public by design; it only prevents precomputed attacks.
func EnsureSalt(dir string) ([]byte, error) {
	path := filepath.Join(dir, "keys", "kdf-salt.bin")
	if b, err := os.ReadFile(path); err == nil && len(b) == saltLen {
		return b, nil
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, err
	}
	salt := make([]byte, saltLen)
	if _, err := rand.Read(salt); err != nil {
		return nil, err
	}
	if err := os.WriteFile(path, salt, 0o600); err != nil {
		return nil, err
	}
	return salt, nil
}

// seal encrypts plaintext with AES-256-GCM. The nonce is prepended to the
// ciphertext so the caller only stores one blob.
func seal(key, plaintext []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	return gcm.Seal(nonce, nonce, plaintext, nil), nil
}

func open(key, ciphertext []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	ns := gcm.NonceSize()
	if len(ciphertext) < ns {
		return nil, errors.New("vault: ciphertext too short")
	}
	return gcm.Open(nil, ciphertext[:ns], ciphertext[ns:], nil)
}

// newDEK returns a fresh per-file data key.
func newDEK() ([]byte, error) {
	k := make([]byte, keyLen)
	_, err := rand.Read(k)
	return k, err
}

// keyCheck writes/reads a small canary so we can tell the user "wrong
// passphrase" instead of producing garbage on the first file open.
func keyCheck(kek []byte) ([]byte, error) { return seal(kek, []byte("legalease-vault-keycheck-v1")) }

func verifyKeyCheck(kek, blob []byte) bool {
	pt, err := open(kek, blob)
	if err != nil {
		return false
	}
	want := sha256.Sum256([]byte("legalease-vault-keycheck-v1"))
	got := sha256.Sum256(pt)
	return subtle.ConstantTimeCompare(want[:], got[:]) == 1
}
