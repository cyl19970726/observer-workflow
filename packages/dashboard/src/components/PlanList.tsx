/**
 * PlanList component - Display plans with filtering and sorting
 *
 * Features:
 * - Table view with columns: Plan ID, Title, Milestone, Status, Progress, Tasks
 * - Filters: milestone (M1/M2/M3/M4), status (pending/in_progress/completed)
 * - Status icons: ✅ (completed), 🔄 (in_progress), 📋 (pending), ⏸️ (paused), ❌ (cancelled)
 */

import React, { useState } from 'react';
import * as Select from '@radix-ui/react-select';
import { usePlans } from '../api/queries.js';
import type { Plan, PlanStatus } from '@workflow-mcp/shared-types';
import './PlanList.css';

const STATUS_ICONS: Record<PlanStatus, string> = {
  'pending': '📋',
  'in_progress': '🔄',
  'paused': '⏸️',
  'completed': '✅',
  'cancelled': '❌',
};

const STATUS_LABELS: Record<PlanStatus, string> = {
  'pending': '待执行',
  'in_progress': '进行中',
  'paused': '暂停',
  'completed': '已完成',
  'cancelled': '已取消',
};

export function PlanList() {
  const [selectedMilestone, setSelectedMilestone] = useState<string | undefined>(undefined);
  const [selectedStatus, setSelectedStatus] = useState<PlanStatus | undefined>(undefined);

  const { data: plans, isLoading, error } = usePlans({
    milestone: selectedMilestone,
    status: selectedStatus,
  });

  if (isLoading) {
    return (
      <div className="plan-list-container">
        <h2>计划列表</h2>
        <div className="loading">加载中...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="plan-list-container">
        <h2>计划列表</h2>
        <div className="error">错误：{error.message}</div>
      </div>
    );
  }

  return (
    <div className="plan-list-container">
      <div className="plan-list-header">
        <h2>计划列表</h2>
        <div className="plan-filters">
          <Select.Root value={selectedMilestone} onValueChange={(value) => setSelectedMilestone(value === 'all' ? undefined : value)}>
            <Select.Trigger className="select-trigger">
              <Select.Value placeholder="所有里程碑" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="select-content">
                <Select.Viewport>
                  <Select.Item value="all" className="select-item">
                    <Select.ItemText>所有里程碑</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="M1" className="select-item">
                    <Select.ItemText>M1</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="M2" className="select-item">
                    <Select.ItemText>M2</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="M3" className="select-item">
                    <Select.ItemText>M3</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="M4" className="select-item">
                    <Select.ItemText>M4</Select.ItemText>
                  </Select.Item>
                </Select.Viewport>
              </Select.Content>
            </Select.Portal>
          </Select.Root>

          <Select.Root value={selectedStatus} onValueChange={(value) => setSelectedStatus(value === 'all' ? undefined : value as PlanStatus)}>
            <Select.Trigger className="select-trigger">
              <Select.Value placeholder="所有状态" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="select-content">
                <Select.Viewport>
                  <Select.Item value="all" className="select-item">
                    <Select.ItemText>所有状态</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="pending" className="select-item">
                    <Select.ItemText>待执行</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="in_progress" className="select-item">
                    <Select.ItemText>进行中</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="paused" className="select-item">
                    <Select.ItemText>暂停</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="completed" className="select-item">
                    <Select.ItemText>已完成</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="cancelled" className="select-item">
                    <Select.ItemText>已取消</Select.ItemText>
                  </Select.Item>
                </Select.Viewport>
              </Select.Content>
            </Select.Portal>
          </Select.Root>
        </div>
      </div>

      {!plans || plans.length === 0 ? (
        <div className="empty">暂无计划数据</div>
      ) : (
        <div className="plan-table-wrapper">
          <table className="plan-table">
            <thead>
              <tr>
                <th>状态</th>
                <th>计划 ID</th>
                <th>标题</th>
                <th>里程碑</th>
                <th>优先级</th>
                <th>进度</th>
              </tr>
            </thead>
            <tbody>
              {plans.map(plan => (
                <PlanRow key={plan.id} plan={plan} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface PlanRowProps {
  plan: Plan;
}

function PlanRow({ plan }: PlanRowProps) {
  const statusIcon = STATUS_ICONS[plan.status];
  const statusLabel = STATUS_LABELS[plan.status];

  return (
    <tr className="plan-row">
      <td className="plan-status">
        <span className={`status-badge ${plan.status}`} title={statusLabel}>
          {statusIcon}
        </span>
      </td>
      <td className="plan-id">{plan.id}</td>
      <td className="plan-title">
        <div className="title-cell">
          <span className="title-text">{plan.title}</span>
          {plan.goal && (
            <span className="goal-text">{plan.goal}</span>
          )}
        </div>
      </td>
      <td className="plan-milestone">
        <span className="milestone-badge">{plan.milestone}</span>
      </td>
      <td className="plan-priority">
        <span className={`priority-badge p${plan.priority || 1}`}>
          P{plan.priority || 1}
        </span>
      </td>
      <td className="plan-progress">
        <div className="progress-cell">
          <div className="progress-bar-mini">
            <div
              className="progress-fill"
              style={{ width: `${plan.progress_percentage || 0}%` }}
            />
          </div>
          <span className="progress-text">{plan.progress_percentage || 0}%</span>
        </div>
      </td>
    </tr>
  );
}
