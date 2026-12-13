import React from "react";
import { Check, Loader2, Play, RotateCcw } from "lucide-react";
import { ALL_FOCUS_AREAS, STRICTNESS_OPTIONS } from "../data/samples";
import type {
  FocusArea,
  ReviewEngineMode,
  ReviewStrictness,
} from "../types/review";
import { LOCAL_LLM_MODELS } from "../utils/webLlmReviewEngine";

interface ReviewOptionsProps {
  focusAreas: FocusArea[];
  onToggleFocusArea: (area: FocusArea) => void;
  onSelectAllFocusAreas: () => void;
  strictness: ReviewStrictness;
  onStrictnessChange: (next: ReviewStrictness) => void;
  engineMode: ReviewEngineMode;
  onEngineModeChange: (next: ReviewEngineMode) => void;
  onSubmit: () => void;
  onClear: () => void;
  isLoading: boolean;
  canClear: boolean;
}

export const ReviewOptions: React.FC<ReviewOptionsProps> = ({
  focusAreas,
  onToggleFocusArea,
  onSelectAllFocusAreas,
  strictness,
  onStrictnessChange,
  engineMode,
  onEngineModeChange,
  onSubmit,
  onClear,
  isLoading,
  canClear,
}) => {
  const allSelected = focusAreas.length === ALL_FOCUS_AREAS.length;

  return (
    <div className="flex flex-col gap-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      {/* Focus Areas */}
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Review Focus Areas
          </h2>
          {!allSelected && (
            <button
              type="button"
              onClick={onSelectAllFocusAreas}
              disabled={isLoading}
              className="text-xs font-medium text-blue-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-blue-400"
            >
              Select all
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {ALL_FOCUS_AREAS.map(({ id, description }) => {
            const checked = focusAreas.includes(id);
            return (
              <label
                key={id}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
                  checked
                    ? "border-blue-500/50 bg-blue-50/50 dark:border-blue-500/40 dark:bg-blue-950/25"
                    : "border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700"
                } ${isLoading ? "pointer-events-none opacity-60" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleFocusArea(id)}
                  disabled={isLoading}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                    checked
                      ? "border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500"
                      : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800"
                  }`}
                >
                  {checked && <Check className="h-3 w-3 stroke-[2.5]" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                    {id}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Strictness Selector */}
      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
        <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
          Review Strictness
        </h2>
        <div
          role="radiogroup"
          aria-label="Review Strictness"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
        >
          {STRICTNESS_OPTIONS.map((option) => {
            const active = strictness === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isLoading}
                onClick={() => onStrictnessChange(option.id)}
                className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 ${
                  active
                    ? "border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                }`}
              >
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {option.label}
                </span>
                <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {option.hint}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Analysis Engine Selector */}
      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Review Engine
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Runs 100% locally in your browser · No API key needed
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label="Review Engine"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
        >
          <button
            type="button"
            role="radio"
            aria-checked={engineMode === "static"}
            disabled={isLoading}
            onClick={() => onEngineModeChange("static")}
            className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 ${
              engineMode === "static"
                ? "border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30"
                : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
            }`}
          >
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Instant Static Analyzer
            </span>
            <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              0 MB download · Runs immediately on any device
            </span>
          </button>

          {(["local-llm-0.5b", "local-llm-1.5b"] as const).map((modeKey) => {
            const info = LOCAL_LLM_MODELS[modeKey];
            const active = engineMode === modeKey;
            return (
              <button
                key={modeKey}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isLoading}
                onClick={() => onEngineModeChange(modeKey)}
                className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 ${
                  active
                    ? "border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                }`}
              >
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {info.label}
                </span>
                <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  WebGPU · {info.vramLabel} · Cached in browser
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Action Row */}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <button
          type="button"
          onClick={onSubmit}
          disabled={isLoading}
          className="inline-flex h-12 flex-1 items-center justify-center gap-2.5 whitespace-nowrap rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-75 dark:bg-blue-500 dark:hover:bg-blue-600 dark:focus-visible:ring-offset-slate-900 sm:flex-initial sm:min-w-[220px]"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Reviewing your code...</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Review My Code</span>
            </>
          )}
        </button>

        {canClear && (
          <button
            type="button"
            onClick={onClear}
            disabled={isLoading}
            className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Clear</span>
          </button>
        )}
      </div>
    </div>
  );
};
