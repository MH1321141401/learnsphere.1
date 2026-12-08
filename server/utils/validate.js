'use strict';
// Pure validation helpers (no external dependencies, so they are easy to unit-test).

const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB, safely below MongoDB's 16 MB document limit
const MAX_ROWS_PER_TABLE = 100000;
const TABLES = ['subjects', 'chapters', 'tasks', 'sessions', 'materials', 'notes', 'goals'];
const BACKUP_VERSION = 1;

const isPlain = o => o !== null && typeof o === 'object' && !Array.isArray(o);

function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

// Returns an error message, or null when valid.
function checkEmail(email) {
  if (typeof email !== 'string') return 'Email is required.';
  const e = email.trim();
  if (!e) return 'Email is required.';
  if (e.length > 254) return 'Email is too long.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return 'Enter a valid email address.';
  if (e.split('@')[0].length > 64) return 'Email is not valid.';
  return null;
}

function checkPassword(password) {
  if (typeof password !== 'string' || !password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  // bcrypt only uses the first 72 bytes, so longer passwords would be silently truncated.
  if (Buffer.byteLength(password, 'utf8') > 72) return 'Password must be 72 bytes or fewer.';
  return null;
}

// Returns {ok:true, sizeBytes} or {ok:false, status, error}.
function validateBackup(data) {
  const bad = (error, status = 400) => ({ ok: false, status, error });
  if (!isPlain(data)) return bad('Backup must be a JSON object.');

  let sizeBytes;
  try { sizeBytes = Buffer.byteLength(JSON.stringify(data), 'utf8'); }
  catch { return bad('Backup could not be read as JSON.'); }
  if (sizeBytes > MAX_BACKUP_BYTES) {
    return bad(`Backup is too large (${(sizeBytes / 1048576).toFixed(1)} MB). The limit is 10 MB.`, 413);
  }

  for (const t of TABLES) {
    if (!Array.isArray(data[t])) return bad(`This does not look like a LearnSphere backup (missing "${t}").`);
    if (data[t].length > MAX_ROWS_PER_TABLE) return bad(`Too many entries in "${t}".`);
    for (const row of data[t]) if (!isPlain(row)) return bad(`Invalid entry found in "${t}".`);
  }
  if ('activity' in data && !Array.isArray(data.activity)) return bad('Invalid "activity" section.');
  if ('settings' in data && !isPlain(data.settings)) return bad('Invalid "settings" section.');
  if ('seq' in data && !isPlain(data.seq)) return bad('Invalid "seq" section.');

  // Walk every object: limit nesting depth and reject field names MongoDB could misread.
  const stack = [[data, 0]];
  while (stack.length) {
    const [node, depth] = stack.pop();
    if (depth > 8) return bad('Backup is nested too deeply.');
    if (node === null || typeof node !== 'object') continue;
    if (Array.isArray(node)) { for (const v of node) stack.push([v, depth + 1]); continue; }
    for (const key of Object.keys(node)) {
      if (key.startsWith('$') || key.includes('.') || key === '__proto__') return bad('Backup contains an unsupported field name.');
      stack.push([node[key], depth + 1]);
    }
  }
  return { ok: true, sizeBytes };
}

module.exports = { MAX_BACKUP_BYTES, BACKUP_VERSION, TABLES, normalizeEmail, checkEmail, checkPassword, validateBackup };
