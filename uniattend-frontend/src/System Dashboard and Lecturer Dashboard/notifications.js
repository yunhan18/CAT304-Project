import { firebaseApp } from "../User and System Management/firebase";
import { api } from "../User and System Management/api";

const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
export const notificationsAvailable = Boolean(
  vapidKey && import.meta.env.VITE_USE_FIREBASE_EMULATORS !== "true" && "Notification" in window,
);

export async function enableNotifications() {
  if (await Notification.requestPermission() !== "granted")
    throw new Error("Allow browser notifications to receive class updates.");
  const { getMessaging, getToken, isSupported } = await import("firebase/messaging");
  if (!(await isSupported())) throw new Error("This browser does not support push notifications.");
  const token = await getToken(getMessaging(firebaseApp), { vapidKey });
  if (!token) throw new Error("The browser could not register for class notifications.");
  await api("notification-device", { token });
}

export async function listenForNotifications(refresh) {
  const { getMessaging, isSupported, onMessage } = await import("firebase/messaging");
  if (!(await isSupported())) return undefined;
  return onMessage(getMessaging(firebaseApp), refresh);
}
