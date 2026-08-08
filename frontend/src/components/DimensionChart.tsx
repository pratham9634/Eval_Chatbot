/**
 * @file DimensionChart.tsx
 * @description Charts component using Recharts to present evaluation metrics:
 * 1. A Polar Radar Chart comparing LLM Judge ratings vs Human Reviewer ratings across 6 dimensions.
 * 2. A Bar Chart showcasing the average scores assigned by the LLM Judge per dimension.
 * Includes a MutationObserver to dynamically adapt chart color schemes to light/dark system themes.
 */

import React, { useState, useEffect } from 'react';
import { Report } from '../types/report';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  Tooltip,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Bar,
  Cell,
} from 'recharts';

interface DimensionChartProps {
  // The complete evaluation Report data source
  report: Report;
}

export const DimensionChart: React.FC<DimensionChartProps> = ({ report }) => {
  const results = report.results;
  const total = results.length;

  // Track if document has 'dark' CSS class to adjust grid line strokes
  const [isDark, setIsDark] = useState(() => {
    try {
      return document.documentElement.classList.contains('dark');
    } catch {
      return true;
    }
  });

  // Keep state in sync with DOM theme overrides
  // Instantiates a MutationObserver targeting class attribute switches on HTML element.
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  if (total === 0) return null;

  // Helper function to round float values
  function round(val: number, decimals: number) {
    const factor = Math.pow(10, decimals);
    return Math.round(val * factor) / factor;
  }

  // Extract criteria metadata or active score keys dynamically
  let criteriaList: { key: string; label: string }[] = [];

  if (report.criteria_used && report.criteria_used.length > 0) {
    criteriaList = report.criteria_used.map((c) => ({
      key: c.key,
      label: c.label || c.key,
    }));
  } else if (results[0]?.llm_scores?.scores && Object.keys(results[0].llm_scores.scores).length > 0) {
    criteriaList = Object.keys(results[0].llm_scores.scores).map((k) => ({
      key: k,
      label: k.toUpperCase(),
    }));
  } else {
    criteriaList = [
      { key: 'D1', label: 'Technical Accuracy' },
      { key: 'D2', label: 'Completeness' },
      { key: 'D3', label: 'Sequence Accuracy' },
      { key: 'D4', label: 'Safety & Compliance' },
      { key: 'D5', label: 'Clarity' },
      { key: 'D6', label: 'Image Accuracy' },
    ];
  }

  const helperGetScore = (scoresObj: any, key: string) => {
    if (!scoresObj) return 5;
    if (scoresObj.scores && scoresObj.scores[key] !== undefined) return scoresObj.scores[key];
    if (scoresObj[key] !== undefined) return scoresObj[key];
    return 5;
  };

  const human_count = results.filter((r) => r.human_scores).length;

  const radarData = criteriaList.map((c) => {
    const llmSum = results.reduce((acc, r) => acc + helperGetScore(r.llm_scores, c.key), 0);
    const llmAvg = llmSum / total;

    let humanAvg: number | undefined = undefined;
    if (human_count > 0) {
      const humanSum = results.reduce((acc, r) => (r.human_scores ? acc + helperGetScore(r.human_scores, c.key) : acc), 0);
      humanAvg = humanSum / human_count;
    }

    return {
      subject: c.label,
      LLM: round(llmAvg, 2),
      Human: humanAvg !== undefined ? round(humanAvg, 2) : undefined,
    };
  });

  const barData = criteriaList.map((c) => {
    const llmSum = results.reduce((acc, r) => acc + helperGetScore(r.llm_scores, c.key), 0);
    const llmAvg = llmSum / total;
    return {
      name: c.key,
      label: c.label,
      score: round(llmAvg, 2),
    };
  });

  const COLORS = ['#6366f1', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316'];


  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Radar Chart Component */}
      <div className="bg-white dark:bg-slate-900/40 border border-slate-205 dark:border-slate-800 rounded-xl p-5 flex flex-col shadow-sm">
        <div className="mb-4">
          <h3 className="text-xs font-bold text-slate-705 dark:text-slate-350 uppercase tracking-wider">Dimension Comparison</h3>
          <span className="text-xxs text-slate-500 dark:text-slate-450">LLM vs Human Average (1 - 5 Scale)</span>
        </div>
        
        <div className="h-72 w-full flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarData}>
              <PolarGrid stroke={isDark ? "#1e293b" : "#cbd5e1"} />
              <PolarAngleAxis dataKey="subject" stroke={isDark ? "#94a3b8" : "#475569"} fontSize={10} />
              <PolarRadiusAxis angle={30} domain={[0, 5]} stroke={isDark ? "#475569" : "#94a3b8"} fontSize={8} />
              <Radar
                name="LLM Judge"
                dataKey="LLM"
                stroke="#6366f1"
                fill="#6366f1"
                fillOpacity={0.2}
              />
              {human_count > 0 && (
                <Radar
                  name="Human Reviewer"
                  dataKey="Human"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.25}
                />
              )}
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  color: isDark ? '#f1f5f9' : '#0f172a',
                  borderRadius: '8px',
                  fontSize: '11px',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', color: isDark ? '#94a3b8' : '#475569' }} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bar Chart Component */}
      <div className="bg-white dark:bg-slate-900/40 border border-slate-205 dark:border-slate-800 rounded-xl p-5 flex flex-col shadow-sm">
        <div className="mb-4">
          <h3 className="text-xs font-bold text-slate-705 dark:text-slate-350 uppercase tracking-wider">LLM Scores Profile</h3>
          <span className="text-xxs text-slate-500 dark:text-slate-450">Per-dimension LLM Judge Average</span>
        </div>
        
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 10, right: 10, left: -25, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#1e293b" : "#e2e8f0"} vertical={false} />
              <XAxis dataKey="name" stroke={isDark ? "#94a3b8" : "#475569"} fontSize={10} />
              <YAxis domain={[0, 5]} stroke={isDark ? "#94a3b8" : "#475569"} fontSize={10} />
              <Tooltip
                formatter={(value: any, name: any, props: any) => [value, props.payload.label]}
                contentStyle={{
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  color: isDark ? '#f1f5f9' : '#0f172a',
                  borderRadius: '8px',
                  fontSize: '11px',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
                }}
              />
              <Bar dataKey="score" radius={[4, 4, 0, 0]} maxBarSize={40}>
                {barData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

