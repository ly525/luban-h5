CREATE TABLE IF NOT EXISTS works (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT,
  description TEXT,
  cover_image_url TEXT,
  pages TEXT NOT NULL DEFAULT '[]',
  is_publish INTEGER NOT NULL DEFAULT 0,
  is_template INTEGER NOT NULL DEFAULT 0,
  page_mode TEXT NOT NULL DEFAULT 'h5_swipper',
  height INTEGER NOT NULL DEFAULT 568,
  width INTEGER NOT NULL DEFAULT 320,
  datasources TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_works_template ON works (is_template, id DESC);
CREATE INDEX IF NOT EXISTS idx_works_updated ON works (updated_at);

CREATE TABLE IF NOT EXISTS datasources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  desc TEXT,
  type TEXT,
  url TEXT,
  refreshType TEXT,
  refreshInterval INTEGER,
  resHandlerText TEXT,
  dependencies TEXT NOT NULL DEFAULT '[]',
  relatedDsList TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scripts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT,
  content TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workforms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form TEXT NOT NULL DEFAULT '{}',
  work_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_workforms_work ON workforms (work_id, id);

CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  alternativeText TEXT,
  caption TEXT,
  width INTEGER,
  height INTEGER,
  formats TEXT NOT NULL DEFAULT '{}',
  hash TEXT NOT NULL,
  ext TEXT,
  mime TEXT NOT NULL,
  size REAL NOT NULL,
  url TEXT NOT NULL,
  previewUrl TEXT,
  provider TEXT NOT NULL DEFAULT 'r2',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_files_created ON files (id DESC);
