import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type {
  CodeReviewRequest,
  CodeReviewResult,
  FocusArea,
  IssueSeverity,
  ReviewIssue,
  ReviewStrictness,
} from "../src/types/review.ts";

export const MAX_CODE_CHARS = 100_000;

// Exact system instruction specified for CodeLens
const SYSTEM_INSTRUCTION =
  "You are a senior software engineer doing a thorough, constructive code review. Be accurate and specific. Never invent problems that don't exist. Explain issues in plain language, and explain why each one matters. Adapt your tone and depth to the selected strictness level. Only review the focus areas selected.";

const VALID_FOCUS_AREAS: FocusArea[] = [
  "Bugs",
  "Security",
  "Performance",
  "Readability and Style",
  "Best Practices",
  "Testing",
];

const STRICTNESS_GUIDANCE: Record<ReviewStrictness, string> = {
  friendly:
    "Friendly (beginner-level): Use warm, encouraging, jargon-free language. Explain foundational concepts gently, prioritize the most impactful improvements first, and avoid overwhelming the author with nitpicks.",
  standard:
    "Standard: Use a balanced, clear, professional peer-review tone. Point out real bugs, maintainability concerns, and practical improvements with concise explanations.",
  strict:
    "Strict (senior engineer): Perform an exhaustive production-readiness audit. Hold the code to high engineering standards for edge cases, security hardening, complexity, error handling, and testability.",
};

// JSON response schema enforced via Gemini structured output
const REVIEW_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    overallScore: {
      type: Type.INTEGER,
      description:
        "Overall code quality score from 1 (critical problems) to 10 (production-ready).",
    },
    detectedLanguage: {
      type: Type.STRING,
      description:
        "The programming language of the submitted code (e.g., Python, JavaScript, TypeScript).",
    },
    summary: {
      type: Type.STRING,
      description:
        "A clear 2-3 sentence summary of the overall code quality and most important takeaways.",
    },
    issues: {
      type: Type.ARRAY,
      description:
        "Specific issues found strictly within the selected focus areas. Empty array if none found.",
      items: {
        type: Type.OBJECT,
        properties: {
          severity: {
            type: Type.STRING,
            description: "Must be one of: Critical, High, Medium, Low.",
          },
          category: {
            type: Type.STRING,
            description: "The focus area this issue belongs to.",
          },
          lineNumbers: {
            type: Type.STRING,
            description:
              "Relevant line reference such as 'Line 12', 'Lines 14-18', or '' if general.",
          },
          title: {
            type: Type.STRING,
            description: "Short, clear title describing the problem.",
          },
          explanation: {
            type: Type.STRING,
            description:
              "Plain-English explanation of what is wrong and why it matters.",
          },
          suggestedFix: {
            type: Type.STRING,
            description:
              "Concrete recommendation or code snippet explaining how to fix the issue.",
          },
        },
        required: [
          "severity",
          "category",
          "lineNumbers",
          "title",
          "explanation",
          "suggestedFix",
        ],
      },
    },
    improvedCode: {
      type: Type.STRING,
      description:
        "A corrected, clean version of the full submitted code applying the suggested fixes.",
    },
    strengths: {
      type: Type.ARRAY,
      description:
        "2 to 4 specific positive points about what was done well in the code.",
      items: { type: Type.STRING },
    },
    nextSteps: {
      type: Type.ARRAY,
      description:
        "A short, prioritized to-do list of concrete next steps for the author.",
      items: { type: Type.STRING },
    },
  },
  required: [
    "overallScore",
    "detectedLanguage",
    "summary",
    "issues",
    "improvedCode",
    "strengths",
    "nextSteps",
  ],
};

function normalizeSeverity(value: unknown): IssueSeverity {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "critical") return "Critical";
  if (normalized === "high") return "High";
  if (normalized === "medium") return "Medium";
  return "Low";
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function normalizeReviewResult(
  raw: unknown,
  originalCode: string,
  requestedLanguage: string
): CodeReviewResult {
  if (!raw || typeof raw !== "object") {
    throw new Error("Review payload was not an object.");
  }

  const obj = raw as Record<string, unknown>;

  const rawScore = Number(obj.overallScore);
  const overallScore = Number.isFinite(rawScore)
    ? Math.min(10, Math.max(1, Math.round(rawScore)))
    : 5;

  const detectedLanguage =
    typeof obj.detectedLanguage === "string" && obj.detectedLanguage.trim()
      ? obj.detectedLanguage.trim()
      : requestedLanguage === "Auto-detect"
        ? "Code"
        : requestedLanguage;

  const summary =
    typeof obj.summary === "string" && obj.summary.trim()
      ? obj.summary.trim()
      : "Review completed. See the findings and improved code below.";

  const rawIssues = Array.isArray(obj.issues) ? obj.issues : [];
  const issues: ReviewIssue[] = rawIssues
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map((item) => ({
      severity: normalizeSeverity(item.severity),
      category:
        typeof item.category === "string" && item.category.trim()
          ? item.category.trim()
          : "General",
      lineNumbers:
        typeof item.lineNumbers === "string" ? item.lineNumbers.trim() : "",
      title:
        typeof item.title === "string" && item.title.trim()
          ? item.title.trim()
          : "Code improvement opportunity",
      explanation:
        typeof item.explanation === "string" && item.explanation.trim()
          ? item.explanation.trim()
          : "No detailed explanation provided.",
      suggestedFix:
        typeof item.suggestedFix === "string" && item.suggestedFix.trim()
          ? item.suggestedFix.trim()
          : "Review this section carefully and apply standard safeguards.",
    }));

  const improvedCode =
    typeof obj.improvedCode === "string" && obj.improvedCode.trim()
      ? obj.improvedCode
      : originalCode;

  const strengths = Array.isArray(obj.strengths)
    ? obj.strengths
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .slice(0, 4)
    : [];

  const nextSteps = Array.isArray(obj.nextSteps)
    ? obj.nextSteps
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .slice(0, 6)
    : [];

  return {
    overallScore,
    detectedLanguage,
    summary,
    issues,
    improvedCode,
    strengths:
      strengths.length > 0
        ? strengths
        : ["The code structure is clear enough to review and iterate on."],
    nextSteps:
      nextSteps.length > 0
        ? nextSteps
        : [
            "Apply the suggested updates above and re-test your main scenarios.",
          ],
  };
}

