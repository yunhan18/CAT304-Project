import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "AIzaSyA1ci6ofSgUJyjQCplRVltfTHA9xPpiMC4",
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "cat304-project-9a232.firebaseapp.com",
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "cat304-project-9a232",
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? "cat304-project-9a232.firebasestorage.app",
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "744850349499",
    appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "1:744850349499:web:bb83ef7a6bfd845b14389e",
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? "G-RFHZHH5MM9"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
