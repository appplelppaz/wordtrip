"use client";

import { useEffect, useRef } from "react";

type YTPlayer = {
  loadVideoById: (id: string) => void;
  destroy: () => void;
};

type YTApi = {
  Player: new (
    el: HTMLElement,
    options: {
      videoId: string;
      playerVars: Record<string, number>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: () => void;
      };
    },
  ) => YTPlayer;
  PlayerState: { ENDED: number };
};

declare global {
  interface Window {
    YT?: YTApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const IFRAME_API = "https://www.youtube.com/iframe_api";

/** Load the IFrame API once per page and resolve when it is usable. */
function loadApi(): Promise<YTApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);

  return new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT as YTApi);
    };
    if (!document.querySelector(`script[src="${IFRAME_API}"]`)) {
      const script = document.createElement("script");
      script.src = IFRAME_API;
      document.head.appendChild(script);
    }
  });
}

type Props = {
  videoId: string;
  /** Fired when the video plays to the end, and when it cannot be played. */
  onEnded: () => void;
  onError: () => void;
};

export default function Player({ videoId, onEnded, onError }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const loadedIdRef = useRef<string | null>(null);

  // Keep the callbacks in refs so swapping them never rebuilds the player.
  const onEndedRef = useRef(onEnded);
  const onErrorRef = useRef(onError);
  onEndedRef.current = onEnded;
  onErrorRef.current = onError;

  useEffect(() => {
    let cancelled = false;

    loadApi().then((YT) => {
      if (cancelled || !mountRef.current || playerRef.current) return;

      loadedIdRef.current = videoId;
      playerRef.current = new YT.Player(mountRef.current, {
        videoId,
        playerVars: {
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: () => {},
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.ENDED) onEndedRef.current();
          },
          // Private, removed, or embed-blocked videos land here; skip them.
          onError: () => onErrorRef.current(),
        },
      });
    });

    return () => {
      cancelled = true;
    };
    // Built once; later videos are swapped in by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reuse the same iframe for every following video so playback stays smooth.
  useEffect(() => {
    if (!playerRef.current) return;
    if (loadedIdRef.current === videoId) return;
    loadedIdRef.current = videoId;
    playerRef.current.loadVideoById(videoId);
  }, [videoId]);

  useEffect(() => {
    return () => {
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, []);

  return (
    <div className="player">
      <div ref={mountRef} />
    </div>
  );
}
