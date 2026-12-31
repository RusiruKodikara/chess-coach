// Turns the coach's text into speech: notation into words, then Kokoro.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PIECE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };
const square = (s) => `${s[0].toUpperCase()} ${s[1]}`;
const SAN = /\b(O-O-O|O-O|(?:[KQRBN][a-h]?[1-8]?x?|[a-h]x)?[a-h][1-8](?:=[QRBN])?)(?![\w-])([+#])?/g;

function sayMove(move, mark) {
  let words;
  if (move.startsWith('O-O')) words = move === 'O-O' ? 'castles king side' : 'castles queen side';
  else {
    const [, piece, from, takes, to, promo] = move.match(/^([KQRBN])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([QRBN]))?$/);
    words = [
      piece && PIECE[piece],
      from && (from.length === 2 ? square(from) : from.toUpperCase()),
      takes && 'takes',
      square(to),
      promo && `promotes to ${PIECE[promo]}`,
    ].filter(Boolean).join(' ');
  }
  return words + (mark === '+' ? ', check' : mark === '#' ? ', checkmate' : '');
}

/** "Nxd7+" reads as "knight takes D 7, check". */
export const spoken = (text) => text
  .replace(SAN, (_, move, mark) => sayMove(move, mark))
  .replace(/[()]/g, ',')
  .replace(/\s+([,.:])/g, '$1')
  .replace(/,([.:])/g, '$1');

export class Voice {
  #worker = null;
  #waiting = new Map();
  #cache = new Map();
  #nextId = 0;

  #start() {
    if (this.#worker) return this.#worker;
    const worker = fork(fileURLToPath(new URL('./voice-worker.js', import.meta.url)), [], {
      serialization: 'advanced',
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    worker.on('message', ({ id, wav, error }) => {
      const job = this.#waiting.get(id);
      if (!job) return;
      this.#waiting.delete(id);
      if (error) job.reject(new Error(error));
      else job.resolve(Buffer.from(wav));
    });
    const gone = () => {
      if (this.#worker !== worker) return;
      this.#worker = null;
      for (const job of this.#waiting.values()) job.reject(new Error('voice is unavailable'));
      this.#waiting.clear();
    };
    worker.on('exit', gone);
    worker.on('error', gone);
    this.#worker = worker;
    return worker;
  }

  /** Load the model ahead of the first sentence. */
  warm() {
    this.#start();
  }

  /** WAV bytes for a sentence. */
  say(text) {
    const words = spoken(text);
    let wav = this.#cache.get(words);
    if (wav) return wav;
    const worker = this.#start();
    const id = ++this.#nextId;
    wav = new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject });
      worker.send({ id, text: words });
    });
    this.#cache.set(words, wav);
    wav.catch(() => this.#cache.delete(words));
    if (this.#cache.size > 200) this.#cache.delete(this.#cache.keys().next().value);
    return wav;
  }

  quit() {
    const worker = this.#worker;
    this.#worker = null;
    worker?.kill();
  }
}
