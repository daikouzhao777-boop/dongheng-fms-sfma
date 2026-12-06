PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS coaches (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  gym_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  coach_id TEXT NOT NULL REFERENCES coaches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK(gender IN ('男', '女', '其他')),
  birth_date TEXT,
  phone TEXT,
  height_cm REAL,
  weight_kg REAL,
  fitness_goal TEXT NOT NULL DEFAULT '',
  injury_history_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assessments (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  coach_id TEXT NOT NULL REFERENCES coaches(id),
  assessment_type TEXT NOT NULL CHECK(assessment_type IN ('FMS', 'SFMA')),
  status TEXT NOT NULL CHECK(status IN ('IN_PROGRESS', 'COMPLETED')),
  triggered_by_assessment_id TEXT REFERENCES assessments(id) ON DELETE SET NULL,
  total_score INTEGER,
  has_pain_flag INTEGER NOT NULL DEFAULT 0,
  asymmetry_count INTEGER NOT NULL DEFAULT 0,
  overall_notes TEXT NOT NULL DEFAULT '',
  suggested_patterns_json TEXT NOT NULL DEFAULT '[]',
  assessed_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fms_items (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  movement_code TEXT NOT NULL,
  left_score INTEGER,
  right_score INTEGER,
  final_score INTEGER,
  is_asymmetric INTEGER NOT NULL DEFAULT 0,
  clearing_test_result TEXT NOT NULL DEFAULT 'NA' CHECK(clearing_test_result IN ('NEGATIVE', 'POSITIVE', 'NA')),
  pain_location TEXT NOT NULL DEFAULT '',
  media_urls_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  UNIQUE(assessment_id, movement_code)
);

CREATE TABLE IF NOT EXISTS sfma_top_tier_items (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  pattern_code TEXT NOT NULL,
  side TEXT NOT NULL CHECK(side IN ('BILATERAL', 'LEFT', 'RIGHT')),
  grade TEXT NOT NULL CHECK(grade IN ('FN', 'FP', 'DN', 'DP')),
  pain_location TEXT NOT NULL DEFAULT '',
  needs_breakout INTEGER NOT NULL DEFAULT 0,
  suggested_from_fms INTEGER NOT NULL DEFAULT 0,
  media_urls_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  UNIQUE(assessment_id, pattern_code, side)
);

CREATE TABLE IF NOT EXISTS sfma_breakout_records (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  top_tier_item_id TEXT REFERENCES sfma_top_tier_items(id) ON DELETE SET NULL,
  pattern_code TEXT NOT NULL,
  side TEXT NOT NULL,
  decision_path_json TEXT NOT NULL DEFAULT '[]',
  root_cause TEXT NOT NULL CHECK(root_cause IN ('JMD', 'TED', 'SMCD', 'PAIN_REFERRAL', 'FN')),
  target_region TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assessment_reports (
  id TEXT PRIMARY KEY,
  assessment_id TEXT UNIQUE NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  summary_json TEXT NOT NULL,
  recommendations_json TEXT NOT NULL,
  share_token TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS movement_guides (
  code TEXT PRIMARY KEY,
  module TEXT NOT NULL CHECK(module IN ('FMS', 'SFMA')),
  title_zh TEXT NOT NULL,
  subtitle_zh TEXT NOT NULL,
  svg_key TEXT NOT NULL,
  scoring_criteria_json TEXT NOT NULL,
  cue_points TEXT NOT NULL,
  clearing_test_name TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
