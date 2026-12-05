package httpx

import "crypto/rand"

func randHex(n int) string {
	const hexdigits = "0123456789abcdef"
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "000000"
	}
	out := make([]byte, n)
	for i, v := range b {
		out[i] = hexdigits[int(v)%16]
	}
	return string(out)
}
