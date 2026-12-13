import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { runCodeReview } from "./lib/reviewEngine.ts";
import type { CodeReviewRequest } from "./src/types/review.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();

  // Support sizable code submissions cleanly
  app.use(express.json({ limit: "2mb" }));

  // Health check endpoint
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Main code review endpoint
  app.post("/api/review", async (req: Request, res: Response) => {
    const body = req.body as Partial<CodeReviewRequest> | undefined;
    const outcome = await runCodeReview(body);

    if (outcome.review) {
      res.status(outcome.status).json({ review: outcome.review });
      return;
    }

    res.status(outcome.status).json({
      error: outcome.error || "Unable to complete code review.",
    });
  });

  // Mount Vite in development, or serve static dist/ in production
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CodeLens server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
