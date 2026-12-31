// Navigation and on-demand board analysis.
import { setAnalysisLarge } from './analysis.js';
import { icon } from './art.js';
import { initKeys } from './keys.js';
import { board } from './board.js';
import { $, status, api, el } from './ui.js';
import { initVoice, hush, say, inspectCue } from './voice.js';
import * as play from './play.js';
import * as learn from './learn.js';

import * as openings from './openings.js';
const screens = { learn, play, openings };

function go(mode) {
  const old = document.body.dataset.screen;
  if (old === mode) return;
  if (old === 'play') setAnalysisLarge(false);
  if (old) screens[old].deactivate();
  document.body.dataset.screen = mode;
  document.body.dataset.mode = mode === 'play' ? 'play' : 'learn';
  board.show({ fen:'8/8/8/8/8/8/8/8 w' });
  window.scrollTo(0,0);
  for (const name of Object.keys(screens)) $(`tab-${name}`).setAttribute('aria-pressed', name === mode);
  status('Loading…');
  screens[mode].activate();
}

initVoice();
initKeys();
$('caption').onclick = () => inspectCue(null);
for (const name of Object.keys(screens)) $(`tab-${name}`).onclick = () => go(name);
play.init()
  .then(() => go('play'))
  .catch((err) => status(`Something went wrong: ${err.message}. Reload the page.`));

for (const item of document.querySelectorAll('[data-icon]')) item.prepend(icon(item.dataset.icon));
$('help').onclick = () => $('how').showModal();
$('flip').onclick = () => board.flip();

// The header stays out of the way until the handle is used.
const menu = $('menu');
function showMenu(open) {
  document.body.classList.toggle('menuOpen', open);
  menu.ariaExpanded = String(open);
  menu.title = menu.ariaLabel = open ? 'Hide menu' : 'Show menu';
}
menu.onclick = () => showMenu(menu.ariaExpanded !== 'true');
document.addEventListener('click', (e) => {
  if (!e.target.closest('#top') || e.target.closest('header nav button')) showMenu(false);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') showMenu(false); });

// Full screen. The button stays hidden where the browser has no support.
const full = $('fullscreen');
full.hidden = !document.fullscreenEnabled;
full.onclick = () => (document.fullscreenElement
  ? document.exitFullscreen()
  : document.documentElement.requestFullscreen()
).catch(() => status('Full screen is not available here.'));
document.addEventListener('fullscreenchange', () => {
  const on = Boolean(document.fullscreenElement);
  full.replaceChildren(icon(on ? 'shrink' : 'expand'));
  full.ariaPressed = String(on);
  full.title = full.ariaLabel = on ? 'Exit full screen' : 'Full screen';
});

const scans = [...$('scans').children];
const colors = { threats:'var(--danger)', free:'var(--neutral)', checks:'var(--opponent)' };
let scanId = 0;
function clearScan() {
  scanId++;
  for (const button of scans) button.setAttribute('aria-pressed', 'false');
  $('findings').replaceChildren();
  $('vision').hidden = !board.context;
}
$('board').addEventListener('position', clearScan);
for (const button of scans) button.onclick = async () => {
  const close = button.getAttribute('aria-pressed') === 'true';
  clearScan();
  board.update({ overlay: null });
  if (close || !board.context) return;
  const id = scanId;
  button.setAttribute('aria-pressed', 'true');
  const kind = button.dataset.icon;
  $('findings').textContent = 'Scanning…';
  try {
    const result = await api('scan', board.context);
    if (id !== scanId) return;
    const lines = result[kind === 'free' ? 'captures' : kind];
    const intro = {
      threats: 'If you passed, could they win material or mate in one?',
      free: 'Count trades on the capture square. Other replies can change the result.',
      checks: 'Can they capture, block or move the king?',
    }[kind];
    const mark = (line) => board.update({ overlay: line.uci ? [{ uci: line.uci, color: colors[kind] }] : [] });
    $('findings').replaceChildren(el('p', { textContent: intro }),
      ...lines.map(line => el('button', { textContent: line.text, onclick: () => { mark(line); hush(); say(line.text); } })));
    if (!lines.length) $('findings').append('None found.');
    board.update({ overlay: lines.filter(line => line.uci).map(line => ({ uci: line.uci, color: colors[kind] })) });
    hush();
    say(intro, lines[0]?.text || 'None found.');
  } catch (error) {
    if (id === scanId) $('findings').textContent = error.message;
  }
};
