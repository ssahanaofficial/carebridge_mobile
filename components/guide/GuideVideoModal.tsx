import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Image,
  Platform,
  ActivityIndicator,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
  X,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Subtitles,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  Video,
} from 'lucide-react-native';
import {
  GUIDE_VIDEO_CONFIG,
  type GuideVideoChapter,
  type GuideChapterRole,
  isExternalMediaUrl,
  formatVideoTime,
  getChapterIndexAtTime,
  getActiveCaptionAtTime,
} from '../../configuration/guideVideo';

// Bundled official CareBridge walkthrough assets for offline & Expo Go native playback
const BUNDLED_GUIDE_VIDEO = require('../../public/media/carebridge-how-to-use.mp4');
const BUNDLED_GUIDE_POSTER = require('../../public/media/carebridge-how-to-use-poster.png');

interface GuideVideoModalProps {
  visible: boolean;
  onClose: () => void;
  videoUrl?: string;
}

interface NativePlayerControls {
  togglePlay: () => void;
  seekTo: (seconds: number, autoPlay?: boolean) => void;
  setMuted: (muted: boolean) => void;
  enterFullscreen: () => void;
  retry: () => void;
}

interface NativeGuideVideoStageProps {
  source: number | string;
  isMuted: boolean;
  hasStarted: boolean;
  onControlsReady: (controls: NativePlayerControls | null) => void;
  onTimeUpdate: (time: number) => void;
  onDurationLoaded: (duration: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onBufferingChange: (buffering: boolean) => void;
  onError: (message: string) => void;
  onFirstFrame: () => void;
}

/**
 * Native iOS / Android hardware-accelerated video player using expo-video.
 * Mounted only when the modal is visible on native platforms so native AVPlayer/ExoPlayer
 * is cleanly released when the modal closes.
 */
function NativeGuideVideoStage({
  source,
  isMuted,
  hasStarted,
  onControlsReady,
  onTimeUpdate,
  onDurationLoaded,
  onPlayingChange,
  onBufferingChange,
  onError,
  onFirstFrame,
}: NativeGuideVideoStageProps) {
  const videoViewRef = useRef<VideoView | null>(null);
  const [fallbackUsed, setFallbackUsed] = useState(false);

  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.muted = isMuted;
    p.timeUpdateEventInterval = 0.25;
  });

  useEffect(() => {
    const timeSub = player.addListener('timeUpdate', ({ currentTime }) => {
      onTimeUpdate(currentTime);
    });
    const playSub = player.addListener('playingChange', ({ isPlaying }) => {
      onPlayingChange(isPlaying);
    });
    const loadSub = player.addListener('sourceLoad', ({ duration }) => {
      if (Number.isFinite(duration) && duration > 0) {
        onDurationLoaded(duration);
      }
      onBufferingChange(false);
    });
    const statusSub = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'loading') {
        onBufferingChange(true);
      } else if (status === 'readyToPlay') {
        onBufferingChange(false);
        if (Number.isFinite(player.duration) && player.duration > 0) {
          onDurationLoaded(player.duration);
        }
      } else if (status === 'error') {
        onBufferingChange(false);
        if (!fallbackUsed && typeof source !== 'string') {
          setFallbackUsed(true);
          void player.replaceAsync(GUIDE_VIDEO_CONFIG.remoteVideoUrl).catch(() => {
            onError(error?.message || 'Unable to load the walkthrough video. Tap Retry Video.');
          });
          return;
        }
        onError(error?.message || 'Unable to load the walkthrough video. Tap Retry Video.');
      }
    });
    const endSub = player.addListener('playToEnd', () => {
      onPlayingChange(false);
    });

    return () => {
      timeSub.remove();
      playSub.remove();
      loadSub.remove();
      statusSub.remove();
      endSub.remove();
    };
  }, [
    player,
    source,
    fallbackUsed,
    onTimeUpdate,
    onDurationLoaded,
    onPlayingChange,
    onBufferingChange,
    onError,
  ]);

  useEffect(() => {
    const controls: NativePlayerControls = {
      togglePlay: () => {
        if (player.playing) {
          player.pause();
        } else {
          if (player.duration > 0 && player.currentTime >= player.duration - 0.25) {
            player.currentTime = 0;
          }
          player.play();
        }
      },
      seekTo: (seconds: number, autoPlay = false) => {
        player.currentTime = Math.max(0, seconds);
        if (autoPlay && !player.playing) {
          player.play();
        }
      },
      setMuted: (muted: boolean) => {
        player.muted = muted;
      },
      enterFullscreen: () => {
        void videoViewRef.current?.enterFullscreen().catch(() => {});
      },
      retry: () => {
        const retrySource = fallbackUsed ? GUIDE_VIDEO_CONFIG.remoteVideoUrl : source;
        void player
          .replaceAsync(retrySource)
          .then(() => {
            player.play();
          })
          .catch(() => {
            onError('Unable to reload the walkthrough video. Please check your connection.');
          });
      },
    };
    onControlsReady(controls);
    return () => onControlsReady(null);
  }, [player, source, fallbackUsed, onControlsReady, onError]);

  return (
    <View style={styles.nativeVideoFill}>
      <VideoView
        ref={videoViewRef}
        player={player}
        style={styles.nativeVideoFill}
        nativeControls={false}
        contentFit="contain"
        fullscreenOptions={{ enable: true }}
        onFirstFrameRender={onFirstFrame}
      />
      {!hasStarted && (
        <Image
          source={BUNDLED_GUIDE_POSTER}
          style={styles.posterImage}
          resizeMode="cover"
        />
      )}
    </View>
  );
}

