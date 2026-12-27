# Audit of the original application

What this repository contained before the PairSpace rewrite, and what that meant for the plan.
The original code is in git history up to commit `d9ceb2b`.

## What it was

"LinkUp", a language-exchange app: sign up, pick a native and a learning language, add friends,
then chat or call them.

| Area | Original implementation |
| --- | --- |
| Frontend | React 19, JavaScript, Vite 7, Tailwind 3 with DaisyUI, React Router, Zustand |
| Backend | Express 4, JavaScript, Mongoose 8 |
| Authentication | Own email and password, bcrypt, JWT in a `sameSite: strict` cookie |
| Chat | Stream (`stream-chat`), a hosted service |
| Video | Stream (`@stream-io/video-react-sdk`), a hosted service |
| Tests | None |

## There was no WebRTC or Socket.IO code

The old README described peer-to-peer WebRTC with Socket.IO signaling. Neither package was ever a
dependency, and neither appears in the source. Both chat and video went through Stream.

- **Starting a call:** a button in the chat sent a message containing `/call/<channel id>`.
- **Accepting a call:** the other person clicked that link. Nothing rang.
- **Room IDs:** the two user ids, sorted and joined with a dash.
- **Signaling, media, ICE, reconnection, cleanup:** inside Stream's SDK. The app's own cleanup was
  missing: neither the video client nor the chat client was ever disconnected.
- **Room access:** any signed-in user could join any call by its id.

So there was no signaling design to preserve. PairSpace's is new.

## Why deploying to Render failed

Reproduced on an untouched copy of the original commit.

1. **The build could not find Vite.** With `NODE_ENV=production`, `npm install` skips
   `devDependencies`, and Vite was one. The build ends with `vite: not found` (exit 1).
2. **The start step quit without `MONGO_URI`.** `connectDB` called `process.exit(1)` on any failure,
   so a missing variable or a blocked IP address looked like a crash loop.

Found by reading the code, and each enough to break a deployment that got further:

3. CORS allowed only `http://localhost:5173`.
4. The login cookie was `sameSite: strict`, so it is never sent when frontend and backend are on
   different sites.
5. `VITE_STREAM_API_KEY` had to exist at build time, and nothing said so.
6. Both packages depended on `"mern-video-chat-app": "file:.."`, their own parent folder.
7. No Node version was specified, and no `.env.example` listed the variables.

## Other problems

- Login and signup responses included the password hash.
- Onboarding passed `req.body` straight into the database update, so a client could overwrite any
  field, including its own `password` and `friends`.
- No rate limiting and no request validation library.

## What was kept

The `backend/` and `frontend/` split, the folders inside `src/` (`controllers`, `lib`, `middleware`,
`models`, `routes`, and `components`, `constants`, `hooks`, `lib`, `pages`), and React, Express,
Mongoose, TanStack Query and Lucide. The friends and language-exchange features were dropped: they
don't fit a tool for developers, and email invitations replace them.
