CREATE TABLE campus_metadata (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL);
CREATE TABLE places (id TEXT PRIMARY KEY, sort_order INTEGER NOT NULL UNIQUE, data TEXT NOT NULL);
CREATE TABLE accounts (subject TEXT PRIMARY KEY, email TEXT NOT NULL);
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY, subject TEXT NOT NULL REFERENCES accounts(subject),
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE favorites (
  subject TEXT NOT NULL REFERENCES accounts(subject),
  place_id TEXT NOT NULL REFERENCES places(id), sort_order INTEGER NOT NULL,
  PRIMARY KEY (subject, place_id)
);
CREATE TABLE chat_turns (
  subject TEXT NOT NULL REFERENCES accounts(subject), id TEXT NOT NULL,
  data TEXT NOT NULL, feedback TEXT CHECK(feedback IN ('up','down')), feedback_at INTEGER,
  PRIMARY KEY (subject,id)
);