function getRoleBadgeStyles(role: GuideChapterRole) {
  switch (role) {
    case 'Healthcare Provider':
      return { bg: '#DBEAFE', text: '#1D4ED8' };
    case 'Admin / Coordinator':
      return { bg: '#F3E8FF', text: '#7E22CE' };
    default:
      return { bg: '#CCFBF1', text: '#0F766E' };
  }
}

export function GuideVideoModal({ visible, onClose, videoUrl }: GuideVideoModalProps) {
  const { width: windowWidth } = useWindowDimensions();
  const isWideLayout = windowWidth >= 640;

  const [overrideWebUrl, setOverrideWebUrl] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(GUIDE_VIDEO_CONFIG.durationSeconds);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  // Keep CC enabled by default because carebridge-how-to-use.mp4 is visual-only with synchronized WebVTT captions
  const [showCaptions, setShowCaptions] = useState(true);
  const [showInstructions, setShowInstructions] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [trackCueText, setTrackCueText] = useState<string | null>(null);
  const [seekBarWidth, setSeekBarWidth] = useState(0);

  const webVideoRef = useRef<any>(null);
  const playerShellRef = useRef<any>(null);
  const nativeControlsRef = useRef<NativePlayerControls | null>(null);
  const pendingSeekRef = useRef<number | null>(null);

  const activeWebUrl = overrideWebUrl || videoUrl || GUIDE_VIDEO_CONFIG.videoUrl;
  const isExternalWebUrl = isExternalMediaUrl(activeWebUrl);
  const activePosterUrl = isExternalWebUrl
    ? GUIDE_VIDEO_CONFIG.remotePosterUrl
    : GUIDE_VIDEO_CONFIG.posterUrl;
  const nativeSource: number | string = videoUrl || BUNDLED_GUIDE_VIDEO;

  const effectiveDuration =
    Number.isFinite(duration) && duration > 0 ? duration : GUIDE_VIDEO_CONFIG.durationSeconds;

  const activeCaptionText =
    trackCueText || getActiveCaptionAtTime(currentTime, GUIDE_VIDEO_CONFIG.cues);

  const handleCloseModal = useCallback(() => {
    setIsPlaying(false);
    setHasStarted(false);
    setCurrentTime(0);
    setActiveChapterIndex(0);
    setOverrideWebUrl(null);
    setVideoError(null);
    setIsBuffering(false);
    if (Platform.OS === 'web' && webVideoRef.current) {
      try {
        webVideoRef.current.pause();
      } catch {
        // Ignore pause error on close
      }
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!visible && Platform.OS === 'web' && webVideoRef.current) {
      try {
        webVideoRef.current.pause();
      } catch {
        // Ignore pause error
      }
    }
  }, [visible]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const handleFsChange = () => {
      const fsEl =
        (document as any).fullscreenElement || (document as any).webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const attachWebTextTrackListener = useCallback((videoEl: any) => {
    if (!videoEl || !videoEl.textTracks || videoEl.textTracks.length === 0) return;
    try {
      const track = videoEl.textTracks[0];
      // Render our styled caption pill cleanly inside the 16:9 viewport without duplicate browser cues
      track.mode = 'hidden';
      const handleCueChange = () => {
        const activeCues = track.activeCues;
        if (activeCues && activeCues.length > 0 && activeCues[0]?.text) {
          setTrackCueText(String(activeCues[0].text));
        } else {
          setTrackCueText(null);
        }
      };
      track.oncuechange = handleCueChange;
      handleCueChange();
    } catch {
      // Fall back to synchronized local cue list
    }
  }, []);

  const handleNativeControlsReady = useCallback((controls: NativePlayerControls | null) => {
    nativeControlsRef.current = controls;
  }, []);

  const handleNativeTimeUpdate = useCallback((time: number) => {
    setCurrentTime(time);
    const nextIdx = getChapterIndexAtTime(time);
    setActiveChapterIndex((prev) => (prev === nextIdx ? prev : nextIdx));
  }, []);

  const handleNativeDurationLoaded = useCallback((dur: number) => {
    setDuration(dur);
  }, []);

  const handleNativePlayingChange = useCallback((playing: boolean) => {
    setIsPlaying(playing);
    if (playing) {
      setHasStarted(true);
      setVideoError(null);
    }
  }, []);

  const handleNativeFirstFrame = useCallback(() => {
    setIsBuffering(false);
  }, []);

  const handleNativeError = useCallback((message: string) => {
    setIsPlaying(false);
    setVideoError(message);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (videoError) return;

    if (Platform.OS === 'web' && webVideoRef.current) {
      const el = webVideoRef.current;
      if (el.paused || el.ended) {
        if (el.ended) {
          el.currentTime = 0;
          setCurrentTime(0);
        }
        setHasStarted(true);
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => setIsPlaying(false));
        }
      } else {
        el.pause();
      }
      return;
    }

    setHasStarted(true);
    nativeControlsRef.current?.togglePlay();
  }, [videoError]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (Platform.OS === 'web' && webVideoRef.current) {
        webVideoRef.current.muted = next;
      } else {
        nativeControlsRef.current?.setMuted(next);
      }
      return next;
    });
  }, []);

  const seekTo = useCallback(
    (targetSeconds: number, autoPlay = false) => {
      const clamped = Math.max(0, Math.min(targetSeconds, effectiveDuration));
      setCurrentTime(clamped);
      setActiveChapterIndex(getChapterIndexAtTime(clamped));
      if (autoPlay) setHasStarted(true);

      if (Platform.OS === 'web' && webVideoRef.current) {
        const el = webVideoRef.current;
        try {
          if (el.readyState >= 1) {
            el.currentTime = clamped;
          } else {
            pendingSeekRef.current = clamped;
          }
          if (autoPlay && el.paused && !videoError) {
            const p = el.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
        } catch {
          pendingSeekRef.current = clamped;
        }
        return;
      }

      nativeControlsRef.current?.seekTo(clamped, autoPlay);
    },
    [effectiveDuration, videoError]
  );

  const handleSelectChapter = useCallback(
    (chapterIndex: number) => {
      const chapter = GUIDE_VIDEO_CONFIG.chapters[chapterIndex];
      if (!chapter) return;
      setActiveChapterIndex(chapterIndex);
      seekTo(chapter.seconds, true);
    },
    [seekTo]
  );

  const handleRetryVideo = useCallback(() => {
    setVideoError(null);
    setTrackCueText(null);
    setIsBuffering(true);
    setReloadKey((k) => k + 1);

    if (Platform.OS === 'web') {
      setTimeout(() => {
        if (webVideoRef.current) {
          try {
            webVideoRef.current.load();
            const p = webVideoRef.current.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {
            // Handled by onError
          }
        }
      }, 60);
      return;
    }

    nativeControlsRef.current?.retry();
  }, []);

  const handleFullscreen = useCallback(() => {
    if (Platform.OS === 'web') {
      const shellEl = playerShellRef.current;
      const videoEl = webVideoRef.current;
      const doc: any = typeof document !== 'undefined' ? document : null;
      if (!doc) return;

      const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
      if (fsEl) {
        if (doc.exitFullscreen) {
          doc.exitFullscreen().catch(() => {});
        } else if (doc.webkitExitFullscreen) {
          doc.webkitExitFullscreen();
        }
        return;
      }

      if (shellEl && shellEl.requestFullscreen) {
        shellEl.requestFullscreen().catch(() => {
          if (videoEl?.webkitEnterFullscreen) videoEl.webkitEnterFullscreen();
        });
      } else if (shellEl && shellEl.webkitRequestFullscreen) {
        shellEl.webkitRequestFullscreen();
      } else if (videoEl && videoEl.requestFullscreen) {
        videoEl.requestFullscreen().catch(() => {});
      } else if (videoEl && videoEl.webkitEnterFullscreen) {
        videoEl.webkitEnterFullscreen();
      }
      return;
    }

    nativeControlsRef.current?.enterFullscreen();
  }, []);

  const handleNativeSeekPress = (event: GestureResponderEvent) => {
    if (seekBarWidth <= 0) return;
    const x = event.nativeEvent.locationX;
    const ratio = Math.max(0, Math.min(1, x / seekBarWidth));
    seekTo(ratio * effectiveDuration);
  };

  const handleSeekBarLayout = (event: LayoutChangeEvent) => {
    setSeekBarWidth(event.nativeEvent.layout.width);
  };

  const progressPercent =
    effectiveDuration > 0 ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100)) : 0;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={handleCloseModal}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          {/* Sticky White Header matching CareBridge Web */}
          <View style={styles.modalHeader}>
            <View style={styles.headerIconBox}>
              <Video size={20} color="#0F766E" />
            </View>

            <View style={styles.modalHeaderTitleCol}>
              <Text style={styles.modalTitle} numberOfLines={2}>
                {GUIDE_VIDEO_CONFIG.title}
              </Text>
              <Text style={styles.modalSubtitle} numberOfLines={2}>
                {GUIDE_VIDEO_CONFIG.subtitle}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={handleCloseModal}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Close How to Use guide"
            >
              <X size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Dark Video Player Card (16:9 Viewport + Docked Control Bar Below) */}
            <View ref={playerShellRef} style={styles.playerCard}>
              {/* 16:9 VIDEO VIEWPORT — Controls are NEVER overlaid on top of captions */}
              <View style={styles.videoViewport}>
                {Platform.OS === 'web' ? (
                  // @ts-ignore - HTML5 <video> matching https://carebridge-eight-psi.vercel.app/
                  <video
                    ref={webVideoRef}
                    key={`${activeWebUrl}-${reloadKey}`}
                    preload="auto"
                    playsInline
                    muted={isMuted}
                    poster={activePosterUrl}
                    crossOrigin={isExternalWebUrl ? 'anonymous' : undefined}
                    aria-label={GUIDE_VIDEO_CONFIG.title}
                    style={styles.webVideoElement}
                    onClick={handleTogglePlay}
                    onLoadedMetadata={(e: any) => {
                      const el = e?.currentTarget;
                      if (el) {
                        if (Number.isFinite(el.duration) && el.duration > 0) {
                          setDuration(el.duration);
                        }
                        if (pendingSeekRef.current !== null) {
                          try {
                            el.currentTime = pendingSeekRef.current;
                          } catch {
                            // Ignore seek error
                          }
                          pendingSeekRef.current = null;
                        }
                        attachWebTextTrackListener(el);
                      }
                      setIsBuffering(false);
                      setVideoError(null);
                    }}
                    onTimeUpdate={(e: any) => {
                      const el = e?.currentTarget;
                      if (!el) return;
                      const t = el.currentTime || 0;
                      setCurrentTime(t);
                      const nextIdx = getChapterIndexAtTime(t);
                      setActiveChapterIndex((prev) => (prev === nextIdx ? prev : nextIdx));
                    }}
                    onPlay={() => {
                      setIsPlaying(true);
                      setHasStarted(true);
                      setVideoError(null);
                    }}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                    onWaiting={() => setIsBuffering(true)}
                    onCanPlay={() => setIsBuffering(false)}
                    onError={() => {
                      setIsBuffering(false);
                      // If local `/media/carebridge-how-to-use.mp4` fails on a static host without media,
                      // seamlessly fall back to the official CareBridge CDN MP4 stream
                      if (
                        !overrideWebUrl &&
                        activeWebUrl === GUIDE_VIDEO_CONFIG.videoUrl &&
                        GUIDE_VIDEO_CONFIG.remoteVideoUrl
                      ) {
                        setOverrideWebUrl(GUIDE_VIDEO_CONFIG.remoteVideoUrl);
                        setReloadKey((k) => k + 1);
                        return;
                      }
                      setIsPlaying(false);
                      setVideoError(
                        'Unable to load the walkthrough video right now. Please tap Retry Video.'
                      );
                    }}
                  >
                    {/* @ts-ignore */}
                    <source src={activeWebUrl} type="video/mp4" />
                    {!isExternalWebUrl && GUIDE_VIDEO_CONFIG.captionsUrl ? (
                      // @ts-ignore
                      <track
                        kind="captions"
                        src={GUIDE_VIDEO_CONFIG.captionsUrl}
                        srcLang="en"
                        label="English captions"
                        default
                      />
                    ) : null}
                  </video>
                ) : visible ? (
                  <NativeGuideVideoStage
                    key={`native-${reloadKey}`}
                    source={nativeSource}
                    isMuted={isMuted}
                    hasStarted={hasStarted}
                    onControlsReady={handleNativeControlsReady}
                    onTimeUpdate={handleNativeTimeUpdate}
                    onDurationLoaded={handleNativeDurationLoaded}
                    onPlayingChange={handleNativePlayingChange}
                    onBufferingChange={setIsBuffering}
                    onError={handleNativeError}
                    onFirstFrame={handleNativeFirstFrame}
                  />
                ) : null}

                {/* Centered Teal Play Overlay Button (shown over poster before playback starts) */}
                {!hasStarted && !isPlaying && !videoError && (
                  <TouchableOpacity
                    style={styles.centerPlayOverlay}
                    onPress={handleTogglePlay}
                    activeOpacity={0.88}
                    accessibilityRole="button"
                    accessibilityLabel="Play guide video"
                  >
                    <View style={styles.centerPlayCircle}>
                      <Play size={28} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 3 }} />
                    </View>
                  </TouchableOpacity>
                )}

                {/* Tap-to-pause transparent overlay during native playback */}
                {Platform.OS !== 'web' && hasStarted && !videoError && (
                  <TouchableOpacity
                    style={styles.nativeTapOverlay}
                    activeOpacity={1}
                    onPress={handleTogglePlay}
                    accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
                  />
                )}

                {/* Buffering Indicator */}
                {isBuffering && !videoError && (
                  <View style={styles.bufferingOverlay} pointerEvents="none">
                    <ActivityIndicator size="large" color="#2DD4BF" />
                  </View>
                )}

                {/* Synchronized Captions Pill near bottom of 16:9 viewport (ZERO overlap with docked controls) */}
                {showCaptions && !videoError && (hasStarted || currentTime > 0) && Boolean(activeCaptionText) && (
                  <View style={styles.captionOverlayWrap} pointerEvents="none">
                    <View style={styles.captionPill}>
                      <Text style={styles.captionOverlayText}>{activeCaptionText}</Text>
                    </View>
                  </View>
                )}

                {/* Clear Error State Overlay with Retry Video button */}
                {videoError && (
                  <View style={styles.errorOverlay}>
                    <View style={styles.errorIconCircle}>
                      <AlertTriangle size={22} color="#F87171" />
                    </View>
                    <Text style={styles.errorTitle}>Video Unavailable</Text>
                    <Text style={styles.errorDesc}>{videoError}</Text>
                    <TouchableOpacity
                      style={styles.retryBtn}
                      onPress={handleRetryVideo}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityLabel="Retry Video"
                    >
                      <RotateCcw size={15} color="#FFFFFF" />
                      <Text style={styles.retryBtnText}>Retry Video</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* DOCKED PLAYBACK CONTROL BAR — Cleanly BELOW the 16:9 viewport */}
              <View style={styles.dockedControlBar}>
                {/* Full-Width Seek Slider */}
                <View style={styles.seekSliderRow}>
                  {Platform.OS === 'web' ? (
                    // @ts-ignore
                    <input
                      type="range"
                      aria-label="Seek video timeline"
                      min={0}
                      max={effectiveDuration}
                      step={0.1}
                      value={Math.min(currentTime, effectiveDuration)}
                      onChange={(e: any) => {
                        const val = Number(e?.target?.value ?? 0);
                        seekTo(val);
                      }}
                      style={{
                        width: '100%',
                        accentColor: '#2DD4BF',
                        cursor: 'pointer',
                        height: 6,
                        margin: 0,
                      }}
                    />
                  ) : (
                    <TouchableOpacity
                      style={styles.nativeSeekTrackHitArea}
                      activeOpacity={1}
                      onLayout={handleSeekBarLayout}
                      onPress={handleNativeSeekPress}
                    >
                      <View style={styles.nativeSeekTrackBg}>
                        <View
                          style={[
                            styles.nativeSeekTrackFill,
                            { width: `${progressPercent}%` },
                          ]}
                        />
                        <View
                          style={[
                            styles.nativeSeekThumb,
                            { left: `${progressPercent}%` },
                          ]}
                        />
                      </View>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Controls Row: Play/Pause, Mute, Time on Left; CC & Fullscreen on Right */}
                <View style={styles.controlButtonsRow}>
                  <View style={styles.controlsLeftGroup}>
                    <TouchableOpacity
                      style={styles.controlIconBtn}
                      onPress={handleTogglePlay}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
                    >
                      {isPlaying ? (
                        <Pause size={15} color="#FFFFFF" />
                      ) : (
                        <Play size={15} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 1 }} />
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.controlIconBtn}
                      onPress={handleToggleMute}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={isMuted ? 'Unmute video' : 'Mute video'}
                    >
                      {isMuted ? (
                        <VolumeX size={16} color="#94A3B8" />
                      ) : (
                        <Volume2 size={16} color="#E2E8F0" />
                      )}
                    </TouchableOpacity>

                    <Text style={styles.timeReadout}>
                      {formatVideoTime(currentTime)}{' '}
                      <Text style={styles.timeSeparator}>/</Text>{' '}
                      {formatVideoTime(effectiveDuration)}
                    </Text>
                  </View>

                  <View style={styles.controlsRightGroup}>
                    <TouchableOpacity
                      style={[
                        styles.ccToggleBtn,
                        showCaptions ? styles.ccToggleBtnActive : null,
                      ]}
                      onPress={() => setShowCaptions((prev) => !prev)}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={showCaptions ? 'Disable captions' : 'Enable captions'}
                    >
                      <Subtitles size={14} color={showCaptions ? '#FFFFFF' : '#94A3B8'} />
                      <Text
                        style={[
                          styles.ccToggleText,
                          showCaptions ? styles.ccToggleTextActive : null,
                        ]}
                      >
                        CC
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.controlIconBtn}
                      onPress={handleFullscreen}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
                    >
                      {isFullscreen ? (
                        <Minimize2 size={15} color="#E2E8F0" />
                      ) : (
                        <Maximize2 size={15} color="#E2E8F0" />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>

            {/* Step-by-Step Guide & Text Instructions Section (matches CareBridge web) */}
            <View style={styles.chaptersSection}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionHeadingLeft}>
                  <BookOpen size={17} color="#0D9488" />
                  <Text style={styles.sectionHeading}>Step-by-Step Guide & Text Instructions</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowInstructions((prev) => !prev)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.toggleInstructionsText}>
                    {showInstructions ? 'Hide text instructions' : 'Show text instructions'}
                  </Text>
                </TouchableOpacity>
              </View>

              {showInstructions && (
                <View style={styles.chapterCardsGrid}>
                  {GUIDE_VIDEO_CONFIG.chapters.map((chapter: GuideVideoChapter, idx: number) => {
                    const isActive = idx === activeChapterIndex;
                    const roleStyle = getRoleBadgeStyles(chapter.role);
                    return (
                      <TouchableOpacity
                        key={chapter.id}
                        style={[
                          styles.chapterCard,
                          isWideLayout ? styles.chapterCardTwoCol : styles.chapterCardFull,
                          isActive ? styles.chapterCardActive : null,
                        ]}
                        onPress={() => handleSelectChapter(idx)}
                        activeOpacity={0.82}
                      >
                        <View style={styles.chapterCardTopRow}>
                          <View
                            style={[
                              styles.chapterStepBadge,
                              isActive ? styles.chapterStepBadgeActive : null,
                            ]}
                          >
                            <Text
                              style={[
                                styles.chapterStepBadgeText,
                                isActive ? styles.chapterStepBadgeTextActive : null,
                              ]}
                            >
                              {chapter.id}
                            </Text>
                          </View>

                          <View style={styles.chapterCardBodyCol}>
                            <View style={styles.chapterTitleRoleRow}>
                              <Text style={styles.chapterCardTitle}>{chapter.title}</Text>
                              <View
                                style={[
                                  styles.chapterRolePill,
                                  { backgroundColor: roleStyle.bg },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.chapterRolePillText,
                                    { color: roleStyle.text },
                                  ]}
                                >
                                  {chapter.role}
                                </Text>
                              </View>
                            </View>

                            <Text style={styles.chapterCardSummary}>{chapter.summary}</Text>

                            <View style={styles.jumpToRow}>
                              <Play size={11} color="#0D9488" fill="#0D9488" />
                              <Text style={styles.jumpToText}>Jump to {chapter.timestamp}</Text>
                            </View>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>

          {/* Footer Bar matching CareBridge Web */}
          <View style={styles.modalFooter}>
            <View style={styles.footerLeft}>
              <CheckCircle2 size={15} color="#0D9488" />
              <Text style={styles.footerText} numberOfLines={2}>
                Responsive video & step instructions for desktop and mobile.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeGuideBtn}
              onPress={handleCloseModal}
              activeOpacity={0.85}
            >
              <Text style={styles.closeGuideBtnText}>Close Guide</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Platform.OS === 'web' ? 20 : 10,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 880,
    height: Platform.OS === 'web' ? undefined : '90%',
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    display: 'flex',
    flexDirection: 'column',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    gap: 12,
  },
  headerIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeaderTitleCol: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    flex: 1,
    minHeight: 0,
  },
  modalScrollContent: {
    padding: 16,
    gap: 18,
  },
  playerCard: {
    width: '100%',
    backgroundColor: '#020617',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  videoViewport: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000000',
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  webVideoElement: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
    objectFit: 'contain',
    display: 'block',
    cursor: 'pointer',
  } as any,
  nativeVideoFill: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
  },
  posterImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  centerPlayOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(2, 6, 23, 0.25)',
  },
  centerPlayCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  nativeTapOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  bufferingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 6, 23, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionOverlayWrap: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 8,
    alignItems: 'center',
  },
  captionPill: {
    backgroundColor: 'rgba(0, 0, 0, 0.82)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    maxWidth: '96%',
  },
  captionOverlayText: {
    color: '#FFFFFF',
    fontSize: 12,
    lineHeight: 16.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 6, 23, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  errorIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  errorDesc: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 17,
    maxWidth: 360,
    marginBottom: 4,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#0D9488',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  // DOCKED PLAYBACK CONTROL BAR (strictly below the 16:9 video frame)
  dockedControlBar: {
    backgroundColor: '#020617',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  seekSliderRow: {
    width: '100%',
    justifyContent: 'center',
  },
  nativeSeekTrackHitArea: {
    width: '100%',
    paddingVertical: 8,
    justifyContent: 'center',
  },
  nativeSeekTrackBg: {
    width: '100%',
    height: 4,
    borderRadius: 999,
    backgroundColor: '#334155',
    position: 'relative',
    justifyContent: 'center',
  },
  nativeSeekTrackFill: {
    height: 4,
    borderRadius: 999,
    backgroundColor: '#2DD4BF',
  },
  nativeSeekThumb: {
    position: 'absolute',
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#2DD4BF',
    marginLeft: -6,
    top: -4.5,
  },
  controlButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  controlsLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  controlsRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  controlIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeReadout: {
    fontSize: 12,
    fontWeight: '600',
    color: '#CBD5E1',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontVariant: ['tabular-nums'],
    marginLeft: 2,
  },
  timeSeparator: {
    color: '#64748B',
  },
  ccToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#1E293B',
  },
  ccToggleBtnActive: {
    backgroundColor: '#14B8A6',
  },
  ccToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  ccToggleTextActive: {
    color: '#FFFFFF',
  },
  // STEP-BY-STEP CHAPTER CARDS (clean light CareBridge web styling)
  chaptersSection: {
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionHeadingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionHeading: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  toggleInstructionsText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0D9488',
  },
  chapterCardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chapterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chapterCardFull: {
    width: '100%',
  },
  chapterCardTwoCol: {
    width: '48.8%',
  },
  chapterCardActive: {
    backgroundColor: '#F0FDFA',
    borderColor: '#5EEAD4',
    borderWidth: 1.5,
  },
  chapterCardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  chapterStepBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  chapterStepBadgeActive: {
    backgroundColor: '#0D9488',
  },
  chapterStepBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  chapterStepBadgeTextActive: {
    color: '#FFFFFF',
  },
  chapterCardBodyCol: {
    flex: 1,
    gap: 5,
  },
  chapterTitleRoleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  chapterCardTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    flexShrink: 1,
  },
  chapterRolePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  chapterRolePillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  chapterCardSummary: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  jumpToRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  jumpToText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0D9488',
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 12,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  footerText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
    flex: 1,
  },
  closeGuideBtn: {
    backgroundColor: '#0D9488',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  closeGuideBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
