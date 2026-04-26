# Firebase setup for Remember Eleanor (Member B walkthrough)

Goal: a Firebase Realtime Database (NOT Firestore) that the Vultr backend pushes
into, plus a service-account JSON the backend uses to authenticate, plus a public
web-app config object that Member C drops into the React frontend.

You'll come out of this with **three** values to paste back:

1. `FIREBASE_DATABASE_URL`
2. `firebase-service-account.json` (a downloaded file)
3. `firebaseConfig` object (Web SDK)

---

## 1. Create the project (≈ 90 s)

1. Go to https://console.firebase.google.com → **Add project**.
2. Project name: `Remember Eleanor` (display name; the project ID will become
   something like `remember-eleanor-1ab2c`).
3. **Disable** Google Analytics (not needed for the demo).
4. Click **Create project** and wait ~30 s.

## 2. Enable Realtime Database (≈ 30 s)

1. Left sidebar → **Build → Realtime Database**.
2. **Create Database**.
3. Region: `us-central1` (closest to Vultr's NY).
4. Start in **locked mode** (we'll relax rules in step 3).
5. **Copy the URL at the top of the page**, e.g.
   `https://remember-eleanor-1ab2c-default-rtdb.firebaseio.com`.
   That string is `FIREBASE_DATABASE_URL` — give it to me.

## 3. Set development rules (≈ 20 s)

Click the **Rules** tab and paste exactly this:

```json
{
  "rules": {
    "sessions": {
      "$patientId": { ".read": true, ".write": true }
    },
    "alerts": {
      "$patientId": { ".read": true, ".write": true }
    },
    "journal": {
      "$patientId": { ".read": true, ".write": true }
    }
  }
}
```

Click **Publish**. (Open for the demo; tighten by auth UID before any prod use.)

## 4. Generate the service-account JSON (≈ 30 s)

1. Gear icon next to **Project Overview** → **Project settings**.
2. **Service accounts** tab.
3. **Generate new private key** → **Generate key**.
4. A JSON downloads — rename it to exactly `firebase-service-account.json`.
5. Send me that file (or place it at `c:\Users\strip\Documents\Windsurf\backend\firebase-service-account.json`
   locally — the path is already gitignored, so it won't be committed).
6. I'll scp it to Vultr at `/opt/Remember-Eleanor/backend/firebase-service-account.json`.

## 5. Add the Web App + grab `firebaseConfig` (≈ 30 s)

This config is what Member C consumes from the React side.

1. Still on **Project settings → General**.
2. Scroll to **Your apps** → click the `</>` (Web) icon.
3. App nickname: `remember-eleanor-web`.
4. **Skip** "Also set up Firebase Hosting".
5. Click **Register app**.
6. Copy the entire `firebaseConfig` object that appears, e.g.:

```js
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "remember-eleanor-1ab2c.firebaseapp.com",
  databaseURL: "https://remember-eleanor-1ab2c-default-rtdb.firebaseio.com",
  projectId: "remember-eleanor-1ab2c",
  storageBucket: "remember-eleanor-1ab2c.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef..."
};
```

Paste that block back to me. I'll embed it in `ai-prompts/audio-manifest.js`.

## 6. What I do once you hand me the values

```bash
# scp the service account
scp firebase-service-account.json root@104.238.140.128:/opt/Remember-Eleanor/backend/

# patch the live env on Vultr and restart pm2
ssh root@104.238.140.128 'sed -i "s|^FIREBASE_DATABASE_URL=.*|FIREBASE_DATABASE_URL=<URL>|" /opt/Remember-Eleanor/backend/.env'
ssh root@104.238.140.128 'sed -i "s|^FIREBASE_SERVICE_ACCOUNT_PATH=.*|FIREBASE_SERVICE_ACCOUNT_PATH=/opt/Remember-Eleanor/backend/firebase-service-account.json|" /opt/Remember-Eleanor/backend/.env'
ssh root@104.238.140.128 'pm2 restart memoryquest'

curl http://104.238.140.128:3000/health
# expect: integrations.firebase: true
```

Then I'll fire `/session/whisper` with a real test message and confirm the
Firebase Realtime DB shows the new `sessions/<patientId>/whispers` entry.

## 7. Recovery / edge cases

- If `/health` shows `firebase: false` after restart, check the JSON path
  matches what's in `.env`, and that the JSON parses (`jq . firebase-service-account.json`).
- If pushes 500 with `PERMISSION_DENIED`, the rules in step 3 weren't
  saved — re-publish them.
- If the database URL has `default-rtdb` in it, that's correct — don't strip it.
