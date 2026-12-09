import React from 'react';
import '../analytics.css';

export default function AnalyticsSkeleton() {
  return (
    <div className="analytics-skeleton-container">
      {/* KPI Skeletons */}
      <div className="analytics-skeleton-grid-kpi">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="analytics-skeleton-card analytics-skeleton-kpi-item"
          />
        ))}
      </div>

      {/* Charts Skeleton */}
      <div className="analytics-skeleton-grid-charts">
        <div className="analytics-skeleton-card analytics-skeleton-chart-item" />
        <div className="analytics-skeleton-card analytics-skeleton-chart-item" />
      </div>

      {/* Batch Cards Skeleton */}
      <div className="analytics-skeleton-grid-batches">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="analytics-skeleton-card analytics-skeleton-batch-item"
          />
        ))}
      </div>
    </div>
  );
}
