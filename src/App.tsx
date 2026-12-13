import { useEffect, useState } from "react";
import { AlertCircle, Moon, Sun, X } from "lucide-react";
import { CodeEditor } from "./components/CodeEditor";
import { RecentReviews } from "./components/RecentReviews";
import { ReviewOptions } from "./components/ReviewOptions";
import { ReviewResults } from "./components/ReviewResults";
import { ALL_FOCUS_AREAS } from "./data/samples";
import { analyzeCodeLocally } from "./utils/localReviewEngine";
import { analyzeCodeWithLocalLlm } from "./utils/webLlmReviewEngine";
import type {
  CodeReviewResult,
  FocusArea,
  ReviewEngineMode,
  ReviewHistoryEntry,
  ReviewStrictness,
} from "./types/review";

const MAX_CODE_CHARS = 100_000;

const SESSION_HISTORY_KEY = "codelens-session-history";
const THEME_STORAGE_KEY = "codelens-theme";

function loadSessionHistory(): ReviewHistoryEntry[] {
  try {
    const raw = sessionStorage.getItem(SESSION_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === "light"
        ? "light"
        : "dark";
    } catch {
      return "dark";
    }
  });

  const [code, setCode] = useState("");
  const [filename, setFilename] = useState<string | undefined>(undefined);
  const [language, setLanguage] = useState("Auto-detect");
  const [focusAreas, setFocusAreas] = useState<FocusArea[]>(
    ALL_FOCUS_AREAS.map((area) => area.id)
  );
  const [strictness, setStrictness] = useState<ReviewStrictness>("standard");
  const [engineMode, setEngineMode] = useState<ReviewEngineMode>("static");

  const [isLoading, setIsLoading] = useState(false);
  const [llmProgress, setLlmProgress] = useState<{
    percent: number;
    text: string;
    stage: "loading" | "generating";
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CodeReviewResult | null>(null);

  const [history, setHistory] = useState<ReviewHistoryEntry[]>(() =>
    loadSessionHistory()
  );
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);

  // Sync theme class with <html> and persist preference
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Persist session history in sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // Ignore quota errors
    }
  }, [history]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleToggleFocusArea = (area: FocusArea) => {
    setFocusAreas((prev) =>
      prev.includes(area) ? prev.filter((item) => item !== area) : [...prev, area]
    );
  };

  const handleSelectAllFocusAreas = () => {
    setFocusAreas(ALL_FOCUS_AREAS.map((area) => area.id));
  };

  const handleClear = () => {
    setCode("");
    setFilename(undefined);
    setLanguage("Auto-detect");
    setResult(null);
    setError(null);
    setActiveHistoryId(null);
  };

  const handleReviewSubmit = async () => {
    setError(null);

    if (!code.trim()) {
      setError(
        "Your code box is empty. Paste a snippet, upload a file, or click 'Try an example' to get started."
      );
      return;
    }

    if (focusAreas.length === 0) {
      setError("Please select at least one review focus area before continuing.");
      return;
    }

    if (code.length > MAX_CODE_CHARS) {
      setError(
        `Your code is too long (${code.length.toLocaleString()} characters). Please keep submissions under ${MAX_CODE_CHARS.toLocaleString()} characters.`
      );
      return;
    }

    setIsLoading(true);
    setLlmProgress(null);
    setActiveHistoryId(null);

    try {
      let reviewResult: CodeReviewResult;

      if (engineMode === "static") {
        // Brief asynchronous yield so loading indicator renders smoothly
        await new Promise((resolve) => setTimeout(resolve, 180));
        reviewResult = analyzeCodeLocally({
          code,
          language,
          focusAreas,
          strictness,
          filename,
        });
      } else {
        reviewResult = await analyzeCodeWithLocalLlm(
          {
            code,
            language,
            focusAreas,
            strictness,
            filename,
          },
          engineMode,
          (progress) => setLlmProgress(progress)
        );
      }

      setResult(reviewResult);

      const newEntry: ReviewHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        filename,
        language,
        strictness,
        focusAreas: [...focusAreas],
        code,
        result: reviewResult,
      };

      setHistory((prev) => [newEntry, ...prev].slice(0, 15));
      setActiveHistoryId(newEntry.id);

      requestAnimationFrame(() => {
        document
          .getElementById("review-output")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong while analyzing your code.";
      setError(message);
    } finally {
      setIsLoading(false);
      setLlmProgress(null);
    }
  };

  const handleRestoreHistory = (entry: ReviewHistoryEntry) => {
    setError(null);
    setCode(entry.code);
    setFilename(entry.filename);
    setLanguage(entry.language);
    setFocusAreas(entry.focusAreas);
    setStrictness(entry.strictness);
    setResult(entry.result);
    setActiveHistoryId(entry.id);
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeHistoryId === id) {
      setActiveHistoryId(null);
    }
  };

  const handleClearHistory = () => {
    setHistory([]);
    setActiveHistoryId(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-white"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0 text-blue-600 dark:text-blue-400"
            >
              <circle
                cx="10.5"
                cy="10.5"
                r="7.25"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M16 16L21 21"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M8.5 8.5L7 10.5L8.5 12.5M12.5 8.5L14 10.5L12.5 12.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>CodeLens</span>
          </a>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex dark:text-slate-300"
          >
            <a
              href="#how-it-works"
              className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 dark:hover:text-white"
            >
              How It Works
            </a>
            <a
              href="#code-workspace"
              className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 dark:hover:text-white"
            >
              Code Editor
            </a>
            {result && (
              <a
                href="#review-output"
                className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 dark:hover:text-white"
              >
                Review Report
              </a>
            )}
          </nav>

          {/* Zone 3: Light / Dark Theme Toggle */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <span>Light mode</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  <span>Dark mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        id="top"
        className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 sm:py-8"
      >
        {/* How It Works Note */}
        <section
          id="how-it-works"
          aria-label="How CodeLens works"
          className="mb-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 text-balance sm:text-2xl dark:text-white">
                Clear, plain-English code reviews in seconds
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Paste code or upload a file, pick your review priorities, and get instant, offline-ready fixes directly in your browser with no API keys required.
              </p>
            </div>

            <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:max-w-2xl">
              <li className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                <span className="font-mono text-xs font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                  01.
                </span>
                <p className="mt-0.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                  Paste code or upload a source file
                </p>
              </li>
              <li className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                <span className="font-mono text-xs font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                  02.
                </span>
                <p className="mt-0.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                  Choose focus areas &amp; strictness
                </p>
              </li>
              <li className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                <span className="font-mono text-xs font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                  03.
                </span>
                <p className="mt-0.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                  Review fixes, copy, or export Markdown
                </p>
              </li>
            </ol>
          </div>
        </section>

        {/* Friendly Error Alert */}
        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setError(null)}
              className="rounded-md p-1 text-rose-700 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300 dark:hover:bg-rose-900/50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Workspace Grid: Main Editor + Results on Left, Session History Sidebar on Right */}
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
          <div id="code-workspace" className="flex min-w-0 flex-col gap-6">
            <CodeEditor
              code={code}
              onCodeChange={setCode}
              language={language}
              onLanguageChange={setLanguage}
              filename={filename}
              onFilenameChange={setFilename}
              onFileError={setError}
              disabled={isLoading}
            />

            <ReviewOptions
              focusAreas={focusAreas}
              onToggleFocusArea={handleToggleFocusArea}
              onSelectAllFocusAreas={handleSelectAllFocusAreas}
              strictness={strictness}
              onStrictnessChange={setStrictness}
              engineMode={engineMode}
              onEngineModeChange={setEngineMode}
              onSubmit={handleReviewSubmit}
              onClear={handleClear}
              isLoading={isLoading}
              canClear={Boolean(code || result || error)}
            />

            {/* Loading Progress / Skeleton */}
            {isLoading && (
              <div
                aria-live="polite"
                aria-label="Analyzing your code"
                className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                {llmProgress && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-blue-900 dark:text-blue-200">
                      <span className="truncate">{llmProgress.text}</span>
                      <span className="font-mono tabular-nums shrink-0">
                        {llmProgress.percent}%
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-blue-100 dark:bg-blue-900/50">
                      <div
                        className="h-full bg-blue-600 transition-all duration-150 dark:bg-blue-400"
                        style={{ width: `${Math.min(100, Math.max(4, llmProgress.percent))}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-4">
                  <div className="h-10 w-28 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-56 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                </div>
                <div className="space-y-2 pt-2">
                  <div className="h-3.5 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                  <div className="h-3.5 w-5/6 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
                <div className="grid grid-cols-1 gap-3 pt-2">
                  <div className="h-24 w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/60" />
                  <div className="h-24 w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/60" />
                </div>
              </div>
            )}

            {/* Structured Review Results */}
            {!isLoading && result && (
              <ReviewResults
                result={result}
                filename={filename}
                strictness={strictness}
                focusAreas={focusAreas}
                onClear={handleClear}
              />
            )}
          </div>

          {/* Session History Sidebar */}
          <div className="xl:sticky xl:top-6">
            <RecentReviews
              entries={history}
              activeId={activeHistoryId}
              onSelect={handleRestoreHistory}
              onDelete={handleDeleteHistory}
              onClearAll={handleClearHistory}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
