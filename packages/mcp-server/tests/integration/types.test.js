import { describe, it, expect } from 'vitest';
describe('Type Integration Tests', () => {
    describe('Plan Type', () => {
        it('should allow creating a valid plan', () => {
            const plan = {
                id: 'M1-001',
                title: 'Test Plan',
                milestone: 'M1',
                status: 'draft',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            };
            expect(plan.id).toBe('M1-001');
            expect(plan.status).toBe('draft');
        });
        it('should allow optional fields', () => {
            const plan = {
                id: 'M1-002',
                title: 'Test Plan with Details',
                milestone: 'M1',
                status: 'ready',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                description: 'Test description',
                acceptance_criteria: 'Test acceptance criteria'
            };
            expect(plan.description).toBe('Test description');
            expect(plan.acceptance_criteria).toBe('Test acceptance criteria');
        });
    });
});
//# sourceMappingURL=types.test.js.map