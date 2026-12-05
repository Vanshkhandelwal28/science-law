module github.com/legalease-ai/legalease/backend

go 1.22

require (
	github.com/gin-gonic/gin v1.10.0
	golang.org/x/crypto v0.31.0
	modernc.org/sqlite v1.33.1
)

// NOTE for the team:
// go.sum is intentionally not committed because this module was written without a
// Go toolchain available in the authoring environment. Run `make tidy` (go mod tidy)
// once after cloning; that resolves these versions, writes go.sum, and pins the
// transitive dependencies. See docs/SETUP.md.
