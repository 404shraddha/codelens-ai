import React from "react";
import { Clock, Trash2 } from "lucide-react";
import type { ReviewHistoryEntry } from "../types/review";

interface RecentReviewsProps {
  entries: ReviewHistoryEntry[];
  activeId: string | null;
  onSelect: (entry: ReviewHistoryEntry) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export const RecentReviews: React.FC<RecentReviewsProps> = ({
  entries,
  activeId,
  onSelect,
  onDelete,
  onClearAll,
}) => {
  return (
    <aside
      aria-label="Recent Reviews"
      className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Clock
            className="h-4 w-4 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent Reviews
          </h2>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:text-slate-100"
          >
            Clear all
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="p-5 text-center">
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Reviews you run during this session will appear here so you can reopen them anytime.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {entries.map((entry) => {
            const isActive = entry.id === activeId;
            const title =
              entry.filename || `${entry.result.detectedLanguage} snippet`;
            const strictnessLabel =
              entry.strictness.charAt(0).toUpperCase() +
              entry.strictness.slice(1);

            return (
              <li key={entry.id} className="group relative flex items-center">
                <button
                  type="button"
                  onClick={() => onSelect(entry)}
                  className={`flex w-full flex-col items-start gap-1 px-4 py-3 pr-10 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                    isActive
                      ? "bg-blue-50/70 dark:bg-blue-950/30"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <span className="w-full truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {title}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {entry.result.overallScore}/10
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{strictnessLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTime(entry.createdAt)}</span>
                  </span>
                </button>

                <button
                  type="button"
                  aria-label={`Remove ${title} from history`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(entry.id);
                  }}
                  className="absolute right-2.5 flex h-8 w-8 items-center justify-center rounded-md text-slate-400 opacity-70 transition-colors hover:bg-slate-200/70 hover:text-slate-700 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
};
