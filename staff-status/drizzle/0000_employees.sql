CREATE TABLE employees (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  store TEXT NOT NULL,
  role TEXT NOT NULL,
  employment TEXT NOT NULL CHECK (employment IN ('active','leave','retired')),
  hired TEXT NOT NULL,
  contract TEXT NOT NULL CHECK (contract IN ('missing','draft','signed')),
  signed TEXT NOT NULL,
  contract_end TEXT NOT NULL,
  issued TEXT NOT NULL,
  expires TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX employees_store_name ON employees(store, name);
--> statement-breakpoint
CREATE TABLE staff_sessions (
  token_hash TEXT PRIMARY KEY,
  workflow_session TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
