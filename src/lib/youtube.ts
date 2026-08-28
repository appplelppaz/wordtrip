import type { Country } from "./countries";
import { buildQuery, randomKeyword } from "./queries";
import type { ErrorCode, Video } from "./types";

const SEARCH_URL = "https://www.googleapis.com/youtube/v3/search";
const VIDEOS_URL = "https://www.googleapis.com/youtube/v3/videos";

/** Travel videos are only worth playing at this length or more. */
const TRAVEL_MIN_SECONDS = 600;

/** Below this many results we retry once with a wider net. */
const THIN_POOL = 5;

/** Twelve hours. search.list costs 100 quota units of a 10,000/day budget. */
const TRAVEL_CACHE_SECONDS = 43200;

/** Fresh uploads go stale fast, so they get a much shorter cache. */
const LATEST_CACHE_SECONDS = 300;

/**
 * How far back "latest" reaches. Results come back newest-first regardless, so
 * a generous window only lengthens the tail — it never makes the head staler.
 */
const LATEST_WINDOW_MINUTES = 24 * 60;

/**
 * A search with no `q` at all is legal but returns only a handful of videos —
 * measured against the live API, two or three. These tokens name no subject;
 * they are simply words that turn up in a huge share of upload titles, so they
 * give the query enough to match on while keeping the feed open to anything.
 */
const LATEST_TOKENS = [
  "2026",
  "today",
  "episode",
  "part",
  "week",
  "morning",
  "report",
  "story",
];

/** At most this many uploads from one channel, so nobody floods the queue. */
const PER_CHANNEL_CAP = 2;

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

const WINDOW_STEP_MS = 5 * 60 * 1000;

/** Which five-minute bucket we are in. Both the cutoff and the token key off it. */
function windowIndex(now: number): number {
  return Math.floor(now / WINDOW_STEP_MS);
}

/**
 * A cutoff rounded down to a five-minute boundary. Rounding is what makes the
 * request cacheable — an exact "now minus 24 hours" would produce a new URL on
 * every call and spend 100 quota units each time.
 */
export function windowStart(minutesAgo: number, now = Date.now()): string {
  const from = now - minutesAgo * 60 * 1000;
  return new Date(Math.floor(from / WINDOW_STEP_MS) * WINDOW_STEP_MS)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");
}

/**
 * The token for this bucket. Deterministic so every request inside a bucket
 * hits the same cache entry, and rotating so the feed varies over the day.
 */
export function latestToken(offset = 0, now = Date.now()): string {
  const index = windowIndex(now) + offset;
  return LATEST_TOKENS[
    ((index % LATEST_TOKENS.length) + LATEST_TOKENS.length) %
      LATEST_TOKENS.length
  ];
}

type SearchResponse = {
  items?: { id?: { videoId?: string } }[];
};

type VideoListResponse = {
  items?: {
    id?: string;
    snippet?: {
      title?: string;
      channelTitle?: string;
      liveBroadcastContent?: string;
    };
    contentDetails?: { duration?: string };
    status?: { embeddable?: boolean; privacyStatus?: string };
  }[];
};

