'use strict';
require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const db = require('./config/database');
const { apiLimiter } = require('./middleware/rateLimit');

// ---- fail fast on missing configuration (never print the values) ----
if (!process.env.MONGODB_URI) { console.error('Missing MONGODB_URI. See .env.example.'); process.exit(1); }
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) { console.error('JWT_SECRET must be set and at least 32 characters long. See .env.example.'); process.exit(1); }

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', parseInt(process.env.TRUST_PROXY, 10) || 1); // Render sits behind one proxy

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'https://mh1321141401.github.io')
  .split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)), // no Origin = curl/server-to-server
  methods: ['GET', 'PUT', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600
}));

app.use('/api', apiLimiter);
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

app.get('/api/health', async (req, res) => {
  res.json({ status: 'ok', database: (await db.ping()) ? 'connected' : 'unavailable', time: new Date().toISOString() });
});
app.use('/api/auth', require('./routes/auth'));
app.use('/api/backup', require('./routes/backup'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large. Backups are limited to 10 MB.' });
  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) return res.status(400).json({ error: 'Request body is not valid JSON.' });
  console.error('Unhandled error:', err && err.name, err && err.message); // never log bodies, tokens or passwords
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

const PORT = process.env.PORT || 3000;
db.connect()
  .then(() => {
    const server = app.listen(PORT, () => console.log(`LearnSphere Cloud Backup API listening on port ${PORT}`));
    const stop = () => server.close(() => db.close().then(() => process.exit(0)));
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
  })
  .catch(e => { console.error('Could not connect to MongoDB:', e.message); process.exit(1); });
