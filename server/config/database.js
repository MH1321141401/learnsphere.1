'use strict';
const { MongoClient } = require('mongodb');

let client = null;
let db = null;

async function connect() {
  client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10 });
  await client.connect();
  db = client.db(process.env.MONGODB_DB || 'learnsphere');
  // One account per (normalized) email, and exactly one latest backup per account.
  await db.collection('users').createIndex({ email: 1 }, { unique: true, name: 'uniq_email' });
  await db.collection('backups').createIndex({ userId: 1 }, { unique: true, name: 'uniq_userId' });
}

function getDb() {
  if (!db) throw new Error('Database is not connected.');
  return db;
}

const users = () => getDb().collection('users');
const backups = () => getDb().collection('backups');

async function ping() {
  try { await getDb().command({ ping: 1 }); return true; } catch { return false; }
}

async function close() {
  if (client) await client.close();
  client = null; db = null;
}

module.exports = { connect, users, backups, ping, close };
