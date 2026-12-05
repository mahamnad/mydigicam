import { initializeApp } from "firebase/app";
import { initializeAuth, browserSessionPersistence } from "firebase/auth";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyCLWH7q43PKnTMYp-c_Znoh5QelF_lY1DY",
  authDomain: "my-digi-cam.firebaseapp.com",
  databaseURL: "https://my-digi-cam-default-rtdb.firebaseio.com",
  projectId: "my-digi-cam",
  storageBucket: "my-digi-cam.firebasestorage.app",
  messagingSenderId: "739451232570",
  appId: "1:739451232570:web:13ae11ebd68bbb76107003",
  measurementId: "G-HEFXL223KD",
};

const app = initializeApp(firebaseConfig);
export const auth = initializeAuth(app, {
  persistence: browserSessionPersistence,
});
export const db = getDatabase(app);
