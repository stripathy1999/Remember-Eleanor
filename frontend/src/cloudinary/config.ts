import { Cloudinary } from '@cloudinary/url-gen/index';

// Get environment variables - Vite requires VITE_ prefix
const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;

// Do not throw at import time: RecordPage pulls this module via UploadWidget, and a missing
// .env would blank the entire app. Pages can still show copy / fallbacks when unset.
export const cld: Cloudinary | null = cloudName
  ? new Cloudinary({
      cloud: {
        cloudName,
      },
    })
  : null;

if (!cloudName && import.meta.env.DEV) {
  console.warn(
    'VITE_CLOUDINARY_CLOUD_NAME is not set. Add it to frontend/.env (see .env.example) for uploads and journal images.'
  );
}

// Export upload preset for convenience
export const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '';
