import { NextResponse } from "next/server";

import {
  generateSongIdeasWithOpenRouter,
  type SongIdeaRequest,
} from "@/lib/ai/songIdeas";

// Static export (GitHub Pages) has no server runtime, so this route is
// inlined as a no-op. The standalone build keeps the full AI feature.
export const dynamic = "force-static";

const IS_STATIC_EXPORT = process.env.NEXT_STATIC_EXPORT === "1";

class RequestValidationError extends Error {}

function parseRequestBody(body: unknown): SongIdeaRequest {
  if (!body || typeof body !== "object") {
    throw new RequestValidationError("Invalid JSON body.");
  }

  const value = body as Record<string, unknown>;
  const prompt = typeof value.prompt === "string" ? value.prompt.trim() : "";
  if (!prompt) {
    throw new RequestValidationError("`prompt` is required.");
  }

  return {
    prompt,
    style: typeof value.style === "string" ? value.style : undefined,
    mood: typeof value.mood === "string" ? value.mood : undefined,
    bpmMin: typeof value.bpmMin === "number" ? value.bpmMin : undefined,
    bpmMax: typeof value.bpmMax === "number" ? value.bpmMax : undefined,
    musicalKey: typeof value.musicalKey === "string" ? value.musicalKey : undefined,
    bars: typeof value.bars === "number" ? value.bars : undefined,
    candidates: typeof value.candidates === "number" ? value.candidates : undefined,
  };
}

export async function POST(request: Request) {
  if (IS_STATIC_EXPORT) {
    return NextResponse.json(
      { error: "AI song ideas are unavailable in the static (GitHub Pages) build." },
      { status: 501 },
    );
  }
  try {
    const body = (await request.json()) as unknown;
    const input = parseRequestBody(body);
    const ideas = await generateSongIdeasWithOpenRouter(input);
    return NextResponse.json({ ideas });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    const status = error instanceof RequestValidationError ? 400 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
