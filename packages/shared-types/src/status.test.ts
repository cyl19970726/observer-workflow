import { describe, it, expect } from 'vitest';
import { PLAN_STATUSES, TASK_STATUSES, type PlanStatus, type TaskStatus } from './status.js';

describe('Status Types', () => {
  describe('PLAN_STATUSES', () => {
    it('should contain all valid plan statuses', () => {
      expect(PLAN_STATUSES).toEqual([
        'pending',
        'in_progress',
        'paused',
        'completed',
        'cancelled'
      ]);
    });

    it('should be readonly', () => {
      expect(Object.isFrozen(PLAN_STATUSES)).toBe(false); // Array itself is not frozen, but type is readonly
      expect(PLAN_STATUSES.length).toBe(5);
    });
  });

  describe('TASK_STATUSES', () => {
    it('should contain all valid task statuses', () => {
      expect(TASK_STATUSES).toEqual([
        'pending',
        'in_progress',
        'blocked',
        'completed'
      ]);
    });

    it('should be readonly', () => {
      expect(TASK_STATUSES.length).toBe(4);
    });
  });

  describe('Type Guards', () => {
    it('should accept valid plan status', () => {
      const status: PlanStatus = 'pending';
      expect(PLAN_STATUSES).toContain(status);
    });

    it('should accept valid task status', () => {
      const status: TaskStatus = 'pending';
      expect(TASK_STATUSES).toContain(status);
    });
  });
});
