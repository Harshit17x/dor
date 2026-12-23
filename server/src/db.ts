import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export type DB = DatabaseSync

export const GENESIS = '0'.repeat(64)

/** Hash of a record: each field is length-delimited by JSON, so no two records can collide by joining. */
export function chainHash(prev: string, fields: unknown[]): string {
  return createHash('sha256').update(JSON.stringify([prev, ...fields])).digest('hex')
}

export function openDb(path: string): DB {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS cases (
      id INTEGER PRIMARY KEY, ref TEXT NOT NULL UNIQUE, title TEXT NOT NULL, category TEXT NOT NULL,
      background TEXT NOT NULL DEFAULT '', prior_refs TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL, is_test INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY, case_id INTEGER NOT NULL REFERENCES cases(id),
      platform TEXT NOT NULL, handle TEXT NOT NULL, display_name TEXT NOT NULL DEFAULT '',
      UNIQUE (case_id, platform, handle));
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY, case_id INTEGER NOT NULL REFERENCES cases(id),
      account_id INTEGER NOT NULL REFERENCES accounts(id), status TEXT NOT NULL,
      control TEXT NOT NULL DEFAULT 'ai', scope TEXT NOT NULL, simulated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id),
      seq INTEGER NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, platform_message_id TEXT,
      sent_at TEXT NOT NULL, delivery TEXT NOT NULL, prev_hash TEXT NOT NULL, hash TEXT NOT NULL,
      UNIQUE (conversation_id, seq), UNIQUE (conversation_id, platform_message_id));
    CREATE TABLE IF NOT EXISTS findings (
      id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id),
      message_id INTEGER NOT NULL REFERENCES messages(id), kind TEXT NOT NULL, value TEXT NOT NULL,
      normalized TEXT NOT NULL, start INTEGER NOT NULL, "end" INTEGER NOT NULL, basis TEXT NOT NULL,
      method TEXT NOT NULL, verification TEXT NOT NULL DEFAULT 'pending', corrected_value TEXT, note TEXT);
    CREATE INDEX IF NOT EXISTS findings_norm ON findings (kind, normalized);
    CREATE TABLE IF NOT EXISTS signals (
      id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id),
      message_id INTEGER NOT NULL REFERENCES messages(id), category TEXT NOT NULL, label TEXT NOT NULL,
      start INTEGER NOT NULL, "end" INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY, kind TEXT NOT NULL, value TEXT NOT NULL, strength TEXT NOT NULL,
      reason TEXT NOT NULL, finding_a INTEGER NOT NULL REFERENCES findings(id),
      finding_b INTEGER NOT NULL REFERENCES findings(id), conversation_a INTEGER NOT NULL,
      conversation_b INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', note TEXT,
      UNIQUE (conversation_a, conversation_b, kind, value));
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
      target TEXT NOT NULL, detail TEXT NOT NULL, prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS agent_log (
      id INTEGER PRIMARY KEY, at TEXT NOT NULL, conversation_id INTEGER NOT NULL REFERENCES conversations(id),
      message_id INTEGER REFERENCES messages(id), agent TEXT NOT NULL, result TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS agent_log_conversation ON agent_log (conversation_id, id);
    CREATE TABLE IF NOT EXISTS web_steps (
      id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id), at TEXT NOT NULL,
      action TEXT NOT NULL, url TEXT NOT NULL, detail TEXT NOT NULL, photo TEXT);
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, role TEXT NOT NULL, pass TEXT NOT NULL,
      temp INTEGER NOT NULL DEFAULT 0, off INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS switches (name TEXT PRIMARY KEY, is_on INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS remarks (
      id INTEGER PRIMARY KEY, case_id INTEGER NOT NULL REFERENCES cases(id), at TEXT NOT NULL, actor TEXT NOT NULL, text TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS exports (
      id INTEGER PRIMARY KEY, case_id INTEGER NOT NULL REFERENCES cases(id), at TEXT NOT NULL, actor TEXT NOT NULL,
      kind TEXT NOT NULL, name TEXT NOT NULL, sha256 TEXT NOT NULL, bytes INTEGER NOT NULL);
    CREATE TRIGGER IF NOT EXISTS remarks_no_update BEFORE UPDATE ON remarks BEGIN SELECT RAISE(ABORT, 'remarks cannot be changed'); END;
    CREATE TRIGGER IF NOT EXISTS remarks_no_delete BEFORE DELETE ON remarks BEGIN SELECT RAISE(ABORT, 'remarks cannot be deleted'); END;
    CREATE TRIGGER IF NOT EXISTS exports_no_update BEFORE UPDATE ON exports BEGIN SELECT RAISE(ABORT, 'export records cannot be changed'); END;
    CREATE TRIGGER IF NOT EXISTS exports_no_delete BEFORE DELETE ON exports BEGIN SELECT RAISE(ABORT, 'export records cannot be deleted'); END;
    CREATE TRIGGER IF NOT EXISTS web_steps_no_update BEFORE UPDATE ON web_steps
      BEGIN SELECT RAISE(ABORT, 'website steps cannot be changed'); END;
    CREATE TRIGGER IF NOT EXISTS web_steps_no_delete BEFORE DELETE ON web_steps
      BEGIN SELECT RAISE(ABORT, 'website steps cannot be deleted'); END;

    CREATE TRIGGER IF NOT EXISTS messages_no_update BEFORE UPDATE ON messages
      BEGIN SELECT RAISE(ABORT, 'original messages cannot be changed'); END;
    CREATE TRIGGER IF NOT EXISTS messages_no_delete BEFORE DELETE ON messages
      BEGIN SELECT RAISE(ABORT, 'original messages cannot be deleted'); END;
    CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit
      BEGIN SELECT RAISE(ABORT, 'audit entries cannot be changed'); END;
    CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit
      BEGIN SELECT RAISE(ABORT, 'audit entries cannot be deleted'); END;
  `)
  // The platform's own id for an account, learned from its first message.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('accounts') WHERE name = 'platform_user_id'").get()) db.exec('ALTER TABLE accounts ADD COLUMN platform_user_id TEXT')
  // Only this computer's user may read the records.
  if (path !== ':memory:') for (const f of [path, `${path}-wal`, `${path}-shm`]) if (existsSync(f)) chmodSync(f, 0o600)
  return db
}

export function tx<T>(db: DB, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try { const r = fn(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e }
}
