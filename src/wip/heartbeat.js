import { HEARTBEAT_DATA_URL } from "./heartbeat.config.js";

const POLL_INTERVAL_MS = 15_000;
const DEFAULT_BPM = 72;

function heartbeatUrl() {
  const isLocal =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  return isLocal ? "/public/heartbeat.json" : HEARTBEAT_DATA_URL;
}

function formatSampleAge(recordedAt) {
  if (!recordedAt) return null;
  const sampleTime = new Date(recordedAt);
  if (Number.isNaN(sampleTime.getTime())) return null;

  const ageSeconds = Math.round((Date.now() - sampleTime.getTime()) / 1000);
  if (ageSeconds < 0) return "just now";
  if (ageSeconds < 60) return `${ageSeconds}s ago`;
  const ageMinutes = Math.round(ageSeconds / 60);
  if (ageMinutes === 1) return "1 min ago";
  return `${ageMinutes} min ago`;
}

export function initHeartbeat() {
  const root = document.querySelector(".heartbeat");
  if (!root) return;

  const bpmEl = root.querySelector(".heartbeat-bpm");
  const statusEl = root.querySelector(".heartbeat-status");
  const heartEl = root.querySelector(".heartbeat-icon");
  const listenBtn = root.querySelector(".heartbeat-listen");

  let bpm = DEFAULT_BPM;
  let audioContext = null;
  let isListening = false;
  let beatTimer = null;
  let pollTimer = null;

  function setStatus(message) {
    if (statusEl) statusEl.textContent = message;
  }

  function setBpm(nextBpm) {
    bpm = nextBpm;
    if (bpmEl) bpmEl.textContent = String(nextBpm);
    if (heartEl) {
      heartEl.style.setProperty("--heartbeat-duration", `${(60 / nextBpm).toFixed(3)}s`);
    }
    if (isListening) scheduleBeats();
  }

  function playThump(time, volume) {
    const ctx = audioContext;
    const lubOsc = ctx.createOscillator();
    const lubGain = ctx.createGain();
    lubOsc.type = "sine";
    lubOsc.frequency.setValueAtTime(90, time);
    lubOsc.frequency.exponentialRampToValueAtTime(45, time + 0.12);
    lubGain.gain.setValueAtTime(volume, time);
    lubGain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    lubOsc.connect(lubGain).connect(ctx.destination);
    lubOsc.start(time);
    lubOsc.stop(time + 0.14);

    const dubTime = time + 0.14;
    const dubOsc = ctx.createOscillator();
    const dubGain = ctx.createGain();
    dubOsc.type = "sine";
    dubOsc.frequency.setValueAtTime(70, dubTime);
    dubOsc.frequency.exponentialRampToValueAtTime(35, dubTime + 0.1);
    dubGain.gain.setValueAtTime(volume * 0.55, dubTime);
    dubGain.gain.exponentialRampToValueAtTime(0.001, dubTime + 0.12);
    dubOsc.connect(dubGain).connect(ctx.destination);
    dubOsc.start(dubTime);
    dubOsc.stop(dubTime + 0.12);
  }

  function scheduleBeats() {
    if (beatTimer) clearInterval(beatTimer);
    if (!isListening || !audioContext) return;

    const intervalMs = (60 / bpm) * 1000;
    playThump(audioContext.currentTime + 0.05, 0.22);
    beatTimer = setInterval(() => {
      if (audioContext?.state === "suspended") {
        audioContext.resume();
      }
      playThump(audioContext.currentTime + 0.05, 0.22);
    }, intervalMs);
  }

  async function ensureAudio() {
    if (!audioContext) {
      audioContext = new AudioContext();
    }
    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }
  }

  async function toggleListening() {
    if (isListening) {
      isListening = false;
      if (beatTimer) clearInterval(beatTimer);
      beatTimer = null;
      listenBtn.textContent = "Listen";
      listenBtn.setAttribute("aria-pressed", "false");
      return;
    }

    await ensureAudio();
    isListening = true;
    listenBtn.textContent = "Stop";
    listenBtn.setAttribute("aria-pressed", "true");
    scheduleBeats();
  }

  async function refreshHeartbeat() {
    try {
      const response = await fetch(`${heartbeatUrl()}?t=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      if (typeof data.bpm === "number" && data.bpm > 0) {
        setBpm(data.bpm);
        const sampleAge = formatSampleAge(data.recordedAt);
        setStatus(sampleAge ? `Live from my Fitbit · sample ${sampleAge}` : "Live from my Fitbit");
        return;
      }

      setStatus("Waiting for a fresh Fitbit reading…");
    } catch {
      setStatus("Could not reach live heartbeat API");
    }
  }

  listenBtn?.addEventListener("click", toggleListening);
  refreshHeartbeat();
  pollTimer = setInterval(refreshHeartbeat, POLL_INTERVAL_MS);

  window.addEventListener("beforeunload", () => {
    if (beatTimer) clearInterval(beatTimer);
    if (pollTimer) clearInterval(pollTimer);
    audioContext?.close();
  });
}
