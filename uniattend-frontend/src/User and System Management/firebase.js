import { initializeApp } from "firebase/app";
import {
  getAuth,
  browserSessionPersistence,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  verifyBeforeUpdateEmail,
} from "firebase/auth";
// Firebase web configuration is public app metadata, not an administrator credential.
export const firebaseConfig = {
  apiKey: "AIzaSyA1ci6ofSgUJyjQCplRVltfTHA9xPpiMC4",
  authDomain: "cat304-project-9a232.firebaseapp.com",
  projectId: "cat304-project-9a232",
  storageBucket: "cat304-project-9a232.firebasestorage.app",
  messagingSenderId: "744850349499",
  appId: "1:744850349499:web:bb83ef7a6bfd845b14389e",
  measurementId: "G-RFHZHH5MM9",
};
export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
const persistenceReady = setPersistence(auth, browserSessionPersistence);
export const authReady = Promise.all([auth.authStateReady(), persistenceReady]);
export async function loginFirebase({ email, password }) {
  await authReady;
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  } catch (e) {
    throw new Error(authMessage(e));
  }
}
export async function logoutFirebase() {
  await signOut(auth);
}
export async function changeFirebasePassword({ current, password }) {
  const u = auth.currentUser;
  if (!u) throw new Error("Please sign in again.");
  if (password.length < 10 || password.length > 128)
    throw new Error("Use 10–128 characters.");
  try {
    await reauthenticateWithCredential(
      u,
      EmailAuthProvider.credential(u.email, current),
    );
    await updatePassword(u, password);
    await u.getIdToken(true);
  } catch (e) {
    throw new Error(authMessage(e));
  }
}
export function authMessage(e) {
  return (
    {
      "auth/invalid-credential": "Incorrect email or password.",
      "auth/wrong-password": "Incorrect password.",
      "auth/user-not-found": "Incorrect email or password.",
      "auth/operation-not-allowed":
        "Enable Email/Password sign-in in your Firebase console first.",
      "auth/invalid-api-key":
        "Firebase API key was rejected. Check your project configuration.",
      "auth/network-request-failed":
        "Cannot reach Firebase. Check your internet connection.",
      "auth/too-many-requests": "Too many attempts. Please try again later.",
      "auth/user-disabled": "This account is disabled.",
      "auth/invalid-email": "Enter a valid email address.",
      "auth/requires-recent-login":
        "Please sign out and sign in again before changing your password.",
    }[e.code] ||
    e.message ||
    "Firebase sign-in failed."
  );
}
// Analytics is intentionally not initialized: attendance does not require tracking.

export async function registerFirebase(email, password) {
  await authReady;
  try {
    await createUserWithEmailAndPassword(auth, email, password);
  } catch (error) {
    if (error.code !== "auth/email-already-in-use") throw error;
    // Finish registration if Firebase sign-up succeeded on an earlier attempt.
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      throw error;
    }
  }
}

export const requestPasswordReset = (email) => sendPasswordResetEmail(auth, email);
export const verifyResetCode = (code) => verifyPasswordResetCode(auth, code);
export const resetPassword = (code, password) => confirmPasswordReset(auth, code, password);

export async function requestEmailChange(email, password) {
  const user = auth.currentUser;
  if (!user?.email) throw new Error("Please sign in again.");
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  await verifyBeforeUpdateEmail(user, email);
}
