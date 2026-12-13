import type { MLCEngineInterface, InitProgressReport } from "@mlc-ai/web-llm";
import type {
  CodeReviewRequest,
  CodeReviewResult,
  IssueSeverity,
  ReviewEngineMode,
  ReviewIssue,
  ReviewStrictness,
} from "../types/review";
import { detectLanguage } from "./localReviewEngine";

export interface LocalLlmModelInfo {
  mode: Exclude<ReviewEngineMode, "static">;
  modelId: string;
  label: string;
  vramLabel: string;
  description: string;
}

export const LOCAL_LLM_MODELS: Record<
  Exclude<ReviewEngineMode, "static">,
  LocalLlmModelInfo
> = {
  "local-llm-0.5b": {
    mode: "local-llm-0.5b",
    modelId: "Qwen2.5-Coder-0.5B-Instruct-q4f16_1-MLC",
    label: "Local AI · Qwen2.5-Coder 0.5B",
    vramLabel: "~945 MB VRAM",
    description: "Fastest on-device coding LLM (cached in browser after first download)",
  },
  "local-llm-1.5b": {
    mode: "local-llm-1.5b",
    modelId: "Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC",
    label: "Local AI · Qwen2.5-Coder 1.5B",
    vramLabel: "~1.6 GB VRAM",
    description: "More accurate on-device coding LLM for deeper logic reviews",
  },
};

const MAX_LOCAL_LLM_CHARS = 8_500;

const SYSTEM_INSTRUCTION =
  "You are a senior software engineer doing a thorough, constructive code review. Be accurate and specific. Never invent problems that don't exist. Explain issues in plain language, and explain why each one matters. Adapt your tone and depth to the selected strictness level. Only review the focus areas selected.";

const STRICTNESS_GUIDANCE: Record<ReviewStrictness, string> = {
  friendly:
    "Friendly (beginner-level): Use warm, encouraging, plain language and explain concepts gently.",
  standard:
    "Standard: Balanced, clear peer-review tone highlighting real bugs, security risks, and practical fixes.",
  strict:
    "Strict (senior engineer): Rigorous production audit covering edge cases, security hardening, and testability.",
};

