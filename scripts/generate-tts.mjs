#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const DEFAULT_MODEL = "gpt-4o-mini-tts";
const DEFAULT_VOICE = "onyx";
const DEFAULT_FORMAT = "mp3";
const DEFAULT_INSTRUCTIONS =
  [
    "Tone must be deeply emotional, soft, spiritual, warm, refined, calm, and contemplative.",
    "Target audience is family and close relatives.",
    "Delivery pace should be slow with natural breathing and meaningful pauses, around 125 to 135 words per minute.",
    "Voice should be warm and gentle male.",
    "For Arabic passages, use a neutral Modern Standard Arabic accent.",
    "Keep tone tender, sincere, luminous, and intimate, as if speaking directly from the heart to loved ones.",
    "Use expressive phrasing, soft vocal warmth, gentle emotional quivers, and compassionate breath-supported pauses.",
    "Add a respectful pause after Quran verses and a longer reflective pause before the final name reveal.",
    "Build emotional intensity gradually across the narration, with the strongest emotional lift at the final reveal.",
    "Avoid news-style delivery, commercial voice tone, excessive vibrato, and overly theatrical delivery.",
  ].join(" ");

function parseArgs(argv) {
  const args = {
    lang: "all",
    model: DEFAULT_MODEL,
    voice: DEFAULT_VOICE,
    format: DEFAULT_FORMAT,
    instructions: DEFAULT_INSTRUCTIONS,
    outputDir: "public/assets/audio/narration",
    transcript: "public/transcript.json",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (!token.startsWith("--")) {
      continue;
    }

    const [key, inlineValue] = token.split("=", 2);
    const nextValue = inlineValue ?? argv[i + 1];
    const consumesNext = inlineValue === undefined;

    switch (key) {
      case "--lang":
        args.lang = nextValue;
        if (consumesNext) i += 1;
        break;
      case "--model":
        args.model = nextValue;
        if (consumesNext) i += 1;
        break;
      case "--voice":
        args.voice = nextValue;
        if (consumesNext) i += 1;
        break;
      case "--format":
        args.format = nextValue;
        if (consumesNext) i += 1;
        break;
      case "--instructions":
        args.instructions = nextValue;
        if (consumesNext) i += 1;
        break;
      case "--output-dir":
        args.outputDir = nextValue;
        if (consumesNext) i += 1;
        break;
      case "--transcript":
        args.transcript = nextValue;
        if (consumesNext) i += 1;
        break;
      case "--no-instructions":
        args.instructions = "";
        break;
      case "--help":
        printHelp();
        process.exit(0);
        break;
      default:
        throw new Error(`Unknown argument: ${key}`);
    }
  }

  return args;
}

function printHelp() {
  const usage = `
Usage:
  node scripts/generate-tts.mjs [options]

Options:
  --lang <ar|fr|all>      Track language to generate (default: all)
  --model <name>          TTS model (default: ${DEFAULT_MODEL})
  --voice <name>          TTS voice (default: ${DEFAULT_VOICE})
  --format <mp3|wav|opus> Output format (default: ${DEFAULT_FORMAT})
  --instructions <text>   Style guidance to the model
  --no-instructions       Disable style guidance
  --output-dir <path>     Output directory (default: public/assets/audio/narration)
  --transcript <path>     Transcript JSON path (default: public/transcript.json)
  --help                  Show this message
`;
  console.log(usage.trim());
}

function loadDotEnvLocal(projectRoot) {
  const envPath = path.join(projectRoot, ".env.local");
  if (!existsSync(envPath)) {
    return;
  }

  const contents = readFileSync(envPath, "utf8");
  for (const rawLine of contents.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) {
      continue;
    }

    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

async function requestSpeech({ apiKey, model, voice, format, input, instructions }) {
  const payload = {
    model,
    voice,
    input,
    format,
  };

  if (instructions) {
    payload.instructions = instructions;
  }

  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `TTS request failed (${response.status} ${response.statusText}): ${errorBody}`
    );
  }

  const bytes = await response.arrayBuffer();
  return Buffer.from(bytes);
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function main() {
  const projectRoot = process.cwd();
  const args = parseArgs(process.argv.slice(2));

  loadDotEnvLocal(projectRoot);

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY. Put it in .env.local or environment.");
  }

  const transcriptPath = path.resolve(projectRoot, args.transcript);
  const transcriptRaw = await readFile(transcriptPath, "utf8");
  const transcript = JSON.parse(transcriptRaw);

  if (!transcript.tracks || typeof transcript.tracks !== "object") {
    throw new Error("Transcript is missing tracks object.");
  }

  const requestedLangs =
    args.lang === "all"
      ? Object.keys(transcript.tracks)
      : args.lang
          .split(",")
          .map((lang) => lang.trim())
          .filter(Boolean);

  if (requestedLangs.length === 0) {
    throw new Error("No language tracks selected.");
  }

  const outputRoot = path.resolve(projectRoot, args.outputDir);
  const summary = [];

  for (const lang of requestedLangs) {
    const track = transcript.tracks[lang];
    if (!Array.isArray(track)) {
      throw new Error(`Track not found for lang "${lang}" in transcript.`);
    }

    const langDir = path.join(outputRoot, lang);
    await mkdir(langDir, { recursive: true });

    const manifest = {
      language: lang,
      model: args.model,
      voice: args.voice,
      format: args.format,
      instructions: args.instructions || null,
      generatedAt: new Date().toISOString(),
      files: [],
    };

    for (let i = 0; i < track.length; i += 1) {
      const segment = track[i];
      const text = typeof segment.text === "string" ? segment.text.trim() : "";
      if (!text) {
        continue;
      }

      const section = segment.section ? slugify(String(segment.section)) : `segment-${i + 1}`;
      const filename = `${String(i + 1).padStart(2, "0")}-${section}.${args.format}`;
      const outPath = path.join(langDir, filename);

      console.log(`Generating ${lang}/${filename} ...`);

      let audioBuffer;
      try {
        audioBuffer = await requestSpeech({
          apiKey,
          model: args.model,
          voice: args.voice,
          format: args.format,
          input: text,
          instructions: args.instructions,
        });
      } catch (error) {
        const message = String(error?.message ?? error);
        const shouldRetryWithoutInstructions =
          Boolean(args.instructions) && /instructions?/i.test(message);

        if (!shouldRetryWithoutInstructions) {
          throw error;
        }

        console.warn(
          `Retrying ${lang}/${filename} without instructions (model rejected style guidance).`
        );
        audioBuffer = await requestSpeech({
          apiKey,
          model: args.model,
          voice: args.voice,
          format: args.format,
          input: text,
          instructions: "",
        });
      }

      await writeFile(outPath, audioBuffer);

      manifest.files.push({
        index: i + 1,
        section: segment.section ?? null,
        time: segment.time ?? null,
        file: path.relative(projectRoot, outPath).replaceAll(path.sep, "/"),
        textLength: text.length,
      });
    }

    const manifestPath = path.join(langDir, "manifest.json");
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    summary.push({
      lang,
      files: manifest.files.length,
      manifest: path.relative(projectRoot, manifestPath).replaceAll(path.sep, "/"),
    });
  }

  console.log("\nDone.");
  for (const item of summary) {
    console.log(`- ${item.lang}: ${item.files} files (${item.manifest})`);
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
