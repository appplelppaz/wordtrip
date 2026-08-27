"use client";

import { useCallback, useRef, useState } from "react";
import { type Country, findCountry, randomCountry } from "@/lib/countries";
import type { ErrorCode, Video, VideosResponse } from "@/lib/types";

export type Mode = "country" | "world";

export type Status = "idle" | "loading" | "playing" | "error";

/** How many recent countries the roulette avoids repeating. */
const RECENT_MEMORY = 5;

/** Give up after this many countries fail to yield an unplayed video. */
const MAX_ATTEMPTS = 4;

async function fetchPool(country: Country): Promise<Video[]> {
  const res = await fetch(`/api/videos?country=${country.code}`);
  const body = (await res.json()) as VideosResponse | { error: ErrorCode };
  if ("error" in body) throw new Error(body.error);
  return body.videos;
}

export function usePlayQueue() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<ErrorCode | null>(null);
  const [mode, setMode] = useState<Mode>("world");
  const [country, setCountry] = useState<Country | null>(null);
  const [video, setVideo] = useState<Video | null>(null);

  const modeRef = useRef<Mode>("world");
  const fixedRef = useRef<Country | null>(null);
  const poolsRef = useRef(new Map<string, Video[]>());
  const playedRef = useRef(new Set<string>());
  const recentRef = useRef<string[]>([]);
  const upcomingRef = useRef<Country | null>(null);
  const busyRef = useRef(false);

  /** Fetch a pool if we do not have one yet, or extend it on demand. */
  const ensurePool = useCallback(
    async (target: Country, refresh: boolean): Promise<Video[]> => {
      const cached = poolsRef.current.get(target.code);
      if (cached && !refresh) return cached;

      const fetched = await fetchPool(target);
      const seen = new Set(cached?.map((v) => v.id) ?? []);
      const merged = [...(cached ?? []), ...fetched.filter((v) => !seen.has(v.id))];
      poolsRef.current.set(target.code, merged);
      return merged;
    },
    [],
  );

  /** The country the next video will come from. */
  const pickCountry = useCallback((): Country => {
    if (modeRef.current === "country") {
      return fixedRef.current ?? randomCountry();
    }
    return upcomingRef.current ?? randomCountry(recentRef.current);
  }, []);

  /** Warm the cache for the next country while the current video plays. */
  const prefetchNext = useCallback(() => {
    if (modeRef.current !== "world") return;
    const next = randomCountry(recentRef.current);
    upcomingRef.current = next;
    if (poolsRef.current.has(next.code)) return;
    void ensurePool(next, false).catch(() => {
      // A failed prefetch is not worth surfacing; advance() will retry.
      upcomingRef.current = null;
    });
  }, [ensurePool]);

  const advance = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setStatus("loading");
    setError(null);

    try {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const target = pickCountry();
        upcomingRef.current = null;

        let pool = await ensurePool(target, false);
        let fresh = pool.filter((v) => !playedRef.current.has(v.id));

        // Exhausted this country: pull a new pool. The server picks a
        // different search phrasing each time, so this brings in new videos.
        if (fresh.length === 0) {
          pool = await ensurePool(target, true);
          fresh = pool.filter((v) => !playedRef.current.has(v.id));
        }

        // Still nothing, and we cannot move on to another country: replay.
        if (fresh.length === 0 && modeRef.current === "country") {
          playedRef.current.clear();
          fresh = pool;
        }

        if (fresh.length === 0) continue;

        const picked = fresh[0];
        playedRef.current.add(picked.id);
        recentRef.current = [target.code, ...recentRef.current].slice(
          0,
          RECENT_MEMORY,
        );

        setCountry(target);
        setVideo(picked);
        setStatus("playing");
        prefetchNext();
        return;
      }

      setError("no_videos");
      setStatus("error");
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "youtube_error";
      setError(code as ErrorCode);
      setStatus("error");
    } finally {
      busyRef.current = false;
    }
  }, [ensurePool, pickCountry, prefetchNext]);

  const start = useCallback(
    (nextMode: Mode, countryCode: string | null) => {
      modeRef.current = nextMode;
      fixedRef.current =
        nextMode === "country"
          ? ((countryCode ? findCountry(countryCode) : null) ??
            randomCountry())
          : null;
      upcomingRef.current = null;
      recentRef.current = [];
      playedRef.current.clear();
      setMode(nextMode);
      setVideo(null);
      void advance();
    },
    [advance],
  );

  /** Called when a video will not play at all — drop it and move on. */
  const skipBroken = useCallback(() => {
    if (video) {
      playedRef.current.add(video.id);
      const pool = poolsRef.current.get(country?.code ?? "");
      if (pool && country) {
        poolsRef.current.set(
          country.code,
          pool.filter((v) => v.id !== video.id),
        );
      }
    }
    void advance();
  }, [advance, country, video]);

  const stop = useCallback(() => {
    setStatus("idle");
    setError(null);
    setVideo(null);
    setCountry(null);
  }, []);

  return {
    status,
    error,
    mode,
    country,
    video,
    start,
    next: advance,
    skipBroken,
    stop,
  };
}
