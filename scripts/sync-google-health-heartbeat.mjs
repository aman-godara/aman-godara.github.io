/**
 * Fetch latest heart rate from Google Health API (Fitbit data).
 * Used by the GitHub Actions cron and for local testing.
 *
 * Env: GOOGLE_HEALTH_CLIENT_ID, GOOGLE_HEALTH_CLIENT_SECRET, GOOGLE_HEALTH_REFRESH_TOKEN
 */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = import.meta.dirname;
const OUTPUT_PATH = path.join(__dirname, "../public/heartbeat.json");
const HEART_RATE_LIST_URL =
  "https://health.googleapis.com/v4/users/me/dataTypes/heart-rate/dataPoints?pageSize=50";
const RESTING_HEART_RATE_LIST_URL =
  "https://health.googleapis.com/v4/users/me/dataTypes/daily-resting-heart-rate/dataPoints?pageSize=1";

const clientId = process.env.GOOGLE_HEALTH_CLIENT_ID;
const clientSecret = process.env.GOOGLE_HEALTH_CLIENT_SECRET;
const refreshToken = process.env.GOOGLE_HEALTH_REFRESH_TOKEN;

function requireEnv(name, value) {
  if (!value) {
    throw new Error(`Missing ${name}. Run "node scripts/google-health-auth.mjs" first.`);
  }
}

requireEnv("GOOGLE_HEALTH_CLIENT_ID", clientId);
requireEnv("GOOGLE_HEALTH_CLIENT_SECRET", clientSecret);
requireEnv("GOOGLE_HEALTH_REFRESH_TOKEN", refreshToken);

async function refreshAccessToken() {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    throw new Error(`Google token refresh failed (${response.status}): ${await response.text()}`);
  }

  return response.json();
}

function parseBpm(value) {
  const bpm = Number.parseInt(String(value), 10);
  return Number.isFinite(bpm) && bpm > 0 ? bpm : null;
}

function latestBpmFromHeartRatePoints(payload) {
  for (const point of payload?.dataPoints ?? []) {
    const bpm = parseBpm(point?.heartRate?.beatsPerMinute);
    if (bpm) {
      const sampleTime = point.heartRate?.sampleTime;
      return {
        bpm,
        recordedAt: sampleTime?.physicalTime ?? sampleTime?.civilTime ?? null,
      };
    }
  }
  return null;
}

function latestBpmFromRestingPoints(payload) {
  for (const point of payload?.dataPoints ?? []) {
    const bpm = parseBpm(point?.dailyRestingHeartRate?.beatsPerMinute);
    if (bpm) {
      const date = point?.dailyRestingHeartRate?.date;
      return {
        bpm,
        recordedAt: date
          ? `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`
          : null,
      };
    }
  }
  return null;
}

async function fetchJson(url, accessToken) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Google Health request failed (${response.status}): ${await response.text()}`);
  }

  return response.json();
}

async function fetchLatestHeartRate(accessToken) {
  const heartRatePayload = await fetchJson(HEART_RATE_LIST_URL, accessToken);
  const latest = latestBpmFromHeartRatePoints(heartRatePayload);
  if (latest) return latest;

  const restingPayload = await fetchJson(RESTING_HEART_RATE_LIST_URL, accessToken);
  return latestBpmFromRestingPoints(restingPayload);
}

export async function fetchHeartbeat() {
  const { access_token: accessToken } = await refreshAccessToken();
  const latest = await fetchLatestHeartRate(accessToken);

  return {
    bpm: latest?.bpm ?? null,
    updatedAt: new Date().toISOString(),
    source: "google-health",
    recordedAt: latest?.recordedAt ?? null,
  };
}

async function main() {
  const heartbeat = await fetchHeartbeat();
  writeFileSync(OUTPUT_PATH, `${JSON.stringify(heartbeat, null, 2)}\n`);
  console.log(`Wrote heartbeat: ${heartbeat.bpm ?? "unavailable"} BPM`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
