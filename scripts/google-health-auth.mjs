/**
 * One-time Google Health OAuth setup for personal heartbeat sync.
 *
 * Usage:
 *   GOOGLE_HEALTH_CLIENT_ID=... GOOGLE_HEALTH_CLIENT_SECRET=... node scripts/google-health-auth.mjs
 *
 * Google Cloud setup (once):
 *   1. https://developers.google.com/health/setup
 *   2. Enable Google Health API
 *   3. Create OAuth client (Web application), redirect URI: https://www.google.com
 *   4. Audience → add your Google account as a test user
 *   5. Data Access → add googlehealth.health_metrics_and_measurements.readonly
 */

import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const REDIRECT_URI = "https://www.google.com";
const SCOPE = "https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly";

const clientId = process.env.GOOGLE_HEALTH_CLIENT_ID;
const clientSecret = process.env.GOOGLE_HEALTH_CLIENT_SECRET;

function requireEnv(name, value) {
  if (!value) {
    throw new Error(`Missing ${name}. Export it before running this script.`);
  }
}

function buildAuthUrl() {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: SCOPE,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

async function exchangeCode(code) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: REDIRECT_URI,
    }),
  });

  if (!response.ok) {
    throw new Error(`Token exchange failed (${response.status}): ${await response.text()}`);
  }

  return response.json();
}

async function main() {
  requireEnv("GOOGLE_HEALTH_CLIENT_ID", clientId);
  requireEnv("GOOGLE_HEALTH_CLIENT_SECRET", clientSecret);

  const rl = createInterface({ input, output });

  console.log("\nGoogle Health OAuth setup\n");
  console.log("1. Open this URL in your browser and sign in with the Google account linked to your Fitbit:\n");
  console.log(buildAuthUrl());
  console.log("\n2. After approving access, Google redirects to google.com.");
  console.log("   Copy the full redirect URL from your browser address bar.\n");

  const redirectUrl = await rl.question("Paste the full redirect URL (or just the code= value): ");
  rl.close();

  const codeMatch = redirectUrl.match(/[?&]code=([^&]+)/);
  const code = codeMatch ? decodeURIComponent(codeMatch[1]) : redirectUrl.trim();

  if (!code) {
    throw new Error("Could not find authorization code in your input.");
  }

  const tokens = await exchangeCode(code);

  if (!tokens.refresh_token) {
    throw new Error(
      "No refresh token returned. Revoke app access at https://myaccount.google.com/permissions and run again.",
    );
  }

  console.log("\nSuccess. Add these GitHub repository secrets:\n");
  console.log(`  GOOGLE_HEALTH_CLIENT_ID=${clientId}`);
  console.log("  GOOGLE_HEALTH_CLIENT_SECRET=<your client secret>");
  console.log(`  GOOGLE_HEALTH_REFRESH_TOKEN=${tokens.refresh_token}`);
  console.log("\nThen create the heartbeat gist:");
  console.log("  HEARTBEAT_GIST_TOKEN=ghp_... node scripts/create-heartbeat-gist.mjs");
  console.log("\nAdd the printed gist ID as HEARTBEAT_GIST_ID, and reuse the same PAT as HEARTBEAT_GIST_TOKEN.");
  console.log("Update src/wip/heartbeat.config.js with the gist raw URL.");
  console.log("\nThe heartbeat-sync workflow will fetch from Google Health every 2 minutes.");
  console.log("\nNote: while your OAuth app is in Testing mode, refresh tokens expire after 7 days.");
  console.log("Publish the app in Google Cloud when you're ready for long-lived tokens.\n");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
