CREATE TABLE IF NOT EXISTS ranking_counter (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_rank INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO ranking_counter (id, last_rank) VALUES (1, 0);

CREATE TABLE IF NOT EXISTS solvers (
    token_hash TEXT PRIMARY KEY,
    rank INTEGER NOT NULL UNIQUE,
    solved_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    display_name TEXT,
    moderated INTEGER NOT NULL DEFAULT 0 CHECK (moderated IN (0, 1))
);
