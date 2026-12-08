'use strict';
const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongodb');

const ISSUER = 'learnsphere-api';

function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, process.env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '2h', issuer: ISSUER
  });
}

// The account is ALWAYS taken from the verified token, never from the request body or URL.
function requireAuth(req, res, next) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '');
  if (!m) return res.status(401).json({ error: 'Authentication required. Please log in.' });
  try {
    const payload = jwt.verify(m[1], process.env.JWT_SECRET, { algorithms: ['HS256'], issuer: ISSUER });
    if (typeof payload.sub !== 'string' || !/^[0-9a-f]{24}$/i.test(payload.sub)) throw new Error('bad subject');
    req.userId = new ObjectId(payload.sub);
    next();
  } catch (e) {
    const msg = e && e.name === 'TokenExpiredError' ? 'Your session has expired. Please log in again.' : 'Invalid session. Please log in again.';
    res.status(401).json({ error: msg });
  }
}

module.exports = { requireAuth, signToken };
