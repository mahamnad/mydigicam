const functions = require("firebase-functions");
const express = require("express");
const cors = require("cors");
const admin = require("firebase-admin");
admin.initializeApp();

const db = admin.database();
const app = express();

// ---------- config ----------

// Only these sites can call the API from a browser.
// Update this list if your frontend is hosted somewhere else (e.g. Vercel).
// Reminder: CORS only blocks other websites. It does NOT stop curl/Postman.
// The auth checks below are what actually protect the endpoints.
const ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "https://my-digi-cam.web.app",
  "https://my-digi-cam.firebaseapp.com",
];

const ROOM_ID_RE = /^[A-Z0-9]{5}$/;
const MAX_NAME_LENGTH = 30;
const MIN_PICTURES = 1;
const MAX_PICTURES = 4;
const IMAGE_PREFIXES = ["data:image/jpeg;base64,", "data:image/png;base64,"];
const MAX_IMAGE_CHARS = 4_000_000; // roughly a 3 MB image (PNGs are bigger than JPEGs)

app.use(cors({ origin: ALLOWED_ORIGINS }));
// one webcam photo fits comfortably under 5 MB, so 50 MB was an open door for abuse
app.use(express.json({ limit: "5mb" }));

// ---------- helpers ----------

// Every request must carry a Firebase ID token: "Authorization: Bearer <token>".
// The frontend signs users in anonymously, so nobody has to make an account.
async function requireAuth(req, res, next) {
  const header = req.get("Authorization") || "";
  const match = header.match(/^Bearer (.+)$/);
  if (!match) {
    return res.status(401).json({ error: "Please sign in first." });
  }
  try {
    const decoded = await admin.auth().verifyIdToken(match[1]);
    req.uid = decoded.uid;
    next();
  } catch (error) {
    return res
      .status(401)
      .json({ error: "Your session expired. Refresh the page and try again." });
  }
}

// Room codes go straight into a database path, so they must be exactly
// 5 letters/digits. Otherwise someone could send "ABCDE/participants" or
// similar and write somewhere they shouldn't.
function parseRoomId(value) {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return ROOM_ID_RE.test(code) ? code : null;
}

function cleanName(value) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, MAX_NAME_LENGTH);
}

// original room code generator
function makeRoomCode() {
  return Math.random().toString(36).substring(2, 7).toUpperCase();
}

// Participants are stored under push keys, which sort in join order.
// This matches the order the frontend uses for turns.
function turnOrder(room) {
  return Object.keys(room.participants || {}).sort();
}

app.use(requireAuth);

// ---------- room logic ----------

app.post("/create-room", async (req, res) => {
  try {
    const body = req.body || {};
    const name = cleanName(body.username) || "Host";
    const numPictures = Number(body.numPictures);

    if (
      !Number.isInteger(numPictures) ||
      numPictures < MIN_PICTURES ||
      numPictures > MAX_PICTURES
    ) {
      return res.status(400).json({ error: "Pick between 1 and 4 pictures." });
    }

    // find a code that isn't already in use
    let roomId = null;
    for (let attempt = 0; attempt < 5 && !roomId; attempt++) {
      const candidate = makeRoomCode();
      // Math.random can (rarely) give fewer than 5 characters; just try again
      if (!ROOM_ID_RE.test(candidate)) continue;
      const existing = await db.ref(`sessions/${candidate}/status`).once("value");
      if (!existing.exists()) roomId = candidate;
    }
    if (!roomId) {
      return res
        .status(503)
        .json({ error: "Couldn't make a room code. Please try again!" });
    }

    const roomRef = db.ref(`sessions/${roomId}`);
    const hostId = roomRef.child("participants").push().key;

    await roomRef.set({
      status: "active",
      numPictures,
      hostUid: req.uid, // who is allowed to finalize
      createdAt: admin.database.ServerValue.TIMESTAMP,
      participants: {
        [hostId]: { name, id: hostId },
      },
      // maps signed-in user -> participant id; database rules use this
      members: {
        [req.uid]: hostId,
      },
    });

    console.log(`Room ${roomId} created by ${name}`);
    res.json({ roomId, hostId });
  } catch (error) {
    console.error("Create room error:", error);
    res.status(500).json({ error: "Could not create room!" });
  }
});

