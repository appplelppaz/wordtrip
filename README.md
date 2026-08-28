# WordTrip

Nonstop travel videos from around the world. Two icons, no menus: pick one and
the video starts fullscreen and keeps going, one long travel video after another.

- **pin** — draws a country at random and stays there
- **globe** — draws a new country for every video

Every video is at least 10 minutes long, embeddable, and public.

## Fullscreen and sound

Choosing a mode enters fullscreen on the same tap that starts the video, which
is what lets a browser grant both. Two limits are worth knowing:

- **Safari on iPhone** only grants fullscreen to video elements, never to a
  page. The play screen fills the viewport by itself, so the effect holds
  minus the browser chrome. Turning the phone to landscape fills the rest.
- **Autoplay with sound** is refused for a cross-origin iframe on iOS: our tap
  does not carry into YouTube's player. So the app asks for playback, and if
  nothing has started shortly after, it mutes and asks again — the video always
  runs. A speaker button then appears; one tap restores sound, and because that
  tap unlocks audio for the session, later videos keep it.

## Setup

### 1. Get a YouTube Data API key

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create
   (or pick) a project.
2. Enable [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com).
3. Go to **APIs & Services → Credentials → Create credentials → API key**.
4. Restrict the key to **YouTube Data API v3** under *API restrictions*.

### 2. Run it locally

```bash
cp .env.example .env.local   # then paste your key into YOUTUBE_API_KEY
npm install
npm run dev                  # http://localhost:3000
```

The key stays on the server: the browser only ever talks to `/api/videos`.

### 3. Deploy

Push to a Git provider and import the repo into Vercel (or run `vercel`), then
add `YOUTUBE_API_KEY` under **Settings → Environment Variables**.

**Redeploy afterwards.** Environment variables are bound to a deployment when it
is built, so an existing deployment never picks up a variable added later — it
keeps reporting `API key not set` until a new deployment is made. A build with no
key set still succeeds; only requests fail.

## Quota

The free YouTube API tier allows 10,000 units a day and `search.list` costs 100
of them, so there is room for roughly 100 searches per day. Two things keep the
app inside that budget:

- Search responses are cached for 12 hours (Next.js Data Cache), so a repeated
  country costs nothing.
- Durations and embed status come from `videos.list`, which covers 50 videos for
  a single unit. That is what makes an exact "10 minutes or longer" filter
  affordable — `search.list` itself only offers short/medium/long buckets.

Once the daily budget is gone the app reports `Daily quota reached` and recovers
by itself at midnight Pacific time.

## Layout

```
src/
  app/
    page.tsx               both screens: start and play
    globals.css            all styling
    api/videos/route.ts    GET /api/videos?country=IS
  components/
    Player.tsx             YouTube IFrame API wrapper
    icons.tsx              the inline SVG icon set
  hooks/usePlayQueue.ts    queue, modes, prefetching
  lib/
    countries.ts           the destinations the app draws from
    queries.ts             search phrasings
    youtube.ts             search, filter, shuffle
    fullscreen.ts          fullscreen request, where the browser allows it
```
