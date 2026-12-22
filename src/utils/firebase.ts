import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import AppError from './AppError.js';

// Verifying a Firebase ID token only needs the project id: firebase-admin
// checks the token's signature against Google's public keys. No service
// account file is needed for this.
function auth() {
  if (!getApps().length) initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
  return getAuth();
}

export async function verifyGoogleIdToken(idToken: string) {
  try {
    return await auth().verifyIdToken(idToken);
  } catch {
    throw new AppError(401, 'Google sign-in could not be verified');
  }
}
