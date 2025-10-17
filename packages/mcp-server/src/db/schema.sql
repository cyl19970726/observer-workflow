-- workflow-mcp Database Schema
-- Version: 1
-- Last Updated: 2025-10-16

-- ==============================================================================
-- TABLE 1: mvps
-- ==============================================================================
CREATE TABLE IF NOT EXISTS mvps (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ==============================================================================
-- TABLE 2: milestones
-- ==============================================================================
CREATE TABLE IF NOT EXISTS milestones (
  milestone TEXT PRIMARY KEY,
  mvp_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  target_date TEXT,
  total_plans INTEGER DEFAULT 0,
  completed_plans INTEGER DEFAULT 0,
  progress_percentage INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (mvp_id) REFERENCES mvps(id) ON DELETE CASCADE
);

-- ==============================================================================
-- TABLE 3: milestone_functionalities
-- ==============================================================================
CREATE TABLE IF NOT EXISTS milestone_functionalities (
  id TEXT PRIMARY KEY,
  milestone TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  sequence INTEGER,
  plan_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (milestone) REFERENCES milestones(milestone) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE SET NULL
);

-- ==============================================================================
-- TABLE 4: plans
-- ==============================================================================
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  milestone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  goal TEXT,
  priority INTEGER DEFAULT 1,
  progress_percentage INTEGER DEFAULT 0,
  depends_on_plan_id TEXT,
  blocked_by_adr TEXT,
  blocked_at TEXT,
  cancelled_reason TEXT,
  cancelled_at TEXT,
  approval_status TEXT DEFAULT NULL,
  approved_by TEXT,
  approved_at TEXT,
  rejection_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (milestone) REFERENCES milestones(milestone) ON DELETE CASCADE,
  FOREIGN KEY (depends_on_plan_id) REFERENCES plans(id) ON DELETE SET NULL
);

-- ==============================================================================
-- TABLE 5: tasks
-- ==============================================================================
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  description TEXT,
  sequence INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE
);

-- ==============================================================================
-- TABLE 6: task_dependencies
-- ==============================================================================
CREATE TABLE IF NOT EXISTS task_dependencies (
  task_id TEXT NOT NULL,
  depends_on_task_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (task_id, depends_on_task_id),
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (depends_on_task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

-- ==============================================================================
-- TABLE 7: adrs
-- ==============================================================================
CREATE TABLE IF NOT EXISTS adrs (
  adr_number INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  context TEXT NOT NULL,
  decision TEXT NOT NULL,
  consequences TEXT,
  status TEXT NOT NULL DEFAULT 'proposed',
  superseded_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (superseded_by) REFERENCES adrs(adr_number) ON DELETE SET NULL
);

-- ==============================================================================
-- TABLE 8: adr_impacts
-- ==============================================================================
CREATE TABLE IF NOT EXISTS adr_impacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  adr_number INTEGER NOT NULL,
  impact_type TEXT NOT NULL,
  impact_target TEXT NOT NULL,
  impact_description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (adr_number) REFERENCES adrs(adr_number) ON DELETE CASCADE
);

-- ==============================================================================
-- TABLE 9: migrations
-- ==============================================================================
CREATE TABLE IF NOT EXISTS migrations (
  version INTEGER PRIMARY KEY,
  description TEXT NOT NULL,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ==============================================================================
-- INDEXES
-- ==============================================================================

-- milestones indexes
CREATE INDEX IF NOT EXISTS idx_milestones_mvp ON milestones(mvp_id);

-- milestone_functionalities indexes
CREATE INDEX IF NOT EXISTS idx_functionalities_milestone ON milestone_functionalities(milestone);
CREATE INDEX IF NOT EXISTS idx_functionalities_plan ON milestone_functionalities(plan_id);

-- plans indexes
CREATE INDEX IF NOT EXISTS idx_plans_milestone_status ON plans(milestone, status);
CREATE INDEX IF NOT EXISTS idx_plans_depends_on ON plans(depends_on_plan_id);
CREATE INDEX IF NOT EXISTS idx_plans_blocked_by_adr ON plans(blocked_by_adr);

-- tasks indexes
CREATE INDEX IF NOT EXISTS idx_tasks_plan ON tasks(plan_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

-- adr_impacts indexes
CREATE INDEX IF NOT EXISTS idx_adr_impacts_adr ON adr_impacts(adr_number);
CREATE INDEX IF NOT EXISTS idx_adr_impacts_type ON adr_impacts(impact_type);

-- task_dependencies indexes
CREATE INDEX IF NOT EXISTS idx_task_deps_depends_on ON task_dependencies(depends_on_task_id);

-- ==============================================================================
-- INITIAL MIGRATION RECORD
-- ==============================================================================
INSERT OR IGNORE INTO migrations (version, description)
VALUES (1, 'Initial schema: 9 tables + indexes');
