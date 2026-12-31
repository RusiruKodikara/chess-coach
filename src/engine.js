// Stockfish over UCI, one search at a time.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ENGINE = path.join(
  path.dirname(require.resolve('stockfish/package.json')),
  'bin/stockfish-19-lite-single.js',
);

export class Engine {
  #proc = null;
  #listener = null;
  #fail = null;
  #queue = Promise.resolve();

  #start() {
    const proc = spawn(process.execPath, [ENGINE], { stdio: ['pipe', 'pipe', 'ignore'] });
    proc.on('exit', () => {
      if (this.#proc !== proc) return;
      this.#proc = null;
      this.#fail?.(new Error('engine exited'));
    });
    createInterface({ input: proc.stdout }).on('line', (l) => this.#listener?.(l));
    this.#proc = proc;
    this.#send('uci');
  }

  #send(cmd) {
    this.#proc.stdin.write(cmd + '\n');
  }

  /**
   * Search a position. Returns lines sorted best first:
   * { move, cp, mate, pv } with scores from the side to move.
   */
  analyse(moves, { depth = 14, movetime = 1200, multipv = 1, searchmoves, fen } = {}) {
    const run = () =>
      new Promise((resolve, reject) => {
        if (!this.#proc) this.#start();
        const lines = new Map();
        const done = () => {
          clearTimeout(timer);
          this.#listener = this.#fail = null;
        };
        const timer = setTimeout(() => {
          done();
          this.quit();
          reject(new Error('engine timed out'));
        }, movetime + 15000);
        this.#fail = (err) => {
          done();
          reject(err);
        };
        this.#listener = (line) => {
          if (line.startsWith('bestmove')) {
            done();
            resolve([...lines.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]));
            return;
          }
          const m = line.match(/ multipv (\d+) score (cp|mate) (-?\d+)( lowerbound| upperbound)?.* pv (.+)$/);
          if (!m || m[4]) return;
          const pv = m[5].trim().split(' ');
          lines.set(Number(m[1]), {
            move: pv[0],
            cp: m[2] === 'cp' ? Number(m[3]) : null,
            mate: m[2] === 'mate' ? Number(m[3]) : null,
            pv,
          });
        };
        this.#send(`setoption name MultiPV value ${multipv}`);
        const from = fen ? `fen ${fen}` : 'startpos';
        this.#send(`position ${from}${moves.length ? ' moves ' + moves.join(' ') : ''}`);
        const only = searchmoves ? ` searchmoves ${searchmoves.join(' ')}` : '';
        this.#send(`go depth ${depth} movetime ${movetime}${only}`);
      });
    const result = this.#queue.then(run);
    this.#queue = result.catch(() => {});
    return result;
  }

  quit() {
    const proc = this.#proc;
    this.#proc = null;
    proc?.kill();
  }
}
