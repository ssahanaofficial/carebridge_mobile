/**
 * CareBridge Guide Video Configuration
 *
 * Matches the official CareBridge web walkthrough:
 * - Video: `/media/carebridge-how-to-use.mp4` (58s, visual-only with synchronized WebVTT captions)
 * - Poster: `/media/carebridge-how-to-use-poster.png`
 * - Captions: `/media/carebridge-how-to-use.vtt` (9 cues)
 * - 7 chapters synced to 0:05, 0:12, 0:19, 0:26, 0:33, 0:40, 0:47
 */

export type GuideChapterRole =
  | 'Patient / Attendant'
  | 'Healthcare Provider'
  | 'Admin / Coordinator';

export interface GuideVideoChapter {
  id: number;
  title: string;
  role: GuideChapterRole;
  timestamp: string; // e.g. "0:05"
  seconds: number;
  summary: string;
  instructions: string[];
}

export interface GuideCaptionCue {
  startSeconds: number;
  endSeconds: number;
  text: string;
}

export interface GuideVideoConfig {
  videoUrl: string;
  posterUrl: string;
  captionsUrl: string;
  remoteVideoUrl: string;
  remotePosterUrl: string;
  title: string;
  subtitle: string;
  duration: string;
  durationSeconds: number;
  isVisualOnly: boolean;
  chapters: GuideVideoChapter[];
  cues: GuideCaptionCue[];
}

export const GUIDE_VIDEO_CONFIG: GuideVideoConfig = {
  // Local/same-origin MP4 served via RFC 7233 206 byte-range middleware (`/media/*`)
  videoUrl: '/media/carebridge-how-to-use.mp4',
  posterUrl: '/media/carebridge-how-to-use-poster.png',
  captionsUrl: '/media/carebridge-how-to-use.vtt',
  // Official CareBridge CDN stream (HTTP 206 Partial Content) used as fallback on web & streaming on native
  remoteVideoUrl: 'https://carebridge-eight-psi.vercel.app/media/carebridge-how-to-use.mp4',
  remotePosterUrl: 'https://carebridge-eight-psi.vercel.app/media/carebridge-how-to-use-poster.png',

  title: 'How to Use CareBridge — Step-by-Step Guide',
  subtitle:
    'Learn how patients, attendants, healthcare providers, and central coordinators use CareBridge during a medical emergency.',
  duration: '0:57',
  durationSeconds: 57.97,
  isVisualOnly: true,

  // Exact 7 stages synced to carebridge-how-to-use.mp4
  chapters: [
    {
      id: 1,
      title: 'Patient Registration and Login',
      role: 'Patient / Attendant',
      timestamp: '0:05',
      seconds: 5,
      summary:
        'Create a Patient or Patient Attendant account from Sign Up, verify your contact details, and log in to open your personal emergency dashboard.',
      instructions: [
        'Tap Sign Up, select Patient or Patient Attendant, and enter your contact details.',
        'Verify your patient email address to unlock your personal emergency dashboard.',
      ],
    },
    {
      id: 2,
      title: 'Creating an Emergency Case',
      role: 'Patient / Attendant',
      timestamp: '0:12',
      seconds: 12,
      summary:
        'Tap "New Emergency Case", enter patient details, symptoms, urgency level, and incident address to generate a unique Case ID.',
      instructions: [
        'Enter patient details, chief complaint, urgency level, and incident location.',
        'Submit to generate a unique live Case ID immediately.',
      ],
    },
    {
      id: 3,
      title: 'Selecting Required Resources',
      role: 'Patient / Attendant',
      timestamp: '0:19',
      seconds: 19,
      summary:
        'Choose all critical resources needed — hospital beds, ICU facilities, blood units by blood group, medical oxygen, ambulance, or doctor assistance.',
      instructions: [
        'Select general beds, ICU facilities, blood group units, oxygen supply, or ambulance.',
      ],
    },
    {
      id: 4,
      title: 'Selecting an Available Hospital',
      role: 'Patient / Attendant',
      timestamp: '0:26',
      seconds: 26,
      summary:
        'Compare nearby verified hospitals with live bed and ICU availability, check distance and directions, and select the best facility.',
      instructions: [
        'Review live bed/ICU telemetry, proximity, and GPS directions to pick a facility.',
      ],
    },
    {
      id: 5,
      title: 'Tracking Emergency Requests',
      role: 'Patient / Attendant',
      timestamp: '0:33',
      seconds: 33,
      summary:
        'Monitor real-time status updates for every requested resource, follow 7-step ambulance telemetry, and receive instant dashboard notifications.',
      instructions: [
        'Track live status transitions and 7-step ambulance dispatch telemetry in real time.',
      ],
    },
    {
      id: 6,
      title: 'Provider Request Acceptance',
      role: 'Healthcare Provider',
      timestamp: '0:40',
      seconds: 40,
      summary:
        'Verified hospitals, blood banks, oxygen depots, and ambulance fleets review incoming requests and accept to confirm capacity immediately.',
      instructions: [
        'Healthcare providers inspect triage details and accept to reserve beds, blood, oxygen, or ambulance.',
      ],
    },
    {
      id: 7,
      title: 'Admin Coordination and Resource Fulfilment',
      role: 'Admin / Coordinator',
      timestamp: '0:47',
      seconds: 47,
      summary:
        'Central coordinators assign or reassign providers, advance emergency statuses through completion, and review optional patient feedback.',
      instructions: [
        'Central coordinators oversee multi-provider allocation and completion quality.',
      ],
    },
  ],

  // Exact 9 WebVTT cues from public/media/carebridge-how-to-use.vtt
  cues: [
    {
      startSeconds: 0,
      endSeconds: 5,
      text: 'Welcome to CareBridge — connecting emergency patients, hospitals, blood banks, oxygen depots, and ambulances in real time.',
    },
    {
      startSeconds: 5,
      endSeconds: 12,
      text: 'Step 1: Patient registration and login. Click Sign Up, select Patient or Patient Attendant, enter your details, and sign in to open your emergency dashboard.',
    },
    {
      startSeconds: 12,
      endSeconds: 19,
      text: 'Step 2: Creating an emergency case. Click New Emergency Case, enter patient details, symptoms, urgency level, and incident address to generate a unique Case ID.',
    },
    {
      startSeconds: 19,
      endSeconds: 26,
      text: 'Step 3: Selecting required resources. Choose all critical resources needed — hospital beds, ICU facilities, blood units by blood group, medical oxygen, ambulance, or doctor assistance.',
    },
    {
      startSeconds: 26,
      endSeconds: 33,
      text: 'Step 4: Selecting an available hospital. Compare nearby verified hospitals with live bed and ICU availability, check distance and directions, and select the best facility.',
    },
    {
      startSeconds: 33,
      endSeconds: 40,
      text: 'Step 5: Tracking emergency requests. Monitor real-time status updates for every requested resource, follow 7-step ambulance telemetry, and receive instant dashboard notifications.',
    },
    {
      startSeconds: 40,
      endSeconds: 47,
      text: 'Step 6: Provider request acceptance. Verified hospitals, blood banks, oxygen depots, and ambulance fleets review incoming requests and accept to confirm capacity immediately.',
    },
    {
      startSeconds: 47,
      endSeconds: 54,
      text: 'Step 7: Admin coordination and resource fulfilment. Central coordinators assign or reassign providers, advance emergency statuses through completion, and review optional patient feedback.',
    },
    {
      startSeconds: 54,
      endSeconds: 58,
      text: 'CareBridge — coordinate faster when seconds count. For life-threatening emergencies requiring national public dispatch, dial 108 or 112 immediately.',
    },
  ],
};

