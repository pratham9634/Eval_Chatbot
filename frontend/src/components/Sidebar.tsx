/**
 * @file Sidebar.tsx
 * @description The main navigation panel and configuration center.
 * - Integrates input fields for setting the target Chatbot API endpoint and selecting the Judge model.
 * - Persists config settings (endpoints, judge models, theme mode) locally in localStorage.
 * - Includes a custom JSON validator for checking custom questions banks (.json) schema.
 * - Houses primary control triggers for starting/stopping evaluations.
 * - Displays a catalog list of historical runs.
 */

import React, { useState, useRef, useEffect } from 'react';
import { ReportSummary, CriterionDefinition } from '../types/report';
import { Loader2, Plus, Calendar, Award, CheckCircle, Upload, Sun, Moon, Key, Eye, EyeOff, Sliders, Cpu } from 'lucide-react';
import { clsx } from 'clsx';
import { uploadQuestions } from '../api/client';
import { CriteriaSelectorModal } from './CriteriaSelectorModal';

interface SidebarProps {
  reports: ReportSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRunEvaluation: (chatbotUrl: string, judgeModel: string, apiKey: string, provider: string, selectedCriteria: CriterionDefinition[]) => void;
  onCancelEvaluation: () => void;
  isRunning: boolean;
  questions: any[];
  onQuestionsLoaded: (questions: any[], filename?: string) => void;
  uploadedFilename?: string;
}


