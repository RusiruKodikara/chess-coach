// Speaks the coach's words, a sentence at a time so the first one starts soon.
import { $, stored, store } from './ui.js';

const audio = new Audio();
let turn = 0;          // bumped to silence everything queued before
let queue = Promise.resolve();
let last = [];         // what "Say again" repeats
let finish = null;

const enabled = () => $('voice').checked;

async function fetchSpeech(text) {
  const res = await fetch('/api/speak', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error('voice is unavailable');
  return URL.createObjectURL(await res.blob());
}

function playUrl(url) {
  return new Promise((resolve) => {
    finish = () => {
      finish = null;
      audio.onended = audio.onerror = null;
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onended = audio.onerror = finish;
    audio.src = url;
    // Browsers refuse sound until the page has been clicked.
    audio.play().catch(() => finish?.());
  });
}

async function read(sentences, mine) {
  let coming = null;
  for (let i = 0; i < sentences.length && mine === turn; i++) {
    const current = coming ?? fetchSpeech(sentences[i]);
    // Prepare the next sentence while this one plays.
    coming = sentences[i + 1] ? fetchSpeech(sentences[i + 1]) : null;
    coming?.catch(() => {});
    try {
      const url = await current;
      if (mine !== turn) return URL.revokeObjectURL(url);
      $('voice-note').textContent = '';
      await playUrl(url);
    } catch {
      $('voice-note').textContent = 'Voice unavailable';
      return;
    }
  }
}

export function hush() {
  turn++;
  last = [];
  queue = Promise.resolve();
  audio.pause();
  finish?.();
}

/** Add to what is being said. Resolves when these words have been spoken. */
export function say(...texts) {
  const sentences = texts
    .filter(Boolean)
    // A long list of moves is for reading, not listening.
    .map((t) => t.replace(/(material|checkmate in \d+): [^.]*\./, '$1.').trim())
    .map((t) => (/[.!?]$/.test(t) ? t : `${t}.`))
    .flatMap((t) => t.split(/(?<=[.!?])\s+/))
    .map((t) => t.slice(0, 600));
  last.push(...sentences);
  if (!enabled()) return Promise.resolve();
  const mine = turn;
  queue = queue.then(() => read(sentences, mine));
  return queue;
}

export function initVoice() {
  $('voice').checked = stored('voice', true);
  $('voice').onchange = () => {
    store('voice', $('voice').checked);
    if (!$('voice').checked) {
      turn++;
      audio.pause();
      finish?.();
    }
  };
  $('again').onclick = () => {
    const words = last;
    hush();
    say(...words);
  };
}
