-- D1 database: golfcartracing-scores (Pages binding name: DB)
CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS scores (player TEXT NOT NULL, level INTEGER NOT NULL, score INTEGER NOT NULL, time_ms INTEGER NOT NULL, place INTEGER NOT NULL, cart TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (player, level));
CREATE INDEX IF NOT EXISTS idx_scores_level ON scores (level, score DESC);
CREATE TABLE IF NOT EXISTS submissions (ip_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_submissions_ip ON submissions (ip_hash, created_at);
