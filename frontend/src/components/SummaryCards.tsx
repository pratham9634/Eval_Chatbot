/**
 * @file SummaryCards.tsx
 * @description Renders statistical metrics cards. Displays:
 * - Total Questions seed.
 * - Overall Average rating.
 * - Pass Rate percentage.
 * - Failed questions totals.
 * - Pending reviews count.
 * - Reviewed questions count.
 * - Average response latency metrics.
 */

import React from 'react';
import { Report } from '../types/report';
import { HelpCircle, Star, Target, ShieldAlert, Clock, CheckSquare, Zap } from 'lucide-react';

interface SummaryCardsProps {
  // Evaluation report containing stats to display
  report: Report;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({ report }) => {
  // Construct data schemas mapping labels, icon structures, backgrounds, and description labels
  const cards = [
    {
      title: 'Total Questions',
      value: report.total_questions,
      icon: <HelpCircle className="w-5 h-5 text-indigo-605 dark:text-indigo-400" />,
      iconBg: 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-100 dark:border-indigo-900/40',
      borderColor: 'border-l-indigo-500',
      description: 'Size of question bank seed',
    },
    {
      title: 'Average Score',
      value: report.average_score.toFixed(1),
      max: '/ 5.0',
      icon: <Star className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
      iconBg: 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-100 dark:border-amber-900/40',
      borderColor: 'border-l-amber-500',
      description: 'Active score average',
    },
    {
      title: 'Pass Rate',
      value: `${Math.round(report.pass_rate)}%`,
      icon: <Target className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
      iconBg: 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-100 dark:border-emerald-900/40',
      borderColor: 'border-l-emerald-500',
      description: 'Overall pass percentage (score ≥ 4.0)',
    },
    {
      title: 'Failed Questions',
      value: report.failure_count,
      icon: <ShieldAlert className="w-5 h-5 text-red-655 dark:text-red-400" />,
      iconBg: 'bg-red-50/80 dark:bg-red-950/40 border-red-100 dark:border-red-900/40',
      borderColor: 'border-l-red-500',
      description: 'Critical issues (score < 3.0)',
    },
    {
      title: 'Pending Reviews',
      value: report.pending_reviews,
      icon: <Clock className="w-5 h-5 text-amber-650 dark:text-amber-550" />,
      iconBg: 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-100 dark:border-amber-900/40',
      borderColor: 'border-l-amber-500',
      description: 'Awaiting human review',
    },
    {
      title: 'Reviewed Questions',
      value: report.reviewed_count,
      icon: <CheckSquare className="w-5 h-5 text-sky-655 dark:text-sky-400" />,
      iconBg: 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-100 dark:border-sky-900/40',
      borderColor: 'border-l-sky-500',
      description: 'Completed human reviews',
    },
    {
      title: 'Avg Latency',
      value: report.average_latency_ms != null
        ? report.average_latency_ms >= 1000
          ? `${(report.average_latency_ms / 1000).toFixed(2)}s`
          : `${Math.round(report.average_latency_ms)}ms`
        : 'N/A',
      icon: <Zap className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />,
      iconBg: 'bg-cyan-50/80 dark:bg-cyan-950/40 border-cyan-100 dark:border-cyan-900/40',
      borderColor: 'border-l-cyan-500',
      description: 'Avg chatbot response time',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-4">
      {cards.map((card, idx) => (
        <div
          key={idx}
          className={`bg-white/80 dark:bg-slate-900/50 backdrop-blur-md border-y border-r border-slate-200/80 dark:border-slate-800 border-l-4 ${card.borderColor} rounded-r-xl p-4 flex flex-col justify-between hover:bg-white dark:hover:bg-slate-900/80 transition-all duration-300 shadow-sm hover:shadow-md hover:-translate-y-0.5`}
        >
          <div className="flex justify-between items-start mb-2">
            <span className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {card.title}
            </span>
            <div className={`p-1 rounded-lg border ${card.iconBg}`}>
              {card.icon}
            </div>
          </div>
          
          <div className="flex items-baseline space-x-1.5 mt-1">
            <span className="text-2xl font-black text-slate-850 dark:text-slate-100 tracking-tight">
              {card.value}
            </span>
            {card.max && (
              <span className="text-xs text-slate-500 dark:text-slate-505 font-semibold">{card.max}</span>
            )}
          </div>
          
          <span className="text-xxs text-slate-500 dark:text-slate-450 font-medium tracking-wide mt-2 block">
             {card.description}
          </span>
        </div>
      ))}
    </div>
  );
};

