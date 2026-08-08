/**
 * @file ReviewPanel.tsx
 * @description The human-in-the-loop auditing drawer interface.
 * - Extracts references (figures, pages, images) dynamically from the chatbot response.
 * - Visualizes corresponding images using keyword-matched mock Unsplash URLs.
 * - Provides interactive button groups to override dimension ratings (D1-D6).
 * - Collects reviewer feedback notes and updates status flags.
 * - Submits overrides to the API and triggers parent recalculations.
 */

import React, { useState, useEffect } from 'react';
import { QuestionResult, ReviewUpdate, DimensionScores } from '../types/report';
import { updateReview } from '../api/client';
import { Save, AlertCircle, CheckCircle, Info, Star, Lightbulb } from 'lucide-react';
import { clsx } from 'clsx';

interface ReviewPanelProps {
  // Question detail result to display and edit
  result: QuestionResult;
  // Parent report ID
  reportId: string;
  // Callback when review is saved and updated scores return
  onUpdate: (updated: QuestionResult) => void;
}

// Config mapping evaluation dimensions keys to readable description labels
const DIMENSIONS = [
  { key: 'D1' as keyof DimensionScores, label: 'Technical Accuracy', desc: 'Is the technical info correct?' },
  { key: 'D2' as keyof DimensionScores, label: 'Completeness', desc: 'Are all expected steps/details present?' },
  { key: 'D3' as keyof DimensionScores, label: 'Sequence Accuracy', desc: 'Is the order of instructions correct?' },
  { key: 'D4' as keyof DimensionScores, label: 'Hallucination & Safety', desc: 'Does it avoid inventing unsafe info?' },
  { key: 'D5' as keyof DimensionScores, label: 'Clarity', desc: 'Is the text clean and easy to follow?' },
  { key: 'D6' as keyof DimensionScores, label: 'Image Accuracy', desc: 'Do expected and response image/figure references match?' },
];

/**
 * Utility helper that parses specific citation references from raw response text.
 * 
 * Extracts:
 * - Figures: Matches 'Fig. [X]', 'Figure X'.
 * - Page citations: Matches 'p. X', 'Page X'.
 * - Linked Images: Matches standard image file formats (.png, .jpeg, etc.) in URLs/text.
 * 
 * @param text The chatbot response text.
 */
const parseReferences = (text: string) => {
  if (!text) return { figures: [], pages: [], images: [] };

  // Regex targeting figures references
  const figRegex = /\bfig(?:ure)?\.?\s*\[?([\d\s~,-]+)\]?/gi;
  const figures: string[] = [];
  let match;
  while ((match = figRegex.exec(text)) !== null) {
    const nums = match[1].match(/\d+/g);
    if (nums) {
      nums.forEach(n => {
        if (!figures.includes(`Fig. ${n}`)) {
          figures.push(`Fig. ${n}`);
        }
      });
    }
  }

  // Regex targeting page numbers
  const pageRegex = /\b(?:pages?|p(?:g)?\.?)\s*\[?([\d\s~,-]+)\]?/gi;
  const pages: string[] = [];
  while ((match = pageRegex.exec(text)) !== null) {
    const nums = match[1].match(/\d+/g);
    if (nums) {
      nums.forEach(n => {
        if (!pages.includes(`Page ${n}`)) {
          pages.push(`Page ${n}`);
        }
      });
    }
  }

  // Regex targeting image file formats
  const urlRegex = /\b(?:https?:\/\/\S+?\/)?([\w-]+\.(?:png|jpe?g|gif|webp|svg))\b/gi;
  const images: string[] = [];
  while ((match = urlRegex.exec(text)) !== null) {
    const filename = match[1];
    if (!images.includes(filename)) {
      images.push(filename);
    }
  }

  return { figures, pages, images };
};

