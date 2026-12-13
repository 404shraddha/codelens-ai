import { runCodeReview } from "../lib/reviewEngine.ts";
import type { CodeReviewRequest } from "../src/types/review.ts";

// Vercel Web-Standard Serverless Function for POST /api/review
export async function POST(request: Request): Promise<Response> {
  let body: Partial<CodeReviewRequest> | undefined;

  try {
    body = (await request.json()) as Partial<CodeReviewRequest>;
  } catch {
    return Response.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const outcome = await runCodeReview(body);

  if (outcome.review) {
    return Response.json(
      { review: outcome.review },
      { status: outcome.status }
    );
  }

  return Response.json(
    { error: outcome.error || "Unable to complete code review." },
    { status: outcome.status }
  );
}
