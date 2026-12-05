package auth

import "context"

// RotateCSRF replaces the CSRF token hash bound to the session identified by
// the raw cookie value. Called on /auth/me so a refreshed SPA tab can obtain a
// usable token without the server ever storing the token in plaintext.
func (s *Service) RotateCSRF(ctx context.Context, cookieValue, newCSRF string) error {
	_, err := s.db.DB.ExecContext(ctx,
		`UPDATE sessions SET csrf_hash = ? WHERE token_hash = ?`, sha256Hex(newCSRF), sha256Hex(cookieValue))
	return err
}
