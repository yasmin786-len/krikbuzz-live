# Krikbuzz Live

Real-time cricket platform: React + Vite frontend, Node + Express backend, MongoDB, Redis Pub/Sub, WebSockets, JWT + Google sign-in, Gemini AI.

## 1. You need
- Node.js 22.12 or newer (`node -v`)
- MongoDB and Redis. Pick one way:

**A. Docker (easiest if you have it)**

    docker compose up -d

**B. Without Docker (Ubuntu)**

    sudo apt install redis-server        # starts Redis
    # MongoDB: install "MongoDB Community" from mongodb.com,
    # or create a free MongoDB Atlas cluster and put its URI in MONGO_URI.

## 2. Install and configure

    npm run setup
    cp server/.env.example server/.env

Edit `server/.env`:

| Variable | Needed | What it is |
|---|---|---|
| `MONGO_URI` | yes | MongoDB connection string |
| `REDIS_URL` | yes | Redis connection string |
| `JWT_SECRET` | yes in production | 32+ random characters (command is in the file) |
| `CLIENT_ORIGIN` | yes | Address of the frontend, `http://localhost:5173` in development |
| `PORT` | no | Backend port, default 4000 (also update `client/vite.config.js`) |
| `GOOGLE_CLIENT_ID` | for Google login | See below |
| `GEMINI_API_KEY` | for Gemini AI | From Google AI Studio |
| `GEMINI_MODEL` | no | Default `gemini-3.5-flash-lite` |

Never commit `.env` or share your keys.

**Google login:** in Google Cloud Console, create an OAuth client ID of type *Web application*.
Add `http://localhost:5173` under *Authorised JavaScript origins*. Copy the client ID into
`GOOGLE_CLIENT_ID`. No client secret or redirect URI is needed.

**Without a Gemini key** the app still works: commentary uses standard lines, Ask the Match
answers from the match figures, and moderation uses a word list.

## 3. Run

    npm run seed          # DEVELOPMENT demo data only. It erases all matches, predictions and chat.
    npm run dev:server    # terminal 1
    npm run dev:client    # terminal 2

Open **http://localhost:5173** (use `localhost`, not `127.0.0.1`). You should see the login page.

Sign up, then make yourself admin and reload the page:

    npm --prefix server run make-admin -- you@example.com

Open the profile menu, choose **Admin**, and score balls or press **Auto simulate**.
Open a second browser window on *Ball-by-Ball* to watch it update live.

Forgot a password: `npm --prefix server run reset-password -- you@example.com NewPassword123`

## 4. Test and production build

    npm test       # needs MongoDB and Redis running; uses the krikbuzz_test database and Redis db 15, and wipes both
    npm run build
    npm start      # serves API and built frontend on port 4000

For production set `CLIENT_ORIGIN` to your site address, set `JWT_SECRET`, and serve over HTTPS
(login cookies are HTTPS-only in production).

## Folder structure

    krikbuzz/
    ├── docker-compose.yml
    ├── client/src/
    │   ├── pages/          one file per screen
    │   ├── components/     navigation, cards, match widgets, artwork
    │   └── lib/            API, WebSocket (reconnect + replay), hooks
    └── server/
        ├── src/
        │   ├── index.js    starts the server
        │   ├── app.js      Express app
        │   ├── ws.js       WebSocket delivery and replay
        │   ├── auth.js     JWT cookie and role checks
        │   ├── models.js   MongoDB schemas
        │   ├── routes/     auth, matches, account, admin
        │   └── services/   cricket rules, engine, AI, moderation, notifications, leaderboard
        ├── scripts/        seed, make-admin, reset-password
        └── tests/

## Rules as implemented
- Over predictions: 0–5, 6–10, 11+. Exact = 10, adjacent = 3. One per fan per over.
- A prediction locks when the over's first delivery (including a wide) is recorded.
- If an innings ends mid-over, that over is scored on the runs actually made.
- "Correct" and accuracy count exact predictions only.
- Chat: 5 messages per 10 seconds (HTTP 429 beyond that); abusive messages get HTTP 422.

## Limitations
- No live video streaming, 2FA, GitHub connect, or image/GIF chat (shown as "Coming soon").
- The extra prediction questions (match winner, wicket, player of match) are not scored yet.
- No password-reset email.
- Win probability is a simple formula from score, balls and wickets, not a trained model.
- Scores come from the admin scorer or simulator, not from a real cricket data feed.
- No super overs, free hits, retirements or penalty runs; a finished ball cannot be undone.
- Artwork is original vector drawing: no real player photos. Demo names are fictional.
- English only.
