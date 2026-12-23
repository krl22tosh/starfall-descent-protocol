'use strict';

/**
 * Conservative HTTP response hardening for the STARFALL web/API server.
 * Intentionally leaves routing, CORS, GM access, and authentication untouched.
 */
function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  next();
}

module.exports = securityHeaders;
