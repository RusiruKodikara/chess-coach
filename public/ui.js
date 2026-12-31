// Small helpers shared by both screens.
import { say, hush, inspectCue } from './voice.js';
export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== false));
  return node;
}

/** Give a button a keyboard shortcut. */
export const keyed = (key, node) => { node.dataset.key = key; return node; };

export const bullets = (items) => el('ul', {}, ...items.map((t) => el('li', { textContent: t })));

export function card(id, ...children) {
  const node = $(id);
  const shown = children.filter(Boolean);
  node.hidden = !shown.length;
  node.replaceChildren(...shown);
  return node;
}

export async function api(path, data = {}) {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error);
  return json;
}

export function stored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export const store = (key, value) => localStorage.setItem(key, JSON.stringify(value));

export function status(text) {
  $('status').textContent = text;
}

/** A line told step by step; each step can be shown on the board. */
export function storyView(story, board) {
  if (!story) return null;
  const items = story.steps.map((step, i) => {
    const total = step.balance ? `${step.balance > 0 ? '+' : ''}${step.balance}` : '';
    const button = el('button', { className: step.you ? 'you' : 'them', onclick: () => show(i) },
      el('span', { textContent: step.text }),
      total && el('b', { className: step.balance > 0 ? 'up' : 'down', textContent: total, title: 'Material so far' }));
    return el('li', {}, button);
  });
  const mark = (i) => items.forEach((li, j) => li.classList.toggle('now', i === j));
  const frame = (step,i) => ({...step,kind:step.you?'good':'opponent',
    label:`${step.you?'You':'They'} · ${step.san}`, text:step.text+(i===story.steps.length-1?' '+story.summary:'')});
  const show = (i) => {
    if (document.body.dataset.mode==='play') {
      mark(i);
      inspectCue(frame(story.steps[i],i));
      return;
    }
    board.preview(story.steps[i].fen, story.steps[i].uci, story.steps[i].you);
    mark(i);
    hush();
    say(story.steps[i].text);
  };
  const playOut = () => {
    hush();
    if (document.body.dataset.mode==='play') {
      mark(-1);
      say(...story.steps.map(frame));
      return;
    }
    board.playOut(story.steps, (i) => {
      mark(i);
      return say(story.steps[i].text, i === story.steps.length - 1 ? story.summary : null);
    });
  };
  return el('div', { className: 'ahead' },
    el('ol', { className: 'story' }, ...items),
    el('p', { className: `summary ${story.tone}`, textContent: story.summary }),
    el('div', { className: 'actions' },
      el('button', { textContent: '▶ Play it out', onclick: playOut }),
      el('button', { textContent: 'Back to the position', onclick: () => { if (document.body.dataset.mode==='play') inspectCue(null); else { hush(); board.endPreview(); } mark(-1); } })));
}
