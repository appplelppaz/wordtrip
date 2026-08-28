# WordTrip

Nonstop travel videos from around the world. Two icons, no menus: pick one and
the video starts fullscreen and keeps going, one long travel video after another.

- **pin** — draws a country at random and stays there
- **globe** — draws a new country for every video
- **clock** — the newest uploads on YouTube, any subject, newest first

The two travel modes only play videos of 10 minutes or more. The clock mode
has no length rule: fresh uploads are often short, and requiring ten minutes
would leave almost nothing. Every mode requires embeddable, public videos.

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

- Travel searches are cached for 12 hours (Next.js Data Cache), so a repeated
  country costs nothing.
- The latest feed caches for 5 minutes. Its `publishedAfter` cutoff and its
  query token both key off the same 5-minute bucket — without that rounding
  every request would be a new URL, missing the cache and spending 100 units.

A note on the latest feed: `search.list` accepts no `q` at all, but the live
API answers such a search with only two or three videos, which empties in
minutes. So the feed sends a token drawn from a rotating set of words that name
no subject — `2026`, `today`, `episode`, `part` and so on — chosen by the
current 5-minute bucket. Results stay open to any topic while the query has
enough to match on, and the rotation keeps the feed from settling into one
shape.

Two filters keep that feed playable. Live streams and scheduled premieres are
dropped: they report a zero duration and never reach an end, so the queue would
park on one forever. And no channel contributes more than two videos to a pool,
because a single uploader posting the same clip five times would otherwise take
the queue with it.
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
    api/videos/route.ts    GET /api/videos?country=IS | ?mode=latest
  components/
    Player.tsx             YouTube IFrame API wrapper
    icons.tsx              the inline SVG icon set
  hooks/usePlayQueue.ts    queue, modes, prefetching
  lib/
    countries.ts           the destinations the app draws from
    queries.ts             search phrasings
    youtube.ts             search, filter, order
    fullscreen.ts          fullscreen request, where the browser allows it
```
