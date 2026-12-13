# CodeLens — Offline & On-Device AI Code Reviewer

**CodeLens** is a 100% client-side, zero-API-key code review web application built with React, TypeScript, Tailwind CSS v4, and Vite. Users can paste source code, upload files, or test built-in examples, customize their focus areas and strictness level, and choose between an **Instant Static Analyzer** or a **Local Lightweight Coding LLM** running directly on their browser's GPU via **WebGPU** (`@mlc-ai/web-llm`).

Because all processing happens inside the browser, there are **no backend servers, no API keys, no rate limits, and no external data sharing**—and the app deploys as a pure static site on Vercel, Netlify, or GitHub Pages.

---

## Table of Contents

- [Key Features](#key-features)
- [System Architecture & Tech Stack](#system-architecture--tech-stack)
- [Dual Review Engine Design](#dual-review-engine-design)
- [End-to-End Data Flow](#end-to-end-data-flow)
- [Codebase Module Breakdown](#codebase-module-breakdown)
- [Key Engineering & UX Mechanisms](#key-engineering--ux-mechanisms)
- [Getting Started & Deployment](#getting-started--deployment)
- [Trade-Offs & Future Work](#trade-offs--future-work)

---

## Key Features

- **Two Zero-API Review Engines:**
  - **Instant Static Analyzer:** Deterministic rule-based & structural inspection with `0 MB` download—works immediately on every device and browser.
  - **On-Device WebGPU LLM (`Qwen2.5-Coder 0.5B` & `1.5B`):** Quantized coding LLMs downloaded once, cached in browser storage, and executed locally on the user's GPU via `@mlc-ai/web-llm`.
- **Interactive Code Editor:** Monospace (`JetBrains Mono`) editor with synchronized line-number gutter, Tab-to-2-spaces indentation, language auto-detection (18 languages), file upload (`.py`, `.js`, `.ts`, `.java`, `.cpp`, `.go`, `.sql`, etc.), and 2 built-in examples (buggy Python & insecure JavaScript).
- **Scoped & Calibrated Reviews:** Filter by 6 focus areas (`Bugs`, `Security`, `Performance`, `Readability and Style`, `Best Practices`, `Testing`) and 3 strictness levels (`Friendly`, `Standard`, `Strict`).
- **Structured Review Dashboard:** Overall score badge (`1–10`), 2–3 sentence summary, severity-filterable issue cards (`Critical`, `High`, `Medium`, `Low`) with line citations, full improved code with one-click **Copy**, strengths, prioritized next steps, and one-click **Download Review** as Markdown (`.md`).
- **Session History & Dual Theme:** Automatic dark/light theme (`localStorage`) and session-scoped **Recent Reviews** sidebar (`sessionStorage`) for instant 1-click restoration of past code, settings, and reports.

---

## System Architecture & Tech Stack

CodeLens runs entirely inside the browser as a **Single-Page Application (SPA)** with zero backend server dependencies:

```text
+-------------------------------------------------------------------------+
|                       Browser (React 19 + Vite SPA)                     |
|                                                                         |
|  CodeEditor  --->  ReviewOptions  --->  Engine Dispatcher (App.tsx)     |
|       ^                                       |                         |
|       |                        +--------------+--------------+          |
|       |                        |                             |          |
|       |                        v                             v          |
|       |           Instant Static Analyzer       On-Device WebGPU LLM    |
|       |           (localReviewEngine.ts)       (webLlmReviewEngine.ts)  |
|       |           0 MB · <200ms · Any Device   Qwen2.5-Coder 0.5B/1.5B  |
|       |                        |                             |          |
|       |                        +--------------+--------------+          |
|       |                                       |                         |
|       |                                       v                         |
|  RecentReviews (sessionStorage) <---  ReviewResults + .md Export        |
|  Theme Toggle  (localStorage)                                           |
+-------------------------------------------------------------------------+
```

- **Frontend Framework:** React 19, TypeScript, Tailwind CSS v4, `lucide-react`, bundled by Vite.
- **Local Static Engine:** Pure TypeScript deterministic scanner (`src/utils/localReviewEngine.ts`).
- **On-Device LLM Runtime:** `@mlc-ai/web-llm` dynamically imported on demand, enforcing structured JSON output with XGrammar schema constraints.
- **Client-Side Persistence:**
  - Theme preference (`dark` / `light`) stored in `localStorage` (`codelens-theme`).
  - Session review history stored in `sessionStorage` (`codelens-session-history`, capped at the 15 most recent reviews).

---

## Dual Review Engine Design

| Feature | Instant Static Analyzer | Local LLM · Qwen2.5-Coder 0.5B | Local LLM · Qwen2.5-Coder 1.5B |
| :--- | :--- | :--- | :--- |
| **Execution** | JavaScript CPU (all browsers) | Browser WebGPU (`@mlc-ai/web-llm`) | Browser WebGPU (`@mlc-ai/web-llm`) |
| **Download Size** | `0 MB` | Cached once (~945 MB VRAM) | Cached once (~1.6 GB VRAM) |
| **Max Input Size** | `100,000` characters | `8,500` characters (4K context) | `8,500` characters (4K context) |
| **Speed** | Instant (`~180 ms`) | Fast after model warm-up | Deeper reasoning, moderate speed |
| **Best For** | Immediate syntax, security & bug checks on any device | Context-aware AI explanations & refactors locally | More thorough on-device semantic code reviews |

---

## End-to-End Data Flow

When a user clicks **Review My Code**, CodeLens executes the following browser-local pipeline:

1. **Pre-Flight Validation (`src/App.tsx`):**
   - Verifies non-empty code, at least one selected focus area, and input size limits (`100,000` chars for static mode; `8,500` chars for local WebGPU LLM mode).
2. **Engine Dispatch (`src/App.tsx`):**
   - **Static Mode:** Calls `analyzeCodeLocally()` directly from `src/utils/localReviewEngine.ts`:
     - Auto-detects language from filename extension or syntax (`detectLanguage()`).
     - Runs stack-based delimiter balancing (`checkBalancedDelimiters()`) and rule-based line checks scoped to `focusAreas`.
     - Adapts explanation tone across `friendly`, `standard`, and `strict` modes (`adaptTone()`).
     - Computes a weighted `1–10` score and applies deterministic mechanical rewrites (`generateImprovedCode()`).
   - **Local LLM Mode:** Calls `analyzeCodeWithLocalLlm()` from `src/utils/webLlmReviewEngine.ts`:
     - Verifies WebGPU adapter availability (`checkWebGpuAvailable()`).
     - Dynamically imports `@mlc-ai/web-llm` (code-split so static-mode users download zero extra runtime JS).
     - Initializes `CreateMLCEngine` with `initProgressCallback` streaming real-time download/shader progress to the UI, caching the engine instance in memory.
     - Prepends 1-based line numbers (`1: `, `2: `, ...) and runs `chat.completions.create()` with `response_format: { type: "json_object", schema: JSON.stringify(REVIEW_JSON_SCHEMA) }` and `temperature: 0.1`.
     - Sanitizes and normalizes the JSON output via `normalizeLlmResult()`.
3. **History & Export (`src/App.tsx`, `src/components/ReviewResults.tsx`, `src/utils/markdownExport.ts`):**
   - Saves a `ReviewHistoryEntry` (code, settings, timestamp, and results) to `sessionStorage`.
   - Renders the score badge, severity-filterable issue cards, line-numbered improved code with clipboard copy, strengths, and prioritized next steps.
   - Exports a formatted `.md` report via client-side Blob download (`codelens-review-<name>.md`).

---

## Codebase Module Breakdown

| File | Responsibility |
| :--- | :--- |
| `src/App.tsx` | Root state coordinator managing editor state, engine dispatch, WebGPU progress UI, theme sync, `sessionStorage` history, and error alerts. |
| `src/utils/localReviewEngine.ts` | Deterministic offline static analyzer: language detection, balanced-bracket parser, bug/security/performance/style/best-practice/testing rules, tone adaptation, and automated code fixes. |
| `src/utils/webLlmReviewEngine.ts` | On-device WebGPU LLM engine using `@mlc-ai/web-llm` (`Qwen2.5-Coder-0.5B` & `1.5B`), WebGPU capability checks, download progress streaming, JSON schema enforcement, and defensive parsing. |
| `src/types/review.ts` | Shared TypeScript types (`ReviewEngineMode`, `CodeReviewRequest`, `CodeReviewResult`, `ReviewIssue`, `ReviewHistoryEntry`, `FocusArea`, `ReviewStrictness`, `IssueSeverity`). |
| `src/components/CodeEditor.tsx` | Monospace code editor with synchronized scroll gutter, Tab-to-2-spaces indentation, language dropdown, safe file upload (`250 KB` & binary guard), sample loader, and large-input warning. |
| `src/components/ReviewOptions.tsx` | Focus-area checkboxes, 3-tier strictness radio group, 3-option Review Engine selector, primary **Review My Code** CTA, and **Clear** action. |
| `src/components/ReviewResults.tsx` | Results view: score badge, severity filters, issue cards, line-numbered improved code with Copy button, strengths, next steps, and Markdown download. |
| `src/components/RecentReviews.tsx` | Session history sidebar for 1-click restoration of past reviews as well as individual or bulk deletion. |
| `src/data/samples.ts` | Configuration constants (18 language options, 6 focus areas, 3 strictness profiles, accepted extensions) and 2 sample snippets (buggy Python & insecure JavaScript). |
| `src/utils/markdownExport.ts` | Serializes `CodeReviewResult` into Markdown and triggers client-side file download via `URL.createObjectURL`. |
| `src/index.css` & `index.html` | Tailwind CSS v4 `@custom-variant dark` setup, Google Fonts (`Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`), reduced-motion rules, and pre-paint theme initialization. |

---

## Key Engineering & UX Mechanisms

- **Code-Split On-Device AI:** `@mlc-ai/web-llm` is imported dynamically only when the user selects a Local LLM option, keeping initial bundle load fast for Instant Static Analyzer users.
- **Synchronized Line-Number Gutter:** `CodeEditor.tsx` pairs a horizontally scrollable `<textarea>` (`whitespace-pre`) with a sibling line-number gutter whose `scrollTop` mirrors the textarea's `onScroll` event, ensuring 1-to-1 line alignment without heavy editor dependencies.
- **Safe File Upload Validation:** Client-side upload checks reject files larger than `250 KB` and detect binary null bytes (`\u0000`) before loading text into the editor.
- **Zero-Flash Dual Theme:** An inline script in `index.html` reads `localStorage.getItem('codelens-theme')` before React hydrates to prevent light/dark flicker, paired with Tailwind v4's `@custom-variant dark (&:where(.dark, .dark *));`.
- **Color-Blind Safe Semantics:** All severity levels and scores combine distinct colors with explicit text labels and icons (`Strong`, `Needs Attention`, `Critical Issues`, `Critical`, `High`, `Medium`, `Low`).

---

## Getting Started & Deployment

### Run Locally
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`. No `.env` file or API keys are required.

### Build & Deploy (Vercel / Netlify / Static Hosting)
```bash
npm run build
```
- **Vercel:** Connect your GitHub repository directly—Vercel detects Vite automatically, runs `npm run build`, and serves `dist/` with **zero environment variables** and **zero serverless configuration**.

---

## Trade-Offs & Future Work

- **Current Scope:** Reviews a single file or snippet at a time; WebGPU LLM mode requires a WebGPU-capable browser (e.g., desktop Chrome or Edge) and caches model weights locally on first run, while the Static Analyzer works universally on all devices.
- **Future Extensions:** Side-by-side visual diff highlighting between original and improved code, Tree-sitter AST parsing for deeper multi-language static analysis, and multi-file ZIP or repository-level review.
