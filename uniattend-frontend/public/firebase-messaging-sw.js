/* global firebase, importScripts */
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyA1ci6ofSgUJyjQCplRVltfTHA9xPpiMC4",
  projectId: "cat304-project-9a232",
  messagingSenderId: "744850349499",
  appId: "1:744850349499:web:bb83ef7a6bfd845b14389e",
});
firebase.messaging();
