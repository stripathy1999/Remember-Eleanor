/**
 * Lazy, defensive Firebase init for the Eleanor flow.
 *
 * The audio-manifest values are populated by Member B once the Firebase project
 * exists. Until then `hasFirebaseConfig()` returns false and getDb() resolves
 * to null — components must handle the null case so the demo still runs in a
 * degraded mode (no whispers, no live emotion bridge).
 */

import { initializeApp, type FirebaseApp } from "firebase/app";
import { getDatabase, type Database } from "firebase/database";
import { AUDIO_MANIFEST, hasFirebaseConfig } from "./audioManifest";

let cachedApp: FirebaseApp | null = null;
let cachedDb: Database | null = null;
let warned = false;

export function getFirebaseApp(): FirebaseApp | null {
  if (cachedApp) return cachedApp;
  if (!hasFirebaseConfig()) {
    if (!warned && import.meta.env.DEV) {
      console.warn(
        "[eleanor/firebase] FIREBASE_CONFIG is empty in audioManifest.ts — whispers + live emotion feed disabled."
      );
      warned = true;
    }
    return null;
  }
  cachedApp = initializeApp(AUDIO_MANIFEST.FIREBASE_CONFIG);
  return cachedApp;
}

export function getDb(): Database | null {
  if (cachedDb) return cachedDb;
  const app = getFirebaseApp();
  if (!app) return null;
  cachedDb = getDatabase(app);
  return cachedDb;
}

export function isFirebaseReady(): boolean {
  return hasFirebaseConfig();
}
