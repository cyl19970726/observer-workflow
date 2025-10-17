/**
 * TaskSummary component - Display task statistics with charts
 *
 * Features:
 * - Pie/Bar chart showing task status distribution
 * - Total counts by status (pending, in_progress, blocked, completed)
 * - Filter by plan_id (optional)
 */

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import { useTaskSummary } from '../api/queries.js';
import './TaskSummary.css';

interface TaskSummaryProps {
  planId: string;
}

const STATUS_COLORS = {
  pending: '#94a3b8',      // Gray
  in_progress: '#3b82f6',  // Blue
  blocked: '#ef4444',      // Red
  completed: '#22c55e',    // Green
};

const STATUS_LABELS = {
  pending: '待执行',
  in_progress: '进行中',
  blocked: '阻塞中',
  completed: '已完成',
};

export function TaskSummary({ planId }: TaskSummaryProps) {
  const { data: summary, isLoading, error } = useTaskSummary(planId);

  if (isLoading) {
    return (
      <div className="task-summary-container">
        <h3>任务汇总 - {planId}</h3>
        <div className="loading">加载中...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="task-summary-container">
        <h3>任务汇总 - {planId}</h3>
        <div className="error">错误：{error.message}</div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="task-summary-container">
        <h3>任务汇总 - {planId}</h3>
        <div className="empty">暂无任务数据</div>
      </div>
    );
  }

  // Prepare chart data
  const chartData = [
    { name: STATUS_LABELS.pending, value: summary.pending, fill: STATUS_COLORS.pending },
    { name: STATUS_LABELS.in_progress, value: summary.in_progress, fill: STATUS_COLORS.in_progress },
    { name: STATUS_LABELS.blocked, value: summary.blocked, fill: STATUS_COLORS.blocked },
    { name: STATUS_LABELS.completed, value: summary.completed, fill: STATUS_COLORS.completed },
  ];

  // Calculate completion rate
  const completionRate = summary.total > 0
    ? Math.round((summary.completed / summary.total) * 100)
    : 0;

  return (
    <div className="task-summary-container">
      <h3>任务汇总 - {planId}</h3>

      <div className="task-stats-grid">
        <StatCard
          label="总任务"
          value={summary.total}
          color="#374151"
        />
        <StatCard
          label="已完成"
          value={summary.completed}
          color={STATUS_COLORS.completed}
        />
        <StatCard
          label="进行中"
          value={summary.in_progress}
          color={STATUS_COLORS.in_progress}
        />
        <StatCard
          label="待执行"
          value={summary.pending}
          color={STATUS_COLORS.pending}
        />
        {summary.blocked > 0 && (
          <StatCard
            label="阻塞中"
            value={summary.blocked}
            color={STATUS_COLORS.blocked}
          />
        )}
        <StatCard
          label="完成率"
          value={`${completionRate}%`}
          color="#374151"
        />
      </div>

      <div className="chart-container">
        <h4>任务状态分布</h4>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={chartData}>
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey="value" name="数量">
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: number | string;
  color: string;
}

function StatCard({ label, value, color }: StatCardProps) {
  return (
    <div className="stat-card">
      <span className="stat-card-label">{label}</span>
      <span className="stat-card-value" style={{ color }}>
        {value}
      </span>
    </div>
  );
}
