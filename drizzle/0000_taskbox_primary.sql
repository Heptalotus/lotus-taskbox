CREATE TABLE IF NOT EXISTS taskbox_primary (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL,
  digest TEXT NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO taskbox_primary (id, revision, digest, data)
VALUES (1, 0, '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945', '[]');
