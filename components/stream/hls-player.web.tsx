import * as React from "react";
import { useTokens } from "@/lib/theme/tokens";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { Play } from "@/components/icons";
import Hls from "hls.js";

import { cn } from "@/lib/utils";
import type { PlayerControls } from "@/lib/player-controls";

export interface HlsPlayerProps {
  src: string;
  poster?: string;
  autoPlay?: boolean;
  muted?: boolean;
  controls?: boolean;
  className?: string;
  onLoad?: () => void;
  onError?: (error: unknown) => void;
  /** Fires every `progressIntervalMs` while playing with the player's current
   *  position in seconds. Used to persist VOD watch progress. */
  onProgress?: (positionSec: number) => void;
  /** Defaults to 15000ms. Cap on how often onProgress fires. */
  progressIntervalMs?: number;
  /** Resume playback at this position (seconds) once the video is loaded.
   *  Pass `null` / undefined / 0 to start from the beginning. */
  startAtSec?: number | null;
  /** Fires once when playback reaches the end of media. */
  onEnded?: () => void;
  /**
   * A live broadcast rather than a recording.
   *
   * Hides the browser's own controls on live, which are a scrub bar and a
   * clock. The app target renders a real `<video>`, so unlike native these come
   * from the browser and are removed by not asking for them.
   */
  isLive?: boolean;
  /** Hands the screen a way to read and move the player, for a watch party. */
  onControls?: (controls: PlayerControls | null) => void;
  /** A premium item: no casting, AirPlay, picture in picture or download. */
  premium?: boolean;
}

