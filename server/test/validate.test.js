'use strict';
const test = require('node:test');
const assert = require('node:assert');
const v = require('../utils/validate');

const sample = () => ({
  subjects: [{ id: 1, name: 'Math', color: '#00d9f5' }], chapters: [{ id: 1, subject_id: 1, name: 'Algebra', done: 0 }],
  tasks: [], sessions: [{ id: 1, subject_id: 1, seconds: 600, day: '2026-12-08', note: '' }], materials: [], notes: [{ id: 1, title: 'n', body: 'text', pinned: 0, updated: '2026-12-08T10:00:00' }], goals: [],
  activity: [{ id: 1.5, text: 'Studied 10 min', ts: '2026-12-08T10:00:00' }], settings: { name: 'Meahearab' }, seq: { subjects: 1 }
});

test('accepts a normal LearnSphere export', () => {
  const r = v.validateBackup(JSON.parse(JSON.stringify(sample(), null, 2)));
  assert.equal(r.ok, true); assert.ok(r.sizeBytes > 0);
});
test('rejects non-objects and missing tables', () => {
  assert.equal(v.validateBackup(null).ok, false);
  assert.equal(v.validateBackup([]).ok, false);
  assert.equal(v.validateBackup('x').ok, false);
  const d = sample(); delete d.notes; assert.equal(v.validateBackup(d).ok, false);
  const e = sample(); e.tasks = {}; assert.equal(v.validateBackup(e).ok, false);
  const f = sample(); f.goals = [1]; assert.equal(v.validateBackup(f).ok, false);
});
test('rejects oversized backups with status 413', () => {
  const d = sample(); d.notes[0].body = 'x'.repeat(v.MAX_BACKUP_BYTES + 10);
  const r = v.validateBackup(d); assert.equal(r.ok, false); assert.equal(r.status, 413);
});
test('rejects dangerous field names', () => {
  const d = sample(); d.notes[0]['$set'] = 1; assert.equal(v.validateBackup(d).ok, false);
  const e = sample(); e.notes[0]['a.b'] = 1; assert.equal(v.validateBackup(e).ok, false);
  const f = JSON.parse('{"subjects":[],"chapters":[],"tasks":[],"sessions":[],"materials":[],"notes":[],"goals":[],"__proto__":{"x":1}}');
  assert.equal(v.validateBackup(f).ok, false);
});
test('email and password checks', () => {
  assert.equal(v.checkEmail('a@b.co'), null);
  assert.ok(v.checkEmail('nope')); assert.ok(v.checkEmail('')); assert.ok(v.checkEmail(5)); assert.ok(v.checkEmail('a b@c.de'));
  assert.equal(v.normalizeEmail('  Me@Example.COM '), 'me@example.com');
  assert.equal(v.checkPassword('longenough1'), null);
  assert.ok(v.checkPassword('short')); assert.ok(v.checkPassword('é'.repeat(40))); assert.ok(v.checkPassword(undefined));
});
