# video-studio MCP

Local MCP server (stdio, `@modelcontextprotocol/sdk`) exposing **one** video pipeline (Lemo-Opuscar + Mozhi-TTS) shared by chat + UI. `VIDEO_STUDIO_URL` (default `http://localhost:8766`).

## Run
1. Start app: `node studio/server.cjs` from `D:\engine`.
2. `cd mcp/video-studio && npm install && npm run build`.
3. Register in `opencode.json` (project root or `~/.config/opencode/opencode.json`), restart OpenCode. See `opencode.json` example in repo root.
4. `npm run build` in `mcp/video-studio` after edits; restart OpenCode.

## Tools
create_video, get_video_status, wait_for_video, cancel_video, retry_stage, list_videos, get_next_ideas, make_next.

## Test (OpenCode chat)
"Make a Hindi short about Krishna stealing butter, funny kids story" → `create_video`, then `wait_for_video`, returns file path + `get_next_ideas`.
