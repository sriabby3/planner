const path = require('path');
const fs = require('fs');

const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

const DB_PATH = path.join(__dirname, 'planner.sqlite');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let dbPromise;

async function migrate(db) {
  const userCols = await db.all("PRAGMA table_info('users')");
  const hasPasswordHash = userCols.some((c) => c?.name === 'password_hash');
  if (!hasPasswordHash) {
    await db.exec('ALTER TABLE users ADD COLUMN password_hash TEXT;');

    const hasLegacyPassword = userCols.some((c) => c?.name === 'password');
    if (hasLegacyPassword) {
      const crypto = require('crypto');
      function toBase64Url(buf) {
        return Buffer.from(buf)
          .toString('base64')
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/g, '');
      }
      function hashPassword(password) {
        const salt = crypto.randomBytes(16);
        const hash = crypto.scryptSync(String(password), salt, 16);
        return `${toBase64Url(salt)}:${toBase64Url(hash)}`;
      }

      const rows = await db.all('SELECT id, password FROM users');
      for (const r of rows) {
        const pwd = String(r?.password ?? '');
        if (!pwd) continue;
        await db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pwd), r.id);
      }
    }
  }

  try {
    const taskCols = await db.all("PRAGMA table_info('tasks')");
    const hasDone = taskCols.some((c) => c?.name === 'done');
    if (taskCols.length && !hasDone) {
      await db.exec('ALTER TABLE tasks ADD COLUMN done INTEGER NOT NULL DEFAULT 0;');
    }
  } catch {
  }
}

async function getDb() {
  if (!dbPromise) {
    dbPromise = open({
      filename: DB_PATH,
      driver: sqlite3.Database,
    });

    const db = await dbPromise;
    await db.exec('PRAGMA foreign_keys = ON;');

    const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
    await db.exec(schema);

    await migrate(db);
  }

  return dbPromise;
}

module.exports = {
  getDb,
};
