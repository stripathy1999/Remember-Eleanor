/**
 * Cloudinary URL-Gen client for the Eleanor flow. Audio uploads land in
 * `rememberEleanor/voices/*` and are stored as Cloudinary "video" resources
 * (Cloudinary uses the video pipeline for all .mp3/.wav/.ogg). The frontend
 * calls cld.video(publicId).toURL() to get the optimised CDN URL and pipes it
 * through a regular `new Audio()` element for cue-precise playback.
 */

import { Cloudinary } from "@cloudinary/url-gen/index";
import { AUDIO_MANIFEST } from "./audioManifest";

const cloudName =
  (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined) ||
  AUDIO_MANIFEST.CLOUDINARY_CLOUD_NAME;

export const eleanorCld = new Cloudinary({
  cloud: { cloudName },
  url: { secure: true },
});

export function audioUrl(publicId: string): string {
  return eleanorCld.video(publicId).toURL();
}
