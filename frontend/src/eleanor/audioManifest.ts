/**
 * Remember Eleanor — frontend mirror of ai-prompts/audio-manifest.js.
 *
 * Kept in sync by tools/build-eleanor-audio.js (which patches AUDIO_URLS,
 * VOICE_IDS, and FIREBASE_CONFIG in this file in lockstep with the Node-side
 * manifest). Don't edit the values by hand — let the build script do it.
 */

export type AudioClipKey =
  | "ELEANOR_OPENING"
  | "ELEANOR_PUZZLE_HINT"
  | "ELEANOR_LESSON_SPEECH"
  | "NARRATOR_INTRO";

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

export interface AudioManifest {
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_UPLOAD_PRESET: string;
  AUDIO_PUBLIC_IDS: Record<AudioClipKey, string>;
  AUDIO_URLS: Record<AudioClipKey, string>;
  AUDIO_SCRIPTS: Record<AudioClipKey, string>;
  AUDIO_VOICE_MAP: Record<AudioClipKey, "ELEANOR_78" | "YOUNG_ELEANOR_35" | "NARRATOR">;
  VOICE_IDS: { ELEANOR_78: string; YOUNG_ELEANOR_35: string; NARRATOR: string };
  FIREBASE_CONFIG: FirebaseConfig;
}

export const AUDIO_MANIFEST: AudioManifest = {
  CLOUDINARY_CLOUD_NAME: "dk3nd5h3v",
  CLOUDINARY_UPLOAD_PRESET: "remember_eleanor_unsigned",

  AUDIO_PUBLIC_IDS: {
    ELEANOR_OPENING: "rememberEleanor/voices/eleanor_opening",
    ELEANOR_PUZZLE_HINT: "rememberEleanor/voices/eleanor_puzzle_hint",
    ELEANOR_LESSON_SPEECH: "rememberEleanor/voices/eleanor_lesson_speech",
    NARRATOR_INTRO: "rememberEleanor/voices/narrator_intro",
  },

  AUDIO_URLS: {
    ELEANOR_OPENING: "https://res.cloudinary.com/dk3nd5h3v/video/upload/v1777208649/rememberEleanor/voices/eleanor_opening.mp3",
    ELEANOR_PUZZLE_HINT: "https://res.cloudinary.com/dk3nd5h3v/video/upload/v1777208422/rememberEleanor/voices/eleanor_puzzle_hint.mp3",
    ELEANOR_LESSON_SPEECH: "https://res.cloudinary.com/dk3nd5h3v/video/upload/v1777208424/rememberEleanor/voices/eleanor_lesson_speech.mp3",
    NARRATOR_INTRO: "https://res.cloudinary.com/dk3nd5h3v/video/upload/v1777208427/rememberEleanor/voices/narrator_intro.mp3",
  },

  AUDIO_SCRIPTS: {
    ELEANOR_OPENING:
      "Oh — I remember this day. Saturday afternoons here were the quiet ones. Come, let me show you something.",
    ELEANOR_PUZZLE_HINT:
      "Look carefully at the dates, dear. Something here doesn't add up.",
    ELEANOR_LESSON_SPEECH:
      "I was right that day. I have always trusted my instincts. I still do.",
    NARRATOR_INTRO: "Memory: Oakland Public Library. October 1985.",
  },

  AUDIO_VOICE_MAP: {
    ELEANOR_OPENING: "YOUNG_ELEANOR_35",
    ELEANOR_PUZZLE_HINT: "YOUNG_ELEANOR_35",
    ELEANOR_LESSON_SPEECH: "YOUNG_ELEANOR_35",
    NARRATOR_INTRO: "NARRATOR",
  },

  VOICE_IDS: {
    ELEANOR_78: "0rEo3eAjssGDUCXHYENf",
    YOUNG_ELEANOR_35: "0TfZ4rvne3QI7UjDxVkM",
    NARRATOR: "EK4IAYGwCrQUchP03Yjp",
  },

  // Firebase web-app config — public by design (see Firebase docs on API keys).
  // The actual security boundary is the Realtime Database rules + server-side
  // service-account JSON, not this object.
  FIREBASE_CONFIG: {
    apiKey: "AIzaSyCBgVdV1uwmfMNVWrAoM5XIneA2Wr74pt0",
    authDomain: "remember-eleanor.firebaseapp.com",
    databaseURL: "https://remember-eleanor-default-rtdb.firebaseio.com",
    projectId: "remember-eleanor",
    storageBucket: "remember-eleanor.firebasestorage.app",
    messagingSenderId: "1028900151527",
    appId: "1:1028900151527:web:8050fb73cc040123064242",
    measurementId: "G-N6YP8L9ET2",
  },
};

export function audioPublicId(clip: AudioClipKey): string {
  return AUDIO_MANIFEST.AUDIO_PUBLIC_IDS[clip];
}

export function audioScript(clip: AudioClipKey): string {
  return AUDIO_MANIFEST.AUDIO_SCRIPTS[clip];
}

export function hasFirebaseConfig(): boolean {
  const c = AUDIO_MANIFEST.FIREBASE_CONFIG;
  return Boolean(c.apiKey && c.databaseURL && c.projectId);
}
