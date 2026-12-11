# Mythora Studio

Local AI YouTube command center: one-line prompt → Gemini writes the script
and scene direction → per-language voices (Malayalam: Mozhi-TTS, Hindi: Indic
Parler-TTS, English: Kokoro) → Lemo-Opuscar renders the film → private,
approval-gated YouTube upload. Hindu-god puppet Shorts (9:16) and long
videos (16:9).

## Run

```sh
cd <engine-root>
node studio/server.cjs        # http://localhost:8766
npm test                      # engine tests
```

## Setup (local, not committed)

1. Copy `studio/.env.example` to `studio/.env` and add your keys
   (Gemini / GLM / Sarvam / HF). `.env` is git-ignored.
2. Lemo-Opuscar styles are an external checkout — not vendored in this repo:

   ```sh
   git clone https://github.com/lemomo-ai/lemo-opuscar vendor/lemo-opuscar
   ```

   Or point `LEMO_OPUSCAR_HOME` at an existing clone. Set `PLAYWRIGHT_CHROME`
   to your Chrome if using system Chrome for headless renders.
3. Voice engines are local installs (Mozhi-TTS on `E:\MalayalamTTS`, Indic
   Parler-TTS + Kokoro in their own venvs — see `studio/lib/*-tts.cjs`).
   Runtime state (`studio/data/*.json`, `studio/output/`, `studio/jobs/`)
   is git-ignored and recreated on first run.

## MCP server

`mcp/video-studio/` exposes the same pipeline to OpenCode chat
(`create_video`, `get_video_status`, `wait_for_video`, `list_videos`, …).
See `mcp/video-studio/README.md`.
