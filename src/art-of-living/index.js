import './index.css';

// Quotes live on the `quotes` branch, refreshed weekly by .github/workflows/quotes.yml.
// Layout: meta.json -> { count, lastPostId }, quotes/<0..count-1>.json -> { text, post }.
const DATA_URL = 'https://raw.githubusercontent.com/aman-godara/aman-godara.github.io/quotes';
// t.me/s/<channel>/<post> is Telegram's "Context" view: the post among its neighbours, in the browser.
const CONTEXT_URL = 'https://t.me/s/gurudevsrisriquotes';
const LONG_TEXT = 400; // characters; longer posts (mostly Q&A) get a smaller, left-aligned style

const card = document.querySelector('.quote-card');
const textEl = document.querySelector('.quote-text');
const sourceEl = document.querySelector('.quote-source');
const linkEl = document.querySelector('.quote-link');
const button = document.querySelector('.another-button');

let count = 0;
let lastIndex = -1;

async function getJson(path) {
  const res = await fetch(`${DATA_URL}/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

// Shows the post as written, turning http(s) links into clickable links.
// Built from text nodes, never innerHTML, so post content can't inject markup.
function renderText(el, text) {
  el.replaceChildren();
  let last = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'’”]/g)) {
    el.append(text.slice(last, match.index));
    const a = document.createElement('a');
    a.href = match[0];
    a.textContent = match[0];
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    el.append(a);
    last = match.index + match[0].length;
  }
  el.append(text.slice(last));
}

function randomIndex() {
  if (count < 2) return 0;
  let i;
  do {
    i = Math.floor(Math.random() * count);
  } while (i === lastIndex);
  return i;
}

async function showRandomQuote() {
  button.disabled = true;
  card.setAttribute('aria-busy', 'true');
  try {
    if (!count) count = (await getJson('meta.json')).count;
    const index = randomIndex();
    const quote = await getJson(`quotes/${index}.json`);
    lastIndex = index;
    renderText(textEl, quote.text);
    textEl.classList.toggle('long', quote.text.length > LONG_TEXT);
    linkEl.href = `${CONTEXT_URL}/${quote.post}`;
    sourceEl.hidden = false;
  } catch (err) {
    console.error('Could not load quote', err);
    textEl.textContent = 'Could not load a quote right now. Please try again in a moment.';
    sourceEl.hidden = true;
  } finally {
    card.setAttribute('aria-busy', 'false');
    button.disabled = false;
  }
}

button.addEventListener('click', showRandomQuote);
showRandomQuote();
