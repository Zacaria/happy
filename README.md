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

## Audio

- Put ambient track at `public/assets/audio/ambient.mp3`
- Music toggle stays optional and off by default

## Deploy (Vercel)

- Framework preset: `Vite`
- Build command: `npm run build`
- Output directory: `dist`
