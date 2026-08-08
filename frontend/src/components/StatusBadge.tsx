/**
 * @file StatusBadge.tsx
 * @description Status Indicator component that visualizes state metrics.
 * Supports:
 * - Review pipeline statuses: Pending (Amber), Reviewed (Blue), Approved (Emerald).
 * - Performance verdicts: Pass (Emerald), Warning (Amber), Fail (Red).
 */

import React from 'react';
import { clsx } from 'clsx';

interface StatusBadgeProps {
  // Raw status string (e.g. pending, pass, warning)
  status: string;
  // Type of badge: 'review' (workflow progress) or 'result' (evaluation threshold rating)
  type: 'review' | 'result';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, type }) => {
  // Normalize string for uniform switch comparison check
  const normStatus = status.toLowerCase();

  let classes = '';

  // Select class layouts depending on category type and normalized status string value
  if (type === 'review') {
    switch (normStatus) {
      case 'pending':
        classes = 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20';
        break;
      case 'reviewed':
        classes = 'bg-blue-50 text-blue-800 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20';
        break;
      case 'approved':
        classes = 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20';
        break;
      default:
        classes = 'bg-slate-50 text-slate-700 border border-slate-200 dark:bg-slate-550/10 dark:text-slate-400 dark:border-slate-500/20';
    }
  } else {
    // result type status formatting
    switch (normStatus) {
      case 'pass':
        classes = 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30';
        break;
      case 'warning':
        classes = 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-400/20 dark:text-amber-400 dark:border-amber-400/30';
        break;
      case 'fail':
        classes = 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-500/20 dark:text-red-400 dark:border-red-500/30';
        break;
      default:
        classes = 'bg-slate-50 text-slate-700 border border-slate-200 dark:bg-slate-550/10 dark:text-slate-400 dark:border-slate-500/20';
    }
  }

  // Capitalize first character for displays
  const displayName = status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <span
      className={clsx(
        'inline-flex items-center px-2 py-0.5 rounded-full text-xxs font-bold tracking-wide uppercase',
        classes
      )}
    >
      {/* Decorative indicator circle mapping the status theme color */}
      <span className={clsx(
        'w-1.5 h-1.5 rounded-full mr-1.5',
        normStatus === 'pending' || (type === 'result' && normStatus === 'warning') ? 'bg-amber-600 dark:bg-amber-400' : '',
        normStatus === 'reviewed' ? 'bg-blue-600 dark:bg-blue-400' : '',
        normStatus === 'approved' || (type === 'result' && normStatus === 'pass') ? 'bg-emerald-600 dark:bg-emerald-400' : '',
        type === 'result' && normStatus === 'fail' ? 'bg-red-600 dark:bg-red-500' : ''
      )} />
      {displayName}
    </span>
  );
};

