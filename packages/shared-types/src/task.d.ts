/**
 * Task type definitions
 */
import type { TaskStatus } from './status.js';
export interface Task {
    id: string;
    plan_id: string;
    title: string;
    status: TaskStatus;
    created_at: string;
    updated_at: string;
    description?: string;
    acceptance_criteria?: string;
}
export interface TaskDependency {
    task_id: string;
    depends_on_task_id: string;
    created_at: string;
}
export interface CreateTaskInput {
    id: string;
    plan_id: string;
    title: string;
    description?: string;
    acceptance_criteria?: string;
    depends_on?: string[];
}
export interface UpdateTaskInput {
    id: string;
    title?: string;
    description?: string;
    acceptance_criteria?: string;
    status?: TaskStatus;
}
//# sourceMappingURL=task.d.ts.map