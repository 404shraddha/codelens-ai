import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Info,
  ListChecks,
  RotateCcw,
  ShieldAlert,
  ThumbsUp,
} from "lucide-react";
import type {
  CodeReviewResult,
  FocusArea,
  IssueSeverity,
  ReviewStrictness,
} from "../types/review";
import { buildReviewMarkdown, downloadMarkdownFile } from "../utils/markdownExport";

interface ReviewResultsProps {
  result: CodeReviewResult;
  filename?: string;
  strictness: ReviewStrictness;
  focusAreas: FocusArea[];
  onClear: () => void;
}

function getScorePresentation(score: number): {
  label: string;
  badgeClasses: string;
} {
  if (score >= 8) {
    return {
      label: "Strong",
      badgeClasses:
        "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300",
    };
  }
  if (score >= 5) {
    return {
      label: "Needs Attention",
      badgeClasses:
        "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300",
    };
  }
  return {
    label: "Critical Issues",
    badgeClasses:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300",
  };
}

function getSeverityPresentation(severity: IssueSeverity): {
  classes: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (severity) {
    case "Critical":
      return {
        classes:
          "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300",
        Icon: ShieldAlert,
      };
    case "High":
      return {
        classes:
          "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800/70 dark:bg-orange-950/50 dark:text-orange-300",
        Icon: AlertCircle,
      };
    case "Medium":
      return {
        classes:
          "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300",
        Icon: AlertTriangle,
      };
    case "Low":
    default:
      return {
        classes:
          "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
        Icon: Info,
      };
  }
}

export const ReviewResults: React.FC<ReviewResultsProps> = ({
  result,
  filename,
  strictness,
  focusAreas,
  onClear,
}) => {
  const [copied, setCopied] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<"All" | IssueSeverity>("All");

  const scoreInfo = getScorePresentation(result.overallScore);

  const filteredIssues = useMemo(() => {
    if (severityFilter === "All") return result.issues;
    return result.issues.filter((issue) => issue.severity === severityFilter);
  }, [result.issues, severityFilter]);

  const improvedCodeLines = useMemo(
    () => result.improvedCode.split(/\r?\n/),
    [result.improvedCode]
  );

  const handleCopyImprovedCode = async () => {
    try {
      await navigator.clipboard.writeText(result.improvedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy method if clipboard API is restricted
      const textarea = document.createElement("textarea");
      textarea.value = result.improvedCode;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = () => {
    const md = buildReviewMarkdown({
      result,
      filename,
      strictness,
      focusAreas,
    });
    downloadMarkdownFile(md, result.detectedLanguage, filename);
  };

  const strictnessLabel =
    strictness === "friendly"
      ? "Friendly"
      : strictness === "strict"
        ? "Strict"
        : "Standard";

  return (
    <section
      id="review-output"
      aria-label="Code Review Results"
      className="flex flex-col gap-6"
    >
      {/* 1. Overall Score & Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-4">
            <div
              className={`inline-flex items-center gap-2.5 rounded-lg border px-3.5 py-2 tabular-nums ${scoreInfo.badgeClasses}`}
            >
              <span className="text-xl font-bold leading-none">
                {result.overallScore}/10
              </span>
              <span className="text-xs font-semibold">
                {scoreInfo.label}
              </span>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Review Summary
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                <span>{result.detectedLanguage}</span>
                <span aria-hidden="true">·</span>
                <span>{strictnessLabel} strictness</span>
                <span aria-hidden="true">·</span>
                <span>
                  {result.issues.length}{" "}
                  {result.issues.length === 1 ? "issue" : "issues"} found
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Download Review</span>
            </button>
            <button
              type="button"
              onClick={onClear}
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        <p className="mt-4 max-w-[75ch] text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
          {result.summary}
        </p>
      </div>

      {/* 2. Issues Found */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Issues Found ({result.issues.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Scoped to your selected focus areas
            </p>
          </div>

          {result.issues.length > 1 && (
            <div
              role="group"
              aria-label="Filter issues by severity"
              className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            >
              {(["All", "Critical", "High", "Medium", "Low"] as const).map(
                (level) => {
                  const active = severityFilter === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setSeverityFilter(level)}
                      className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        active
                          ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                      }`}
                    >
                      {level}
                    </button>
                  );
                }
              )}
            </div>
          )}
        </div>

        {result.issues.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              No issues were found in the selected focus areas. Check the strengths and next steps below for polish ideas.
            </span>
          </div>
        ) : filteredIssues.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
            No {severityFilter.toLowerCase()} severity issues in this review.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filteredIssues.map((issue, idx) => {
              const { classes, Icon } = getSeverityPresentation(issue.severity);
              return (
                <article
                  key={`${issue.title}-${idx}`}
                  className="rounded-lg border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${classes}`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{issue.severity}</span>
                    </span>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      <span>{issue.category}</span>
                      {issue.lineNumbers && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {issue.lineNumbers}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <h4 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {issue.title}
                  </h4>

                  <p className="mt-1.5 max-w-[75ch] text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {issue.explanation}
                  </p>

                  <div className="mt-3 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Suggested Fix
                    </span>
                    <p className="mt-1 max-w-[75ch] whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {issue.suggestedFix}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Improved Code */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Improved Code
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              Full corrected version · {improvedCodeLines.length} lines
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyImprovedCode}
            className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy code</span>
              </>
            )}
          </button>
        </div>

        <div className="max-h-[460px] overflow-auto rounded-b-xl bg-slate-50/70 p-4 dark:bg-[#0F172A]">
          <table className="w-full border-collapse font-mono text-[13px] leading-6">
            <tbody>
              {improvedCodeLines.map((line, index) => (
                <tr key={index}>
                  <td
                    aria-hidden="true"
                    className="w-10 select-none pr-4 text-right align-top text-slate-400 tabular-nums dark:text-slate-500"
                  >
                    {index + 1}
                  </td>
                  <td className="whitespace-pre text-slate-900 dark:text-slate-100">
                    {line || " "}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4 & 5. What Was Done Well + Suggested Next Steps */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2">
            <ThumbsUp
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              What Was Done Well
            </h3>
          </div>
          <ul className="flex flex-col gap-3">
            {result.strengths.map((point, index) => (
              <li
                key={index}
                className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2">
            <ListChecks
              className="h-4 w-4 text-blue-600 dark:text-blue-400"
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Suggested Next Steps
            </h3>
          </div>
          <ol className="flex flex-col gap-3">
            {result.nextSteps.map((step, index) => (
              <li
                key={index}
                className="flex items-start gap-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
              >
                <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums pt-0.5 dark:text-slate-500">
                  {String(index + 1).padStart(2, "0")}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};
