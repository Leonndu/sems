const crypto = require('crypto');

function requireApiToken(req, res, next) {
  if (process.env.NODE_ENV === 'development' && process.env.SEMS_DEV_ALLOW_UNAUTH === 'true') return next();
  const expected = process.env.SEMS_API_TOKEN;
  if (!expected) {
    return res.status(503).json({ message: 'SEMS_API_TOKEN belum dikonfigurasi' });
  }
  const supplied = req.get('authorization')?.replace(/^Bearer\s+/i, '') || req.get('x-api-key') || '';
  const valid = supplied.length === expected.length && crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
  if (!valid) return res.status(401).json({ message: 'Autentikasi API gagal' });
  return next();
}

function allowedOrigins() {
  return (process.env.SEMS_ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',').map((origin) => origin.trim()).filter(Boolean);
}

module.exports = { requireApiToken, allowedOrigins };
