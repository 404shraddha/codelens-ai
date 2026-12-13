// Vercel Web-Standard Serverless Function for GET /api/health
export async function GET(): Promise<Response> {
  return Response.json({ ok: true }, { status: 200 });
}
