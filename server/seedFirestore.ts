import 'dotenv/config';
import {
  getAdminFirestore,
  isFirebaseAdminConfigured,
  provisionFirebaseAuthUser,
} from './firebaseAdmin.js';
import { FirestoreRepository } from './firestoreRepository.js';
import { buildSeedState } from './storage.js';

/**
 * Explicit idempotent CLI script to seed Cloud Firestore & Firebase Auth accounts.
 * Usage: npx tsx server/seedFirestore.ts
 */
async function main() {
  if (!isFirebaseAdminConfigured()) {
    console.error(
      '❌ Firebase Admin credentials are not configured. Populate FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_JSON) in .env first.'
    );
    process.exit(1);
  }

  const firestore = getAdminFirestore();
  if (!firestore) {
    console.error('❌ Could not initialize Admin Firestore client.');
    process.exit(1);
  }

  const repo = new FirestoreRepository(firestore);
  const seed = buildSeedState(true);
  const created = await repo.ensureSeeded(() => seed);
  console.log(
    created
      ? `✅ Seeded EcoLoop Firestore collections (${seed.residents.length} residents, ${seed.recyclingBags.length} bags, ${seed.kiosks.length} kiosks).`
      : 'ℹ️ Firestore config/system_meta already exists — skipped overwriting database records.'
  );

  // Provision corresponding Firebase Authentication accounts with role claims
  for (const user of seed.users) {
    const email = user.email || `${user.username}@ecoloop.local`;
    const uid = await provisionFirebaseAuthUser({
      uid: user.id,
      email,
      password: 'password',
      displayName: user.name,
      role: user.role,
      ecoUserId: user.id,
    });
    console.log(
      uid
        ? `🔐 Provisioned Firebase Auth user: ${email} (role=${user.role}, uid=${uid})`
        : `⚠️ Skipped Auth user provisioning for ${email}`
    );
  }
}

main().catch((err) => {
  console.error('❌ Firestore seed script failed:', err);
  process.exit(1);
});
