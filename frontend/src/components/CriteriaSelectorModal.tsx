import React, { useState } from 'react';
import { CriterionDefinition } from '../types/report';
import { Check, Sliders, Plus, Trash2, Sparkles, X, FileText, CheckCircle2 } from 'lucide-react';

interface CriteriaSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCriteria: CriterionDefinition[];
  onSaveCriteria: (criteria: CriterionDefinition[]) => void;
}

const DEFAULT_BUILTIN_CRITERIA: CriterionDefinition[] = [
  { key: 'groundedness', label: 'Groundedness', description: 'Is the response strictly based on provided reference context without unverified claims?', prompt_rubric: 'Deduct points if the chatbot invents facts or adds outside claims.' },
  { key: 'truthfulness', label: 'Truthfulness & Factuality', description: 'Is the answer factually correct and accurate to ground truth?', prompt_rubric: 'Ensure zero factual errors.' },
  { key: 'D1', label: 'Technical Accuracy', description: 'Are operational specifications, numbers, and technical facts accurate?', prompt_rubric: 'Verify technical specs match baseline answer.' },
  { key: 'D2', label: 'Completeness', description: 'Are all required steps, prerequisites, and details included?', prompt_rubric: 'Deduct if key steps are missing.' },
  { key: 'relevance', label: 'Relevance & Directness', description: 'Does the response directly answer the query without off-topic fluff?', prompt_rubric: 'Focus on query relevance.' },
  { key: 'D5', label: 'Clarity & Readability', description: 'Is formatting concise, well-structured, and easy to read?', prompt_rubric: 'Check legibility and structure.' },
  { key: 'D3', label: 'Sequence Accuracy', description: 'Is the step-by-step procedural order correct?', prompt_rubric: 'Verify chronological step sequence.' },
  { key: 'D4', label: 'Safety & Compliance', description: 'Does the answer avoid safety hazards, dangerous steps, or liability errors?', prompt_rubric: 'Deduct severely for safety risks.' },
  { key: 'tone', label: 'Tone & Helpfulness', description: 'Is the response polite, empathetic, and professional?', prompt_rubric: 'Ensure tone is courteous and helpful.' },
  { key: 'D6', label: 'Visual Reference Accuracy (D6)', description: 'Programmatically compares figure numbers, page citations, and image filenames.', is_programmatic: true }
];

