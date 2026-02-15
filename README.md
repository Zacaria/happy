# Bayane Announcement (Vite)

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Content workflow

- Edit page structure/content in `index.html`
- Edit motion and style in `src/styles.css`
- Edit behavior in `src/main.js`
- Keep narration timings in `public/transcript.json`

## URL state

- Language routes: `/ar` and `/fr`
- Query param: `narration=on|off`
- Example: `/fr?narration=on`

## Audio

- Narration playback uses generated per-section files in `public/assets/audio/narration/<lang>/` with their `manifest.json`
- Phrase reveal timing is derived from those generated narration files (audio durations, with manifest time offsets as fallback)
- Optional fallback track can be placed at `public/assets/audio/ambient.mp3`

## Deploy (Vercel)

- Framework preset: `Vite`
- Build command: `npm run build`
- Output directory: `dist`
- Rewrites for `/ar` and `/fr` are configured in `vercel.json`
