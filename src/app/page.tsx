"use client";

import Player from "@/components/Player";
import {
  BackIcon,
  GlobeIcon,
  NextIcon,
  PinIcon,
  RetryIcon,
  WarnIcon,
} from "@/components/icons";
import { enterFullscreen, exitFullscreen } from "@/lib/fullscreen";
import type { ErrorCode } from "@/lib/types";
import { type Mode, usePlayQueue } from "@/hooks/usePlayQueue";

const ERROR_TEXT: Record<ErrorCode, string> = {
  no_api_key: "API key not set",
  unknown_country: "Unknown country",
  quota_exceeded: "Daily quota reached",
  youtube_error: "YouTube unavailable",
  no_videos: "No videos found",
};

export default function Home() {
  const { status, error, mode, country, video, start, next, skipBroken, stop } =
    usePlayQueue();

  const launch = (nextMode: Mode) => {
    // Both calls ride the same click, which is what lets the browser grant
    // fullscreen and let the first video start with sound.
    enterFullscreen();
    start(nextMode, null);
  };

  const leave = () => {
    exitFullscreen();
    stop();
  };

  if (status === "idle") {
    return (
      <main className="start">
        <h1>WordTrip</h1>
        <div className="modes">
          <button
            type="button"
            className="tile"
            onClick={() => launch("country")}
            aria-label="Play one country"
            title="One country"
          >
            <PinIcon />
          </button>
          <button
            type="button"
            className="tile"
            onClick={() => launch("world")}
            aria-label="Play the whole world"
            title="Whole world"
          >
            <GlobeIcon />
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="stage">
      <div className="frame">
        {video ? (
          <Player videoId={video.id} onEnded={next} onError={skipBroken} />
        ) : status === "error" ? (
          <div className="failure">
            <WarnIcon className="glyph" />
            <span>{error ? ERROR_TEXT[error] : ERROR_TEXT.youtube_error}</span>
            <button
              type="button"
              className="icon"
              onClick={() => next()}
              aria-label="Retry"
              title="Retry"
            >
              <RetryIcon />
            </button>
          </div>
        ) : (
          <span className="spinner" aria-label="Loading" />
        )}
      </div>

      <div className="overlay">
        <div className="meta">
          {country && (
            <p className="where">
              <span className="flag">{country.flag}</span> {country.name}
              {mode === "country" && <PinIcon className="badge" />}
            </p>
          )}
          {video && (
            <p className="title">
              {video.title}
              {video.channel && <span className="channel"> · {video.channel}</span>}
            </p>
          )}
        </div>

        <div className="controls">
          <button
            type="button"
            className="icon"
            onClick={leave}
            aria-label="Back"
            title="Back"
          >
            <BackIcon />
          </button>
          <button
            type="button"
            className="icon"
            onClick={() => next()}
            disabled={status === "loading"}
            aria-label="Next video"
            title="Next video"
          >
            <NextIcon />
          </button>
        </div>
      </div>
    </main>
  );
}
