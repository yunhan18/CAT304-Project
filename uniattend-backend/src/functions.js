import { onRequest } from "firebase-functions/v2/https";
import { app } from "./api.js";
// Optional deployed API. Hosting routes /api/** to this function.
export const uniattendApi = onRequest(
  { region: "asia-southeast1", maxInstances: 5, timeoutSeconds: 60 },
  app,
);