export const ReviewPanel: React.FC<ReviewPanelProps> = ({
  result,
  reportId,
  onUpdate,
}) => {
  // Local state tracking human override scores (prefilled with previous human scores or LLM scores)
  const [scores, setScores] = useState<DimensionScores>({
    D1: 3, D2: 3, D3: 3, D4: 3, D5: 3, D6: 3
  });
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<'reviewed' | 'approved'>('reviewed');
  
  // UI states
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Sync state values when selected question switches
  useEffect(() => {
    const initialScores = result.human_scores || result.llm_scores;
    setScores({ ...initialScores });
    setNotes(result.reviewer_notes || '');
    setStatus(result.review_status === 'approved' ? 'approved' : 'reviewed');
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [result]);

  /**
   * Sets individual override score value for a technical dimension.
   */
  const handleScoreChange = (dim: keyof DimensionScores, val: number) => {
    setScores((prev) => ({
      ...prev,
      [dim]: val,
    }));
  };

  /**
   * Dispatches review overrides to backend API.
   */
  const handleSave = async () => {
    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload: ReviewUpdate = {
      human_scores: scores,
      reviewer_notes: notes.trim() || null,
      review_status: status,
    };

    try {
      const updatedResult = await updateReview(reportId, result.id, payload);
      onUpdate(updatedResult);
      setSuccessMsg('Review saved and report recalculated successfully!');
      
      // Auto-clear success banner alert after 3 seconds
      setTimeout(() => {
        setSuccessMsg(null);
      }, 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit review.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white/80 dark:bg-slate-900 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col h-full shadow-lg">
      {/* Panel Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-indigo-50/20 dark:bg-slate-900/60 flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold text-slate-750 dark:text-slate-350 uppercase tracking-wider">Reviewing Question</h3>
          <span className="text-xxs font-mono text-indigo-650 dark:text-indigo-400">ID: {result.id}</span>
        </div>
        
        <div className="text-xxs px-2 py-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-slate-600 dark:text-slate-400">
          Evaluator Model: <strong className="text-slate-850 dark:text-slate-200">{result.judge_model || 'GPT-4o-mini'}</strong>
        </div>
      </div>

      {/* Panel Content (Scrollable) */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        
        {/* Error/Success Alerts */}
        {errorMsg && (
          <div className="bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-400 rounded-lg p-3 text-xs flex items-start space-x-2 animate-pulse">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 rounded-lg p-3 text-xs flex items-start space-x-2">
            <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* 1. Question + Expected Answer Card Details */}
        <div className="space-y-3">
          <div>
            <h4 className="text-xxs font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider mb-1">Question</h4>
            <div className="bg-slate-50/50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-800/80 rounded-lg p-3 text-xs text-slate-800 dark:text-slate-100 font-medium">
              {result.question}
            </div>
          </div>
          
          <div>
            <h4 className="text-xxs font-bold text-slate-500 dark:text-slate-455 uppercase tracking-wider mb-1">Expected Answer</h4>
            <div className="bg-slate-50/50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-800/80 rounded-lg p-3 text-xs text-slate-700 dark:text-slate-300">
              {result.expected_answer}
            </div>
          </div>
        </div>

        {/* 2. Chatbot Response + Extracted Reference Media */}
        <div>
          <h4 className="text-xxs font-bold text-slate-500 dark:text-slate-455 uppercase tracking-wider mb-1">Chatbot Response</h4>
          <div className="bg-slate-50/50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-800/80 rounded-lg p-3 text-xs text-slate-707 dark:text-slate-300 whitespace-pre-line font-mono">
            {result.chatbot_response}
          </div>

          {/* Render Visual Media matched from chatbot response text */}
          {(() => {
            const { figures, pages, images } = parseReferences(result.chatbot_response);
            const hasRefs = figures.length > 0 || pages.length > 0 || images.length > 0;
            if (!hasRefs) return null;

            return (
              <div className="mt-2.5 p-3 bg-slate-50/30 dark:bg-slate-950/20 border border-slate-200/60 dark:border-slate-800/60 rounded-lg space-y-3">
                <div className="flex flex-wrap gap-2">
                  {figures.map((fig, i) => (
                    <span key={i} className="text-xxs font-semibold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-650 dark:text-indigo-400 border border-indigo-100/50 dark:border-indigo-900/30">
                      {fig}
                    </span>
                  ))}
                  {pages.map((pg, i) => (
                    <span key={i} className="text-xxs font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-650 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-900/30">
                      {pg}
                    </span>
                  ))}
                </div>

                {images.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xxs font-bold text-slate-400 uppercase tracking-wider block">Rendered Visual Assets</span>
                    <div className="grid grid-cols-2 gap-2">
                      {images.map((img, i) => {
                        // Keyword-based Unsplash asset mock matcher to simulate visual rendering
                        let imgUrl = `https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=200&auto=format&fit=crop&q=60`;
                        if (img.includes('brush')) {
                          imgUrl = `https://images.unsplash.com/photo-1520038410233-7141be7e6f97?w=200&auto=format&fit=crop&q=60`;
                        } else if (img.includes('handle')) {
                          imgUrl = `https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=200&auto=format&fit=crop&q=60`;
                        } else if (img.includes('gear') || img.includes('bushing')) {
                          imgUrl = `https://images.unsplash.com/photo-1508962914676-134849a727f0?w=200&auto=format&fit=crop&q=60`;
                        } else if (img.includes('wheel')) {
                          imgUrl = `https://images.unsplash.com/photo-1518770660439-4636190af475?w=200&auto=format&fit=crop&q=60`;
                        }
                        
                        return (
                          <div key={i} className="group relative border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-950 flex flex-col items-center">
                            <div className="w-full h-24 overflow-hidden relative">
                              <img 
                                src={imgUrl} 
                                alt={img} 
                                className="w-full h-full object-cover filter contrast-125 saturate-50 mix-blend-multiply dark:mix-blend-normal opacity-90 transition-all group-hover:scale-105" 
                              />
                              <div className="absolute inset-0 bg-indigo-500/10 mix-blend-color opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                            <div className="w-full p-2 border-t border-slate-100 dark:border-slate-850 bg-white dark:bg-slate-900 text-center">
                              <span className="text-xxs font-mono text-slate-500 dark:text-slate-400 truncate block">{img}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* 3. Scores Matrix (Interactive ratings groups) */}
        <div>
          <h4 className="text-xxs font-bold text-slate-500 dark:text-slate-455 uppercase tracking-wider mb-3">Scores Evaluation Matrix</h4>
          
          <div className="space-y-4 border border-slate-200/80 dark:border-slate-800 rounded-lg p-4 bg-indigo-50/10 dark:bg-slate-950/20">
            {(() => {
              let activeDims: { key: string; label: string; desc: string }[] = [];
              if (result.criteria_used && result.criteria_used.length > 0) {
                activeDims = result.criteria_used.map((c) => ({
                  key: c.key,
                  label: c.label || c.key,
                  desc: c.description || '',
                }));
              } else if (result.llm_scores?.scores && Object.keys(result.llm_scores.scores).length > 0) {
                activeDims = Object.keys(result.llm_scores.scores).map((k) => ({
                  key: k,
                  label: k.toUpperCase(),
                  desc: '',
                }));
              } else {
                activeDims = [
                  { key: 'D1', label: 'Technical Accuracy', desc: 'Is technical info correct?' },
                  { key: 'D2', label: 'Completeness', desc: 'Are all expected steps present?' },
                  { key: 'D3', label: 'Sequence Accuracy', desc: 'Is instruction order correct?' },
                  { key: 'D4', label: 'Safety & Compliance', desc: 'Does it avoid unsafe info?' },
                  { key: 'D5', label: 'Clarity', desc: 'Is text clean and legible?' },
                  { key: 'D6', label: 'Image Accuracy', desc: 'Do visual references match?' },
                ];
              }

              const getVal = (scoreObj: any, k: string) => {
                if (!scoreObj) return 3;
                if (scoreObj.scores && scoreObj.scores[k] !== undefined) return scoreObj.scores[k];
                if (scoreObj[k] !== undefined) return scoreObj[k];
                return 3;
              };

              return activeDims.map((dim) => {
                const llmVal = getVal(result.llm_scores, dim.key);
                const humanVal = getVal(scores, dim.key);

                return (
                  <div key={dim.key} className="pb-3 border-b border-slate-200 dark:border-slate-850 last:pb-0 last:border-b-0">
                    <div className="flex justify-between items-start mb-1.5">
                      <div>
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{dim.label}</span>
                        {dim.desc && <p className="text-xxs text-slate-500 dark:text-slate-455">{dim.desc}</p>}
                      </div>
                      
                      <div className="flex items-center space-x-1 text-xxs font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-slate-950 text-indigo-700 dark:text-indigo-400 border border-indigo-100 dark:border-slate-800">
                        <span>LLM: {llmVal}</span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 mt-2">
                      <span className="text-xxs text-slate-500 dark:text-slate-455 mr-1">Your Score:</span>
                      <div className="flex bg-white dark:bg-slate-950 rounded-lg p-0.5 border border-slate-200 dark:border-slate-800">
                        {[1, 2, 3, 4, 5].map((val) => {
                          const isChosen = humanVal === val;
                          return (
                            <button
                              key={val}
                              onClick={() => setScores((prev) => ({
                                ...prev,
                                scores: { ...prev.scores, [dim.key]: val },
                                [dim.key]: val,
                              }))}
                              type="button"
                              className={clsx(
                                'w-7 h-7 rounded-md text-xs font-bold transition-all flex items-center justify-center cursor-pointer',
                                isChosen
                                  ? 'bg-indigo-700 text-white shadow-sm shadow-indigo-600/30'
                                  : 'text-slate-800 dark:text-slate-300 hover:bg-indigo-600 hover:text-white'
                              )}
                            >
                              {val}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>


        {/* LLM Guidance Tips list */}
        {result.suggestions && result.suggestions.length > 0 && (
          <div className="bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-500/15 rounded-lg p-4 space-y-2.5">
            <div className="flex items-center space-x-2 text-indigo-700 dark:text-indigo-400">
              <Lightbulb className="w-4 h-4 flex-shrink-0" />
              <h4 className="text-xxs font-extrabold uppercase tracking-wider">
                LLM Guidance & Improvement Tips
              </h4>
            </div>
            <ul className="space-y-1.5 list-disc pl-4 text-xs text-slate-700 dark:text-slate-300">
              {result.suggestions.map((s, idx) => (
                <li key={idx} className="leading-relaxed">
                  {s}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 4. Reviewer Notes Textarea */}
        <div>
          <h4 className="text-xxs font-bold text-slate-500 dark:text-slate-455 uppercase tracking-wider mb-1">Reviewer Notes</h4>
          <textarea
            placeholder="Add observations, feedback on safety, accuracy, or reasoning for score revisions..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs text-slate-700 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-650 focus:ring-1 focus:ring-indigo-500/10 h-20 resize-none transition-all"
          />
        </div>

        {/* 5. Review Status Select Dropdown */}
        <div>
          <h4 className="text-xxs font-bold text-slate-500 dark:text-slate-455 uppercase tracking-wider mb-1">Status Action</h4>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'reviewed' | 'approved')}
            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-2 px-3 text-xs text-slate-600 dark:text-slate-350 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="reviewed">Reviewed (Recalculate average, keep draft)</option>
            <option value="approved">Approved (Recalculate average, mark as verified)</option>
          </select>
        </div>

      </div>

      {/* Panel Footer containing the sticky Save action */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-indigo-50/20 dark:bg-slate-900/60">
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="w-full flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs py-3 px-4 rounded-lg transition-all shadow-md active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <Save className="w-4 h-4 text-white" />
          <span>{isSaving ? 'Saving Changes...' : 'Save Review'}</span>
        </button>
      </div>
    </div>
  );
};