async function call<T>(url: URL, cacheSeconds: number): Promise<T> {
  const res = await fetch(url, { next: { revalidate: cacheSeconds } });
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

/** Keep the order, but let no single channel take over the queue. */
export function capPerChannel(videos: Video[], cap = PER_CHANNEL_CAP): Video[] {
  const seen = new Map<string, number>();
  return videos.filter((video) => {
    const key = video.channel || video.id;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return count <= cap;
  });
}

type SearchOptions = {
  q?: string;
  order?: "date";
  publishedAfter?: string;
  videoDuration?: "long";
};

/** Step 1: find candidate video ids. Costs 100 quota units. */
async function searchIds(
  apiKey: string,
  options: SearchOptions,
  cacheSeconds: number,
): Promise<string[]> {
  const url = new URL(SEARCH_URL);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("part", "id");
  url.searchParams.set("type", "video");
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("videoSyndicated", "true");
  url.searchParams.set("safeSearch", "moderate");
  url.searchParams.set("maxResults", "50");
  for (const [key, value] of Object.entries(options)) {
    if (value) url.searchParams.set(key, value);
  }

  const data = await call<SearchResponse>(url, cacheSeconds);
  return (data.items ?? [])
    .map((item) => item.id?.videoId)
    .filter((id): id is string => Boolean(id));
}

/**
 * Step 2: fetch the real duration and embed status of the candidates. This
 * costs a single quota unit for all 50 ids, which is what makes an exact
 * duration filter affordable — the search endpoint itself only offers
 * short/medium/long buckets. The ids' order is preserved, so a date-ordered
 * search stays newest-first.
 */
async function hydrate(
  apiKey: string,
  ids: string[],
  minSeconds: number,
  cacheSeconds: number,
): Promise<Video[]> {
  if (ids.length === 0) return [];

  const url = new URL(VIDEOS_URL);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("part", "snippet,contentDetails,status");
  url.searchParams.set("id", ids.join(","));
  url.searchParams.set("maxResults", "50");

  const data = await call<VideoListResponse>(url, cacheSeconds);
  const rank = new Map(ids.map((id, index) => [id, index]));
  const videos: Video[] = [];

  for (const item of data.items ?? []) {
    const id = item.id;
    const duration = item.contentDetails?.duration;
    if (!id || !duration) continue;
    if (item.status?.embeddable !== true) continue;
    if (item.status?.privacyStatus !== "public") continue;

    // Live streams and scheduled premieres report a zero duration and never
    // reach an end, which would leave the queue sitting on them forever.
    const live = item.snippet?.liveBroadcastContent;
    if (live && live !== "none") continue;

    const seconds = parseDuration(duration);
    if (seconds <= 0 || seconds < minSeconds) continue;

    videos.push({
      id,
      title: item.snippet?.title ?? "",
      channel: item.snippet?.channelTitle ?? "",
      seconds,
    });
  }

  videos.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  return capPerChannel(videos);
}

/** A shuffled pool of embeddable travel videos of 10 minutes or more. */
export async function fetchCountryVideos(
  apiKey: string,
  country: Country,
): Promise<Video[]> {
  const query = buildQuery(country, randomKeyword());
  const search = (options: SearchOptions) =>
    searchIds(apiKey, { q: query, ...options }, TRAVEL_CACHE_SECONDS);
  const load = (ids: string[]) =>
    hydrate(apiKey, ids, TRAVEL_MIN_SECONDS, TRAVEL_CACHE_SECONDS);

  let videos = await load(await search({}));

  // A thin pool usually means the query matched mostly shorts. One retry
  // restricted to long videos is worth the extra quota.
  if (videos.length < THIN_POOL) {
    const extra = await load(await search({ videoDuration: "long" }));
    const seen = new Set(videos.map((v) => v.id));
    videos = [...videos, ...extra.filter((v) => !seen.has(v.id))];
  }

  return shuffle(videos);
}

/**
 * The newest uploads on YouTube, any subject and any length, newest first.
 * Deliberately unshuffled: this mode is meant to be watched in order.
 */
export async function fetchLatestVideos(apiKey: string): Promise<Video[]> {
  const search = (tokenOffset: number) =>
    searchIds(
      apiKey,
      {
        q: latestToken(tokenOffset),
        order: "date",
        publishedAfter: windowStart(LATEST_WINDOW_MINUTES),
      },
      LATEST_CACHE_SECONDS,
    );
  const load = (ids: string[]) => hydrate(apiKey, ids, 0, LATEST_CACHE_SECONDS);

  let videos = await load(await search(0));

  // Rare, but a token can come back thin once unplayable uploads are dropped.
  // Reach for the next one rather than hand the player an empty queue.
  if (videos.length < THIN_POOL) {
    const extra = await load(await search(1));
    const seen = new Set(videos.map((v) => v.id));
    videos = [...videos, ...extra.filter((v) => !seen.has(v.id))];
  }

  return videos;
}
