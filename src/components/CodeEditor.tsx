import React, { useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, FileCode2, Upload } from "lucide-react";
import {
  ACCEPTED_FILE_EXTENSIONS,
  SAMPLE_SNIPPETS,
  SUPPORTED_LANGUAGES,
  type SampleSnippet,
} from "../data/samples";

interface CodeEditorProps {
  code: string;
  onCodeChange: (nextCode: string) => void;
  language: string;
  onLanguageChange: (nextLang: string) => void;
  filename?: string;
  onFilenameChange: (nextFilename?: string) => void;
  onFileError: (message: string | null) => void;
  disabled?: boolean;
}

const LARGE_INPUT_CHARS = 15_000;
const LARGE_INPUT_LINES = 400;
const MAX_UPLOAD_BYTES = 250 * 1024; // 250 KB safety cap for browser uploads

export const CodeEditor: React.FC<CodeEditorProps> = ({
  code,
  onCodeChange,
  language,
  onLanguageChange,
  filename,
  onFilenameChange,
  onFileError,
  disabled = false,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [samplesOpen, setSamplesOpen] = useState(false);

  const lineNumbers = useMemo(() => {
    const count = code ? code.split(/\r?\n/).length : 1;
    const visualMin = Math.max(count, 14);
    return Array.from({ length: visualMin }, (_, idx) => idx + 1);
  }, [code]);

  const actualLineCount = useMemo(
    () => (code ? code.split(/\r?\n/).length : 0),
    [code]
  );

  const isLargeInput =
    code.length > LARGE_INPUT_CHARS || actualLineCount > LARGE_INPUT_LINES;

  const handleScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Allow Tab inside the code editor to indent by 2 spaces
    if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = code.slice(0, start) + "  " + code.slice(end);
      onCodeChange(updated);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    onFileError(null);

    if (file.size > MAX_UPLOAD_BYTES) {
      onFileError(
        `The file "${file.name}" is larger than 250 KB. Please upload a smaller source file or paste the relevant section.`
      );
      return;
    }

    try {
      const text = await file.text();
      if (text.includes("\u0000")) {
        onFileError(
          `The file "${file.name}" appears to be binary. Please upload a plain-text source code file.`
        );
        return;
      }
      onCodeChange(text);
      onFilenameChange(file.name);
      onLanguageChange("Auto-detect");
    } catch {
      onFileError(
        `Could not read "${file.name}". Please check file permissions or paste your code directly.`
      );
    }
  };

  const handleSelectSample = (sample: SampleSnippet) => {
    onFileError(null);
    onCodeChange(sample.code);
    onLanguageChange(sample.language);
    onFilenameChange(sample.filename);
    setSamplesOpen(false);
    textareaRef.current?.focus();
  };

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Language selector */}
          <label className="sr-only" htmlFor="language-select">
            Programming language
          </label>
          <div className="relative">
            <select
              id="language-select"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              disabled={disabled}
              className="h-10 appearance-none rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-8 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:border-slate-600"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
              aria-hidden="true"
            />
          </div>

          {/* Upload code file button */}
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_FILE_EXTENSIONS}
            onChange={handleFileSelected}
            className="hidden"
            aria-label="Upload code file"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Upload file</span>
          </button>

          {/* Try an example dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={disabled}
              onClick={() => setSamplesOpen((prev) => !prev)}
              aria-expanded={samplesOpen}
              aria-haspopup="menu"
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <FileCode2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Try an example</span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${samplesOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>

            {samplesOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setSamplesOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="menu"
                  className="absolute left-0 z-20 mt-1.5 w-64 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-800"
                >
                  {SAMPLE_SNIPPETS.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectSample(sample)}
                      className="flex w-full flex-col items-start rounded-md px-3 py-2 text-left transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-slate-700/70"
                    >
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {sample.label}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {sample.subtitle}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Clean unboxed metadata */}
        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
          {filename && (
            <>
              <span className="max-w-[160px] truncate font-mono text-slate-700 dark:text-slate-300">
                {filename}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{actualLineCount} lines</span>
          <span aria-hidden="true">·</span>
          <span>{code.length.toLocaleString()} chars</span>
        </div>
      </div>

      {/* Large input warning */}
      {isLargeInput && (
        <div
          role="status"
          className="flex items-start gap-2.5 border-b border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <span>
            Large code submission detected ({actualLineCount.toLocaleString()} lines). The review may take a little longer and will focus on the highest-impact findings.
          </span>
        </div>
      )}

      {/* Synchronized Line Numbers + Code Textarea */}
      <div className="relative flex h-[380px] sm:h-[420px] overflow-hidden rounded-b-xl bg-slate-50/60 dark:bg-[#0F172A]">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="select-none overflow-hidden border-r border-slate-200 bg-slate-100/80 py-4 pl-3 pr-3 text-right font-mono text-[13px] leading-6 text-slate-400 tabular-nums dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-500"
        >
          {lineNumbers.map((num) => (
            <div key={num}>{num}</div>
          ))}
        </div>

        <textarea
          ref={textareaRef}
          value={code}
          onChange={(e) => {
            onCodeChange(e.target.value);
            if (!e.target.value && filename) {
              onFilenameChange(undefined);
            }
          }}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="Source code input"
          placeholder="Paste your source code here, upload a file above, or click 'Try an example' to test CodeLens right away..."
          className="h-full w-full resize-none overflow-auto whitespace-pre bg-transparent px-4 py-4 font-mono text-[13px] leading-6 text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none disabled:opacity-60 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>
    </div>
  );
};
