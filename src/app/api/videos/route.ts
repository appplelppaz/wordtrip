import { NextResponse } from "next/server";
import { findCountry, randomCountry } from "@/lib/countries";
import type { ErrorResponse, VideosResponse } from "@/lib/types";
import {
  YouTubeError,
  fetchCountryVideos,
  fetchLatestVideos,
} from "@/lib/youtube";

function fail(code: ErrorResponse["error"], status: number) {
  return NextResponse.json<ErrorResponse>({ error: code }, { status });
}

/**
 * GET /api/videos?country=IS   travel videos for one country
 * GET /api/videos?mode=latest  the newest uploads on YouTube, any subject
 *
 * Omit both to let the server pick a country at random.
 */
export async function GET(request: Request) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return fail("no_api_key", 500);

  const params = new URL(request.url).searchParams;

  try {
    if (params.get("mode") === "latest") {
      const videos = await fetchLatestVideos(apiKey);
      if (videos.length === 0) return fail("no_videos", 404);
      return NextResponse.json<VideosResponse>({ videos });
    }

    const requested = params.get("country");
    const country = requested ? findCountry(requested) : randomCountry();
    if (!country) return fail("unknown_country", 400);

    const videos = await fetchCountryVideos(apiKey, country);
    if (videos.length === 0) return fail("no_videos", 404);
    return NextResponse.json<VideosResponse>({ country, videos });
  } catch (error) {
    if (error instanceof YouTubeError) return fail(error.code, 502);
    console.error(error);
    return fail("youtube_error", 502);
  }
}
