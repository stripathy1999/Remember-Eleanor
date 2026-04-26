# Firebase setup for Remember Eleanor (5-minute walkthrough)

Goal: a Firebase Realtime Database that the backend pushes into, plus a service-account
JSON the backend uses to authenticate.

## 1. Create the project

1. Go to https://console.firebase.google.com → **Add project**.
2. Name it `remember-eleanor` (or anything — note the project ID it generates).
3. Skip Google Analytics (not needed for the demo).
4. Wait ~30 seconds.

## 2. Enable Realtime Database (NOT Firestore)

1. Left sidebar → **Build → Realtime Database**.
2. **Create Database**.
3. Pick the closest location (`us-central1` is fine).
4. Start in **locked mode** — we'll set rules in step 3.
5. Copy the URL at the top, e.g. `https://remember-eleanor-xxxxx-default-rtdb.firebaseio.com`. That's `FIREBASE_DATABASE_URL`.

## 3. Set development rules

In the Rules tab paste:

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

Click **Publish**. (For the demo we keep this open. For production, lock down by auth UID.)

## 4. Generate the service-account JSON

1. Gear icon next to **Project Overview** → **Project settings**.
2. **Service accounts** tab.
3. **Generate new private key** → confirm. A JSON downloads.
4. Rename it `firebase-service-account.json`.
5. Save it at:
   - **Local:** `backend/firebase-service-account.json`
   - **Vultr:** `/var/app/backend/firebase-service-account.json`
6. The file is already in `.gitignore` — never commit it.

## 5. Wire it into `.env`

```env
FIREBASE_DATABASE_URL=https://remember-eleanor-xxxxx-default-rtdb.firebaseio.com
FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
```

(On Vultr, use the absolute path: `/var/app/backend/firebase-service-account.json`.)

## 6. Verify

```bash
node -e "require('dotenv').config(); const f = require('./config/firebase'); setTimeout(() => console.log('ready:', f.isReady()), 500);"
```

Should print `ready: true`. If it prints `false`, check the service-account path and DB URL.

Once `npm start` is running, the `/health` endpoint will report `firebase: true`.
