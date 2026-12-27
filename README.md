# PairSpace

**Code together. Think together. Build together.**

Video rooms for developers. Meet, share a screen, and keep notes, code snippets and chat next to the
call. Includes a pair programming mode and a structured mode for technical interviews.

Calls run directly between browsers over WebRTC. No video service is involved, and nothing is
recorded.

## Features

- **Meetings:** instant or scheduled rooms, invitation links, ringing someone by email, optional
  approval before anyone enters, up to 6 people.
- **Calls:** camera, microphone, device selection, screen sharing, and automatic recovery from
  network drops and unplugged devices.
- **Pair programming:** notes that several people can edit at once without losing text, and code
  snippets.
- **Interviews:** a question list revealed one at a time, a shared timer, private notes and feedback.
  The candidate's browser never receives the private parts.
- **History:** who was there, how long it took, the chat, notes and snippets. Visible only to people
  who attended.
- Light and dark themes, usable on phones, keyboard accessible.

## Tech stack

| | |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, TanStack Router and Query, Tailwind CSS 4, shadcn/ui, React Hook Form, Zod |
| Backend | Node.js, Express 5, TypeScript, Socket.IO, Mongoose, Zod |
| Services | Clerk (sign-in), MongoDB Atlas (storage), a STUN/TURN server |
| Tests | Vitest, React Testing Library, Playwright, axe |

## Run it locally

