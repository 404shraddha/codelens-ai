// Shared TypeScript definitions for CodeLens code review requests, responses, and history.

export type ReviewStrictness = 'friendly' | 'standard' | 'strict';

export type ReviewEngineMode = 'static' | 'local-llm-0.5b' | 'local-llm-1.5b';

export type FocusArea =
  | 'Bugs'
  | 'Security'
  | 'Performance'
  | 'Readability and Style'
  | 'Best Practices'
  | 'Testing';

export type IssueSeverity = 'Critical' | 'High' | 'Medium' | 'Low';

export interface ReviewIssue {
  severity: IssueSeverity;
  category: string;
  lineNumbers: string;
  title: string;
  explanation: string;
  suggestedFix: string;
}

export interface CodeReviewResult {
  overallScore: number;
  detectedLanguage: string;
  summary: string;
  issues: ReviewIssue[];
  improvedCode: string;
  strengths: string[];
  nextSteps: string[];
}

export interface CodeReviewRequest {
  code: string;
  language: string;
  focusAreas: FocusArea[];
  strictness: ReviewStrictness;
  filename?: string;
}

export interface ReviewHistoryEntry {
  id: string;
  createdAt: string;
  filename?: string;
  language: string;
  strictness: ReviewStrictness;
  focusAreas: FocusArea[];
  code: string;
  result: CodeReviewResult;
}
