/**
 * Create a secret GitHub Gist to store live heartbeat JSON.
 *
 * Usage:
 *   HEARTBEAT_GIST_TOKEN=ghp_... node scripts/create-heartbeat-gist.mjs
 *
 * Save the printed gist ID as the HEARTBEAT_GIST_ID repository secret.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

const token = process.env.HEARTBEAT_GIST_TOKEN;
if (!token) {
  throw new Error("Missing HEARTBEAT_GIST_TOKEN (PAT with gist scope).");
}

const heartbeatPath = path.join(import.meta.dirname, "../public/heartbeat.json");
const content = readFileSync(heartbeatPath, "utf8");

const response = await fetch("https://api.github.com/gists", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  },
  body: JSON.stringify({
    description: "Live heartbeat for aman-godara.github.io",
    public: false,
    files: {
      "heartbeat.json": { content },
    },
  }),
});

if (!response.ok) {
  throw new Error(`Gist creation failed (${response.status}): ${await response.text()}`);
}

const gist = await response.json();
console.log("\nSecret gist created.\n");
console.log(`HEARTBEAT_GIST_ID=${gist.id}`);
console.log(`Raw URL: ${gist.files["heartbeat.json"].raw_url}`);
console.log("\nAdd HEARTBEAT_GIST_ID and HEARTBEAT_GIST_TOKEN as GitHub repository secrets.\n");
