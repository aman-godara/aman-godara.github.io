// Fetches quotes from the public Telegram channel's web preview (t.me/s/<channel>)
// and stores them one file per quote, for the Art of Living page to pick from at random.
//
// Usage: node scripts/fetch-quotes.js <data-dir>
//
// <data-dir> is a checkout of the `quotes` branch:
//   meta.json          { "count": N, "lastPostId": <newest Telegram post id seen> }
//   quotes/<i>.json    { "text": "...", "post": <Telegram post id> }   for i in 0..N-1
//
// With no meta.json, the whole channel is backfilled (oldest quote = 0.json).
// Otherwise only posts newer than lastPostId are fetched and appended as N, N+1, ...
// Existing files are never renumbered, so the page can pick any index below count.
//
// Every post with text is kept exactly as written (quotes, Q&A, captions, any length, links and
// hashtags included). Only mechanical rules skip a post, nothing that judges its content:
//   - no text: images sent without a caption (the web preview shows only their file name)
//   - channel service messages, whose wording Telegram generates ("Channel photo updated", "... pinned «...»")
//   - repeats: same text as an already stored quote, ignoring links, punctuation and spacing

import fs from 'node:fs';
import path from 'node:path';

const CHANNEL = 'gurudevsrisriquotes';
const BASE_URL = `https://t.me/s/${CHANNEL}`;
const REQUEST_DELAY_MS = 700;
const MAX_PAGES = 1000; // safety stop; the full channel is ~400 pages

const dataDir = process.argv[2];
if (!dataDir) {
  console.error('Usage: node scripts/fetch-quotes.js <data-dir>');
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchPage(url) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (quotes fetcher)' } });
    if (res.ok) return res.text();
    console.warn(`HTTP ${res.status} for ${url}, retry ${attempt}`);
    await sleep(5000 * attempt);
  }
  throw new Error(`Giving up on ${url}`);
}

function htmlToText(html) {
  return html
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Returns [{ id, text }] for every post on the page; text is null for posts without text.
function parsePage(html) {
  return html
    .split('<div class="tgme_widget_message_wrap')
    .slice(1)
    .map((chunk) => {
      const id = Number((chunk.match(new RegExp(`data-post="${CHANNEL}/(\\d+)"`)) || [])[1]);
      // A reply preview can carry its own text block; the post's own text is the last one.
      const texts = [...chunk.matchAll(/<div class="tgme_widget_message_text js-message_text"[^>]*>([\s\S]*?)<\/div>/g)];
      const text = texts.length ? htmlToText(texts[texts.length - 1][1]) : null;
      return { id, text };
    })
    .filter((post) => post.id);
}

const SERVICE_MESSAGE = /^(Channel created$|Channel photo updated$|Channel name was changed to )|^.{0,80} pinned «/;

// Normalised form used to spot reposts of the same quote: links, punctuation and spacing ignored.
const dedupeKey = (text) => text.replace(/https?:\/\/\S+/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function skipReason({ text }) {
  if (!text) return 'image without text';
  if (SERVICE_MESSAGE.test(text)) return 'channel service message';
  return null;
}

// Walks back from the newest post until reaching afterId, returning posts oldest first.
async function fetchPostsAfter(afterId) {
  const posts = new Map();
  let url = BASE_URL;
  for (let page = 0; page < MAX_PAGES; page++) {
    const pagePosts = parsePage(await fetchPage(url));
    if (!pagePosts.length) break;
    for (const post of pagePosts) if (post.id > afterId) posts.set(post.id, post);
    const oldest = Math.min(...pagePosts.map((p) => p.id));
    if (page % 25 === 0) console.log(`page ${page}: down to post ${oldest}, ${posts.size} posts so far`);
    if (oldest <= afterId + 1 || oldest <= 1) break;
    url = `${BASE_URL}?before=${oldest}`;
    await sleep(REQUEST_DELAY_MS);
  }
  return [...posts.values()].sort((a, b) => a.id - b.id);
}

const metaPath = path.join(dataDir, 'meta.json');
const quotesDir = path.join(dataDir, 'quotes');
const meta = fs.existsSync(metaPath)
  ? JSON.parse(fs.readFileSync(metaPath, 'utf8'))
  : { count: 0, lastPostId: 0 };

console.log(meta.lastPostId ? `Fetching posts after ${meta.lastPostId}` : 'No meta.json: backfilling the whole channel');
const posts = await fetchPostsAfter(meta.lastPostId);

fs.mkdirSync(quotesDir, { recursive: true });
const seen = new Set();
for (let i = 0; i < meta.count; i++) {
  seen.add(dedupeKey(JSON.parse(fs.readFileSync(path.join(quotesDir, `${i}.json`), 'utf8')).text));
}

const skipped = {};
let added = 0;
for (const post of posts) {
  const { text } = post;
  const reason = skipReason(post) ?? (seen.has(dedupeKey(text)) ? 'repeat of a stored quote' : null);
  if (reason) {
    (skipped[reason] ??= []).push(post.id);
    continue;
  }
  seen.add(dedupeKey(text));
  fs.writeFileSync(path.join(quotesDir, `${meta.count}.json`), JSON.stringify({ text, post: post.id }) + '\n');
  meta.count++;
  added++;
}
if (posts.length) meta.lastPostId = posts[posts.length - 1].id;
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');

console.log(`${posts.length} new posts: ${added} added, total ${meta.count}.`);
for (const [reason, ids] of Object.entries(skipped)) {
  console.log(`Skipped ${ids.length} (${reason}): ${ids.length > 40 ? ids.slice(0, 40).join(', ') + ', ...' : ids.join(', ')}`);
}
