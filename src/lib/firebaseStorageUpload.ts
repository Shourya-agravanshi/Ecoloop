import { getDownloadURL, ref, uploadBytes, uploadString } from 'firebase/storage';
import {
  getFirebaseClientAuth,
  getFirebaseClientStorage,
} from './firebaseClient';

export type EcoLoopStorageFolder = 'bags' | 'complaints' | 'proofs';

/**
 * Uploads a waste bag inspection image, complaint attachment, or verification proof
 * to Firebase Storage when Firebase Client Storage + Auth are active.
 * Gracefully returns fallback dataUrl in local SQLite / unconfigured mode.
 */
export async function uploadEcoLoopImage(params: {
  file?: File;
  dataUrl: string;
  folder: EcoLoopStorageFolder;
  ownerId: string;
  fileName?: string;
}): Promise<string> {
  const storage = getFirebaseClientStorage();
  const auth = getFirebaseClientAuth();

  if (!storage || !auth?.currentUser) {
    return params.dataUrl;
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
    console.warn('[EcoLoop Firebase Storage] Falling back to inline preview:', err);
    return params.dataUrl;
  }
}
