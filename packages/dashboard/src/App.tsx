import React from 'react';
import { MilestoneProgress, PlanList, TaskSummary } from './components/index.js';
import './App.css';

function App() {
  // Example: Show TaskSummary for a specific plan (can be made interactive later)
  const [selectedPlanId, setSelectedPlanId] = React.useState<string | null>(null);

  return (
    <div className="app">
      <header className="app-header">
        <h1>observer-workflow Dashboard</h1>
        <p className="app-subtitle">实时项目进度监控</p>
      </header>

      <main className="app-main">
        <section className="section">
          <MilestoneProgress />
        </section>

        <section className="section">
          <PlanList />
        </section>

        {/* TaskSummary example - can be shown when user clicks a plan */}
        {/* Uncomment to show TaskSummary for a specific plan */}
        {/* {selectedPlanId && (
          <section className="section">
            <TaskSummary planId={selectedPlanId} />
          </section>
        )} */}
      </main>

      <footer className="app-footer">
        <p>observer-workflow v0.1.0 | 数据每 5 秒自动刷新</p>
      </footer>
    </div>
  );
}

export default App;
