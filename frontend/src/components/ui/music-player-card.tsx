"use client";

import * as React from "react";
import { AnimatePresence, motion, type Transition } from "motion/react";
import {
  ChevronDown,
  Heart,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  useAudioEngine,
  type MusicTrack as AudioTrack,
  type PlayerStatus,
} from "@/components/ui/dither-music-player";
import "./music-player-card.css";

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  cover: string;
  src: string;
  duration?: number;
}

export interface MusicPlayerCardProps {
  tracks: MusicTrack[];
  initialIndex?: number;
  autoPlay?: boolean;
  language?: "ru" | "en";
  favoriteIds?: string[];
  onToggleFavorite?: (track: MusicTrack) => void;
  onTrackChange?: (index: number, track: MusicTrack) => void;
  onProgress?: (seconds: number, duration: number) => void;
  onPlaybackStateChange?: (playing: boolean, status: PlayerStatus) => void;
  onClose?: () => void;
  className?: string;
}

type RepeatMode = "off" | "all" | "one";

const spring: Transition = {
  type: "spring",
  stiffness: 300,
  damping: 26,
};

const getCardVariants = (index: number) => ({
  collapsed: {
    marginTop: index === 0 ? 0 : -38,
    scaleX: 1 - Math.min(index, 5) * 0.018,
  },
  expanded: {
    marginTop: index === 0 ? 0 : 5,
    scaleX: 1,
  },
});

const labelTransition: Transition = {
  duration: 0.22,
  ease: "easeInOut",
};