/**
 * Returns true ONLY for external `http://` or `https://` URLs (so `crossOrigin="anonymous"`
 * is never set on same-origin or local `/media/*` video sources).
 */
export function isExternalMediaUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  return /^https?:\/\//i.test(url.trim());
}

/**
 * Formats seconds as `m:ss` (e.g. `0:57`).
 */
export function formatVideoTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

/**
 * Returns the active chapter index matching a playback timestamp in seconds.
 */
export function getChapterIndexAtTime(
  seconds: number,
  chapters: GuideVideoChapter[] = GUIDE_VIDEO_CONFIG.chapters
): number {
  if (!chapters.length) return 0;
  let matched = 0;
  for (let i = 0; i < chapters.length; i++) {
    if (seconds >= chapters[i].seconds) {
      matched = i;
    } else {
      break;
    }
  }
  return matched;
}

/**
 * Returns the active caption text for the given playback timestamp in seconds.
 */
export function getActiveCaptionAtTime(
  seconds: number,
  cues: GuideCaptionCue[] = GUIDE_VIDEO_CONFIG.cues
): string | null {
  for (const cue of cues) {
    if (seconds >= cue.startSeconds && seconds < cue.endSeconds) {
      return cue.text;
    }
  }
  if (cues.length > 0 && seconds >= cues[cues.length - 1].startSeconds) {
    return cues[cues.length - 1].text;
  }
  return null;
}
