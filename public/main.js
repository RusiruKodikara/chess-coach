// Switches between the Learn and Play screens.
import { $, stored, store, status } from './ui.js';
import { initVoice } from './voice.js';
import * as play from './play.js';
import * as learn from './learn.js';

const screens = { learn, play };

function go(mode) {
  const old = document.body.dataset.mode;
  if (old) screens[old].deactivate();
  document.body.dataset.mode = mode;
  store('mode', mode);
  for (const name of Object.keys(screens)) $(`tab-${name}`).setAttribute('aria-pressed', name === mode);
  status('Loading…');
  screens[mode].activate();
}

initVoice();
for (const name of Object.keys(screens)) $(`tab-${name}`).onclick = () => go(name);
play.init()
  .then(() => go(screens[stored('mode', 'learn')] ? stored('mode', 'learn') : 'learn'))
  .catch((err) => status(`Something went wrong: ${err.message}. Reload the page.`));
