/**
 * Push heartbeat.json to the configured secret gist.
 * Called by GitHub Actions after syncing from Google Health.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fetchHeartbeat } from "./sync-google-health-heartbeat.mjs";

const gistId = process.env.HEARTBEAT_GIST_ID;
const token = process.env.HEARTBEAT_GIST_TOKEN;

if (!gistId) throw new Error("Missing HEARTBEAT_GIST_ID.");
if (!token) throw new Error("Missing HEARTBEAT_GIST_TOKEN.");

const heartbeat = await fetchHeartbeat();
const content = `${JSON.stringify(heartbeat, null, 2)}\n`;

const outputPath = path.join(import.meta.dirname, "../public/heartbeat.json");
writeFileSync(outputPath, content);

const response = await fetch(`https://api.github.com/gists/${gistId}`, {
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  },
  body: JSON.stringify({
    files: {
      "heartbeat.json": { content },
    },
  }),
});

if (!response.ok) {
  throw new Error(`Gist update failed (${response.status}): ${await response.text()}`);
}

console.log(`Updated gist ${gistId}: ${heartbeat.bpm ?? "unavailable"} BPM`);
