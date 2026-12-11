/**
 * CareBridge Guide Video Configuration
 *
 * Edit this configuration to update the video URL, captions URL, title, chapters,
 * or synchronized caption cues without modifying the modal component.
 *
 * Note: The bundled walkthrough video (`carebridge-how-to-use.mp4`) is visual-only
 * with synchronized WebVTT captions (no audio track), so captions default to ON.
 */

export interface GuideVideoChapter {
  id: number;
  title: string;
  timestamp: string; // e.g. "0:42"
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
  captionsUrl: string;
  backupVideoUrl?: string;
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
  captionsUrl: '/media/carebridge-how-to-use.vtt',
  // External HTTP 206-capable fallback stream for environments without the local MP4 bundled
  backupVideoUrl:
    'https://upload.wikimedia.org/wikipedia/commons/b/b5/Nueva_Central_de_la_Asistencia_P%C3%BAblica.webm',

  title: 'CareBridge Emergency Coordination Walkthrough',
  subtitle:
    'Learn how patients, hospital attendants, providers, and coordinators manage life-critical healthcare cases in real time.',
  duration: '4:15',
  durationSeconds: 255,
  isVisualOnly: true,

  // 7 Core Content Stages matching CareBridge emergency workflow
  chapters: [
    {
      id: 1,
      title: 'Patient Registration & Login',
      timestamp: '0:00',
      seconds: 0,
      summary:
        'Registering patients and attendants, email verification, role-based authentication, and profile verification.',
      instructions: [
        'Patients and attendants register directly with their email, phone number, and city.',
        'Verify your patient email link to unlock the Patient Dashboard securely.',
        'Linked attendants can manage emergency profiles for family members with proxy consent.',
      ],
    },
    {
      id: 2,
      title: 'Creating an Emergency Case',
      timestamp: '0:42',
      seconds: 42,
      summary:
        'Triggering rapid triage intake: patient vitals, chief complaint, triage priority level, and incident location.',
      instructions: [
        'Tap "Start Standard Emergency Intake" or "Create Case" from the Patient Dashboard.',
        'Select the emergency category (Cardiac, Trauma, Respiratory, Stroke, etc.).',
        'Choose triage priority (Level 1 Immediate, Level 2 Emergency, Level 3 Urgent).',
        'Provide incident address or live GPS location and attendant consent confirmation.',
      ],
    },
    {
      id: 3,
      title: 'Selecting Required Resources',
      timestamp: '1:18',
      seconds: 78,
      summary:
        'Customizing multi-resource requisitions: General Beds, ICU, Blood Units, Oxygen, and Ambulance.',
      instructions: [
        'Toggle Hospital Bed and ICU facility requirements based on patient criticality.',
        'Specify required Blood Group (e.g. O+, A+, B-) and unit count.',
        'Request medical oxygen cylinders (D-Type) or concentrators for respiratory stabilization.',
        'Request Basic Life Support (BLS) or Advanced Life Support (ALS) Ambulance fleet.',
      ],
    },
    {
      id: 4,
      title: 'Selecting an Available Hospital',
      timestamp: '1:55',
      seconds: 115,
      summary:
        'Using real-time telemetry to locate nearby receiving hospitals with verified vacant beds and ICU.',
      instructions: [
        'Explore nearby hospitals sorted by proximity and verified available bed/ICU capacity.',
        'Preview Google Maps directions and estimated transit time (ETA).',
        'The coordinator matches the receiving facility with the appropriate emergency department.',
      ],
    },
    {
      id: 5,
      title: 'Tracking Emergency Requests',
      timestamp: '2:32',
      seconds: 152,
      summary:
        'Live telemetry tracking across all 8 lifecycle statuses from dispatch to admission.',
      instructions: [
        'Track case transitions: REQUESTED → UNDER_REVIEW → ASSIGNED → ACCEPTED → IN_PROGRESS → COMPLETED.',
        'Follow ambulance transit with 7 discrete milestones (Dispatched, En Route, Arrived, Picked Up, In Transit, Delivered, Completed).',
        'Receive instant in-app alerts and notifications as providers respond.',
      ],
    },
    {
      id: 6,
      title: 'Provider Request Acceptance',
      timestamp: '3:08',
      seconds: 188,
      summary:
        'How hospitals, blood banks, oxygen depots, and ambulance drivers review and accept requisitions.',
      instructions: [
        'Healthcare providers receive inbound push requisitions with patient triage data.',
        'Hospitals confirm bed/ICU reservations and prepare emergency intake teams.',
        'Blood banks reserve matching units; ambulance drivers update trip telemetry in real time.',
      ],
    },
    {
      id: 7,
      title: 'Admin Coordination & Resource Fulfilment',
      timestamp: '3:45',
      seconds: 225,
      summary:
        'Central command dispatch: multi-provider allocation, stock verification, and post-case patient feedback.',
      instructions: [
        'Central coordinators review incoming cases on the live command dashboard.',
        'Allocate hospitals, ambulances, blood banks, and oxygen suppliers in a single transaction.',
        'Mark cases completed and monitor patient feedback ratings (1–5 stars) to ensure quality care.',
      ],
    },
  ],

