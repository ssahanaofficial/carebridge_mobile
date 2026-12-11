import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Platform,
  Linking,
  ActivityIndicator,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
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
  ExternalLink,
  HelpCircle,
  RotateCcw,
  AlertTriangle,
  Sparkles,
} from 'lucide-react-native';
import {
  GUIDE_VIDEO_CONFIG,
  type GuideVideoChapter,
  isExternalMediaUrl,
  formatVideoTime,
  getChapterIndexAtTime,
  getActiveCaptionAtTime,
} from '../../configuration/guideVideo';

interface GuideVideoModalProps {
  visible: boolean;
  onClose: () => void;
  videoUrl?: string;
}

export function GuideVideoModal({ visible, onClose, videoUrl }: GuideVideoModalProps) {
  const [overrideVideoUrl, setOverrideVideoUrl] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(GUIDE_VIDEO_CONFIG.durationSeconds);
  const [isPlaying, setIsPlaying] = useState(false);
  // Bundled walkthrough video is visual-only (no audio track); keep muted toggle functional
  const [isMuted, setIsMuted] = useState(GUIDE_VIDEO_CONFIG.isVisualOnly);
  // Keep CC enabled by default because carebridge-how-to-use.mp4 is visual-only with WebVTT captions
  const [showCaptions, setShowCaptions] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [trackCueText, setTrackCueText] = useState<string | null>(null);
  const [seekBarWidth, setSeekBarWidth] = useState(0);

  const videoRef = useRef<any>(null);
  const playerShellRef = useRef<any>(null);
  const pendingSeekRef = useRef<number | null>(null);

  const activeVideoUrl = overrideVideoUrl || videoUrl || GUIDE_VIDEO_CONFIG.videoUrl;
  const isExternal = isExternalMediaUrl(activeVideoUrl);
  const effectiveDuration =
    Number.isFinite(duration) && duration > 0 ? duration : GUIDE_VIDEO_CONFIG.durationSeconds;

  const activeChapter: GuideVideoChapter =
    GUIDE_VIDEO_CONFIG.chapters[activeChapterIndex] || GUIDE_VIDEO_CONFIG.chapters[0];

  const activeCaptionText =
    trackCueText || getActiveCaptionAtTime(currentTime, GUIDE_VIDEO_CONFIG.cues);

  const handleCloseModal = useCallback(() => {
    setIsPlaying(false);
    setOverrideVideoUrl(null);
    setVideoError(null);
    setIsBuffering(false);
    if (Platform.OS === 'web' && videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // Ignore pause error on close
      }
    }
    onClose();
  }, [onClose]);

  // Ensure HTML5 video pauses if modal is hidden externally
  useEffect(() => {
    if (!visible && Platform.OS === 'web' && videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // Ignore pause error
      }
    }
  }, [visible]);

  // Listen to browser fullscreen changes on Web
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

  // Native playback simulation timer so iOS/Android Expo Go users can still play, scrub,
  // read synchronized captions, and jump chapters cleanly without native video crashes
  useEffect(() => {
    if (Platform.OS === 'web' || !visible || !isPlaying) return;
    const interval = setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.5;
        if (next >= effectiveDuration) {
          setIsPlaying(false);
          return effectiveDuration;
        }
        const matchedIdx = getChapterIndexAtTime(next);
        setActiveChapterIndex(matchedIdx);
        return next;
      });
    }, 500);
    return () => clearInterval(interval);
  }, [visible, isPlaying, effectiveDuration]);

  // Keep native WebVTT textTracks synced to our styled bottom-of-viewport caption overlay
  // (sets track.mode = 'hidden' so browser default cues don't overlap or double-render)
  const attachWebTextTrackListener = useCallback((videoEl: any) => {
    if (!videoEl || !videoEl.textTracks || videoEl.textTracks.length === 0) return;
    try {
      const track = videoEl.textTracks[0];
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

  const handleTogglePlay = useCallback(() => {
    if (videoError) return;

    if (Platform.OS === 'web' && videoRef.current) {
      const el = videoRef.current;
      if (el.paused || el.ended) {
        if (el.ended) {
          el.currentTime = 0;
          setCurrentTime(0);
        }
        const playPromise = el.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            setIsPlaying(false);
          });
        }
      } else {
        el.pause();
      }
      return;
    }

    setIsPlaying((prev) => {
      if (!prev && currentTime >= effectiveDuration) {
        setCurrentTime(0);
        setActiveChapterIndex(0);
      }
      return !prev;
    });
  }, [videoError, currentTime, effectiveDuration]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (Platform.OS === 'web' && videoRef.current) {
        videoRef.current.muted = next;
      }
      return next;
    });
  }, []);

  const seekTo = useCallback(
    (targetSeconds: number, autoPlay = false) => {
      const clamped = Math.max(0, Math.min(targetSeconds, effectiveDuration));
      setCurrentTime(clamped);
      setActiveChapterIndex(getChapterIndexAtTime(clamped));

      if (Platform.OS === 'web' && videoRef.current) {
        const el = videoRef.current;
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
      } else if (autoPlay) {
        setIsPlaying(true);
      }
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
    setIsBuffering(Platform.OS === 'web');
    setReloadKey((k) => k + 1);

    if (Platform.OS === 'web') {
      // Allow new video element key to mount and reload cleanly
      setTimeout(() => {
        if (videoRef.current) {
          try {
            videoRef.current.load();
            const p = videoRef.current.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {
            // Error handler will surface if load fails again
          }
        }
      }, 60);
    }
  }, []);

  const handleUseBackupStream = useCallback(() => {
    if (!GUIDE_VIDEO_CONFIG.backupVideoUrl) return;
    setVideoError(null);
    setTrackCueText(null);
    setIsBuffering(Platform.OS === 'web');
    setOverrideVideoUrl(GUIDE_VIDEO_CONFIG.backupVideoUrl);
    setReloadKey((k) => k + 1);
  }, []);

  const handleFullscreen = useCallback(() => {
    if (Platform.OS === 'web') {
      const shellEl = playerShellRef.current;
      const videoEl = videoRef.current;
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

    // Native: open external stream if an http(s) URL is configured
    const externalUrl = isExternalMediaUrl(activeVideoUrl)
      ? activeVideoUrl
      : GUIDE_VIDEO_CONFIG.backupVideoUrl;
    if (externalUrl) {
      Linking.openURL(externalUrl).catch(() => {});
    }
  }, [activeVideoUrl]);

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
          {/* Modal Header */}
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderTitleCol}>
              <View style={styles.badgeRow}>
                <View style={styles.videoBadge}>
                  <Play size={11} color="#0D9488" fill="#0D9488" />
                  <Text style={styles.videoBadgeText}>CAREBRIDGE GUIDE</Text>
                </View>
                <Text style={styles.durationText}>{GUIDE_VIDEO_CONFIG.duration}</Text>
                {GUIDE_VIDEO_CONFIG.isVisualOnly && (
                  <View style={styles.visualOnlyPill}>
                    <Text style={styles.visualOnlyText}>Captioned Walkthrough</Text>
                  </View>
                )}
              </View>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {GUIDE_VIDEO_CONFIG.title}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={handleCloseModal}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Close Guide Video"
            >
              <X size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
            {/* Player Shell (16:9 Viewport + Docked Control Bar Below) */}
            <View ref={playerShellRef} style={styles.playerShell}>
              {/* 16:9 VIDEO VIEWPORT — Controls are NEVER overlaid here */}
              <View style={styles.videoViewport}>
                {Platform.OS === 'web' ? (
                  // @ts-ignore - HTML5 <video> element for Expo Web
                  <video
                    ref={videoRef}
                    key={`${activeVideoUrl}-${reloadKey}`}
                    src={activeVideoUrl}
                    preload="auto"
                    playsInline
                    muted={isMuted}
                    crossOrigin={isExternal ? 'anonymous' : undefined}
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
                      setVideoError(null);
                    }}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                    onWaiting={() => setIsBuffering(true)}
                    onCanPlay={() => setIsBuffering(false)}
                    onError={() => {
                      setIsPlaying(false);
                      setIsBuffering(false);
                      setVideoError(
                        'We could not load the walkthrough video right now. Please check your connection or tap Retry Video.'
                      );
                    }}
                  >
                    {!isExternal && GUIDE_VIDEO_CONFIG.captionsUrl ? (
                      // @ts-ignore - HTML5 <track> element for synchronized WebVTT captions
                      <track
                        kind="captions"
                        src={GUIDE_VIDEO_CONFIG.captionsUrl}
                        srcLang="en"
                        label="English"
                        default
                      />
                    ) : null}
                  </video>
                ) : (
                  // Native Mobile 16:9 Interactive Stage Viewport
                  <TouchableOpacity
                    style={styles.nativeViewportCard}
                    activeOpacity={0.92}
                    onPress={handleTogglePlay}
                  >
                    <View style={styles.nativeStagePill}>
                      <Sparkles size={12} color="#2DD4BF" />
                      <Text style={styles.nativeStagePillText}>
                        STAGE {activeChapter.id} OF {GUIDE_VIDEO_CONFIG.chapters.length}
                      </Text>
                    </View>
                    <Text style={styles.nativeStageTitle} numberOfLines={2}>
                      {activeChapter.title}
                    </Text>
                    {!isPlaying && (
                      <View style={styles.playPulseCircle}>
                        <Play size={28} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 3 }} />
                      </View>
                    )}
                    <Text style={styles.nativeStageHint}>
                      {isPlaying ? 'Tap viewport to pause' : 'Tap to play interactive walkthrough'}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Buffering Spinner (non-error) */}
                {isBuffering && !videoError && (
                  <View style={styles.bufferingOverlay} pointerEvents="none">
                    <ActivityIndicator size="large" color="#2DD4BF" />
                  </View>
                )}

                {/* Synchronized Captions Overlay at bottom of 16:9 frame — ZERO overlap with docked controls */}
                {showCaptions && !videoError && Boolean(activeCaptionText) && (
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
                      <AlertTriangle size={24} color="#F87171" />
                    </View>
                    <Text style={styles.errorTitle}>Video Unavailable</Text>
                    <Text style={styles.errorDesc}>{videoError}</Text>
                    <View style={styles.errorActionsRow}>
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

                      {GUIDE_VIDEO_CONFIG.backupVideoUrl &&
                        activeVideoUrl !== GUIDE_VIDEO_CONFIG.backupVideoUrl && (
                          <TouchableOpacity
                            style={styles.backupBtn}
                            onPress={handleUseBackupStream}
                            activeOpacity={0.85}
                          >
                            <ExternalLink size={14} color="#2DD4BF" />
                            <Text style={styles.backupBtnText}>Try Backup Stream</Text>
                          </TouchableOpacity>
                        )}
                    </View>
                  </View>
                )}
              </View>

              {/* DOCKED PLAYBACK CONTROL BAR — Cleanly BELOW the 16:9 viewport */}
              <View style={styles.dockedControlBar}>
                {/* Seek Slider Row */}
                <View style={styles.seekSliderRow}>
                  {Platform.OS === 'web' ? (
                    // @ts-ignore - HTML5 range scrubber for smooth desktop/mobile-web seeking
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
                        accentColor: '#14B8A6',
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

                {/* Controls Buttons Row */}
                <View style={styles.controlButtonsRow}>
                  {/* Left: Play/Pause, Mute/Unmute, Elapsed / Total Time */}
                  <View style={styles.controlsLeftGroup}>
                    <TouchableOpacity
                      style={styles.controlIconBtn}
                      onPress={handleTogglePlay}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
                    >
                      {isPlaying ? (
                        <Pause size={16} color="#FFFFFF" fill="#FFFFFF" />
                      ) : (
                        <Play size={16} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 1 }} />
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

                  {/* Right: CC Toggle, Fullscreen */}
                  <View style={styles.controlsRightGroup}>
                    <TouchableOpacity
                      style={[
                        styles.ccToggleBtn,
                        showCaptions ? styles.ccToggleBtnActive : null,
                      ]}
                      onPress={() => setShowCaptions((prev) => !prev)}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={showCaptions ? 'Turn captions off' : 'Turn captions on'}
                    >
                      <Subtitles size={14} color={showCaptions ? '#2DD4BF' : '#94A3B8'} />
                      <Text
                        style={[
                          styles.ccToggleText,
                          showCaptions ? styles.ccToggleTextActive : null,
                        ]}
                      >
                        CC {showCaptions ? 'On' : 'Off'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.controlIconBtn}
                      onPress={handleFullscreen}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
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

            {/* Step-by-Step Chapters & Text Instructions (Synced with Video Timestamp) */}
            <View style={styles.chaptersSection}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <BookOpen size={18} color="#0D9488" />
                  <Text style={styles.sectionHeading}>Step-by-Step Guide Chapters</Text>
                </View>
                <Text style={styles.stepCounterText}>
                  Step {activeChapterIndex + 1} of {GUIDE_VIDEO_CONFIG.chapters.length}
                </Text>
              </View>

              <Text style={styles.chaptersIntro}>
                Tap any step below to jump directly to that timestamp in the walkthrough:
              </Text>

              {/* Horizontal Chapter Jump Chips */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chapterChipsScroll}
              >
                {GUIDE_VIDEO_CONFIG.chapters.map((ch, idx) => {
                  const isActive = idx === activeChapterIndex;
                  return (
                    <TouchableOpacity
                      key={ch.id}
                      style={[styles.chapterChip, isActive ? styles.chapterChipActive : null]}
                      onPress={() => handleSelectChapter(idx)}
                      activeOpacity={0.75}
                    >
                      <View
                        style={[
                          styles.chapterNumberCircle,
                          isActive ? styles.chapterNumberCircleActive : null,
                        ]}
                      >
                        <Text
                          style={[
                            styles.chapterNumberText,
                            isActive ? styles.chapterNumberTextActive : null,
                          ]}
                        >
                          {ch.id}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.chapterChipText,
                          isActive ? styles.chapterChipTextActive : null,
                        ]}
                      >
                        {ch.title}
                      </Text>
                      <Text style={[styles.chipTime, isActive ? styles.chipTimeActive : null]}>
                        {ch.timestamp}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Active Chapter Details Card */}
              <View style={styles.activeChapterCard}>
                <View style={styles.activeChapterHeader}>
                  <View style={styles.stepIndicatorBadge}>
                    <Text style={styles.stepIndicatorText}>STEP {activeChapter.id}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.jumpTimestampPill}
                    onPress={() => seekTo(activeChapter.seconds, true)}
                    activeOpacity={0.75}
                  >
                    <Play size={10} color="#2DD4BF" fill="#2DD4BF" />
                    <Text style={styles.activeChapterTime}>Starts at {activeChapter.timestamp}</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.activeChapterTitle}>{activeChapter.title}</Text>
                <Text style={styles.activeChapterSummary}>{activeChapter.summary}</Text>

                <View style={styles.instructionsList}>
                  {activeChapter.instructions.map((inst, i) => (
                    <View key={i} style={styles.instructionItem}>
                      <CheckCircle2 size={16} color="#0D9488" style={{ marginTop: 2 }} />
                      <Text style={styles.instructionText}>{inst}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>

            {/* Need More Assistance Banner */}
            <View style={styles.helpBanner}>
              <View style={styles.helpBannerIconCircle}>
                <HelpCircle size={20} color="#0D9488" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.helpBannerTitle}>24/7 Central Dispatch Assistance</Text>
                <Text style={styles.helpBannerDesc}>
                  Need immediate help creating an emergency case? Dial 108 or contact central coordination.
                </Text>
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Platform.OS === 'web' ? 20 : 10,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 780,
    maxHeight: '94%',
    backgroundColor: '#0F172A',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#334155',
    display: 'flex',
    flexDirection: 'column',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    backgroundColor: '#0F172A',
  },
  modalHeaderTitleCol: {
    flex: 1,
    marginRight: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  videoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(13, 148, 136, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.3)',
  },
  videoBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#2DD4BF',
    letterSpacing: 0.6,
  },
  durationText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  visualOnlyPill: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#334155',
  },
  visualOnlyText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#CBD5E1',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    flex: 1,
  },
  playerShell: {
    width: '100%',
    backgroundColor: '#020617',
  },
  videoViewport: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#020617',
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
  } as any,
  nativeViewportCard: {
    width: '100%',
    height: '100%',
    backgroundColor: '#020617',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingBottom: 46,
    gap: 8,
  },
  nativeStagePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  nativeStagePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#2DD4BF',
    letterSpacing: 0.6,
  },
  nativeStageTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#F8FAFC',
    textAlign: 'center',
  },
  playPulseCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
    shadowColor: '#0D9488',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 6,
  },
  nativeStageHint: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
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
    left: 12,
    right: 12,
    bottom: 10,
    alignItems: 'center',
  },
  captionPill: {
    backgroundColor: 'rgba(2, 6, 23, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.28)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    maxWidth: '94%',
  },
  captionOverlayText: {
    color: '#F8FAFC',
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 6, 23, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  errorIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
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
    maxWidth: 380,
    marginBottom: 4,
  },
  errorActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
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
  backupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },
  backupBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2DD4BF',
  },
  // DOCKED CONTROL BAR (strictly below the 16:9 viewport)
  dockedControlBar: {
    backgroundColor: '#1E293B',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    paddingHorizontal: 14,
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
    height: 5,
    borderRadius: 999,
    backgroundColor: '#334155',
    position: 'relative',
    justifyContent: 'center',
  },
  nativeSeekTrackFill: {
    height: 5,
    borderRadius: 999,
    backgroundColor: '#14B8A6',
  },
  nativeSeekThumb: {
    position: 'absolute',
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#2DD4BF',
    marginLeft: -6,
    top: -4,
    borderWidth: 2,
    borderColor: '#0F172A',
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
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeReadout: {
    fontSize: 12,
    fontWeight: '700',
    color: '#E2E8F0',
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
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
  },
  ccToggleBtnActive: {
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
    borderColor: '#0D9488',
  },
  ccToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  ccToggleTextActive: {
    color: '#2DD4BF',
  },
  chaptersSection: {
    padding: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  stepCounterText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },
  chaptersIntro: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 12,
    lineHeight: 17,
  },
  chapterChipsScroll: {
    gap: 8,
    paddingBottom: 12,
  },
  chapterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  chapterChipActive: {
    backgroundColor: '#0D9488',
    borderColor: '#14B8A6',
  },
  chapterNumberCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chapterNumberCircleActive: {
    backgroundColor: '#FFFFFF',
  },
  chapterNumberText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
  },
  chapterNumberTextActive: {
    color: '#0D9488',
  },
  chapterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  chapterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  chipTime: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  chipTimeActive: {
    color: '#CCFBF1',
  },
  activeChapterCard: {
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
    marginTop: 4,
  },
  activeChapterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  stepIndicatorBadge: {
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stepIndicatorText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2DD4BF',
    letterSpacing: 0.6,
  },
  jumpTimestampPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0F172A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  activeChapterTime: {
    fontSize: 11,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  activeChapterTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  activeChapterSummary: {
    fontSize: 13,
    color: '#94A3B8',
    lineHeight: 18,
    marginBottom: 12,
  },
  instructionsList: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingTop: 12,
  },
  instructionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  instructionText: {
    flex: 1,
    fontSize: 13,
    color: '#E2E8F0',
    lineHeight: 19,
  },
  helpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    margin: 16,
    marginTop: 4,
    padding: 14,
    backgroundColor: 'rgba(13, 148, 136, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.25)',
  },
  helpBannerIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2DD4BF',
  },
  helpBannerDesc: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    lineHeight: 16,
  },
});
