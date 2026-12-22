CREATE TABLE cost_sessions (
  token_hash TEXT PRIMARY KEY,
  workflow_session TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
