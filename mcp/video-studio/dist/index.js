#!/usr/bin/env node
/* MCP server: local video studio (Lemo-Opuscar + Mozhi-TTS) over stdio. */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
const BASE = (process.env.VIDEO_STUDIO_URL || "http://localhost:8766").replace(/\/+$/, "");
function text(s) { return { content: [{ type: "text", text: s }] }; }
function err(msg) { return { content: [{ type: "text", text: `Error: ${msg}` }], isError: true }; }
async function api(path, init) {
    let res;
    try {
        res = await fetch(BASE + path, init);
    }
    catch {
        throw new Error(`App not running at ${BASE}. Start the studio (node studio/server.cjs) and set VIDEO_STUDIO_URL.`);
    }
    const body = await res.text();
    let json = null;
    try {
        json = body ? JSON.parse(body) : null;
    }
    catch { /* raw */ }
    if (!res.ok)
        throw new Error(`HTTP ${res.status}: ${(json && (json.error || json.message)) || body.slice(0, 300)}`);
    return json;
}
const post = (path, body) => api(path, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(body) });
const get = (path) => api(path);
function fmtJob(j) {
    if (!j)
        return "no job";
    const out = j.result ? `\nOutput: ${j.result.url || ""} ${j.result.name || ""}`.trimEnd() : "";
    const file = j.result?.file || j.file || "";
    return `job_id=${j.id || j.job_id || ""} state=${j.state || "?"} progress=${j.progress ?? 0}% stage=${j.stage || ""}` +
        (j.error ? `\nerror: ${j.error}` : "") + out + (file ? `\nfile: ${file}` : "");
}
const TOOLS = [
    { name: "create_video", description: "Create a video from one line. Returns job_id immediately.",
        inputSchema: { type: "object", properties: { prompt: { type: "string" }, format: { type: "string", enum: ["shorts", "video"] }, language: { type: "string", enum: ["hi", "en", "ml"] }, profile: { type: "string" }, series_mode: { type: "boolean" } }, required: ["prompt"] } },
    { name: "get_video_status", description: "Current stage, percent, errors, output file + preview URL.",
        inputSchema: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"] } },
    { name: "wait_for_video", description: "Poll until done/error/timeout.",
        inputSchema: { type: "object", properties: { job_id: { type: "string" }, timeout_s: { type: "number" } }, required: ["job_id"] } },
    { name: "cancel_video", description: "Cancel a job.",
        inputSchema: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"] } },
    { name: "retry_stage", description: "Retry only the failed stage.",
        inputSchema: { type: "object", properties: { job_id: { type: "string" }, stage: { type: "string" } }, required: ["job_id", "stage"] } },
    { name: "list_videos", description: "History of past videos.",
        inputSchema: { type: "object", properties: { limit: { type: "number" } } } },
    { name: "get_next_ideas", description: "Fresh next-video ideas (never repeating history).",
        inputSchema: { type: "object", properties: { count: { type: "number" }, language: { type: "string", enum: ["hi", "en", "ml"] } } } },
    { name: "make_next", description: "Start creation from a next idea (index or text).",
        inputSchema: { type: "object", properties: { idea_index: { type: "number" }, idea_text: { type: "string" }, format: { type: "string", enum: ["shorts", "video"] }, language: { type: "string", enum: ["hi", "en", "ml"] }, series_mode: { type: "boolean" } } } },
];
async function call(name, args) {
    const a = args || {};
    switch (name) {
        case "create_video": {
            if (!a.prompt || typeof a.prompt !== "string")
                return err("prompt is required (one line)");
            const format = a.format === "video" ? "video" : a.format === "shorts" ? "shorts" : undefined;
            const language = ["hi", "en", "ml"].includes(a.language) ? a.language : undefined;
            const body = { prompt: a.prompt, customScript: a.prompt, title: a.prompt.slice(0, 60), mode: format || "shorts", lang: language || "en", ttsEngine: "mozhi", seriesMode: !!a.series_mode, composition: { filmStyle: "", videoModel: "lemo-opuscar", fps: 30 } };
            if (a.profile)
                body.profile = a.profile;
            else
                body.profile = format === "video" ? "youtube-long" : "youtube-shorts";
            const r = await post("/api/generate", body);
            const id = r.id || r.job_id || r.jobId;
            return text(`Started. job_id=${id}\nProgress: get_video_status or wait_for_video. Lemo-Opuscar + Mozhi-TTS.`);
        }
        case "get_video_status": {
            if (!a.job_id)
                return err("job_id required");
            const j = await get(`/api/job/${encodeURIComponent(a.job_id)}`);
            return text(fmtJob(j));
        }
        case "wait_for_video": {
            if (!a.job_id)
                return err("job_id required");
            const timeout = (Number(a.timeout_s) || 300) * 1000;
            const start = Date.now();
            let last = "";
            while (Date.now() - start < timeout) {
                const j = await get(`/api/job/${encodeURIComponent(a.job_id)}`);
                last = fmtJob(j);
                if (["done", "error", "cancelled"].includes(j.state))
                    return text(last);
                await new Promise(r => setTimeout(r, 1500));
            }
            return text(`timeout after ${a.timeout_s || 300}s\nlast: ${last}`);
        }
        case "cancel_video": {
            if (!a.job_id)
                return err("job_id required");
            await post(`/api/cancel/${encodeURIComponent(a.job_id)}`, {});
            return text(`Cancelled ${a.job_id}.`);
        }
        case "retry_stage": {
            if (!a.job_id || !a.stage)
                return err("job_id and stage required");
            await post("/api/retry-stage", { job_id: a.job_id, stage: a.stage });
            return text(`Retrying stage '${a.stage}' for ${a.job_id}.`);
        }
        case "list_videos": {
            const limit = Number(a.limit) || 20;
            const outs = await get("/api/outputs");
            const list = (Array.isArray(outs) ? outs : []).slice(0, limit);
            return text(list.length ? list.map((o) => `${o.name}\n  ${BASE}${o.url} size=${o.size}`).join("\n") : "No videos yet.");
        }
        case "get_next_ideas": {
            const count = Number(a.count) || 5;
            const language = ["hi", "en", "ml"].includes(a.language) ? a.language : undefined;
            const r = await post("/api/ideas", { language: language || "en", format: "auto", count, refresh: true });
            const ideas = (r.ideas || []).slice(0, count);
            return text(ideas.length ? ideas.map((i, n) => `${n}. ${i.topic || i.title}`).join("\n") : "No ideas.");
        }
        case "make_next": {
            let prompt = a.idea_text || "";
            if (!prompt) {
                const r = await post("/api/ideas", { language: a.language || "en", format: "auto", count: 5, refresh: true });
                const i = (r.ideas || [])[Number(a.idea_index) || 0];
                if (!i)
                    return err("no idea at that index");
                prompt = i.topic || i.title || "";
            }
            return call("create_video", { prompt, format: a.format, language: a.language, series_mode: a.series_mode });
        }
        default: return err(`unknown tool: ${name}`);
    }
}
const server = new Server({ name: "video-studio", version: "1.0.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
server.setRequestHandler(CallToolRequestSchema, async (req) => { try {
    return await call(req.params.name, req.params.arguments);
}
catch (e) {
    return err(String(e?.message || e));
} });
async function main() { const transport = new StdioServerTransport(); await server.connect(transport); }
main().catch((e) => { console.error("MCP server failed:", e); process.exit(1); });
