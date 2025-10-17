/**
 * Integration Tests for Database
 *
 * Tests the full data hierarchy and relationships
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorkflowDatabase } from '../../src/core/database.js';

describe('Database Integration', () => {
  let db: WorkflowDatabase;

  beforeEach(() => {
    db = new WorkflowDatabase(':memory:');
    db.initialize();
  });

  afterEach(() => {
    db.close();
  });

  describe('Full Data Hierarchy', () => {
    it('should support MVP → Milestone → Functionality → Plan → Task chain', () => {
      // 1. Insert MVP
      db.exec("INSERT INTO mvp (id, title, description) VALUES (?, ?, ?)", [
        'mvp-1',
        'workflow-mcp MVP',
        '项目管理 MCP 服务器',
      ]);

      // 2. Insert Milestone
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title, description, target_date) VALUES (?, ?, ?, ?, ?)",
        ['M1', 'mvp-1', '基础设施', '搭建数据库、MCP Server', '2025-11-15']
      );

      // 3. Insert Functionality
      db.exec(
        "INSERT INTO milestone_functionalities (id, milestone, title, sequence) VALUES (?, ?, ?, ?)",
        ['M1-F001', 'M1', '实现 SQLite schema', 1]
      );

      // 4. Insert Plan
      db.exec(
        "INSERT INTO plans (plan_id, title, milestone, functionality_id, status) VALUES (?, ?, ?, ?, ?)",
        ['M1-001', '数据库 Schema 设计', 'M1', 'M1-F001', 'in_progress']
      );

      // 5. Link functionality to plan
      db.exec("UPDATE milestone_functionalities SET plan_id = ? WHERE id = ?", [
        'M1-001',
        'M1-F001',
      ]);

      // 6. Insert Task
      db.exec(
        "INSERT INTO tasks (task_id, plan_id, title, sequence, status) VALUES (?, ?, ?, ?, ?)",
        ['T001', 'M1-001', '定义表结构 SQL', 1, 'completed']
      );

      // 7. Query full hierarchy
      const hierarchy = db.query<{
        mvp_title: string;
        milestone_title: string;
        functionality_title: string;
        plan_title: string;
        task_title: string;
      }>(`
        SELECT
          mvp.title as mvp_title,
          milestones.title as milestone_title,
          milestone_functionalities.title as functionality_title,
          plans.title as plan_title,
          tasks.title as task_title
        FROM mvp
        JOIN milestones ON mvp.id = milestones.mvp_id
        JOIN milestone_functionalities ON milestones.milestone = milestone_functionalities.milestone
        JOIN plans ON milestone_functionalities.id = plans.functionality_id
        JOIN tasks ON plans.plan_id = tasks.plan_id
        WHERE mvp.id = ?
      `, ['mvp-1']);

      expect(hierarchy).toHaveLength(1);
      expect(hierarchy[0].mvp_title).toBe('workflow-mcp MVP');
      expect(hierarchy[0].milestone_title).toBe('基础设施');
      expect(hierarchy[0].functionality_title).toBe('实现 SQLite schema');
      expect(hierarchy[0].plan_title).toBe('数据库 Schema 设计');
      expect(hierarchy[0].task_title).toBe('定义表结构 SQL');
    });

    it('should support multiple functionalities per milestone', () => {
      // Setup MVP + Milestone
      db.exec("INSERT INTO mvp (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'Milestone 1')"
      );

      // Insert 3 functionalities
      db.exec(
        "INSERT INTO milestone_functionalities (id, milestone, title, sequence) VALUES (?, ?, ?, ?)",
        ['M1-F001', 'M1', 'Functionality 1', 1]
      );
      db.exec(
        "INSERT INTO milestone_functionalities (id, milestone, title, sequence) VALUES (?, ?, ?, ?)",
        ['M1-F002', 'M1', 'Functionality 2', 2]
      );
      db.exec(
        "INSERT INTO milestone_functionalities (id, milestone, title, sequence) VALUES (?, ?, ?, ?)",
        ['M1-F003', 'M1', 'Functionality 3', 3]
      );

      // Query functionalities
      const functionalities = db.query<{ id: string; title: string }>(
        "SELECT id, title FROM milestone_functionalities WHERE milestone = ? ORDER BY sequence",
        ['M1']
      );

      expect(functionalities).toHaveLength(3);
      expect(functionalities[0].id).toBe('M1-F001');
      expect(functionalities[1].id).toBe('M1-F002');
      expect(functionalities[2].id).toBe('M1-F003');
    });

    it('should support multiple tasks per plan', () => {
      // Setup
      db.exec("INSERT INTO mvp (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (plan_id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')"
      );

      // Insert 5 tasks
      for (let i = 1; i <= 5; i++) {
        db.exec(
          "INSERT INTO tasks (task_id, plan_id, title, sequence) VALUES (?, ?, ?, ?)",
          [`T00${i}`, 'M1-001', `Task ${i}`, i]
        );
      }

      // Query tasks
      const tasks = db.query<{ task_id: string }>(
        "SELECT task_id FROM tasks WHERE plan_id = ? ORDER BY sequence",
        ['M1-001']
      );

      expect(tasks).toHaveLength(5);
    });
  });

  describe('Task Dependencies', () => {
    beforeEach(() => {
      // Setup base data
      db.exec("INSERT INTO mvp (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (plan_id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')"
      );
      db.exec(
        "INSERT INTO tasks (task_id, plan_id, title) VALUES ('T001', 'M1-001', 'Task 1')"
      );
      db.exec(
        "INSERT INTO tasks (task_id, plan_id, title) VALUES ('T002', 'M1-001', 'Task 2')"
      );
    });

    it('should create task dependencies', () => {
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES (?, ?)",
        ['T002', 'T001']
      );

      const deps = db.query<{ task_id: string; depends_on_task_id: string }>(
        "SELECT * FROM task_dependencies WHERE task_id = ?",
        ['T002']
      );

      expect(deps).toHaveLength(1);
      expect(deps[0].depends_on_task_id).toBe('T001');
    });

    it('should support multiple dependencies', () => {
      db.exec(
        "INSERT INTO tasks (task_id, plan_id, title) VALUES ('T003', 'M1-001', 'Task 3')"
      );

      // T003 depends on T001 and T002
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES (?, ?)",
        ['T003', 'T001']
      );
      db.exec(
        "INSERT INTO task_dependencies (task_id, depends_on_task_id) VALUES (?, ?)",
        ['T003', 'T002']
      );

      const deps = db.query<{ depends_on_task_id: string }>(
        "SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?",
        ['T003']
      );

      expect(deps).toHaveLength(2);
    });
  });

  describe('ADR Management', () => {
    it('should create and supersede ADRs', () => {
      // Create ADR 1
      db.exec(
        "INSERT INTO adrs (adr_number, title, context, decision, status) VALUES (?, ?, ?, ?, ?)",
        [1, 'Database Choice', 'Need persistent storage', 'Use SQLite', 'accepted']
      );

      // Create ADR 2 that supersedes ADR 1
      db.exec(
        "INSERT INTO adrs (adr_number, title, context, decision, status) VALUES (?, ?, ?, ?, ?)",
        [2, 'Database Choice v2', 'Better performance needed', 'Use PostgreSQL', 'accepted']
      );

      // Mark ADR 1 as superseded
      db.exec("UPDATE adrs SET status = 'superseded', superseded_by = ? WHERE adr_number = ?", [
        2,
        1,
      ]);

      // Query
      const adr1 = db.get<{ status: string; superseded_by: number }>(
        "SELECT status, superseded_by FROM adrs WHERE adr_number = ?",
        [1]
      );

      expect(adr1?.status).toBe('superseded');
      expect(adr1?.superseded_by).toBe(2);
    });

    it('should track ADR impacts', () => {
      // Create ADR
      db.exec(
        "INSERT INTO adrs (adr_number, title, context, decision) VALUES (?, ?, ?, ?)",
        [1, 'Three MCP Architecture', 'Need organized structure', 'Split into 3 MCPs']
      );

      // Add impacts
      db.exec(
        "INSERT INTO adr_impacts (adr_number, impact_type, impact_target, impact_description) VALUES (?, ?, ?, ?)",
        [1, 'document', 'docs/02-architecture.md', '需要更新架构图']
      );
      db.exec(
        "INSERT INTO adr_impacts (adr_number, impact_type, impact_target) VALUES (?, ?, ?)",
        [1, 'code', 'src/mcp-server/']
      );

      // Query impacts
      const impacts = db.query<{ impact_type: string; impact_target: string }>(
        "SELECT impact_type, impact_target FROM adr_impacts WHERE adr_number = ?",
        [1]
      );

      expect(impacts).toHaveLength(2);
      expect(impacts[0].impact_type).toBe('document');
      expect(impacts[1].impact_type).toBe('code');
    });
  });

  describe('Status Transitions', () => {
    beforeEach(() => {
      db.exec("INSERT INTO mvp (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (plan_id, title, milestone, status) VALUES ('M1-001', 'Plan 1', 'M1', 'draft')"
      );
    });

    it('should track plan status transitions', () => {
      // draft → ready
      db.exec("UPDATE plans SET status = 'ready', updated_at = datetime('now') WHERE plan_id = ?", [
        'M1-001',
      ]);

      // ready → in_progress
      db.exec(
        "UPDATE plans SET status = 'in_progress', started_at = datetime('now') WHERE plan_id = ?",
        ['M1-001']
      );

      // in_progress → completed
      db.exec(
        "UPDATE plans SET status = 'completed', completed_at = datetime('now') WHERE plan_id = ?",
        ['M1-001']
      );

      const plan = db.get<{
        status: string;
        started_at: string | null;
        completed_at: string | null;
      }>("SELECT status, started_at, completed_at FROM plans WHERE plan_id = ?", ['M1-001']);

      expect(plan?.status).toBe('completed');
      expect(plan?.started_at).not.toBeNull();
      expect(plan?.completed_at).not.toBeNull();
    });
  });

  describe('Performance', () => {
    it('should insert 1000 tasks in < 1 second', () => {
      // Setup
      db.exec("INSERT INTO mvp (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );
      db.exec(
        "INSERT INTO plans (plan_id, title, milestone) VALUES ('M1-001', 'Plan 1', 'M1')"
      );

      const start = Date.now();

      // Insert 1000 tasks in a transaction
      db.transaction(() => {
        for (let i = 1; i <= 1000; i++) {
          db.exec(
            "INSERT INTO tasks (task_id, plan_id, title) VALUES (?, ?, ?)",
            [`T${String(i).padStart(3, '0')}`, 'M1-001', `Task ${i}`]
          );
        }
      });

      const elapsed = Date.now() - start;

      // Should complete in < 1 second
      expect(elapsed).toBeLessThan(1000);

      // Verify count
      const count = db.get<{ count: number }>(
        "SELECT COUNT(*) as count FROM tasks WHERE plan_id = 'M1-001'"
      );
      expect(count?.count).toBe(1000);
    });

    it('should query with indexes efficiently', () => {
      // Setup large dataset
      db.exec("INSERT INTO mvp (id, title) VALUES ('mvp-1', 'Test MVP')");
      db.exec(
        "INSERT INTO milestones (milestone, mvp_id, title) VALUES ('M1', 'mvp-1', 'M1')"
      );

      // Insert 100 plans
      db.transaction(() => {
        for (let i = 1; i <= 100; i++) {
          db.exec(
            "INSERT INTO plans (plan_id, title, milestone, status) VALUES (?, ?, ?, ?)",
            [`M1-${String(i).padStart(3, '0')}`, `Plan ${i}`, 'M1', i % 3 === 0 ? 'completed' : 'in_progress']
          );
        }
      });

      const start = Date.now();

      // Query using index
      const results = db.query(
        "SELECT plan_id FROM plans WHERE milestone = ? AND status = ?",
        ['M1', 'completed']
      );

      const elapsed = Date.now() - start;

      // Should be very fast (< 10ms)
      expect(elapsed).toBeLessThan(10);
      expect(results.length).toBeGreaterThan(0);
    });
  });
});
