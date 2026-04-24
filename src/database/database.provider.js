const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

function createDatabase() {
  const dbPath = process.env.DB_PATH || path.join(process.cwd(), 'timeoff.sqlite');
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS balances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT NOT NULL,
      location_id TEXT NOT NULL,
      leave_type TEXT NOT NULL,
      available_days REAL NOT NULL,
      hcm_version TEXT,
      last_synced_at TEXT NOT NULL,
      UNIQUE(employee_id, location_id, leave_type)
    );

    CREATE TABLE IF NOT EXISTS time_off_requests (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      location_id TEXT NOT NULL,
      leave_type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      days REAL NOT NULL,
      status TEXT NOT NULL,
      manager_id TEXT,
      comment TEXT,
      hcm_transaction_id TEXT,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT NOT NULL UNIQUE,
      employee_id TEXT NOT NULL,
      location_id TEXT NOT NULL,
      leave_type TEXT NOT NULL,
      days REAL NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY(request_id) REFERENCES time_off_requests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  return db;
}

module.exports = { createDatabase };