app.post("/join-room", async (req, res) => {
  try {
    const body = req.body || {};
    const name = cleanName(body.username);
    const code = parseRoomId(body.joinCode);

    if (!name) {
      return res.status(400).json({ error: "Please enter your name first!" });
    }
    if (!code) {
      return res
        .status(404)
        .json({ error: "Invalid Room Code! Please check and try again." });
    }

    const roomRef = db.ref(`sessions/${code}`);
    const snapshot = await roomRef.once("value");

    if (!snapshot.exists()) {
      return res
        .status(404)
        .json({ error: "Invalid Room Code! Please check and try again." });
    }

    const room = snapshot.val();

    if (room.status === "completed") {
      return res.status(400).json({ error: "This session has already ended!" });
    }

    // already in this room (e.g. they refreshed): hand back the same id
    const existingId = room.members && room.members[req.uid];
    if (existingId) {
      return res.json({ roomId: code, userId: existingId });
    }

    const limit = Number(room.numPictures) || MAX_PICTURES;
    if (turnOrder(room).length >= limit) {
      return res
        .status(400)
        .json({ error: "This room is full! Create or join a new room." });
    }

    const userId = roomRef.child("participants").push().key;

    // write both at once so a participant never exists without a member entry
    await roomRef.update({
      [`participants/${userId}`]: { name, id: userId },
      [`members/${req.uid}`]: userId,
    });

    console.log(`User ${name} joined Room ${code}`);
    res.json({ roomId: code, userId });
  } catch (error) {
    console.error("Join Room Error:", error);
    res.status(500).json({ error: "An internal server error occurred!" });
  }
});

app.post("/add-photo", async (req, res) => {
  try {
    const body = req.body || {};
    const roomId = parseRoomId(body.roomId);
    const { imageSrc } = body;

    if (!roomId) {
      return res.status(400).json({ error: "Room ID required." });
    }
    if (
      typeof imageSrc !== "string" ||
      !IMAGE_PREFIXES.some((prefix) => imageSrc.startsWith(prefix)) ||
      imageSrc.length > MAX_IMAGE_CHARS
    ) {
      return res.status(400).json({ error: "That photo couldn't be saved." });
    }

    const roomRef = db.ref(`sessions/${roomId}`);
    const snapshot = await roomRef.once("value");

    if (!snapshot.exists()) {
      return res.status(404).json({ error: "Room not found." });
    }

    const room = snapshot.val();

    // 1. are you in this room?
    const myId = room.members && room.members[req.uid];
    if (!myId) {
      return res.status(403).json({ error: "You're not in this room." });
    }

    // 2. is the session still going?
    if (room.status !== "active") {
      return res.status(400).json({ error: "This session has already ended!" });
    }

    // 3. is there space left?
    const currentPhotos = room.photos ? Object.keys(room.photos).length : 0;
    if (currentPhotos >= Number(room.numPictures)) {
      return res.status(400).json({ error: "Photo limit reached." });
    }

    // 4. is it your turn? (same rule the frontend uses)
    const order = turnOrder(room);
    if (order[currentPhotos % order.length] !== myId) {
      return res.status(403).json({ error: "It's not your turn yet!" });
    }

    await roomRef.child("photos").push(imageSrc);
    res.json({ success: true });
  } catch (error) {
    console.error("Add photo error:", error);
    res.status(500).json({ error: "Failed to save photo." });
  }
});

app.post("/finalize-session", async (req, res) => {
  try {
    const body = req.body || {};
    const roomId = parseRoomId(body.roomId);

    if (!roomId) {
      return res.status(400).json({ error: "Room ID required." });
    }

    const roomRef = db.ref(`sessions/${roomId}`);
    const snapshot = await roomRef.once("value");

    if (!snapshot.exists()) {
      return res.status(404).json({ error: "Room not found." });
    }

    const room = snapshot.val();

    // only the host can end the session
    if (room.hostUid !== req.uid) {
      return res
        .status(403)
        .json({ error: "Only the host can end this session." });
    }

    if (!room.photos) {
      return res.status(400).json({ error: "No photos captured yet!" });
    }

    if (room.status !== "completed") {
      await roomRef.update({ status: "completed" });
      console.log(`Session ${roomId} is marked as completed.`);
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Finalizing error:", error);
    res.status(500).json({ error: "Failed to finalize session." });
  }
});

exports.api = functions.https.onRequest(app);