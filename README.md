# My Digi-Cam

My Digi-Cam is a browser-based photobooth. Users can take photos solo or create
and join shared rooms. In a group session, participants take turns, photos and
room status are synced through Firebase Realtime Database, and the completed
photo strip is assembled in the browser.

## Project layout

- `frontend/` - React application (Create React App).
- `digiserver/` - Firebase Cloud Function that exposes the room API using
  Express and Firebase Admin.
- `firebase.json` - Firebase Functions and Hosting configuration. Hosting serves
  the production build from `frontend/build`.
- `firestore.rules` and `firestore.indexes.json` - Firestore configuration;
  the app's room data currently uses Realtime Database.

The API currently provides `create-room`, `join-room`, `add-photo`, and
`finalize-session` endpoints.

## Requirements

- Node.js 24 for the Functions backend (`digiserver/package.json`).
- npm.
- A Firebase project with Realtime Database enabled.
- Firebase CLI for running the Functions emulator or deploying.

Install the Firebase CLI if needed:

```powershell
npm install -g firebase-tools
firebase login
```

The checked-in `.firebaserc` selects the `my-digi-cam` project by default.
Before running or deploying against Firebase, confirm that this is the intended
project. To select another project, run `firebase use --add` from the project
root.

## Configure Firebase

1. Copy `frontend/src/config/firebase-config.example.js` to
   `frontend/src/config/firebase-config.js`:

   ```powershell
   Copy-Item .\frontend\src\config\firebase-config.example.js .\frontend\src\config\firebase-config.js
   ```

2. Fill in the Firebase web-app configuration values for your project in the
   copied file.
3. Ensure Realtime Database is enabled and its security rules are configured
   appropriately.
4. Enable the Anonymous sign-in provider under Firebase Authentication; the
   frontend signs users in anonymously before making API requests.
5. The frontend API URL is currently hard-coded in `frontend/src/App.js` and
   `frontend/src/Components/CustomWebcam.js`. Both point to the deployed
   `us-central1` Cloud Function for the `my-digi-cam` project. If you use a
   different Firebase project, update both URLs to match its deployed function.

`frontend/src/config/firebase-config.js` is ignored by Git; keep your local
project configuration there. Its example template is safe to commit.

The Firebase web API key in this configuration cannot be kept secret in a
browser app: it is included in client code and can be read from the built site.
Ignoring the config file only keeps it out of Git; it does not hide the key from
users of the app. Firebase web API keys identify the project and are not Admin
credentials. Never put a Firebase service-account file, private key, or other
server credentials in the frontend.

## Run the frontend

From the project root:

```powershell
cd frontend
npm install
npm start
```

The development server opens at <http://localhost:3000>. By default, the local
frontend still sends API requests to the deployed Cloud Function URL described
above.

## Run the Functions backend

From the project root, in a separate terminal:

```powershell
cd digiserver
npm install
npm run serve
```

This starts the Firebase **Functions emulator**. The frontend does not
automatically use it: to test against the emulator, update the API URL constants
in both frontend files to the emulator URL for your Firebase project, typically
`http://127.0.0.1:5001/<project-id>/us-central1/api`.

The repository does not currently configure a Realtime Database emulator.
Running only the Functions emulator is therefore not a fully isolated local
backend setup. For end-to-end local testing, configure the Realtime Database
emulator and its rules, then run both emulators.

## Build and deploy

Build the frontend:

```powershell
cd frontend
npm install
npm run build
```

From the project root, deploy the Functions and Hosting targets:

```powershell
firebase deploy --only functions,hosting
```

Deploy only one target with `firebase deploy --only functions` or
`firebase deploy --only hosting`. Hosting expects the frontend build to exist at
`frontend/build`.
