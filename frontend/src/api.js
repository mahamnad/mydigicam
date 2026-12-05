import { signInAnonymously } from "firebase/auth";
import { auth } from "./config/firebase-config";

export const BASE_URL =
  process.env.REACT_APP_API_URL ||
  "https://us-central1-my-digi-cam.cloudfunctions.net/api";

// Signs the user in anonymously the first time. Firebase remembers the
// anonymous user in the browser, so they keep the same id on refresh.
export async function ensureSignedIn() {
  await auth.authStateReady(); // wait for a saved session to load
  if (auth.currentUser) return auth.currentUser;
  const credential = await signInAnonymously(auth);
  return credential.user;
}

// POST to the API with the user's ID token attached.
// Throws an Error with the server's message; error.status is set when the
// server answered, and missing when the request never reached it.
export async function apiPost(path, body) {
  const user = await ensureSignedIn();
  const token = await user.getIdToken();

  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    /* empty or non-JSON reply */
  }

  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}