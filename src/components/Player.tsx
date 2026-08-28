"use client";

import { useEffect, useImperativeHandle, useRef } from "react";

type YTPlayer = {
  loadVideoById: (id: string) => void;
  playVideo: () => void;
  mute: () => void;
  unMute: () => void;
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
  PlayerState: { ENDED: number; PLAYING: number; BUFFERING: number };
};

declare global {
  interface Window {
    YT?: YTApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const IFRAME_API = "https://www.youtube.com/iframe_api";

/**
 * How long to wait for sound-on playback before falling back to muted. Safari
 * on iPhone refuses to autoplay an audible cross-origin iframe — the tap on our
 * page does not carry into YouTube's — so without this the video never starts.
 */
const SOUND_GRACE_MS = 1200;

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

export type PlayerHandle = { unmute: () => void };

type Props = {
  videoId: string;
  ref?: React.Ref<PlayerHandle>;
  /** Fired when the video plays to the end, and when it cannot be played. */
  onEnded: () => void;
  onError: () => void;
  /** Reports whether playback had to fall back to muted. */
  onMutedChange: (muted: boolean) => void;
};

export default function Player({
  videoId,
  ref,
  onEnded,
  onError,
  onMutedChange,
}: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const loadedIdRef = useRef<string | null>(null);
  const playingRef = useRef(false);
  const mutedRef = useRef(false);
  const graceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the callbacks in refs so swapping them never rebuilds the player.
  const onEndedRef = useRef(onEnded);
  const onErrorRef = useRef(onError);
  const onMutedChangeRef = useRef(onMutedChange);
  onEndedRef.current = onEnded;
  onErrorRef.current = onError;
  onMutedChangeRef.current = onMutedChange;

  /** Ask to play, and drop the sound if the browser will not start otherwise. */
  const forcePlay = () => {
    playingRef.current = false;
    playerRef.current?.playVideo();

    if (graceRef.current) clearTimeout(graceRef.current);
    if (mutedRef.current) return;

    graceRef.current = setTimeout(() => {
      if (playingRef.current || !playerRef.current) return;
      mutedRef.current = true;
      playerRef.current.mute();
      playerRef.current.playVideo();
      onMutedChangeRef.current(true);
    }, SOUND_GRACE_MS);
  };

  useImperativeHandle(ref, () => ({
    unmute: () => {
      mutedRef.current = false;
      playerRef.current?.unMute();
      playerRef.current?.playVideo();
      onMutedChangeRef.current(false);
    },
  }));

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
          onReady: () => forcePlay(),
          onStateChange: (event) => {
            if (
              event.data === YT.PlayerState.PLAYING ||
              event.data === YT.PlayerState.BUFFERING
            ) {
              playingRef.current = true;
            }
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
    forcePlay();
    // forcePlay reads refs only, so it never needs to be a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  useEffect(() => {
    return () => {
      if (graceRef.current) clearTimeout(graceRef.current);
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
