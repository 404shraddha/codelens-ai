import type { CodeReviewResult, FocusArea, ReviewStrictness } from "../types/review";

interface ExportParams {
  result: CodeReviewResult;
  filename?: string;
  strictness: ReviewStrictness;
  focusAreas: FocusArea[];
}

export function buildReviewMarkdown({
  result,
  filename,
  strictness,
  focusAreas,
}: ExportParams): string {
  const lines: string[] = [];

  lines.push("# CodeLens Review Report");
  lines.push("");
  lines.push(`- **Language:** ${result.detectedLanguage}`);
  if (filename) {
    lines.push(`- **File:** ${filename}`);
  }
  lines.push(`- **Strictness:** ${strictness.charAt(0).toUpperCase() + strictness.slice(1)}`);
  lines.push(`- **Focus Areas:** ${focusAreas.join(", ")}`);
  lines.push(`- **Overall Score:** ${result.overallScore} / 10`);
  lines.push("");
  lines.push("## Summary");
  lines.push(result.summary);
  lines.push("");

  lines.push(`## Issues Found (${result.issues.length})`);
  lines.push("");
  if (result.issues.length === 0) {
    lines.push("No issues were identified in the selected focus areas.");
    lines.push("");
  } else {
    result.issues.forEach((issue, index) => {
      const location = issue.lineNumbers ? ` · ${issue.lineNumbers}` : "";
      lines.push(`### ${index + 1}. [${issue.severity}] ${issue.title}`);
      lines.push(`**Category:** ${issue.category}${location}`);
      lines.push("");
      lines.push(issue.explanation);
      lines.push("");
      lines.push(`**Suggested Fix:** ${issue.suggestedFix}`);
      lines.push("");
    });
  }

  lines.push("## What Was Done Well");
  lines.push("");
  result.strengths.forEach((point) => {
    lines.push(`- ${point}`);
  });
  lines.push("");

  lines.push("## Suggested Next Steps");
  lines.push("");
  result.nextSteps.forEach((step, idx) => {
    lines.push(`${idx + 1}. ${step}`);
  });
  lines.push("");

  lines.push("## Improved Code");
  lines.push("");
  lines.push("```");
  lines.push(result.improvedCode);
  lines.push("```");
  lines.push("");

  return lines.join("\n");
}

export function downloadMarkdownFile(markdown: string, language: string, filename?: string): void {
  const safeBase = filename
    ? filename.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-")
    : language.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "code";

  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `codelens-review-${safeBase}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
