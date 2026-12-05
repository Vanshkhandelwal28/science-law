package auth

import "crypto/rand"

func randomBytes(n int) []byte {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic("legalease: cannot read random bytes: " + err.Error())
	}
	return b
}
