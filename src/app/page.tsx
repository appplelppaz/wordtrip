"use client";

import { useState } from "react";
import Player from "@/components/Player";
import { COUNTRIES } from "@/lib/countries";
import type { ErrorCode } from "@/lib/types";
import { usePlayQueue } from "@/hooks/usePlayQueue";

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
  const [picked, setPicked] = useState("");

  if (status === "idle") {
    return (
      <main className="screen start">
        <h1>WordTrip</h1>

        <div className="modes">
          <div className="mode">
            <button
              type="button"
              className="tile"
              onClick={() => start("country", picked || null)}
              aria-label="Play one country"
              title="Play one country"
            >
              📍
            </button>
            <select
              value={picked}
              onChange={(event) => setPicked(event.target.value)}
              aria-label="Country"
            >
              <option value="">🎲 Random</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mode">
            <button
              type="button"
              className="tile"
              onClick={() => start("world", null)}
              aria-label="Play the whole world"
              title="Play the whole world"
            >
              🌍
            </button>
            <span className="caption">shuffle</span>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="screen play">
      <div className="stage">
        {video ? (
          <Player videoId={video.id} onEnded={next} onError={skipBroken} />
        ) : (
          <div className="placeholder">
            {status === "error" ? (
              <div className="failure">
                <span className="mark">⚠</span>
                <span>{error ? ERROR_TEXT[error] : ERROR_TEXT.youtube_error}</span>
                <button
                  type="button"
                  className="icon"
                  onClick={() => next()}
                  aria-label="Retry"
                  title="Retry"
                >
                  ↻
                </button>
              </div>
            ) : (
              <span className="spinner" aria-label="Loading" />
            )}
          </div>
        )}
      </div>

      <div className="meta">
        {country && (
          <p className="where">
            <span className="flag">{country.flag}</span> {country.name}
            {mode === "country" && <span className="pin"> 📍</span>}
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
          onClick={stop}
          aria-label="Back"
          title="Back"
        >
          ←
        </button>
        <button
          type="button"
          className="icon"
          onClick={() => next()}
          disabled={status === "loading"}
          aria-label="Next video"
          title="Next video"
        >
          ⏭
        </button>
      </div>
    </main>
  );
}
