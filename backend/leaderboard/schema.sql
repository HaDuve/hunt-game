-- Manhunt leaderboard (decision 170). One row per finished run.
CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player TEXT NOT NULL,          -- random id made on the device, never an account
  name TEXT NOT NULL,            -- the street handle the run was played under
  score INTEGER NOT NULL,
  level INTEGER NOT NULL,
  days INTEGER NOT NULL,         -- days survived (0..4)
  shards INTEGER NOT NULL,
  won INTEGER NOT NULL,
  close INTEGER NOT NULL,        -- close calls
  grade TEXT,                    -- best chase grade, C..S
  seed INTEGER NOT NULL,
  v INTEGER NOT NULL,            -- rules version: boards never mix versions
  day TEXT NOT NULL,             -- UTC date: narrows the daily board's index, `at` decides
  at INTEGER NOT NULL,           -- unix seconds
  ip TEXT NOT NULL               -- salted hash, used only to slow floods
);
CREATE INDEX IF NOT EXISTS scores_all ON scores (v, score DESC);
CREATE INDEX IF NOT EXISTS scores_day ON scores (v, day, score DESC);
CREATE INDEX IF NOT EXISTS scores_ip ON scores (ip, at);
CREATE INDEX IF NOT EXISTS scores_player ON scores (player, v, score DESC);
