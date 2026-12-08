'use strict';
const express = require('express');
const { backups } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { backupLimiter } = require('../middleware/rateLimit');
const { validateBackup, BACKUP_VERSION } = require('../utils/validate');

const router = express.Router();
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const meta = b => ({ createdAt: b.createdAt, updatedAt: b.updatedAt, sizeBytes: b.sizeBytes, version: b.version });

// Order matters: rate limit -> authenticate -> only then parse the (possibly large) body.
router.use(backupLimiter, requireAuth);

// Save (replace) the account's single latest backup.
router.put('/', express.json({ limit: '11mb' }), wrap(async (req, res) => {
  const data = req.body && req.body.data;
  const v = validateBackup(data);
  if (!v.ok) return res.status(v.status).json({ error: v.error });

  const now = new Date();
  const update = { $set: { data, updatedAt: now, version: BACKUP_VERSION, sizeBytes: v.sizeBytes }, $setOnInsert: { createdAt: now } };
  for (let attempt = 0; ; attempt++) {
    try { await backups().updateOne({ userId: req.userId }, update, { upsert: true }); break; }
    catch (e) { if (!(e && e.code === 11000 && attempt === 0)) throw e; } // two first-saves raced: retry once
  }
  res.json({ message: 'Backup saved.', backup: { createdAt: now, updatedAt: now, sizeBytes: v.sizeBytes, version: BACKUP_VERSION } });
}));

// Lightweight info (no data) so the Settings page can show date/size without downloading the backup.
router.get('/meta', wrap(async (req, res) => {
  const b = await backups().findOne({ userId: req.userId }, { projection: { data: 0 } });
  res.json({ backup: b ? meta(b) : null });
}));

// Fetch the full backup.
router.get('/', wrap(async (req, res) => {
  const b = await backups().findOne({ userId: req.userId });
  if (!b) return res.status(404).json({ error: 'You do not have a cloud backup yet.' });
  res.json({ backup: { ...meta(b), data: b.data } });
}));

module.exports = router;
