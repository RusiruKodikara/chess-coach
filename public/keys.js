// Keyboard control. A button that has a shortcut carries it in data-key, so
// pressing the key is the same as clicking whichever such button is showing.
import { $ } from './ui.js';

const usable = node => node.getClientRects().length && !node.disabled && !node.closest('[inert]');
const press = key => {
  const node = [...document.querySelectorAll(`[data-key="${CSS.escape(key)}"]`)].find(usable);
  node?.click();
  return Boolean(node);
};
const squares = () => [...$('board').querySelectorAll('.sq')];
// Using the board by key while the analysis board is enlarged returns to the game first.
const liveBoard = () => {
  if ($('board').inert && document.body.classList.contains('analysisLarge')) $('swapBoards').click();
  return !$('board').inert;
};

// Arrows move across the board as it appears on screen, flipped or not.
const STEPS = { ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1] };
function moveCursor([dx,dy]) {
  const cells = squares();
  const at = cells.indexOf(document.activeElement);
  if (at < 0) return cells.find(c => c.tabIndex === 0)?.focus();
  const x = Math.min(7, Math.max(0, at % 8 + dx));
  const y = Math.min(7, Math.max(0, Math.floor(at / 8) + dy));
  cells[y*8+x].focus();
}

// A square can also be typed, such as e then 2.
let file = '';
let timer;

function pace(by) {
  const select = $('pace');
  const to = Math.min(select.options.length-1, Math.max(0, select.selectedIndex+by));
  if (to === select.selectedIndex) return;
  select.selectedIndex = to;
  select.dispatchEvent(new Event('change'));
}

export function initKeys() {
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || $('how').open) return;
    if (e.target.matches('select, textarea, input:not([type=checkbox])')) return;
    const key = /^[a-z]$/i.test(e.key) ? (e.shiftKey ? e.key.toUpperCase() : e.key.toLowerCase()) : e.key;

    // While choosing a promotion, Q R B and N pick the piece.
    if (!$('promo').hidden && 'qrbn'.includes(key.toLowerCase())) {
      e.preventDefault();
      return $('promo').querySelector(`[aria-label="promote to ${key.toLowerCase()}"]`)?.click();
    }
    if (STEPS[key] && liveBoard()) {
      e.preventDefault();
      return moveCursor(STEPS[key]);
    }
    if (e.repeat) return;
    if (/^[a-h]$/.test(key)) {
      file = key;
      clearTimeout(timer);
      timer = setTimeout(() => { file = ''; }, 2000);
      return;
    }
    const typed = file;
    file = '';
    if (typed && /^[1-8]$/.test(key)) {
      const cell = squares().find(c => c.dataset.square === typed+key);
      e.preventDefault();
      if (!cell || !liveBoard()) return;
      cell.focus();
      return cell.click();
    }
    const run = {
      '?': () => $('help').click(),
      '/': () => usable($('filter')) && $('filter').focus(),
      '-': () => pace(-1),
      '=': () => pace(1),
      G: () => {
        press('G');
        if (usable($('support'))) $('support').focus({ preventScroll:true });
      },
    }[key];
    if (run) {
      e.preventDefault();
      run();
    } else if (press(key === 'Backspace' ? 'u' : key)) e.preventDefault();
  });
}