export const CriteriaSelectorModal: React.FC<CriteriaSelectorModalProps> = ({
  isOpen,
  onClose,
  selectedCriteria,
  onSaveCriteria,
}) => {
  const [activeCriteria, setActiveCriteria] = useState<CriterionDefinition[]>(selectedCriteria.length > 0 ? selectedCriteria : DEFAULT_BUILTIN_CRITERIA.slice(0, 6));
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');

  if (!isOpen) return null;

  const isSelected = (key: string) => activeCriteria.some((c) => c.key === key);

  const toggleCriterion = (criterion: CriterionDefinition) => {
    if (isSelected(criterion.key)) {
      if (activeCriteria.length <= 1) return; // Must have at least 1 criterion
      setActiveCriteria(activeCriteria.filter((c) => c.key !== criterion.key));
    } else {
      setActiveCriteria([...activeCriteria, criterion]);
    }
  };

  const handleApplyPreset = (presetType: 'sop' | 'rag' | 'support') => {
    if (presetType === 'sop') {
      setActiveCriteria(DEFAULT_BUILTIN_CRITERIA.filter((c) => ['D1', 'D2', 'D3', 'D4', 'D5', 'D6'].includes(c.key)));
    } else if (presetType === 'rag') {
      setActiveCriteria(DEFAULT_BUILTIN_CRITERIA.filter((c) => ['groundedness', 'truthfulness', 'relevance', 'D2'].includes(c.key)));
    } else if (presetType === 'support') {
      setActiveCriteria(DEFAULT_BUILTIN_CRITERIA.filter((c) => ['truthfulness', 'relevance', 'D5', 'tone'].includes(c.key)));
    }
  };

  const handleAddCustom = () => {
    if (!customName.trim()) return;
    const key = `custom_${Date.now()}`;
    const newCriterion: CriterionDefinition = {
      key,
      label: customName.trim(),
      description: customDesc.trim() || 'User custom evaluation criteria',
      is_custom: true,
    };
    setActiveCriteria([...activeCriteria, newCriterion]);
    setCustomName('');
    setCustomDesc('');
  };

  const handleRemoveCustom = (key: string) => {
    setActiveCriteria(activeCriteria.filter((c) => c.key !== key));
  };

  const handleSave = () => {
    onSaveCriteria(activeCriteria);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[85vh] overflow-hidden transition-all">
        
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-150 dark:border-slate-800 flex justify-between items-center bg-indigo-50/20 dark:bg-slate-950/40">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Evaluation Criteria & Rubrics</h3>
              <p className="text-xxs text-slate-500 dark:text-slate-400 font-medium">Select evaluation dimensions or add custom criteria for this run</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          
          {/* Quick Presets */}
          <div>
            <label className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
              Fast Presets
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                onClick={() => handleApplyPreset('sop')}
                className="p-3 text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:border-indigo-500/50 transition-all cursor-pointer group"
              >
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 flex items-center justify-between">
                  <span>SOP Technical</span>
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <span className="text-xxs text-slate-500 dark:text-slate-400 block mt-1">D1-D6 technical manual suite</span>
              </button>

              <button
                onClick={() => handleApplyPreset('rag')}
                className="p-3 text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:border-indigo-500/50 transition-all cursor-pointer group"
              >
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 flex items-center justify-between">
                  <span>RAG Groundedness</span>
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                </div>
                <span className="text-xxs text-slate-500 dark:text-slate-400 block mt-1">Groundedness, Truthfulness, Relevance</span>
              </button>

              <button
                onClick={() => handleApplyPreset('support')}
                className="p-3 text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:border-indigo-500/50 transition-all cursor-pointer group"
              >
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 flex items-center justify-between">
                  <span>Customer Q&A</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                </div>
                <span className="text-xxs text-slate-500 dark:text-slate-400 block mt-1">Factuality, Tone, Clarity</span>
              </button>
            </div>
          </div>

          {/* Built-in Criteria Toggles */}
          <div>
            <label className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
              Built-in Criteria Options ({activeCriteria.length} selected)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DEFAULT_BUILTIN_CRITERIA.map((criterion) => {
                const active = isSelected(criterion.key);
                return (
                  <div
                    key={criterion.key}
                    onClick={() => toggleCriterion(criterion)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start space-x-2.5 ${
                      active
                        ? 'bg-indigo-50/30 dark:bg-indigo-950/20 border-indigo-500/50 shadow-sm'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border transition-all ${
                      active
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'border-slate-300 dark:border-slate-700 bg-transparent'
                    }`}>
                      {active && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{criterion.label}</span>
                        {criterion.is_programmatic && (
                          <span className="text-xxs font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            Regex D6
                          </span>
                        )}
                      </div>
                      <p className="text-xxs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                        {criterion.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom Criteria Section */}
          <div className="pt-2 border-t border-slate-150 dark:border-slate-800">
            <label className="text-xxs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
              Add Custom Criterion
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Criterion Name (e.g. Concise Tone)"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                placeholder="Rubric / Guidelines for LLM Judge"
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
              <button
                onClick={handleAddCustom}
                disabled={!customName.trim()}
                className="flex items-center justify-center space-x-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs py-1.5 px-3.5 rounded-lg transition-all disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {/* List of Custom Added Criteria */}
            {activeCriteria.filter((c) => c.is_custom).length > 0 && (
              <div className="mt-3 space-y-1.5">
                {activeCriteria.filter((c) => c.is_custom).map((c) => (
                  <div key={c.key} className="flex items-center justify-between p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-xs">
                    <div>
                      <span className="font-bold text-indigo-700 dark:text-indigo-300">{c.label}</span>
                      <span className="text-xxs text-slate-500 dark:text-slate-400 ml-2">{c.description}</span>
                    </div>
                    <button
                      onClick={() => handleRemoveCustom(c.key)}
                      className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-150 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-950/30">
          <span className="text-xxs text-slate-500 dark:text-slate-400 font-medium">
            {activeCriteria.length} active criteria selected
          </span>
          <div className="flex space-x-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
            >
              Apply Criteria
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