export const Sidebar: React.FC<SidebarProps> = ({
  reports,
  selectedId,
  onSelect,
  onRunEvaluation,
  onCancelEvaluation,
  isRunning,
  questions,
  onQuestionsLoaded,
  uploadedFilename,
}) => {
  const [chatbotUrl, setChatbotUrl] = useState('');
  
  const [provider, setProvider] = useState<'openrouter' | 'openai'>(() => {
    try {
      return (localStorage.getItem('llm_provider') as any) || 'openrouter';
    } catch {
      return 'openrouter';
    }
  });

  const [apiKey, setApiKey] = useState(() => {
    try {
      return localStorage.getItem('llm_api_key') || '';
    } catch {
      return '';
    }
  });

  const [showKey, setShowKey] = useState(false);

  const [judgeModel, setJudgeModel] = useState(() => {
    try {
      return localStorage.getItem('judge_model') || 'anthropic/claude-3.5-sonnet';
    } catch {
      return 'anthropic/claude-3.5-sonnet';
    }
  });

  const [customModel, setCustomModel] = useState('');
  const [selectedCriteria, setSelectedCriteria] = useState<CriterionDefinition[]>([]);
  const [isCriteriaModalOpen, setIsCriteriaModalOpen] = useState(false);

  const [isMobileExpanded, setIsMobileExpanded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const cached = localStorage.getItem('theme');
      return cached === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const handleProviderChange = (val: 'openrouter' | 'openai') => {
    setProvider(val);
    localStorage.setItem('llm_provider', val);
    if (val === 'openrouter' && !judgeModel.includes('/')) {
      setJudgeModel('anthropic/claude-3.5-sonnet');
    } else if (val === 'openai' && judgeModel.includes('/')) {
      setJudgeModel('gpt-4o-mini');
    }
  };

  const handleApiKeyChange = (val: string) => {
    setApiKey(val);
    localStorage.setItem('llm_api_key', val);
  };

  const handleModelChange = (val: string) => {
    setJudgeModel(val);
    localStorage.setItem('judge_model', val);
  };

  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const [uploadMessage, setUploadMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const cachedUrl = localStorage.getItem('chatbot_url');
    if (cachedUrl) {
      setChatbotUrl(cachedUrl);
    }
  }, []);

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setChatbotUrl(val);
    localStorage.setItem('chatbot_url', val);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadMessage(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const json = JSON.parse(text);

        if (!Array.isArray(json) || json.length === 0) {
          throw new Error('Question bank must be a non-empty JSON array.');
        }

        for (let i = 0; i < json.length; i++) {
          const item = json[i];
          if (!item.id || !item.question || !item.expected_answer) {
            throw new Error(`Item at index ${i} missing required fields (id, question, expected_answer).`);
          }
        }

        const filename = file.name;
        await uploadQuestions(json);
        onQuestionsLoaded(json, filename);
        setUploadMessage({ type: 'success', text: 'Question bank updated!' });
      } catch (err: any) {
        setUploadMessage({ type: 'error', text: err.message || 'Invalid questions file.' });
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const getEffectiveModel = () => {
    if (judgeModel === 'custom') return customModel.trim() || 'gpt-4o-mini';
    return judgeModel;
  };

  const formatDate = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return new Intl.DateTimeFormat('en-US', {
        month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
      }).format(d);
    } catch {
      return isoStr;
    }
  };

  return (
    <>
      <aside className="w-full lg:w-80 h-auto lg:h-full bg-white/95 dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 flex flex-col flex-shrink-0 select-none transition-all duration-300 shadow-sm">
        {/* Sidebar Header Brand Panel */}
        <div className="p-4 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center border border-indigo-500/30">
              <span className="text-indigo-600 dark:text-indigo-400 font-bold text-sm">🤖</span>
            </div>
            <div>
              <h1 className="text-xs font-bold tracking-wider text-slate-800 dark:text-slate-100 uppercase">Chatbot Evaluator</h1>
              <span className="text-xxs text-indigo-600 dark:text-indigo-400 font-semibold tracking-wide block">OpenRouter & BYOK Ready</span>
            </div>
          </div>
          
          <div className="flex items-center space-x-1.5">
            <button
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-350 hover:text-indigo-600 dark:hover:text-white transition-all cursor-pointer"
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            >
              {theme === 'light' ? <Moon className="w-4 h-4 text-indigo-600" /> : <Sun className="w-4 h-4 text-amber-400" />}
            </button>

            <button
              onClick={() => setIsMobileExpanded(!isMobileExpanded)}
              className="lg:hidden p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-350 hover:text-slate-800 dark:hover:text-white"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
          </div>
        </div>

        {/* Collapsible Content */}
        <div className={clsx(
          "flex-1 flex flex-col min-h-0 overflow-hidden",
          isMobileExpanded ? "flex h-auto max-h-[80vh]" : "hidden lg:flex"
        )}>

        {/* Configuration Inputs */}
        <div className="p-4 border-b border-slate-150 dark:border-slate-800 space-y-3 bg-indigo-50/15 dark:bg-slate-950/20 overflow-y-auto">
          
          {/* Chatbot API Endpoint */}
          <div>
            <label className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              Target Chatbot Endpoint
            </label>
            <input
              type="text"
              placeholder="http://your-chatbot-endpoint/chat"
              value={chatbotUrl}
              onChange={handleUrlChange}
              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Provider Selection (OpenRouter vs OpenAI) */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                LLM Provider API
              </label>
              <span className="text-xxs text-indigo-600 dark:text-indigo-400 font-semibold">BYOK Enabled</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleProviderChange('openrouter')}
                className={clsx(
                  "py-1 px-2 text-xxs font-bold rounded transition-all cursor-pointer",
                  provider === 'openrouter'
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                OpenRouter
              </button>
              <button
                type="button"
                onClick={() => handleProviderChange('openai')}
                className={clsx(
                  "py-1 px-2 text-xxs font-bold rounded transition-all cursor-pointer",
                  provider === 'openai'
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                OpenAI Native
              </button>
            </div>
          </div>

          {/* API Key Input */}
          <div>
            <label className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              {provider === 'openrouter' ? 'OpenRouter API Key' : 'OpenAI API Key'}
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                placeholder={provider === 'openrouter' ? 'sk-or-v1-...' : 'sk-proj-...'}
                value={apiKey}
                onChange={(e) => handleApiKeyChange(e.target.value)}
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 pl-8 pr-8 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
              <Key className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* LLM Judge Model Selection */}
          <div>
            <label className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              LLM Judge Model
            </label>
            <select
              value={judgeModel}
              onChange={(e) => handleModelChange(e.target.value)}
              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {provider === 'openrouter' ? (
                <>
                  <option value="anthropic/claude-3.5-sonnet">Claude 3.5 Sonnet (Recommended)</option>
                  <option value="google/gemini-flash-1.5">Gemini 1.5 Flash (Fast)</option>
                  <option value="google/gemini-pro-1.5">Gemini 1.5 Pro</option>
                  <option value="deepseek/deepseek-chat">DeepSeek V3 / Chat</option>
                  <option value="deepseek/deepseek-r1">DeepSeek R1 Reasoning</option>
                  <option value="meta-llama/llama-3.3-70b-instruct">Meta Llama 3.3 70B</option>
                  <option value="openai/gpt-4o-mini">OpenAI GPT-4o Mini</option>
                  <option value="openai/gpt-4o">OpenAI GPT-4o</option>
                  <option value="custom">Custom Model Identifier...</option>
                </>
              ) : (
                <>
                  <option value="gpt-4o-mini">gpt-4o-mini (Default)</option>
                  <option value="gpt-4o">gpt-4o</option>
                  <option value="gpt-3.5-turbo">gpt-3.5-turbo</option>
                  <option value="custom">Custom Model Identifier...</option>
                </>
              )}
            </select>

            {judgeModel === 'custom' && (
              <input
                type="text"
                placeholder="e.g. mistralai/mistral-large"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                className="mt-1.5 w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
            )}
          </div>

          {/* Criteria Config Trigger */}
          <div>
            <label className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              Evaluation Criteria & Rubrics
            </label>
            <button
              type="button"
              onClick={() => setIsCriteriaModalOpen(true)}
              className="w-full flex items-center justify-between bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 text-xs text-slate-700 dark:text-slate-200 py-1.5 px-3 rounded-lg transition-all cursor-pointer"
            >
              <div className="flex items-center space-x-2">
                <Sliders className="w-3.5 h-3.5 text-indigo-500" />
                <span>Configure Criteria</span>
              </div>
              <span className="text-xxs font-bold px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                {selectedCriteria.length > 0 ? `${selectedCriteria.length} items` : 'Default'}
              </span>
            </button>
          </div>

          {/* SOP Questions Bank Upload */}
          <div>
            <label className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              Question Bank (.json)
            </label>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="w-full flex items-center justify-center space-x-1.5 bg-indigo-50/20 dark:bg-slate-950 border border-indigo-200/50 dark:border-slate-850 hover:bg-indigo-50/50 dark:hover:bg-slate-900 text-xs font-semibold text-indigo-600 dark:text-slate-300 py-1.5 px-3 rounded-lg transition-all disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{uploading ? 'Uploading...' : 'Upload Questions'}</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".json"
              className="hidden"
            />
            {questions.length > 0 ? (
              <div className="mt-1.5 text-xxs font-semibold px-2 py-1 rounded-lg border bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                ✓ {questions.length} items loaded ({uploadedFilename || 'test_questions.json'})
              </div>
            ) : (
              <div className="mt-1.5 text-xxs font-semibold px-2 py-1 rounded-lg border bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20">
                ⚠️ Upload a question bank to evaluate
              </div>
            )}
          </div>
        </div>

        {/* Primary Evaluation Trigger Button */}
        <div className="p-4 space-y-2">
          {isRunning ? (
            <button
              onClick={onCancelEvaluation}
              className="w-full flex items-center justify-center space-x-2 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-semibold text-sm py-2.5 px-4 rounded-lg transition-all shadow-md shadow-red-600/20 active:scale-[0.98] cursor-pointer animate-pulse"
            >
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Cancel Evaluation</span>
            </button>
          ) : (
            <button
              onClick={() => onRunEvaluation(chatbotUrl, getEffectiveModel(), apiKey, provider, selectedCriteria)}
              disabled={questions.length === 0 || !chatbotUrl.trim()}
              className="w-full flex items-center justify-center space-x-2 bg-gradient-to-r from-indigo-600 to-violet-650 hover:from-indigo-500 hover:to-violet-600 text-white font-semibold text-sm py-2.5 px-4 rounded-lg transition-all shadow-md shadow-indigo-600/20 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Plus className="w-4 h-4 text-white" />
              <span>Run Evaluation</span>
            </button>
          )}
        </div>

        {/* Historical Runs Catalog */}
        <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-2">
          <div className="px-2 pb-2 text-xxs font-bold text-slate-500 dark:text-slate-400 tracking-wider uppercase">
            History ({reports.length})
          </div>
          
          {reports.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center px-4">
              <span className="text-slate-400 text-2xl mb-1">📊</span>
              <p className="text-xs text-slate-400 font-medium">No runs recorded</p>
            </div>
          ) : (
            reports.map((report, idx) => {
              const evalNum = reports.length - idx;
              const isSelected = report.report_id === selectedId;

              return (
                <div
                  key={report.report_id}
                  onClick={() => onSelect(report.report_id)}
                  className={clsx(
                    'group p-3 rounded-lg cursor-pointer transition-all border text-left',
                    isSelected
                      ? 'bg-gradient-to-r from-white to-indigo-50/20 dark:from-slate-800/80 dark:to-slate-800/60 border-indigo-500/60 shadow-sm'
                      : 'bg-white/60 dark:bg-slate-900 border-slate-200 dark:border-slate-800/50 hover:bg-white dark:hover:bg-slate-850'
                  )}
                >
                  <div className="flex justify-between items-start mb-1.5">
                    <span className={clsx(
                      'text-xs font-semibold flex items-center space-x-1.5',
                      isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-700 dark:text-slate-200'
                    )}>
                      <span>Run #{evalNum}</span>
                      {report.status === 'cancelled' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                      )}
                    </span>
                    
                    <span className={clsx(
                      'text-xxs font-bold px-1.5 py-0.5 rounded border',
                      report.average_score >= 4.0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
                        : report.average_score >= 3.0
                        ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20'
                        : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20'
                    )}>
                      <Award className="w-3 h-3 mr-0.5 inline" />
                      {report.average_score.toFixed(1)}
                    </span>
                  </div>

                  <div className="flex items-center text-xxs text-slate-500 dark:text-slate-400 mb-2">
                    <Calendar className="w-3 h-3 mr-1 text-slate-400" />
                    <span>{formatDate(report.created_at)}</span>
                  </div>

                  <div className="flex justify-between items-center pt-1.5 border-t border-slate-150 dark:border-slate-800/60 text-xxs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center space-x-1">
                      <CheckCircle className="w-3 h-3 text-emerald-500" />
                      <span>Pass: <strong className="text-slate-700 dark:text-slate-200">{Math.round(report.pass_rate)}%</strong></span>
                    </div>
                    <span className="font-mono text-slate-400 truncate max-w-[70px]">
                      {report.judge_model || 'judge'}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
        </div>
      </aside>

      {/* Criteria Selection Modal */}
      <CriteriaSelectorModal
        isOpen={isCriteriaModalOpen}
        onClose={() => setIsCriteriaModalOpen(false)}
        selectedCriteria={selectedCriteria}
        onSaveCriteria={(criteria) => setSelectedCriteria(criteria)}
      />
    </>
  );
};


