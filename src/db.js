const Database = require('better-sqlite3');
const path = require('path');
const config = require('./config');

let db;

function initDb() {
  const fs = require('fs');
  fs.mkdirSync(config.dataDir, { recursive: true });

  db = new Database(path.join(config.dataDir, 'jobs.db'));
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'pending',
      image BLOB NOT NULL,
      image_hash TEXT NOT NULL,
      media_type TEXT NOT NULL,
      result TEXT,
      error TEXT,
      attempts INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);

  return db;
}

function createJob(id, imageBuffer, mediaType, imageHash) {
  db.prepare(
    `INSERT INTO jobs (id, image, media_type, image_hash) VALUES (?, ?, ?, ?)`
  ).run(id, imageBuffer, mediaType, imageHash);
}

function claimJob() {
  return db.prepare(`
    UPDATE jobs SET status = 'processing', updated_at = datetime('now')
    WHERE id = (SELECT id FROM jobs WHERE status = 'pending' ORDER BY created_at LIMIT 1)
    RETURNING *
  `).get();
}

function completeJob(id, result) {
  db.prepare(
    `UPDATE jobs SET status = 'completed', result = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(JSON.stringify(result), id);
}

function failJob(id, error) {
  const job = db.prepare(`SELECT attempts FROM jobs WHERE id = ?`).get(id);
  const attempts = (job?.attempts || 0) + 1;
  const newStatus = attempts >= 3 ? 'failed' : 'pending';

  db.prepare(
    `UPDATE jobs SET status = ?, error = ?, attempts = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(newStatus, String(error), attempts, id);
}

function getJob(id) {
  return db.prepare(
    `SELECT id, status, image_hash, media_type, result, error, attempts, created_at, updated_at FROM jobs WHERE id = ?`
  ).get(id);
}

function getJobWithImage(id) {
  return db.prepare(`SELECT * FROM jobs WHERE id = ?`).get(id);
}

function queueDepth() {
  return db.prepare(`SELECT COUNT(*) as count FROM jobs WHERE status = 'pending'`).get().count;
}

module.exports = { initDb, createJob, claimJob, completeJob, failJob, getJob, getJobWithImage, queueDepth };
