import type { Country } from "./countries";
import { buildQuery, randomKeyword } from "./queries";
import type { ErrorCode, Video } from "./types";

const SEARCH_URL = "https://www.googleapis.com/youtube/v3/search";
const VIDEOS_URL = "https://www.googleapis.com/youtube/v3/videos";

/** Only play videos of at least this length. */
const MIN_SECONDS = 600;

/** Below this many results we retry once, biased towards long videos. */
const THIN_POOL = 5;

/** Twelve hours. search.list costs 100 quota units of a 10,000/day budget. */
const CACHE_SECONDS = 43200;

export class YouTubeError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

/** Parse an ISO 8601 duration such as `PT1H2M3S` into seconds. */
export function parseDuration(iso: string): number {
  const m = /^P(?:([\d.]+)D)?T(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?$/.exec(iso);
  if (!m) return 0;
  const [, d, h, min, s] = m;
  return (
    Number(d ?? 0) * 86400 +
    Number(h ?? 0) * 3600 +
    Number(min ?? 0) * 60 +
    Number(s ?? 0)
  );
}

export function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

type SearchResponse = {
  items?: { id?: { videoId?: string } }[];
};

type VideoListResponse = {
  items?: {
    id?: string;
    snippet?: { title?: string; channelTitle?: string };
    contentDetails?: { duration?: string };
    status?: { embeddable?: boolean; privacyStatus?: string };
  }[];
};

async function call<T>(url: URL): Promise<T> {
  const res = await fetch(url, { next: { revalidate: CACHE_SECONDS } });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 403 && body.includes("quotaExceeded")) {
      throw new YouTubeError("quota_exceeded");
    }
    console.error(`YouTube API ${res.status}: ${body.slice(0, 500)}`);
    throw new YouTubeError("youtube_error");
  }
  return (await res.json()) as T;
}

/** Step 1: find candidate video ids. Costs 100 quota units. */
async function searchIds(
  apiKey: string,
  query: string,
  longOnly: boolean,
): Promise<string[]> {
  const url = new URL(SEARCH_URL);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("part", "id");
  url.searchParams.set("q", query);
  url.searchParams.set("type", "video");
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("videoSyndicated", "true");
  url.searchParams.set("relevanceLanguage", "en");
  url.searchParams.set("safeSearch", "moderate");
  url.searchParams.set("maxResults", "50");
  if (longOnly) url.searchParams.set("videoDuration", "long");

  const data = await call<SearchResponse>(url);
  return (data.items ?? [])
    .map((item) => item.id?.videoId)
    .filter((id): id is string => Boolean(id));
}

/**
 * Step 2: fetch the real duration and embed status of the candidates. This
 * costs a single quota unit for all 50 ids, which is what makes an exact
 * "10 minutes or longer" filter affordable — the search endpoint itself only
 * offers short/medium/long buckets.
 */
async function hydrate(apiKey: string, ids: string[]): Promise<Video[]> {
  if (ids.length === 0) return [];

  const url = new URL(VIDEOS_URL);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("part", "snippet,contentDetails,status");
  url.searchParams.set("id", ids.join(","));
  url.searchParams.set("maxResults", "50");

  const data = await call<VideoListResponse>(url);
  const videos: Video[] = [];

  for (const item of data.items ?? []) {
    const id = item.id;
    const duration = item.contentDetails?.duration;
    if (!id || !duration) continue;
    if (item.status?.embeddable !== true) continue;
    if (item.status?.privacyStatus !== "public") continue;

    const seconds = parseDuration(duration);
    if (seconds < MIN_SECONDS) continue;

    videos.push({
      id,
      title: item.snippet?.title ?? "",
      channel: item.snippet?.channelTitle ?? "",
      seconds,
    });
  }

  return videos;
}

/** Build a shuffled pool of embeddable travel videos of 10 minutes or more. */
export async function fetchVideos(
  apiKey: string,
  country: Country,
): Promise<Video[]> {
  const keyword = randomKeyword();
  const query = buildQuery(country, keyword);

  let videos = await hydrate(apiKey, await searchIds(apiKey, query, false));

  // A thin pool usually means the query matched mostly shorts. One retry
  // restricted to long videos is worth the extra quota.
  if (videos.length < THIN_POOL) {
    const extra = await hydrate(apiKey, await searchIds(apiKey, query, true));
    const seen = new Set(videos.map((v) => v.id));
    videos = [...videos, ...extra.filter((v) => !seen.has(v.id))];
  }

  return shuffle(videos);
}