function formatTime(value: number) {
  const seconds = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function Equalizer({ playing }: { playing: boolean }) {
  const bars = [0.55, 1, 0.7, 0.85];
  return (
    <span className="unheard-mpc-equalizer" aria-hidden="true">
      {bars.map((height, index) => (
        <motion.i
          key={index}
          initial={false}
          animate={playing
            ? { height: ["30%", (height * 100) + "%", "45%", (height * 80) + "%", "30%"] }
            : { height: "25%" }}
          transition={playing
            ? { duration: 0.9 + index * 0.15, repeat: Infinity, ease: "easeInOut", delay: index * 0.1 }
            : { duration: 0.3 }}
        />
      ))}
    </span>
  );
}

function statusLabel(status: PlayerStatus, language: "ru" | "en") {
  if (status === "playing") return language === "en" ? "Now playing" : "Сейчас играет";
  if (status === "buffering" || status === "loading") return language === "en" ? "Loading audio" : "Загрузка аудио";
  if (status === "error") return language === "en" ? "Playback error" : "Ошибка воспроизведения";
  return language === "en" ? "Paused" : "На паузе";
}

export function MusicPlayerCard({
  tracks,
  initialIndex = 0,
  autoPlay = false,
  language = "ru",
  favoriteIds = [],
  onToggleFavorite,
  onTrackChange,
  onProgress,
  onPlaybackStateChange,
  onClose,
  className,
}: MusicPlayerCardProps) {
  const [shuffle, setShuffle] = React.useState(false);
  const [repeat, setRepeat] = React.useState<RepeatMode>("off");
  const [queueOpen, setQueueOpen] = React.useState(false);
  const [hoverExpanded, setHoverExpanded] = React.useState(false);
  const [time, setTime] = React.useState(0);
  const progressRef = React.useRef<HTMLInputElement | null>(null);

  const audioTracks = React.useMemo<AudioTrack[]>(
    () => tracks.map((track) => ({
      src: track.src || "",
      title: track.title || "Untitled",
      artist: track.artist || "UNHEARD artist",
      artwork: track.cover || "",
    })),
    [tracks],
  );

  const handleTrackChange = React.useCallback((index: number) => {
    const track = tracks[index];
    if (track) onTrackChange?.(index, track);
  }, [tracks, onTrackChange]);

  const engine = useAudioEngine(audioTracks, autoPlay, handleTrackChange, {
    defaultTrackIndex: initialIndex,
  });

  const engineRef = React.useRef(engine);
  engineRef.current = engine;
  const progressCallbackRef = React.useRef(onProgress);
  progressCallbackRef.current = onProgress;

  const { status, trackIndex, duration, volume, muted, isBuffering } = engine.state;
  const track = tracks[trackIndex];
  const isPlaying = status === "playing" || status === "buffering";
  const isLiked = !!track && favoriteIds.includes(track.id);
  const isExpanded = queueOpen || hoverExpanded;
  const upNext = tracks.map((item, index) => ({ item, index })).filter(({ index }) => index !== trackIndex);

  React.useEffect(() => {
    setTime(0);
  }, [trackIndex]);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      const currentEngine = engineRef.current;
      const seconds = currentEngine.getCurrentTime();
      setTime(seconds);
      progressCallbackRef.current?.(seconds, currentEngine.state.duration);
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  React.useEffect(() => {
    onPlaybackStateChange?.(isPlaying, status);
  }, [isPlaying, status, onPlaybackStateChange]);

  React.useEffect(() => {
    if (status !== "ended" || tracks.length < 1) return;
    if (repeat === "one") {
      engine.playTrack(trackIndex);
      return;
    }
    if (shuffle && tracks.length > 1) {
      let next = trackIndex;
      while (next === trackIndex) next = Math.floor(Math.random() * tracks.length);
      engine.playTrack(next);
      return;
    }
    if (trackIndex < tracks.length - 1) {
      engine.playTrack(trackIndex + 1);
      return;
    }
    if (repeat === "all") engine.playTrack(0);
  }, [status, repeat, shuffle, trackIndex, tracks.length, engine.playTrack]);

  const goTo = React.useCallback((nextIndex: number) => {
    if (!tracks.length) return;
    const safeIndex = ((nextIndex % tracks.length) + tracks.length) % tracks.length;
    if (!tracks[safeIndex]?.src) return;
    engine.playTrack(safeIndex);
  }, [tracks, engine.playTrack]);

  const nextTrack = () => {
    if (shuffle && tracks.length > 1) {
      let next = trackIndex;
      while (next === trackIndex) next = Math.floor(Math.random() * tracks.length);
      goTo(next);
      return;
    }
    if (trackIndex < tracks.length - 1) goTo(trackIndex + 1);
    else if (repeat === "all") goTo(0);
  };

  const previousTrack = () => {
    if (engine.getCurrentTime() > 3) {
      engine.seek(0);
      return;
    }
    if (trackIndex > 0) goTo(trackIndex - 1);
    else if (repeat === "all") goTo(tracks.length - 1);
  };

  const pct = duration > 0 ? Math.min(100, Math.max(0, (time / duration) * 100)) : 0;

  if (!track) return null;

  const copy = language === "en" ? {
    header: "UNHEARD PLAYER",
    playing: statusLabel(status, "en"),
    more: "Close player",
    like: isLiked ? "Remove from favorites" : "Add to favorites",
    previous: "Previous track",
    next: "Next track",
    shuffle: "Shuffle",
    repeat: "Repeat",
    upNext: "Up next",
    songs: "songs",
    empty: "No other tracks in this queue",
    volume: "Volume",
    error: "The audio could not be played. Try pressing play again.",
  } : {
    header: "UNHEARD PLAYER",
    playing: statusLabel(status, "ru"),
    more: "Закрыть плеер",
    like: isLiked ? "Убрать из избранного" : "Добавить в избранное",
    previous: "Предыдущий трек",
    next: "Следующий трек",
    shuffle: "Перемешать",
    repeat: "Повтор",
    upNext: "Далее",
    songs: "треков",
    empty: "В этой очереди больше нет треков",
    volume: "Громкость",
    error: "Не удалось воспроизвести аудио. Попробуй нажать Play ещё раз.",
  };

  return (
    <motion.div
      className={"unheard-mpc " + (className || "")}
      initial={{ opacity: 0, x: 54, scale: 0.97, filter: "blur(7px)" }}
      animate={{ opacity: 1, x: 0, scale: 1, filter: "blur(0px)" }}
      transition={{ type: "spring", stiffness: 260, damping: 27 }}
    >
      <div className="unheard-mpc-header">
        <div className="unheard-mpc-status">
          <Equalizer playing={isPlaying} />
          <span>{copy.playing}</span>
        </div>
        <div className="unheard-mpc-header-actions">
          <span className="unheard-mpc-index">{trackIndex + 1} / {tracks.length}</span>
          {onClose && (
            <button type="button" className="unheard-mpc-icon-btn unheard-mpc-close" onClick={onClose} aria-label={copy.more} title={copy.more}>
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="unheard-mpc-main">
        <div className="unheard-mpc-art-wrap">
          <motion.div
            className="unheard-mpc-art-glow"
            animate={{ opacity: isPlaying ? 0.92 : 0.42, scale: isPlaying ? 1.06 : 0.92 }}
            transition={{ duration: 0.6 }}
          />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={track.id}
              className="unheard-mpc-art"
              initial={{ opacity: 0, x: 22, scale: 0.92 }}
              animate={{ opacity: 1, x: 0, scale: isPlaying ? 1 : 0.97 }}
              exit={{ opacity: 0, x: -22, scale: 0.92 }}
              transition={spring}
            >
              {track.cover ? <img src={track.cover} alt={track.title + " cover"} /> : <span>UN</span>}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="unheard-mpc-meta">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={track.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <p className="unheard-mpc-title" title={track.title}>{track.title}</p>
              <p className="unheard-mpc-artist" title={track.artist}>{track.artist}</p>
            </motion.div>
          </AnimatePresence>
          <div className="unheard-mpc-meta-actions">
            <button
              type="button"
              className={"unheard-mpc-like" + (isLiked ? " is-liked" : "")}
              onClick={() => onToggleFavorite?.(track)}
              aria-label={copy.like}
              aria-pressed={isLiked}
            >
              <Heart size={16} fill={isLiked ? "currentColor" : "none"} />
            </button>
            <span className="unheard-mpc-format">UNHEARD RELEASE</span>
          </div>
        </div>
      </div>

      <div className="unheard-mpc-progress">
        <input
          ref={progressRef}
          type="range"
          min={0}
          max={Math.max(duration, 0.1)}
          step={0.1}
          value={Math.min(time, duration || 0)}
          aria-label={language === "en" ? "Playback position" : "Позиция воспроизведения"}
          aria-valuetext={formatTime(time) + " / " + formatTime(duration)}
          onChange={(event) => {
            const next = Number(event.currentTarget.value);
            engine.seek(next);
            setTime(next);
          }}
          style={{ "--mpc-progress": pct + "%" } as React.CSSProperties}
        />
        <div className="unheard-mpc-time">
          <span>{formatTime(time)}</span>
          <span>-{formatTime(Math.max(0, duration - time))}</span>
        </div>
      </div>

      <div className="unheard-mpc-controls">
        <button
          type="button"
          className={"unheard-mpc-icon-btn mpc-toggle" + (shuffle ? " is-active" : "")}
          onClick={() => setShuffle((value) => !value)}
          aria-label={copy.shuffle}
          aria-pressed={shuffle}
          title={copy.shuffle}
        >
          <Shuffle size={16} />
          {shuffle && <i />}
        </button>
        <button type="button" className="unheard-mpc-icon-btn mpc-skip" onClick={previousTrack} aria-label={copy.previous} title={copy.previous}>
          <SkipBack size={19} fill="currentColor" />
        </button>
        <motion.button
          type="button"
          className="unheard-mpc-play"
          onClick={() => engine.togglePlay()}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.92 }}
          aria-label={isPlaying ? "Pause" : "Play"}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={isPlaying ? "pause" : "play"}
              initial={{ scale: 0.55, opacity: 0, rotate: -70 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.55, opacity: 0, rotate: 70 }}
              transition={{ duration: 0.16 }}
            >
              {isPlaying ? <Pause size={23} fill="currentColor" /> : <Play size={23} fill="currentColor" />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
        <button type="button" className="unheard-mpc-icon-btn mpc-skip" onClick={nextTrack} aria-label={copy.next} title={copy.next}>
          <SkipForward size={19} fill="currentColor" />
        </button>
        <button
          type="button"
          className={"unheard-mpc-icon-btn mpc-toggle" + (repeat !== "off" ? " is-active" : "")}
          onClick={() => setRepeat((value) => value === "off" ? "all" : value === "all" ? "one" : "off")}
          aria-label={copy.repeat + ": " + repeat}
          aria-pressed={repeat !== "off"}
          title={copy.repeat + ": " + repeat}
        >
          {repeat === "one" ? <Repeat1 size={16} /> : <Repeat size={16} />}
          {repeat !== "off" && <i />}
        </button>
      </div>

      <div className="unheard-mpc-volume">
        <button
          type="button"
          className="unheard-mpc-volume-icon"
          onClick={() => engine.setMuted(!muted)}
          aria-label={muted ? (language === "en" ? "Unmute" : "Включить звук") : (language === "en" ? "Mute" : "Выключить звук")}
        >
          {muted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={muted ? 0 : volume}
          aria-label={copy.volume}
          onChange={(event) => {
            const next = Number(event.currentTarget.value);
            engine.setVolume(next);
            if (next > 0 && muted) engine.setMuted(false);
          }}
          style={{ "--mpc-volume": (muted ? 0 : volume * 100) + "%" } as React.CSSProperties}
        />
        <span>{Math.round((muted ? 0 : volume) * 100)}%</span>
      </div>

      {status === "error" && <p className="unheard-mpc-error" role="status">{copy.error}</p>}

      <div className="unheard-mpc-queue">
        <button
          type="button"
          className="unheard-mpc-queue-toggle"
          aria-expanded={isExpanded}
          onClick={() => setQueueOpen((value) => !value)}
        >
          <span><ListMusic size={15} /><b>{copy.upNext}</b><small>· {upNext.length} {copy.songs}</small></span>
          <ChevronDown size={16} className={isExpanded ? "is-turned" : ""} />
        </button>
        <motion.div
          className="unheard-mpc-queue-stack"
          initial="collapsed"
          animate={isExpanded ? "expanded" : "collapsed"}
          onHoverStart={() => setHoverExpanded(true)}
          onHoverEnd={() => setHoverExpanded(false)}
        >
          {upNext.map(({ item, index }, position) => (
            <motion.button
              type="button"
              key={item.id}
              className="unheard-mpc-queue-item"
              variants={getCardVariants(position)}
              transition={spring}
              style={{ zIndex: upNext.length - position }}
              disabled={!item.src}
              onClick={() => goTo(index)}
            >
              <span className="unheard-mpc-queue-cover">
                {item.cover ? <img src={item.cover} alt="" /> : <span>U</span>}
                <i><Play size={11} fill="currentColor" /></i>
              </span>
              <span className="unheard-mpc-queue-copy">
                <b>{item.title}</b>
                <small>{item.artist}</small>
              </span>
              <small className="unheard-mpc-queue-duration">{item.duration ? formatTime(item.duration) : "—:—"}</small>
            </motion.button>
          ))}
          {upNext.length === 0 && (
            <div className="unheard-mpc-queue-empty">{copy.empty}</div>
          )}
        </motion.div>
      </div>

      <div className="unheard-mpc-footer">
        <span>UNHEARD®</span>
        <span>{isBuffering ? (language === "en" ? "BUFFERING" : "БУФЕРИЗАЦИЯ") : "LISTEN DIFFERENTLY"}</span>
      </div>
    </motion.div>
  );
}

export default MusicPlayerCard;
