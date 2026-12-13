# CodeLens — AI Code Reviewer

**CodeLens** is a full-stack web application that delivers clear, plain-English code reviews powered by Google's Gemini API (`gemini-4-hydrogen`). Users can paste source code, upload files, or test built-in examples, customize their review focus areas and strictness level, and receive structured feedback including an overall score, line-specific issues, a full corrected code rewrite, strengths, and prioritized next steps.

---

## Table of Contents

- [System Architecture & Tech Stack](#system-architecture--tech-stack)
- [End-to-End Request & Data Flow](#end-to-end-request--data-flow)
- [Codebase Module Breakdown](#codebase-module-breakdown)
- [Key Engineering & UX Mechanisms](#key-engineering--ux-mechanisms)
- [API Reference](#api-reference)
- [Getting Started](#getting-started)
- [Limitations & Future Work](#limitations--future-work)

---

## System Architecture & Tech Stack

CodeLens follows a **client–server architecture** designed so the browser handles editing, theme preferences, and session state, while a lightweight Node.js backend enforces input validation, prompt construction, schema constraints, and secure communication with the Gemini API.

```text
+-------------------------------------------------------------------+
|                        Browser (React 19)                         |
|                                                                   |
|  CodeEditor  --->  ReviewOptions  --->  POST /api/review          |
|       ^                                        |                  |
|       |                                        v                  |
|  RecentReviews (sessionStorage) <---  ReviewResults + .md Export  |
|  Theme Toggle  (localStorage)                                     |
+-------------------------------------------------------------------+
                                                 |
                                                 v
+-------------------------------------------------------------------+
|                   Express Server (server.ts :3000)                |
|                                                                   |
|  1. Input validation & size limits (max 100,000 chars)            |
|  2. 1-based line-number formatting & strictness rubric injection  |
|  3. Gemini API call (gemini-4-hydrogen) with JSON responseSchema  |
|  4. Retry with backoff + defensive response normalization         |
+-------------------------------------------------------------------+
                                                 |
                                                 v
+-------------------------------------------------------------------+
|                     Google Gemini API (@google/genai)             |
+-------------------------------------------------------------------+
```

- **Frontend (Presentation Layer):** React 19, TypeScript, Tailwind CSS v4, and `lucide-react` icons, bundled with Vite.
- **Backend (Application & AI Proxy Layer):** Express (`server.ts`) listening on port `3000`. In development, Vite runs in middleware mode (`vite.middlewares`) so the frontend and API share a single origin (`/api/*`). In production, Express serves the compiled static bundle from `dist/`.
- **AI Engine:** `@google/genai` TypeScript SDK calling **`gemini-4-hydrogen`** exclusively on the server, keeping `GEMINI_API_KEY` private in environment variables.
- **Browser Persistence (Zero-Setup Storage):**
  - Theme preference (`dark` / `light`) is persisted in `localStorage` under `codelens-theme`.
  - Session review history is persisted in `sessionStorage` under `codelens-session-history` (capped at the 15 most recent reviews).

---

## End-to-End Request & Data Flow

When a user clicks **Review My Code**, the application runs a 7-step pipeline:

1. **Client-Side Pre-Flight Validation (`src/App.tsx`):**
   - Verifies that the code editor is non-empty and at least one focus area is selected.
   - Activates the loading state (`isLoading = true`), displays a skeleton placeholder in the results panel, and sends a `POST /api/review` request with `{ code, language, focusAreas, strictness, filename }`.
2. **Server-Side Input Validation (`server.ts`):**
   - Rejects empty submissions (`HTTP 400`), empty focus area selections (`HTTP 400`), and submissions exceeding `100,000` characters (`HTTP 400`).
   - Filters `focusAreas` against an explicit allowlist (`VALID_FOCUS_AREAS`) and normalizes `strictness` to `friendly | standard | strict`.
3. **Line-Numbered Prompt Assembly (`server.ts`):**
   - `formatNumberedCode()` prepends `1: `, `2: `, etc., to every line of the submitted code before sending it to the model. This gives the AI exact line anchors so cited `lineNumbers` match the editor's line-number gutter, while instructing the model not to include line prefixes in `improvedCode`.
   - Injects a strictness-specific rubric (`STRICTNESS_GUIDANCE`) adapting tone and depth from beginner-friendly guidance to a senior-engineer production audit, scoped strictly to the selected `focusAreas`.
4. **Constrained Structured Output (`ai.models.generateContent`):**
   - Uses the senior-engineer `SYSTEM_INSTRUCTION` alongside `responseMimeType: "application/json"` and `responseSchema` (`REVIEW_RESPONSE_SCHEMA` built with `Type` from `@google/genai`). This guarantees structured JSON output rather than unstructured prose.
5. **Resilience, Retries & Defensive Normalization (`server.ts`):**
   - `callGeminiWithRetry()` retries transient failures up to 2 times with linear backoff (`600ms`, `1200ms`), while immediately surfacing client or authentication errors (`400`, `401`, `403`).
   - `stripMarkdownFences()` strips accidental ````json` wrappers before `JSON.parse()`.
   - `normalizeReviewResult()` sanitizes all returned fields: clamping `overallScore` between `1` and `10`, normalizing severity levels (`Critical | High | Medium | Low`), falling back to the original code if `improvedCode` is blank, and guaranteeing valid `strengths` and `nextSteps` arrays.
6. **State Update & Session History (`src/App.tsx`):**
   - Stores the normalized `CodeReviewResult` in React state, prepends a `ReviewHistoryEntry` (code, settings, timestamp, and results) to `history`, saves it to `sessionStorage`, and smoothly scrolls to `#review-output`.
7. **Structured Rendering & Markdown Export (`src/components/ReviewResults.tsx`, `src/utils/markdownExport.ts`):**
   - Displays the score badge, summary, severity-filterable issue cards, line-numbered improved code with clipboard copy, strengths, and prioritized next steps.
   - `buildReviewMarkdown()` serializes the review into Markdown and triggers a browser file download (`codelens-review-<name>.md`).

---

## Codebase Module Breakdown

| File | Responsibility |
| :--- | :--- |
| `server.ts` | Express server, `/api/health` and `/api/review` endpoints, prompt assembly, Gemini SDK calls, retry logic, JSON parsing, and response normalization. |
| `src/types/review.ts` | Shared TypeScript interfaces and types (`CodeReviewRequest`, `CodeReviewResult`, `ReviewIssue`, `ReviewHistoryEntry`, `FocusArea`, `ReviewStrictness`, `IssueSeverity`). |
| `src/App.tsx` | Root state coordinator managing code input, theme toggling, `sessionStorage` history, API requests, loading skeletons, and error banners. |
| `src/components/CodeEditor.tsx` | Monospace code editor with synchronized line-number gutter, Tab-to-2-spaces indentation, language selector, file upload, sample loader, and large-input warning. |
| `src/components/ReviewOptions.tsx` | Focus-area checkboxes, 3-tier strictness selector, primary **Review My Code** CTA with spinner, and **Clear** action. |
| `src/components/ReviewResults.tsx` | Results view: score badge, severity filter controls, issue cards, improved code block with Copy button, strengths, next steps, and Markdown download. |
| `src/components/RecentReviews.tsx` | Session history sidebar for 1-click restoration of past reviews as well as single-item or bulk deletion. |
| `src/data/samples.ts` | Configuration constants (18 language options, 6 focus areas, 3 strictness levels, accepted file extensions) and 2 built-in examples (buggy Python & insecure JavaScript). |
| `src/utils/markdownExport.ts` | Converts a `CodeReviewResult` into a clean Markdown report and triggers a client-side download via `URL.createObjectURL`. |
| `src/index.css` & `index.html` | Tailwind CSS v4 `@custom-variant dark` setup, font definitions (`Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`), reduced-motion rules, and pre-paint theme initialization. |

---

## Key Engineering & UX Mechanisms

- **Synchronized Line-Number Gutter Without Heavy Editor Dependencies:** `CodeEditor.tsx` pairs a `<textarea>` (configured with `whitespace-pre` and `overflow-auto` so long lines scroll horizontally rather than wrapping and breaking line alignment) with a sibling line-number gutter whose `scrollTop` stays synced via `onScroll`.
- **Safe File Upload Guardrails:** Uploaded files (`ACCEPTED_FILE_EXTENSIONS`) are validated in the browser before loading: files over `250 KB` are rejected with a clear message, and `text.includes("\u0000")` blocks accidental binary file uploads.
- **Two-Tier Large-Input Handling:** A non-blocking UI banner warns the user when input exceeds `15,000` characters or `400` lines, while the backend enforces a hard cap of `100,000` characters (`MAX_CODE_CHARS`) and a `2mb` Express JSON body limit.
- **Zero-Flash Dual Theme:** An inline `<script>` in `index.html` reads `localStorage.getItem('codelens-theme')` before React mounts to apply `.dark` on `<html>`, paired with Tailwind v4's `@custom-variant dark (&:where(.dark, .dark *));`.
- **Accessibility & Color-Blind Safety:** All semantic states (overall score and issue severities) pair color with explicit text labels and icons rather than relying on color alone, supported by `aria-label`, `role="radio"`, `role="alert"`, `aria-live="polite"`, and `focus-visible` outlines.

---

## API Reference

### `GET /api/health`
Returns `{ "ok": true }` when the Express server is running.

### `POST /api/review`
Submits source code for structured AI review.

**Request Body:**
```json
{
  "code": "def add(a, b):\n  return a + b",
  "language": "Python",
  "focusAreas": ["Bugs", "Security", "Performance", "Readability and Style", "Best Practices", "Testing"],
  "strictness": "standard",
  "filename": "example.py"
}
```

**Success Response (`200 OK`):**
```json
{
  "review": {
    "overallScore": 8,
    "detectedLanguage": "Python",
    "summary": "...",
    "issues": [
      {
        "severity": "Medium",
        "category": "Best Practices",
        "lineNumbers": "Line 1",
        "title": "...",
        "explanation": "...",
        "suggestedFix": "..."
      }
    ],
    "improvedCode": "...",
    "strengths": ["..."],
    "nextSteps": ["..."]
  }
}
```

---

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Set environment variables:**
   Create a `.env` file (see `.env.example`) and add your Gemini API key:
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   ```
3. **Run in development:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.
4. **Build for production:**
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

---

## Limitations & Future Work

- **Current Scope:** Reviews one file or snippet at a time and persists history only within the active browser session (`sessionStorage`).
- **Potential Extensions:** Side-by-side visual diff view between original and improved code, multi-file or GitHub repository review support, and optional user accounts for persistent cross-device review history.
