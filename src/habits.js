// Remembers which kinds of mistakes keep happening, across games.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

export const THEMES = {
  'hung-piece': ['Leaving pieces unprotected', 'Before moving, ask: what can they capture after this?'],
  'allowed-mate': ['Allowing checkmate', 'Check every enemy check before you move.'],
  'missed-mate': ['Missing checkmate', 'Look at every check you can give.'],
  'walked-into-tactic': ['Walking into forks and pins', 'Look where their knights and queen can jump next.'],
  'lost-material': ['Losing material in exchanges', 'Count attackers and defenders before trading.'],
  'missed-win': ['Missing free material', 'Scan their pieces for ones with no defender.'],
  opening: ['Opening habits', 'Centre, knights and bishops, castle. Queen later.'],
  positional: ['Drifting positions', 'Improve your worst piece.'],
};

export class Habits {
  #queue = Promise.resolve();

  constructor(file) {
    this.file = file;
  }

  async #read() {
    try {
      return JSON.parse(await readFile(this.file, 'utf8'));
    } catch (err) {
      if (err.code === 'ENOENT') return {};
      throw err;
    }
  }

  add(theme, delta = 1) {
    if (!Object.hasOwn(THEMES, theme)) return this.#queue;
    this.#queue = this.#queue.catch(() => {}).then(async () => {
      const counts = await this.#read();
      counts[theme] = Math.max(0, (counts[theme] ?? 0) + delta);
      await mkdir(path.dirname(this.file), { recursive: true });
      await writeFile(this.file, JSON.stringify(counts, null, 2));
    });
    return this.#queue;
  }

  async summary() {
    await this.#queue.catch(() => {});
    return Object.entries(await this.#read())
      .filter(([t, n]) => n > 0 && Object.hasOwn(THEMES, t))
      .sort((a, b) => b[1] - a[1])
      .map(([t, count]) => ({ theme: t, title: THEMES[t][0], tip: THEMES[t][1], count }));
  }
}
