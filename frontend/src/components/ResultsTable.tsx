/**
 * @file ResultsTable.tsx
 * @description Tabulates chatbot evaluation questions. Includes:
 * - Text-search filtering across IDs, prompts, and chatbot outputs.
 * - Multi-column sorting (ratings, latency, review state).
 * - Pagination controls (custom row sizes, page jumps).
 * - Style indicators (e.g. latency metrics color tags).
 */

import React, { useState, useMemo, useEffect } from 'react';
import { QuestionResult } from '../types/report';
import { StatusBadge } from './StatusBadge';
import { ArrowUpDown, ChevronUp, ChevronDown, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';

interface ResultsTableProps {
  // Array of question results inside the active report
  results: QuestionResult[];
  // ID of the currently selected question (for detailed review side-panel mounting)
  selectedId: string | null;
  // Selection change handler callback
  onSelect: (id: string) => void;
}

type SortField = 'score' | 'status' | 'latency' | null;
type SortOrder = 'asc' | 'desc' | null;

export const ResultsTable: React.FC<ResultsTableProps> = ({
  results,
  selectedId,
  onSelect,
}) => {
  // UI and dataset layout states
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<SortField>(null);
  const [sortOrder, setSortOrder] = useState<SortOrder>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5); // 5 rows per page default layout fit

  // Reset page index back to 1 when filters or dataset switches to prevent out-of-bounds page states
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, sortField, sortOrder, results]);

  /**
   * Truncates long strings to fit in table cell previews.
   */
  const truncate = (text: string, limit: number) => {
    if (text.length <= limit) return text;
    return text.substring(0, limit) + '...';
  };

  /**
   * Toggles column sort fields and orders (asc -> desc -> disabled).
   */
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      if (sortOrder === 'asc') {
        setSortOrder('desc');
      } else if (sortOrder === 'desc') {
        setSortField(null);
        setSortOrder(null);
      } else {
        setSortOrder('asc');
      }
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  // Perform client-side text filtering and column sorting on results array
  const filteredAndSortedResults = useMemo(() => {
    let list = [...results];

    // 1. Text Search Filter (scans ID, question prompt, answer keys, and chatbot responses)
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      list = list.filter(
        (r) =>
          r.id.toLowerCase().includes(term) ||
          r.question.toLowerCase().includes(term) ||
          r.expected_answer.toLowerCase().includes(term) ||
          r.chatbot_response.toLowerCase().includes(term)
      );
    }

    // 2. Sort Comparator (handles numeric ratings, review strings, and latency metrics)
    if (sortField && sortOrder) {
      list.sort((a, b) => {
        let valA: any;
        let valB: any;

        if (sortField === 'score') {
          valA = a.overall_score;
          valB = b.overall_score;
        } else if (sortField === 'status') {
          valA = a.review_status;
          valB = b.review_status;
        } else if (sortField === 'latency') {
          valA = a.latency_ms ?? 0;
          valB = b.latency_ms ?? 0;
        }

        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return list;
  }, [results, searchTerm, sortField, sortOrder]);

  // Compute page boundary aggregates
  const totalPages = Math.ceil(filteredAndSortedResults.length / rowsPerPage);

  // Extract page slices for table rows rendering
  const paginatedResults = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredAndSortedResults.slice(start, start + rowsPerPage);
  }, [filteredAndSortedResults, currentPage, rowsPerPage]);

  /**
   * Renders sort indicators matching active column triggers.
   */
  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 ml-1.5 opacity-45 group-hover:opacity-100 transition-opacity" />;
    }
    return sortOrder === 'asc' ? (
      <ChevronUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 ml-1.5" />
    ) : (
      <ChevronDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 ml-1.5" />
    );
  };

  return (
    <div className="bg-white/80 dark:bg-slate-900/40 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col shadow-sm">
      {/* Search Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search questions or answers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-2 pl-9 pr-4 text-xs text-slate-750 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-650 focus:ring-1 focus:ring-indigo-500/10 transition-all"
          />
        </div>
        
        <div className="text-xxs font-semibold text-slate-500 dark:text-slate-400">
          Filtered: {filteredAndSortedResults.length} / {results.length} total
        </div>
      </div>

      {/* Grid Table Container */}
      <div className="overflow-x-auto w-full">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-indigo-50/40 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xxs text-slate-600 dark:text-slate-400 uppercase tracking-wider font-bold select-none sticky top-0 z-10">
              <th className="px-5 py-3.5 w-20">ID</th>
              <th className="px-5 py-3.5">Question</th>
              <th
                onClick={() => handleSort('score')}
                className="px-5 py-3.5 w-36 cursor-pointer group hover:bg-indigo-100/40 dark:hover:bg-slate-850"
              >
                <div className="flex items-center">
                  Overall Score
                  {renderSortIcon('score')}
                </div>
              </th>
              <th
                onClick={() => handleSort('status')}
                className="px-5 py-3.5 w-36 cursor-pointer group hover:bg-indigo-100/40 dark:hover:bg-slate-850"
              >
                <div className="flex items-center">
                  Review Status
                  {renderSortIcon('status')}
                </div>
              </th>
              <th className="px-5 py-3.5 w-32">Result Status</th>
              <th
                onClick={() => handleSort('latency')}
                className="px-5 py-3.5 w-28 cursor-pointer group hover:bg-indigo-100/40 dark:hover:bg-slate-850"
              >
                <div className="flex items-center">
                  Latency
                  {renderSortIcon('latency')}
                </div>
              </th>
            </tr>
          </thead>
          
          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/40 text-xs">
            {filteredAndSortedResults.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-12 text-slate-500">
                  <div className="text-2xl mb-1.5">🔍</div>
                  <p className="font-semibold text-slate-600 dark:text-slate-400">No results found</p>
                  <p className="text-xxs text-slate-400 dark:text-slate-500 mt-0.5">Try altering your search term.</p>
                </td>
              </tr>
            ) : (
              paginatedResults.map((result) => {
                const isSelected = result.id === selectedId;

                return (
                  <tr
                    key={result.id}
                    onClick={() => onSelect(result.id)}
                    className={clsx(
                      'cursor-pointer transition-colors duration-150',
                      isSelected
                        ? 'bg-indigo-600/20 dark:bg-indigo-655/10 hover:bg-indigo-600/25 dark:hover:bg-indigo-655/15 border-l-2 border-l-indigo-600 dark:border-l-indigo-500'
                        : 'hover:bg-indigo-500/30 dark:hover:bg-indigo-500/30'
                    )}
                  >
                    <td className="px-5 py-3.5 font-semibold text-slate-500 dark:text-slate-400 font-mono">
                      {result.id}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 dark:text-slate-200 font-medium">
                      {truncate(result.question, 60)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-baseline space-x-1">
                        <strong className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                          {result.overall_score.toFixed(1)}
                        </strong>
                        <span className="text-xxs text-slate-400 dark:text-slate-500">/ 5</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={result.review_status} type="review" />
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={result.result_status} type="result" />
                    </td>
                    <td className="px-5 py-3.5">
                      {result.latency_ms != null ? (
                        <span className={clsx(
                          'text-xs font-semibold',
                          // Dynamic latency coloring categorizing response speed
                          // - <2s: Fast (Emerald)
                          // - 2s to 5s: Average (Amber)
                          // - >=5s: Slow (Red)
                          result.latency_ms < 2000 ? 'text-emerald-600 dark:text-emerald-400' :
                          result.latency_ms < 5000 ? 'text-amber-600 dark:text-amber-400' :
                          'text-red-600 dark:text-red-400'
                        )}>
                          {result.latency_ms >= 1000
                            ? `${(result.latency_ms / 1000).toFixed(2)}s`
                            : `${Math.round(result.latency_ms)}ms`}
                        </span>
                      ) : (
                        <span className="text-xxs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 bg-indigo-50/10 dark:bg-slate-900/20">
        {/* Rows Per Page Dropdown */}
        <div className="flex items-center space-x-2 text-xxs font-semibold text-slate-500 dark:text-slate-400">
          <span>Rows per page:</span>
          <select
            value={rowsPerPage}
            onChange={(e) => {
              setRowsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded py-1 px-1.5 text-slate-600 dark:text-slate-350 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
          </select>
        </div>

        {/* Page Display and Controls */}
        <div className="flex items-center space-x-3">
          <span className="text-xxs font-semibold text-slate-500 dark:text-slate-400">
            Showing {filteredAndSortedResults.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} to{' '}
            {Math.min(currentPage * rowsPerPage, filteredAndSortedResults.length)} of{' '}
            {filteredAndSortedResults.length} entries
          </span>

          <div className="flex items-center space-x-1">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              className="p-1 px-2 rounded bg-indigo-600 text-white dark:bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-700 border border-indigo-600 dark:border-indigo-600 text-xxs font-bold dark:text-white disabled:opacity-40 transition-colors flex items-center space-x-1 cursor-pointer"
              >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Prev</span>
            </button>
            
            <span className="text-xxs font-extrabold text-slate-700 dark:text-slate-355 px-2.5 py-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded">
              {currentPage} / {totalPages || 1}
            </span>

            <button
              disabled={currentPage === totalPages || totalPages === 0}
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              className="p-1 px-2 rounded bg-indigo-600 text-white dark:bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-700 border border-indigo-600 dark:border-indigo-600 text-xxs font-bold dark:text-white disabled:opacity-40 transition-colors flex items-center space-x-1 cursor-pointer"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

