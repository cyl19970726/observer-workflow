/**
 * Unit tests for WorkflowDatabase
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorkflowDatabase, createDatabase } from './index.js';
import type {
  Mvp,
  Milestone,
  Adr,
  Migration,
} from '@workflow-mcp/shared-types';

// Import database-specific Plan and Task types
// (not the simplified types from plan.ts and task.ts)
interface Plan {
  id: string;
  title: string;
  milestone: string;
  status: string;
  goal: string | null;
  priority: number;
  progress_percentage: number;
  depends_on_plan_id: string | null;
  blocked_by_adr: string | null;
  blocked_at: string | null;
  cancelled_reason: string | null;
  cancelled_at: string | null;
  approval_status: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

interface Task {
  id: string;
  plan_id: string;
  title: string;
  status: string;
  description: string | null;
  sequence: number | null;
  created_at: string;
  updated_at: string;
}

describe('WorkflowDatabase', () => {
  let db: WorkflowDatabase;

  beforeEach(() => {
    db = new WorkflowDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  describe('initialization', () => {
    it('should create database instance', () => {
      expect(db).toBeDefined();
      expect(db.isInMemory()).toBe(true);
    });

    it('should enable foreign keys by default', () => {
      expect(db.isForeignKeysEnabled()).toBe(true);
    });

    it('should initialize schema and create all 9 tables', () => {
      db.initialize();

      const tables = db.query<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      );

      const tableNames = tables.map((t) => t.name);
      expect(tableNames.length).toBe(9);
      expect(tableNames).toContain('adr_impacts');
      expect(tableNames).toContain('adrs');
      expect(tableNames).toContain('milestone_functionalities');
      expect(tableNames).toContain('milestones');
      expect(tableNames).toContain('migrations');
      expect(tableNames).toContain('mvps');
      expect(tableNames).toContain('plans');
      expect(tableNames).toContain('task_dependencies');
      expect(tableNames).toContain('tasks');
    });

    it('should set initial migration version to 1', () => {
      db.initialize();
      expect(db.getVersion()).toBe(1);
    });

    it('should return 0 version before initialization', () => {
      expect(db.getVersion()).toBe(0);
    });
  });

  describe('query operations', () => {
    beforeEach(() => {
      db.initialize();
    });

    describe('query()', () => {
      it('should return empty array for no results', () => {
        const results = db.query<Mvp>('SELECT * FROM mvps');
        expect(results).toEqual([]);
      });

      it('should return all matching rows', () => {
        // Insert test data
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'MVP 1')");
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-2', 'MVP 2')");

        const results = db.query<Mvp>('SELECT * FROM mvps ORDER BY id');
        expect(results).toHaveLength(2);
        expect(results[0].id).toBe('mvp-1');
        expect(results[1].id).toBe('mvp-2');
      });

      it('should support parameterized queries', () => {
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'MVP 1')");
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-2', 'MVP 2')");

        const results = db.query<Mvp>('SELECT * FROM mvps WHERE id = ?', [
          'mvp-1',
        ]);
        expect(results).toHaveLength(1);
        expect(results[0].id).toBe('mvp-1');
      });
    });

    describe('get()', () => {
      it('should return undefined for no results', () => {
        const result = db.get<Mvp>('SELECT * FROM mvps WHERE id = ?', [
          'nonexistent',
        ]);
        expect(result).toBeUndefined();
      });

      it('should return first matching row', () => {
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'MVP 1')");
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-2', 'MVP 2')");

        const result = db.get<Mvp>('SELECT * FROM mvps WHERE id = ?', [
          'mvp-1',
        ]);
        expect(result).toBeDefined();
        expect(result?.id).toBe('mvp-1');
      });
    });

    describe('exec()', () => {
      it('should insert data and return changes count', () => {
        const result = db.exec(
          "INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')"
        );
        expect(result.changes).toBe(1);

        const mvps = db.query<Mvp>('SELECT * FROM mvps');
        expect(mvps).toHaveLength(1);
      });

      it('should update data and return changes count', () => {
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Old Title')");

        const result = db.exec(
          "UPDATE mvps SET title = 'New Title' WHERE id = 'mvp-1'"
        );
        expect(result.changes).toBe(1);

        const mvp = db.get<Mvp>("SELECT * FROM mvps WHERE id = 'mvp-1'");
        expect(mvp?.title).toBe('New Title');
      });

      it('should delete data and return changes count', () => {
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");

        const result = db.exec("DELETE FROM mvps WHERE id = 'mvp-1'");
        expect(result.changes).toBe(1);

        const mvps = db.query<Mvp>('SELECT * FROM mvps');
        expect(mvps).toHaveLength(0);
      });

      it('should support parameterized statements', () => {
        const result = db.exec(
          'INSERT INTO mvps (id, title) VALUES (?, ?)',
          ['mvp-1', 'Parameterized MVP']
        );
        expect(result.changes).toBe(1);

        const mvp = db.get<Mvp>('SELECT * FROM mvps WHERE id = ?', ['mvp-1']);
        expect(mvp?.title).toBe('Parameterized MVP');
      });
    });
  });

  describe('foreign key constraints', () => {
    beforeEach(() => {
      db.initialize();
    });

    it('should enforce foreign key: milestones -> mvps', () => {
      expect(() => {
        db.exec(
          "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'invalid-mvp', 'Test')"
        );
      }).toThrow();
    });

    it('should enforce foreign key: plans -> milestones', () => {
      expect(() => {
        db.exec(
          "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Test', 'M1')"
        );
      }).toThrow();
    });

    it('should enforce foreign key: tasks -> plans', () => {
      expect(() => {
        db.exec(
          "INSERT INTO tasks (id, plan_id, title) VALUES ('T001', 'invalid-plan', 'Test')"
        );
      }).toThrow();
    });

    it('should enforce foreign key: task_dependencies -> tasks', () => {
      expect(() => {
        db.exec(
          "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES ('T001', 'T002')"
        );
      }).toThrow();
    });

    it('should allow CASCADE delete: deleting mvp deletes milestones', () => {
      // Create MVP and milestone
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );

      // Delete MVP
      db.exec("DELETE FROM mvps WHERE id = 'mvp-1'");

      // Milestone should be deleted too
      const milestones = db.query<Milestone>('SELECT * FROM milestones');
      expect(milestones).toHaveLength(0);
    });

    it('should allow CASCADE delete: deleting plan deletes tasks', () => {
      // Create MVP, milestone, plan, and task
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Test Plan', 'M1')"
      );
      db.exec(
        "INSERT INTO tasks (id, plan_id, title) VALUES ('T001', 'M1-001', 'Test Task')"
      );

      // Delete plan
      db.exec("DELETE FROM plans WHERE id = 'M1-001'");

      // Task should be deleted too
      const tasks = db.query<Task>('SELECT * FROM tasks');
      expect(tasks).toHaveLength(0);
    });

    it('should allow SET NULL on delete: deleting plan sets milestone_functionalities.plan_id to NULL', () => {
      // Create MVP, milestone, plan, and functionality
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Test Plan', 'M1')"
      );
      db.exec(
        "INSERT INTO milestone_functionalities (id, milestone, title, plan_id) VALUES ('M1-F001', 'M1', 'Test Func', 'M1-001')"
      );

      // Delete plan
      db.exec("DELETE FROM plans WHERE id = 'M1-001'");

      // Functionality should still exist with plan_id = NULL
      const func = db.get<{ plan_id: string | null }>(
        "SELECT plan_id FROM milestone_functionalities WHERE id = 'M1-F001'"
      );
      expect(func?.plan_id).toBeNull();
    });
  });

  describe('transactions', () => {
    beforeEach(() => {
      db.initialize();
    });

    it('should commit transaction on success', () => {
      db.transaction(() => {
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'MVP 1')");
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-2', 'MVP 2')");
      });

      const mvps = db.query<Mvp>('SELECT * FROM mvps');
      expect(mvps).toHaveLength(2);
    });

    it('should rollback transaction on error', () => {
      try {
        db.transaction(() => {
          db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'MVP 1')");
          // This will fail due to duplicate primary key
          db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'MVP 1')");
        });
      } catch (error) {
        // Expected error
      }

      // First insert should be rolled back
      const mvps = db.query<Mvp>('SELECT * FROM mvps');
      expect(mvps).toHaveLength(0);
    });

    it('should return transaction function result', () => {
      const result = db.transaction(() => {
        db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test')");
        return 'success';
      });

      expect(result).toBe('success');
    });
  });

  describe('indexes', () => {
    beforeEach(() => {
      db.initialize();
    });

    it('should create all required indexes', () => {
      const indexes = db.query<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      );

      const indexNames = indexes.map((i) => i.name);
      expect(indexNames).toContain('idx_milestones_mvp');
      expect(indexNames).toContain('idx_functionalities_milestone');
      expect(indexNames).toContain('idx_functionalities_plan');
      expect(indexNames).toContain('idx_plans_milestone_status');
      expect(indexNames).toContain('idx_plans_depends_on');
      expect(indexNames).toContain('idx_plans_blocked_by_adr');
      expect(indexNames).toContain('idx_tasks_plan');
      expect(indexNames).toContain('idx_tasks_status');
      expect(indexNames).toContain('idx_adr_impacts_adr');
      expect(indexNames).toContain('idx_adr_impacts_type');
      expect(indexNames).toContain('idx_task_deps_depends_on');
    });
  });

  describe('utility methods', () => {
    beforeEach(() => {
      db.initialize();
    });

    it('should return database statistics', () => {
      // Insert some test data
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );

      const stats = db.getStats();
      expect(stats.mvps).toBe(1);
      expect(stats.milestones).toBe(1);
      expect(stats.plans).toBe(0);
      expect(stats.tasks).toBe(0);
      expect(stats.migrations).toBe(1);
    });

    it('should return database path', () => {
      expect(db.getPath()).toBe(':memory:');
    });

    it('should detect in-memory database', () => {
      expect(db.isInMemory()).toBe(true);
    });
  });

  describe('createDatabase helper', () => {
    it('should create and initialize database', () => {
      const db = createDatabase();
      expect(db.getVersion()).toBe(1);
      db.close();
    });
  });

  describe('default values', () => {
    beforeEach(() => {
      db.initialize();
    });

    it('should apply default values for plans', () => {
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Test Plan', 'M1')"
      );

      const plan = db.get<Plan>("SELECT * FROM plans WHERE id = 'M1-001'");
      expect(plan?.status).toBe('pending');
      expect(plan?.priority).toBe(1);
      expect(plan?.progress_percentage).toBe(0);
    });

    it('should apply default values for tasks', () => {
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (id, title, milestone) VALUES ('M1-001', 'Test Plan', 'M1')"
      );
      db.exec(
        "INSERT INTO tasks (id, plan_id, title) VALUES ('T001', 'M1-001', 'Test Task')"
      );

      const task = db.get<Task>("SELECT * FROM tasks WHERE id = 'T001'");
      expect(task?.status).toBe('pending');
    });

    it('should apply default values for adrs', () => {
      db.exec(
        "INSERT INTO adrs (adr_number, title, context, decision) VALUES (1, 'Test ADR', 'Context', 'Decision')"
      );

      const adr = db.get<Adr>('SELECT * FROM adrs WHERE adr_number = 1');
      expect(adr?.status).toBe('proposed');
    });

    it('should apply default timestamp values', () => {
      db.exec("INSERT INTO mvps (id, title) VALUES ('mvp-1', 'Test MVP')");

      const mvp = db.get<Mvp>("SELECT * FROM mvps WHERE id = 'mvp-1'");
      expect(mvp?.created_at).toBeDefined();
      expect(mvp?.updated_at).toBeDefined();
    });
  });

  describe('migrations table', () => {
    beforeEach(() => {
      db.initialize();
    });

    it('should track migration history', () => {
      const migrations = db.query<Migration>(
        'SELECT * FROM migrations ORDER BY version'
      );

      expect(migrations).toHaveLength(1);
      expect(migrations[0].version).toBe(1);
      expect(migrations[0].description).toBe('Initial schema: 9 tables + indexes');
    });

    it('should prevent duplicate migration versions', () => {
      expect(() => {
        db.exec(
          "INSERT INTO migrations (version, description) VALUES (1, 'Duplicate')"
        );
      }).toThrow();
    });
  });
});
