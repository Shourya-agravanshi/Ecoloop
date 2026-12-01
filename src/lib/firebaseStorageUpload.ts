import { getDownloadURL, ref, uploadBytes, uploadString } from 'firebase/storage';
import {
  getFirebaseClientAuth,
  getFirebaseClientStorage,
} from './firebaseClient';

export type EcoLoopStorageFolder = 'bags' | 'complaints' | 'proofs';

/**
 * Compresses large data-URL photos cleanly in the browser so image previews
 * stay small (~40-150 KB) and persist in Cloud Firestore on Firebase's free Spark plan
 * without requiring a paid Blaze Storage bucket.
 */
async function compressImageDataUrl(dataUrl: string, maxDim = 800, quality = 0.72): Promise<string> {
  if (typeof document === 'undefined' || !dataUrl.startsWith('data:image/') || dataUrl.length <= 180_000) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Persists waste bag inspection photos, complaint attachments, and verification proofs.
 * On the free Firebase Spark plan (VITE_FIREBASE_STORAGE_ENABLED !== 'true'), photos are
 * compressed client-side and stored directly in Firestore documents at $0 cost.
 * When Blaze Storage is explicitly enabled (VITE_FIREBASE_STORAGE_ENABLED === 'true'),
 * uploads directly to Firebase Storage and returns the download URL.
 */
export async function uploadEcoLoopImage(params: {
  file?: File;
  dataUrl: string;
  folder: EcoLoopStorageFolder;
  ownerId: string;
  fileName?: string;
}): Promise<string> {
  const storageEnabled = import.meta.env.VITE_FIREBASE_STORAGE_ENABLED === 'true';
  const storage = storageEnabled ? getFirebaseClientStorage() : null;
  const auth = getFirebaseClientAuth();

  if (!storage || !auth?.currentUser) {
    return compressImageDataUrl(params.dataUrl);
  }

  try {
    const rawName = (params.file?.name || params.fileName || 'photo.jpg').replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    const objectPath = `${params.folder}/${params.ownerId}/${Date.now()}_${rawName}`;
    const storageRef = ref(storage, objectPath);

    if (params.file) {
      await uploadBytes(storageRef, params.file, {
        contentType: params.file.type || 'image/jpeg',
      });
    } else if (params.dataUrl.startsWith('data:')) {
      await uploadString(storageRef, params.dataUrl, 'data_url');
    } else {
      return params.dataUrl;
    }

    return await getDownloadURL(storageRef);
  } catch (err) {
    console.warn('[EcoLoop Firebase Storage] Falling back to compressed Firestore preview:', err);
    return compressImageDataUrl(params.dataUrl);
  }
}
