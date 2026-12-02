CREATE TABLE service_definitions (
  id TEXT PRIMARY KEY NOT NULL,
  category TEXT NOT NULL,
  label_ja TEXT NOT NULL,
  label_en TEXT NOT NULL,
  description_ja TEXT NOT NULL,
  description_en TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE service_status_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_id TEXT NOT NULL REFERENCES service_definitions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  status TEXT NOT NULL,
  summary_ja TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  status_since TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX snapshots_latest ON service_status_snapshots(service_id, created_at DESC, id DESC);

CREATE TABLE incident_histories (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  incident_impact TEXT NOT NULL,
  title_ja TEXT NOT NULL,
  title_en TEXT NOT NULL,
  description_ja TEXT NOT NULL,
  description_en TEXT NOT NULL,
  published_at TEXT NOT NULL,
  started_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT,
  estimated_resolve_date TEXT,
  cause_ja TEXT,
  cause_en TEXT,
  external_link TEXT,
  last_notified_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX incidents_recent ON incident_histories(published_at DESC, id);

CREATE TABLE incident_updates (
  id TEXT PRIMARY KEY NOT NULL,
  incident_id TEXT NOT NULL REFERENCES incident_histories(id) ON DELETE CASCADE ON UPDATE CASCADE,
  status TEXT NOT NULL,
  body_ja TEXT NOT NULL,
  body_en TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX updates_by_incident ON incident_updates(incident_id, created_at, id);

CREATE TRIGGER preserve_update_owner BEFORE UPDATE OF incident_id ON incident_updates
WHEN OLD.incident_id <> NEW.incident_id
BEGIN
  SELECT RAISE(ABORT, '別インシデントの更新 ID は使用できません');
END;

CREATE TABLE affected_services (
  incident_id TEXT NOT NULL REFERENCES incident_histories(id) ON DELETE CASCADE ON UPDATE CASCADE,
  service_id TEXT NOT NULL REFERENCES service_definitions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (incident_id, service_id)
);
CREATE INDEX affected_by_service ON affected_services(service_id);