const REVIEW_JSON_SCHEMA = {
  type: "object",
  properties: {
    overallScore: { type: "integer", minimum: 1, maximum: 10 },
    detectedLanguage: { type: "string" },
    summary: { type: "string" },
    issues: {
      type: "array",
      items: {
        type: "object",
        properties: {
          severity: {
            type: "string",
            enum: ["Critical", "High", "Medium", "Low"],
          },
          category: { type: "string" },
          lineNumbers: { type: "string" },
          title: { type: "string" },
          explanation: { type: "string" },
          suggestedFix: { type: "string" },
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
    improvedCode: { type: "string" },
    strengths: {
      type: "array",
      items: { type: "string" },
    },
    nextSteps: {
      type: "array",
      items: { type: "string" },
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

let cachedEngine: MLCEngineInterface | null = null;
let cachedModelId: string | null = null;

export async function checkWebGpuAvailable(): Promise<{
  supported: boolean;
  reason?: string;
}> {
  if (typeof navigator === "undefined") {
    return { supported: false, reason: "Browser environment unavailable." };
  }

  const navWithGpu = navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown | null> };
  };

  if (!navWithGpu.gpu) {
    return {
      supported: false,
      reason:
        "WebGPU is not supported in this browser. Try desktop Chrome or Edge, or switch to the Instant Static Analyzer.",
    };
  }

  try {
    const adapter = await navWithGpu.gpu.requestAdapter();
    if (!adapter) {
      return {
        supported: false,
        reason:
          "No compatible WebGPU graphics adapter was found on this device. Switch to the Instant Static Analyzer instead.",
      };
    }
    return { supported: true };
  } catch {
    return {
      supported: false,
      reason:
        "Could not access WebGPU on this device. Switch to the Instant Static Analyzer instead.",
    };
  }
}

export function isModelLoadedInMemory(mode: Exclude<ReviewEngineMode, "static">): boolean {
  const modelId = LOCAL_LLM_MODELS[mode].modelId;
  return Boolean(cachedEngine && cachedModelId === modelId);
}

export async function unloadLocalLlm(): Promise<void> {
  if (cachedEngine) {
    try {
      await cachedEngine.unload();
    } catch {
      // Ignore unload errors
    }
    cachedEngine = null;
    cachedModelId = null;
  }
}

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

function normalizeLlmResult(
  raw: unknown,
  originalCode: string,
  fallbackLanguage: string
): CodeReviewResult {
  if (!raw || typeof raw !== "object") {
    throw new Error("Local LLM returned an unexpected output structure.");
  }

  const obj = raw as Record<string, unknown>;

  const rawScore = Number(obj.overallScore);
  const overallScore = Number.isFinite(rawScore)
    ? Math.min(10, Math.max(1, Math.round(rawScore)))
    : 6;

  const detectedLanguage =
    typeof obj.detectedLanguage === "string" && obj.detectedLanguage.trim()
      ? obj.detectedLanguage.trim()
      : fallbackLanguage;

  const summary =
    typeof obj.summary === "string" && obj.summary.trim()
      ? obj.summary.trim()
      : "On-device AI review completed. Inspect the findings and improved code below.";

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
          : "Code review finding",
      explanation:
        typeof item.explanation === "string" && item.explanation.trim()
          ? item.explanation.trim()
          : "No explanation provided.",
      suggestedFix:
        typeof item.suggestedFix === "string" && item.suggestedFix.trim()
          ? item.suggestedFix.trim()
          : "Review this section carefully.",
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
        : ["The snippet is structured clearly enough to review locally."],
    nextSteps:
      nextSteps.length > 0
        ? nextSteps
        : ["Apply the suggested fixes and add unit tests for edge cases."],
  };
}

function formatNumberedCode(code: string): string {
  return code
    .split(/\r?\n/)
    .map((line, index) => `${index + 1}: ${line}`)
    .join("\n");
}

export async function analyzeCodeWithLocalLlm(
  req: CodeReviewRequest,
  mode: Exclude<ReviewEngineMode, "static">,
  onProgress?: (progress: { percent: number; text: string; stage: "loading" | "generating" }) => void
): Promise<CodeReviewResult> {
  if (req.code.length > MAX_LOCAL_LLM_CHARS) {
    throw new Error(
      `This snippet (${req.code.length.toLocaleString()} chars) exceeds the ${MAX_LOCAL_LLM_CHARS.toLocaleString()}-character context limit for the lightweight on-device LLM. Switch to Instant Static Analyzer or submit a shorter snippet.`
    );
  }

  const gpuCheck = await checkWebGpuAvailable();
  if (!gpuCheck.supported) {
    throw new Error(gpuCheck.reason || "WebGPU is unavailable on this device.");
  }

  const modelInfo = LOCAL_LLM_MODELS[mode];

  // Dynamically import @mlc-ai/web-llm so static-mode users download 0 extra JS
  const { CreateMLCEngine } = await import("@mlc-ai/web-llm");

  if (!cachedEngine || cachedModelId !== modelInfo.modelId) {
    if (cachedEngine) {
      await unloadLocalLlm();
    }

    onProgress?.({
      percent: 0,
      text: `Initializing ${modelInfo.label}...`,
      stage: "loading",
    });

    cachedEngine = await CreateMLCEngine(modelInfo.modelId, {
      initProgressCallback: (report: InitProgressReport) => {
        onProgress?.({
          percent: Math.round((report.progress || 0) * 100),
          text: report.text || "Loading local model weights...",
          stage: "loading",
        });
      },
    });
    cachedModelId = modelInfo.modelId;
  }

  onProgress?.({
    percent: 100,
    text: "Running on-device AI code review...",
    stage: "generating",
  });

  const inferredLang = detectLanguage(req.code, req.language, req.filename);
  const numberedCode = formatNumberedCode(req.code);

  const userPrompt = [
    req.filename ? `Filename: ${req.filename}` : "",
    `Language: ${inferredLang}`,
    `Strictness: ${STRICTNESS_GUIDANCE[req.strictness]}`,
    `Focus areas (ONLY review these): ${req.focusAreas.join(", ")}`,
    "",
    "Return valid JSON matching the schema with: overallScore (1-10), detectedLanguage, summary (2-3 sentences), issues (severity Critical/High/Medium/Low, category, lineNumbers, title, explanation, suggestedFix), improvedCode (full corrected code WITHOUT line number prefixes), strengths (2-4 items), nextSteps (short prioritized list).",
    "",
    "Source Code (with 1-based line numbers):",
    "```",
    numberedCode,
    "```",
  ]
    .filter(Boolean)
    .join("\n");

  const completion = await cachedEngine.chat.completions.create({
    messages: [
      { role: "system", content: SYSTEM_INSTRUCTION },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.1,
    max_tokens: 2048,
    response_format: {
      type: "json_object",
      schema: JSON.stringify(REVIEW_JSON_SCHEMA),
    },
  });

  const rawText = completion.choices?.[0]?.message?.content?.trim() ?? "";
  if (!rawText) {
    throw new Error(
      "The local model returned an empty response. Please try again or switch to the 1.5B model."
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripMarkdownFences(rawText));
  } catch {
    throw new Error(
      "The local model produced malformed JSON. Try running again or switching to Instant Static Analyzer."
    );
  }

  return normalizeLlmResult(parsed, req.code, inferredLang);
}