You need Node.js 22.12 or newer, a [Clerk](https://clerk.com) application and a
[MongoDB Atlas](https://www.mongodb.com/atlas) cluster. Both have free plans.

```bash
npm run setup
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
# Fill in both files, then use two terminals:
npm run dev:backend     # http://localhost:5001
npm run dev:frontend    # http://localhost:5173
```

To try a call alone, open the meeting in a second browser, or a private window, with another account.

## Environment variables

**Backend** (`backend/.env`). The server checks these at startup and lists anything missing.

| Variable | Required | Purpose |
| --- | --- | --- |
| `CLIENT_URL` | yes | Origin of the frontend, no trailing slash. Separate several with commas. |
| `MONGODB_URI` | yes | Atlas connection string, including a database name. |
| `CLERK_SECRET_KEY` | yes | Clerk secret key (`sk_…`). |
| `NODE_ENV` | in production | Set to `production`. |
| `PORT` | no | Defaults to 5001. Render and Railway set it themselves. |
| `CLERK_JWT_KEY` | no | Clerk's PEM public key. Verifies sessions without a network request. |
| `STUN_URL` | no | Defaults to Google's public STUN server. |
| `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` | for production | See [STUN and TURN](#stun-and-turn). |
| `LOG_LEVEL` | no | Defaults to `info`. |

**Frontend** (`frontend/.env.local`). These become part of the public bundle, so no secrets here.

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | yes | Clerk publishable key (`pk_…`). |
| `VITE_API_URL` | yes | Origin of the backend, without `/api`. |
| `VITE_SOCKET_URL` | no | Only if Socket.IO is served from a different origin. |

## Deployment

The frontend goes to Netlify and the backend to Render. Deploy the backend first, because the
frontend needs its address when it is built.

### 1. MongoDB Atlas

1. Create a cluster, and a database user with read and write access.
2. Under **Network Access**, allow `0.0.0.0/0`. Render's free plan has no fixed outgoing address.
   Use a long random password, since it is what protects the database.
3. Copy the connection string and put a database name before the `?`:
   `…mongodb.net/pairspace?retryWrites=true`. Percent-encode special characters in the password.

### 2. Clerk

1. Create an application and choose the sign-in methods. Keep email enabled: invitations are matched
   by verified email address.
2. Copy both keys from **API keys**. The backend and frontend keys must come from the same instance.
3. Under **User & authentication**, require first and last name, so the sign-up form insists on them.
   Anyone who still arrives without a full name, for example through GitHub, is asked once.
4. Development keys (`pk_test_`, `sk_test_`) work on a `netlify.app` address, with usage limits. A
   production instance needs a domain you own.

### 3. Backend on Render

1. **New > Blueprint**, then pick this repository. [`render.yaml`](render.yaml) sets everything up.
2. Enter `CLIENT_URL`, `MONGODB_URI` and `CLERK_SECRET_KEY` when asked. If you don't know the Netlify
   address yet, enter a placeholder and correct it after step 4.
3. Wait until `https://<your-service>.onrender.com/api/health` says `"status":"ok"`.

To set it up by hand instead, create a Web Service with root directory `backend`, build command
`npm ci --include=dev && npm run build`, start command `npm start`, and health check path
`/api/health`.

Render's free plan stops the server after 15 minutes without traffic, and the next visitor waits
about a minute. That is acceptable for a demo. For real use, choose a paid plan, or Railway.

**Railway alternative:** create a service from the repository, set its root directory to `/backend`
and its config file path to `/backend/railway.json`, add the same variables, and generate a domain.

### 4. Frontend on Netlify

1. **Add new project > Import an existing project**, then pick this repository.
   [`netlify.toml`](netlify.toml) sets the build, the redirects for client-side routes and the headers.
2. Add `VITE_CLERK_PUBLISHABLE_KEY` and `VITE_API_URL` (the Render address), then deploy.
3. Set `CLIENT_URL` on Render to the exact Netlify address. Render restarts by itself.

Vite reads variables while building. After changing one, trigger a new deploy.

### Socket.IO

It shares the backend's port and address, so there is nothing extra to configure. It tries WebSocket
first and falls back to HTTP polling. `CLIENT_URL` controls which sites may connect.

Run **one backend instance only**. Live rooms are held in its memory, so people on two instances
would not see each other.

### STUN and TURN

Browsers use STUN to find their public address and then connect directly. Some networks, such as
corporate firewalls and many mobile carriers, block that. A TURN server relays the encrypted media
instead. **Without TURN, calls between some networks will fail**, and PairSpace will say
"Could not connect".

Use a hosted service (Cloudflare, Metered and Twilio all offer TURN) or run
[coturn](https://github.com/coturn/coturn), then set on the backend:

```
TURN_URL=turn:turn.example.com:3478,turns:turn.example.com:5349?transport=tcp
TURN_USERNAME=…
TURN_CREDENTIAL=…
```

Include a `turns:` address on TCP. It looks like ordinary HTTPS and passes the strictest firewalls.

Signed-in users receive these credentials, because their browsers need them. Set a usage limit with
your provider. Services that issue only short-lived credentials need a small change in
[`system.controller.ts`](backend/src/controllers/system.controller.ts) to request them.

### HTTPS and permissions

Browsers allow camera, microphone and screen capture only over HTTPS or on `localhost`. Netlify and
Render provide HTTPS. An HTTPS page can't call an `http://` backend, so `VITE_API_URL` must start with
`https://`.

### Check the deployed app

1. Open `/api/health` on the backend.
2. Sign up on the frontend. The dashboard should greet you by name.
3. Start a meeting and open the link **on a phone using mobile data, not Wi-Fi**, with a second
   account. This tests what a local test can't: two different networks.
4. Check video and sound both ways, mute, camera, screen sharing and chat. Then end the meeting and
   find it in the history.

To confirm TURN is really used, open `chrome://webrtc-internals` during the call and look for a
selected candidate pair of type `relay`.

### If something is wrong

| Symptom | Cause |
| --- | --- |
| Render log: `Invalid environment configuration` | The variables listed under that line are missing or malformed. |
| Health says `"database":"disconnected"` | Atlas Network Access, or a wrong password in `MONGODB_URI`. |
| "PairSpace isn't configured yet" | The Netlify variables were missing during the build. Add them and redeploy. |
| "Can't reach PairSpace" | `VITE_API_URL` is wrong, or `CLIENT_URL` is not exactly the Netlify address. |
| "Your session has expired" right after signing in | `CLIENT_URL` doesn't match, or the two Clerk keys are from different instances. |
| "Could not connect to …" in a call | The networks block direct connections. Configure TURN. |

## How it works

### WebRTC

Each participant has one `RTCPeerConnection` to every other participant (a mesh). That keeps the
server cheap and the media private, but upload grows with every person, hence the limit of 6.

- **Who calls whom:** the server gives joins a strict order. The newcomer gets the list of people
  already inside and makes the offers. Offers therefore don't collide.
- **No renegotiation:** every connection starts with one audio and one video channel, even without a
  camera. Muting, switching devices and screen sharing only swap the track.
- **Recovery:** a short drop is waited out, then ICE is restarted, then the connection is rebuilt,
  then the user is told and can retry. Losing the server connection doesn't end a running call.
- **Cleanup:** leaving stops every track and closes every connection. Turning the camera off releases
  it, so its light goes out.

The logic is in [`peer-mesh.ts`](frontend/src/lib/peer-mesh.ts),
[`room-session.ts`](frontend/src/lib/room-session.ts) and
[`local-media.ts`](frontend/src/lib/local-media.ts), independent of React.

### Socket.IO events

Media never passes through Socket.IO. All payloads are typed in
[`contracts.ts`](backend/src/types/contracts.ts), which both apps compile against.

| Client to server | Purpose |
| --- | --- |
| `meeting:join`, `meeting:leave` | Take or free a seat |
| `media:update` | Microphone, camera or screen turned on or off |
| `webrtc:signal` | Offer, answer, ICE candidate, restart, reset |
| `chat:send`, `notes:update` | Saved first, then sent to the others |

| Server to client | Purpose |
| --- | --- |
| `participant:joined`, `participant:status`, `participant:left`, `media:updated` | Who is here, and how |
| `webrtc:signal` | Relayed signal with the verified sender |
| `chat:message`, `notes:updated`, `snippets:changed`, `interview:changed` | Collaboration |
| `requests:changed`, `meeting:admission`, `call:incoming` | Waiting room and invitations |
| `meeting:ended`, `meeting:replaced` | The meeting ended, or you joined from another tab |

### REST API

Every endpoint except health needs `Authorization: Bearer <Clerk session token>`.

| Endpoint | Access |
| --- | --- |
| `GET /api/health` | public |
| `GET /api/ice` | signed in |
| `GET, PATCH /api/users/me`, `PUT /api/users/me/name`, `GET /api/users/me/dashboard` | yourself |
| `GET, POST /api/meetings` | your own meetings |
| `GET /api/meetings/:code`, `POST …/join` | anyone with the link |
| `GET …/summary`, `GET …/messages` | members |
| `POST …/end`, `POST …/invites`, `GET …/requests`, `POST …/requests/:userId` | host |
| `GET …/pair`, `POST …/pair/snippets` | members |
| `DELETE …/pair/snippets/:id` | author or host |
| `GET …/interview` | members, with a reduced view for the candidate |
| `PATCH …/interview`, `POST …/interview/timer`, `PUT …/interview/feedback` | interviewer |

### Data

`User`, `Meeting` (with its participants), `Message`, `PairProgrammingSession`, `Interview` and
`InterviewFeedback`. A meeting ends when the host ends it, or 10 minutes after everyone left. Rooms
nobody used expire after 24 hours.

### Security

- Identity comes only from a Clerk token that the server verifies, for REST and for sockets, including
  which site the token was issued for.
- Every request and socket message is validated, and access is checked on the server.
- Private interview data has its own response shape. Broadcasts say only that something changed.
- Rate limits, a CORS allow list, security headers, and logs without tokens, queries or bodies.

## Tests

```bash
npm test            # backend with a real in-memory MongoDB, and frontend units
npm run test:e2e    # two and three real Chrome sessions calling each other
```

The first run downloads a MongoDB binary. The browser tests need Google Chrome. They use the real app,
API and WebRTC with Chrome's fake camera, and replace only Clerk's sign-in screens. Tokens are still
signed and go through Clerk's own verifier.

## Known limits

- One backend instance, as explained under [Socket.IO](#socketio).
- A socket is authenticated when it connects. Revoking a Clerk session doesn't cut a call in progress.
- Phone browsers can't share their screen.
- If two people edit the same words in the notes at the same moment, both versions are kept.

The state of the project before the rewrite is described in [docs/AUDIT.md](docs/AUDIT.md).