export function HlsPlayer({
  src,
  poster,
  autoPlay = true,
  muted = true,
  controls = true,
  isLive = false,
  premium = false,
  className,
  onLoad,
  onError,
  onProgress,
  progressIntervalMs = 15_000,
  startAtSec,
  onEnded,
  onControls,
}: HlsPlayerProps) {
  const palette = useTokens();
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const [hasStarted, setHasStarted] = React.useState(autoPlay);
  const [errored, setErrored] = React.useState(false);
  // One-shot seek latch - never re-seek if user has manually scrubbed.
  const seekedRef = React.useRef(false);

  React.useEffect(() => {
    if (!onControls) return;
    const el = () => videoRef.current;
    onControls({
      ready: () => (el()?.readyState ?? 0) >= 3,
      playing: () => Boolean(el() && !el()!.paused),
      position: () => el()?.currentTime ?? 0,
      duration: () => el()?.duration ?? 0,
      seek: (sec) => {
        if (el()) el()!.currentTime = sec;
      },
      play: () => void el()?.play().catch(() => {}),
      pause: () => el()?.pause(),
    });
    return () => onControls(null);
  }, [onControls]);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    let hls: Hls | null = null;
    let cancelled = false;

    const handleLoaded = () => {
      if (
        !seekedRef.current &&
        typeof startAtSec === "number" &&
        // 0 is a real place to start: live rewind opens a broadcast at its very beginning.
        startAtSec >= 0
      ) {
        seekedRef.current = true;
        try {
          video.currentTime = startAtSec;
        } catch {
          /* ignore */
        }
      }
      onLoad?.();
    };
    const handleError = (event: Event) => {
      if (cancelled) return;
      setErrored(true);
      onError?.(event);
    };

    /*
     * hls.js first, native second (22 December 2026), the order the website's player settled on in August.
     * Desktop Chrome answers "maybe" to canPlayType for HLS and then cannot play it: the element sat at
     * readyState 0 with MEDIA_ERR_SRC_NOT_SUPPORTED and the app on the web said "Stream unavailable" for every
     * live channel. Where Media Source Extensions exist, hls.js is the reliable path; native is for Safari and
     * iOS, which genuinely play HLS themselves and cannot run hls.js.
     */
    const nativeHlsSupported =
      video.canPlayType("application/vnd.apple.mpegurl") !== "" ||
      video.canPlayType("application/x-mpegURL") !== "";
    const useHlsJs = Hls.isSupported();

    if (!useHlsJs && nativeHlsSupported) {
      video.src = src;
    } else if (useHlsJs) {
      /*
       * Matched to the web app's `video-player.tsx`, which was tuned against
       * the real broadcast on 11 August. The two players point at the same
       * origin, so they need the same numbers.
       *
       * `lowLatencyMode` is the one that mattered. It was on here, and on the
       * web it was found to make hls.js fetch both playlists and never request
       * a single fragment, so the stream simply never started. Do not put it
       * back without confirming fragments are actually being loaded.
       *
       * The origin is a single droplet in Frankfurt serving viewers in Lagos,
       * with no ABR ladder to fall back to, so a dip in connection is a stall
       * rather than a softer picture. The only defence is a deeper buffer,
       * which is what sitting further back from the live edge buys.
       *
       * `liveMaxLatencyDurationCount` and `backBufferLength` must both stay
       * above `hls_playlist_length / hls_fragment` from nginx-rtmp.conf, or
       * the player drags the viewer forward out of a seek they asked for and
       * evicts the DVR window it is offering them.
       */
      // Where to open (live rewind, a saved position): hls.js's own start position, so it never loads the live
      // edge first and moves there after a manual seek, which is what an EVENT recording did.
      const startPosition = typeof startAtSec === "number" && startAtSec >= 0 ? startAtSec : -1;
      if (startPosition >= 0) seekedRef.current = true;
      hls = new Hls({
        enableWorker: true,
        startPosition,
        liveSyncDurationCount: 6,
        // A recording opened for rewind is an EVENT playlist, which hls.js treats as live; off live it must never
        // drag the viewer forward, however long the broadcast has run.
        liveMaxLatencyDurationCount: isLive ? 200 : Number.MAX_SAFE_INTEGER,
        maxBufferLength: 60,
        maxMaxBufferLength: 120,
        backBufferLength: 300,
        // A dropped segment on a busy origin is ordinary. Retry rather than
        // raising a fatal error and tearing the stream down.
        fragLoadingMaxRetry: 6,
        manifestLoadingMaxRetry: 4,
        levelLoadingMaxRetry: 4,
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setErrored(true);
          onError?.(data);
        }
      });
    } else {
      video.src = src;
    }

    video.addEventListener("loadeddata", handleLoaded);
    video.addEventListener("error", handleError);

    let endedFired = false;
    const handleEnded = () => {
      if (endedFired) return;
      endedFired = true;
      onEnded?.();
    };
    video.addEventListener("ended", handleEnded);

    if (autoPlay) {
      video.muted = muted;
      void video.play().catch(() => {
        /* autoplay blocked - user must tap */
      });
    }

    return () => {
      cancelled = true;
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("loadeddata", handleLoaded);
      video.removeEventListener("error", handleError);
      if (hls) {
        hls.destroy();
        hls = null;
      }
      video.removeAttribute("src");
      video.load();
    };
  }, [src, autoPlay, muted, onLoad, onError, startAtSec, onEnded]);

  React.useEffect(() => {
    const video = videoRef.current;
    if (video) video.muted = muted;
  }, [muted]);

  // Progress beacon - polls video.currentTime on a fixed cadence. We avoid
  // 'timeupdate' here because it fires multiple times per second and would
  // hammer the network if the parent persists every emit.
  React.useEffect(() => {
    if (!onProgress) return;
    const id = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.paused) return;
      const t = video.currentTime;
      if (typeof t === "number" && Number.isFinite(t) && t > 0) {
        onProgress(Math.floor(t));
      }
    }, progressIntervalMs);
    return () => {
      clearInterval(id);
    };
  }, [onProgress, progressIntervalMs]);

  const handleTap = React.useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!hasStarted) {
      setHasStarted(true);
      void video.play().catch(() => {});
      return;
    }
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
  }, [hasStarted]);

  return (
    <View
      className={cn("relative overflow-hidden bg-black aspect-video", className)}
    >
      {React.createElement("video", {
        ref: videoRef,
        playsInline: true,
        ...(premium
          ? { disablePictureInPicture: true, disableRemotePlayback: true, "x-webkit-airplay": "deny" }
          : {}),
        /*
         * Left as the browser's full control set, including the scrub bar.
         *
         * `controls` is all or nothing on a `<video>`: there is no way to keep
         * play, volume and fullscreen while dropping the seek bar, and
         * `controlsList` has no "noseek". Turning it off for live would leave
         * this target with no way to pause at all, which is worse than a scrub
         * bar nobody needs. The real web player is the Next app's, which draws
         * its own controls and does remove seeking on live; this target is the
         * app's preview build.
         */
        controls: controls && hasStarted,
        muted,
        autoPlay,
        poster,
        style: { width: "100%", height: "100%", objectFit: "contain", backgroundColor: "#000" },
      })}

      {!hasStarted && poster ? (
        <Pressable
          onPress={handleTap}
          accessibilityRole="button"
          accessibilityLabel="Play video"
          className="absolute inset-0"
        >
          <Image
            source={poster}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
          />
          <View className="absolute inset-0 items-center justify-center">
            <View
              className="items-center justify-center rounded-full"
              style={{
                width: 64,
                height: 64,
                backgroundColor: "#46E3CE",
              }}
            >
              <Play size={28} color={palette.bg} />
            </View>
          </View>
        </Pressable>
      ) : null}

      {errored ? (
        <View
          className="absolute inset-0 items-center justify-center"
          style={{ backgroundColor: "rgba(0,0,0,0.85)" }}
        >
          <View>
            {React.createElement(
              "span",
              { style: { color: "#D4D4D4", fontSize: 14 } },
              "Stream unavailable",
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

export default HlsPlayer;
export { HlsPlayer as HLSPlayer };