// Add 1-based line numbers so the model can cite exact line numbers accurately
function formatNumberedCode(code: string): string {
  return code
    .split(/\r?\n/)
    .map((line, index) => `${index + 1}: ${line}`)
    .join("\n");
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function callGeminiWithRetry<T>(
  fn: () => Promise<T>,
  retries = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isClientError =
        msg.includes("400") ||
        msg.includes("401") ||
        msg.includes("403") ||
        msg.includes("API_KEY_INVALID") ||
        msg.includes("PERMISSION_DENIED");
      if (isClientError || attempt === retries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

export interface ReviewEngineResponse {
  status: number;
  review?: CodeReviewResult;
  error?: string;
}

export async function runCodeReview(
  body: Partial<CodeReviewRequest> | undefined
): Promise<ReviewEngineResponse> {
  try {
    const code = typeof body?.code === "string" ? body.code : "";
    const language =
      typeof body?.language === "string" && body.language.trim()
        ? body.language.trim()
        : "Auto-detect";
    const strictness: ReviewStrictness =
      body?.strictness === "friendly" ||
      body?.strictness === "standard" ||
      body?.strictness === "strict"
        ? body.strictness
        : "standard";

    const requestedAreas = Array.isArray(body?.focusAreas)
      ? body.focusAreas.filter((area): area is FocusArea =>
          VALID_FOCUS_AREAS.includes(area as FocusArea)
        )
      : VALID_FOCUS_AREAS;

    if (!code.trim()) {
      return {
        status: 400,
        error:
          "Please paste some code or upload a file before requesting a review.",
      };
    }

    if (code.length > MAX_CODE_CHARS) {
      return {
        status: 400,
        error: `Your code is too long (${code.length.toLocaleString()} characters). Please keep submissions under ${MAX_CODE_CHARS.toLocaleString()} characters.`,
      };
    }

    if (requestedAreas.length === 0) {
      return {
        status: 400,
        error: "Please select at least one focus area to review.",
      };
    }

    const ai = getGeminiClient();
    const numberedCode = formatNumberedCode(code);
    const filenameNote =
      typeof body?.filename === "string" && body.filename.trim()
        ? `Filename: ${body.filename.trim()}\n`
        : "";

    const prompt = [
      `${filenameNote}Language setting: ${language}`,
      `Strictness level: ${STRICTNESS_GUIDANCE[strictness]}`,
      `Selected focus areas (ONLY review these areas): ${requestedAreas.join(", ")}`,
      "",
      "Instructions:",
      "- Carefully inspect the numbered source code below.",
      "- Do NOT invent problems that do not exist. If a focus area has no genuine issues, do not manufacture fake findings.",
      "- Cite accurate line numbers based on the line prefixes below (do not include the line number prefix in improvedCode).",
      "- Provide 2 to 4 genuine strengths in 'strengths' and a short prioritized list in 'nextSteps'.",
      "- In 'improvedCode', return the complete corrected version of the code (not just a partial diff).",
      "",
      "Source Code (with line numbers):",
      "```",
      numberedCode,
      "```",
    ].join("\n");

    const response = await callGeminiWithRetry(() =>
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: REVIEW_RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      })
    );

    const rawText = (response.text ?? "").trim();
    if (!rawText) {
      return {
        status: 502,
        error:
          "The review service returned an empty response. Please try again.",
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stripMarkdownFences(rawText));
    } catch {
      return {
        status: 502,
        error:
          "We received an unexpected response format from the reviewer. Please click 'Review My Code' to try again.",
      };
    }

    const normalized = normalizeReviewResult(parsed, code, language);
    return { status: 200, review: normalized };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("CodeLens review error:", msg);

    if (
      msg === "MISSING_API_KEY" ||
      msg.includes("API_KEY_INVALID") ||
      msg.includes("PERMISSION_DENIED")
    ) {
      return {
        status: 500,
        error:
          "The AI review key is missing or invalid. Please check GEMINI_API_KEY in your environment variables.",
      };
    }

    if (msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429")) {
      return {
        status: 429,
        error:
          "The review service is temporarily busy due to rate limits. Please wait a moment and try again.",
      };
    }

    return {
      status: 500,
      error:
        "Something went wrong while reviewing your code. Please try again in a moment.",
    };
  }
}
