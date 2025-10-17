/**
 * MilestoneProgress component - Display milestone progress bars
 *
 * Shows all milestones (M1/M2/M3/M4) with:
 * - Progress percentage
 * - Color-coded progress bars (green for completed, blue for in progress, gray for pending)
 * - Statistics (total plans, completed plans, target date)
 */

import React from 'react';
import * as Progress from '@radix-ui/react-progress';
import { useMilestones } from '../api/queries.js';
import type { Milestone } from '@workflow-mcp/shared-types';
import './MilestoneProgress.css';

export function MilestoneProgress() {
  const { data: milestones, isLoading, error } = useMilestones();

  if (isLoading) {
    return (
      <div className="milestone-progress-container">
        <h2>项目里程碑</h2>
        <div className="loading">加载中...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="milestone-progress-container">
        <h2>项目里程碑</h2>
        <div className="error">错误：{error.message}</div>
      </div>
    );
  }

  if (!milestones || milestones.length === 0) {
    return (
      <div className="milestone-progress-container">
        <h2>项目里程碑</h2>
        <div className="empty">暂无里程碑数据</div>
      </div>
    );
  }

  return (
    <div className="milestone-progress-container">
      <h2>项目里程碑</h2>
      <div className="milestone-grid">
        {milestones.map(milestone => (
          <MilestoneCard key={milestone.milestone} milestone={milestone} />
        ))}
      </div>
    </div>
  );
}

interface MilestoneCardProps {
  milestone: Milestone;
}

function MilestoneCard({ milestone }: MilestoneCardProps) {
  // Determine progress bar color based on completion status
  const progressColor =
    milestone.progress_percentage === 100
      ? 'completed' // Green
      : milestone.progress_percentage > 0
      ? 'in-progress' // Blue
      : 'pending'; // Gray

  return (
    <div className="milestone-card">
      <div className="milestone-header">
        <h3 className="milestone-title">
          {milestone.milestone}: {milestone.title}
        </h3>
        <span className={`progress-badge ${progressColor}`}>
          {milestone.progress_percentage}%
        </span>
      </div>

      <Progress.Root className="progress-root" value={milestone.progress_percentage}>
        <Progress.Indicator
          className={`progress-indicator ${progressColor}`}
          style={{ width: `${milestone.progress_percentage}%` }}
        />
      </Progress.Root>

      <div className="milestone-stats">
        <div className="stat-item">
          <span className="stat-label">总计划</span>
          <span className="stat-value">{milestone.total_plans}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">已完成</span>
          <span className="stat-value">{milestone.completed_plans}</span>
        </div>
        {milestone.target_date && (
          <div className="stat-item">
            <span className="stat-label">目标日期</span>
            <span className="stat-value">{milestone.target_date}</span>
          </div>
        )}
      </div>

      {milestone.description && (
        <p className="milestone-description">{milestone.description}</p>
      )}
    </div>
  );
}
