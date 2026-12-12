import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { env } from '../config/env.js';

const dbDir = path.dirname(path.resolve(env.DATABASE_PATH));
fs.mkdirSync(dbDir, { recursive: true });

export const db = new Database(path.resolve(env.DATABASE_PATH));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
    db.exec(`
    CREATE TABLE IF NOT EXISTS api_tokens (
      provider TEXT PRIMARY KEY,
      access_token TEXT NOT NULL,
      expired_at TEXT NOT NULL,
      last_login_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS volcanoes (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      regency TEXT,
      province TEXT,
      nearest_city TEXT,
      description TEXT,
      elevation_m REAL,
      latitude REAL,
      longitude REAL,
      current_status INTEGER NOT NULL DEFAULT 1,
      status_effective_date TEXT,
      has_vona INTEGER NOT NULL DEFAULT 0,
      magma_url TEXT,
      latest_notice_number TEXT,
      synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS var_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      volcano_code TEXT NOT NULL,
      notice_number TEXT NOT NULL,
      report_date TEXT,
      activity_level INTEGER NOT NULL,
      reporter_name TEXT,
      visual_summary TEXT,
      visual_other TEXT,
      visual_photo_url TEXT,
      climatology_summary TEXT,
      seismic_json TEXT,
      recommendation_text TEXT,
      raw_payload TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      UNIQUE (volcano_code, notice_number),
      FOREIGN KEY (volcano_code) REFERENCES volcanoes(code) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_var_reports_volcano_notice
      ON var_reports (volcano_code, notice_number DESC);

    CREATE TABLE IF NOT EXISTS geohazard_point_cache (
      grid_key TEXT PRIMARY KEY,
      lat_rounded REAL NOT NULL,
      lng_rounded REAL NOT NULL,
      province TEXT,
      regency TEXT,
      volcano_krb_name TEXT,
      volcano_krb_level INTEGER,
      volcano_krb_remark TEXT,
      volcano_advisory_json TEXT,
      raw_payload TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shelter_candidates_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      query_cell TEXT NOT NULL,
      osm_key TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      tags_json TEXT NOT NULL,
      nearest_road_m REAL,
      road_class TEXT,
      fetched_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      UNIQUE (query_cell, osm_key)
    );

    CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_name TEXT NOT NULL,
      status TEXT NOT NULL,
      records_processed INTEGER NOT NULL DEFAULT 0,
      http_status INTEGER,
      error_message TEXT,
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL
    );
  `);
}