  // Synchronized captions matching `public/media/carebridge-how-to-use.vtt`
  cues: [
    {
      startSeconds: 0,
      endSeconds: 18,
      text: 'Welcome to CareBridge — the unified emergency healthcare resource coordination platform.',
    },
    {
      startSeconds: 18,
      endSeconds: 42,
      text: 'Stage 1: Register as a Patient or Attendant, verify your email address, and sign in securely to access your dashboard.',
    },
    {
      startSeconds: 42,
      endSeconds: 60,
      text: 'Stage 2: Tap Create Case to start rapid emergency intake with patient details, symptoms, and triage priority.',
    },
    {
      startSeconds: 60,
      endSeconds: 78,
      text: 'Provide the exact incident address or capture live GPS coordinates so responders locate the patient immediately.',
    },
    {
      startSeconds: 78,
      endSeconds: 96,
      text: 'Stage 3: Select required medical resources — General Hospital Beds, ICU facilities, Blood Units, Oxygen, and Ambulance.',
    },
    {
      startSeconds: 96,
      endSeconds: 115,
      text: 'Specify exact blood group, unit count, oxygen cylinder or concentrator type, and ALS or BLS ambulance level.',
    },
    {
      startSeconds: 115,
      endSeconds: 134,
      text: 'Stage 4: Browse nearby verified hospitals sorted by proximity, live vacant bed capacity, and estimated arrival time.',
    },
    {
      startSeconds: 134,
      endSeconds: 152,
      text: 'Preview directions and confirm the receiving hospital facility directly from the live telemetry directory.',
    },
    {
      startSeconds: 152,
      endSeconds: 170,
      text: 'Stage 5: Track your emergency request in real time across every lifecycle stage from submission to completion.',
    },
    {
      startSeconds: 170,
      endSeconds: 188,
      text: 'Follow live ambulance dispatch milestones — Dispatched, En Route, Arrived, Picked Up, In Transit, and Delivered.',
    },
    {
      startSeconds: 188,
      endSeconds: 206,
      text: 'Stage 6: Hospitals, blood banks, oxygen depots, and ambulance fleets review incoming triage details and accept requests.',
    },
    {
      startSeconds: 206,
      endSeconds: 225,
      text: 'Providers reserve beds, cross-match blood units, and confirm dispatch readiness with instant patient notifications.',
    },
    {
      startSeconds: 225,
      endSeconds: 242,
      text: 'Stage 7: Central Emergency Coordinators oversee multi-provider allocation and ensure zero delays in critical care.',
    },
    {
      startSeconds: 242,
      endSeconds: 255,
      text: 'Once the emergency case is completed, submit your care rating and feedback to help improve response quality.',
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
 * Formats seconds as `m:ss` (e.g. `1:05`).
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
