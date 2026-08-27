import { NextResponse } from "next/server";
import { findCountry, randomCountry } from "@/lib/countries";
import type { ErrorResponse, VideosResponse } from "@/lib/types";
import { YouTubeError, fetchVideos } from "@/lib/youtube";

function fail(code: ErrorResponse["error"], status: number) {
  return NextResponse.json<ErrorResponse>({ error: code }, { status });
}

/**
 * GET /api/videos?country=IS
 * Omit `country` to let the server pick one at random.
 */
export async function GET(request: Request) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return fail("no_api_key", 500);

  const requested = new URL(request.url).searchParams.get("country");
  const country = requested ? findCountry(requested) : randomCountry();
  if (!country) return fail("unknown_country", 400);

  try {
    const videos = await fetchVideos(apiKey, country);
    if (videos.length === 0) return fail("no_videos", 404);
    return NextResponse.json<VideosResponse>({ country, videos });
  } catch (error) {
    if (error instanceof YouTubeError) return fail(error.code, 502);
    console.error(error);
    return fail("youtube_error", 502);
  }
}
