import type { Country } from "./countries";

export type Video = {
  id: string;
  title: string;
  channel: string;
  seconds: number;
};

export type VideosResponse = {
  /** Absent in latest mode, which is not tied to a place. */
  country?: Country;
  videos: Video[];
};

/** Short, stable codes the UI turns into an icon plus a one-line message. */
export type ErrorCode =
  | "no_api_key"
  | "unknown_country"
  | "quota_exceeded"
  | "youtube_error"
  | "no_videos";

export type ErrorResponse = { error: ErrorCode };
