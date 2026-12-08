'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const { users } = require('../config/database');
const { requireAuth, signToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { normalizeEmail, checkEmail, checkPassword } = require('../utils/validate');

const router = express.Router();
const ROUNDS = Math.min(14, Math.max(10, parseInt(process.env.BCRYPT_ROUNDS, 10) || 12));
// Used so a login for an unknown email takes about as long as one for a real email.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', ROUNDS);

const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const publicUser = u => ({ id: String(u._id), email: u.email, createdAt: u.createdAt });

router.use(express.json({ limit: '10kb' }));

router.post('/register', authLimiter, wrap(async (req, res) => {
  const { email, password } = req.body || {};
  const err = checkEmail(email) || checkPassword(password);
  if (err) return res.status(400).json({ error: err });

  const doc = { email: normalizeEmail(email), passwordHash: await bcrypt.hash(password, ROUNDS), createdAt: new Date() };
  try {
    const r = await users().insertOne(doc);
    doc._id = r.insertedId;
  } catch (e) {
    if (e && e.code === 11000) return res.status(409).json({ error: 'An account with this email already exists. Try logging in.' });
    throw e;
  }
  res.status(201).json({ token: signToken(doc._id), user: publicUser(doc) });
}));

router.post('/login', authLimiter, wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password || password.length > 200) {
    return res.status(400).json({ error: 'Enter your email and password.' });
  }
  const user = await users().findOne({ email: normalizeEmail(email) });
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) return res.status(401).json({ error: 'Incorrect email or password.' });
  res.json({ token: signToken(user._id), user: publicUser(user) });
}));

router.get('/me', requireAuth, wrap(async (req, res) => {
  const user = await users().findOne({ _id: req.userId }, { projection: { passwordHash: 0 } });
  if (!user) return res.status(401).json({ error: 'Account not found. Please log in again.' });
  res.json({ user: publicUser(user) });
}));

module.exports = router;
