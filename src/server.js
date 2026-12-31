// Local web server: static files plus a small JSON API.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { Engine } from './engine.js';
import { Coach, state, BadRequest, replay, drill } from './coach.js';
import { Habits } from './habits.js';
import { PRACTICE, BOOK } from './openings.js';
import { Voice } from './speech.js';
import { Chess } from 'chess.js';
import { scan } from './tactics.js';
import { route, findExercise } from './lessons.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const FILES = {
  '/': ['index.html', 'text/html'],
  '/chess.js': ['../node_modules/chess.js/dist/esm/chess.js', 'text/javascript'],
  '/analysis.js': ['analysis.js', 'text/javascript'],
  '/art.js': ['art.js', 'text/javascript'],
  '/openings.js': ['openings.js', 'text/javascript'],
  '/keys.js': ['keys.js', 'text/javascript'],
  '/main.js': ['main.js', 'text/javascript'],
  '/ui.js': ['ui.js', 'text/javascript'],
  '/voice.js': ['voice.js', 'text/javascript'],
  '/pieces3d.js': ['pieces3d.js', 'text/javascript'],
  '/three.module.min.js': ['../node_modules/three/build/three.module.min.js', 'text/javascript'],
  '/three.core.min.js': ['../node_modules/three/build/three.core.min.js', 'text/javascript'],
  '/board.js': ['board.js', 'text/javascript'],
  '/play.js': ['play.js', 'text/javascript'],
  '/learn.js': ['learn.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
};

async function body(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new BadRequest('expected JSON');
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 20000) throw new BadRequest('too large');
  }
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw new BadRequest('bad JSON');
  }
}

export function createApp({ engine = new Engine(), habitsFile = path.join(root, 'data/habits.json'), voice = new Voice() } = {}) {
  const coach = new Coach(engine);
  const habits = new Habits(habitsFile);

  const api = {
    '/api/scan': (b) => {
      if (!b.id) return scan(replay(b.moves));
      const exercise = findExercise(b.id);
      if (!exercise) throw new BadRequest('unknown exercise');
      return scan(new Chess(exercise.fen));
    },
    '/api/book': (b) => b.name ? { steps: drill(BOOK.find(e => e.name === b.name)) } : { book: BOOK },
    '/api/state': (b) => state(b.moves, b.opening, b.player),
    '/api/preview': (b) => coach.preview(b),
    '/api/plan': async (b) => ({ plan: await coach.plan(b.moves ?? [], b.opening) }),
    '/api/advise': (b) => coach.advise(b.moves ?? [], b.opening),
    '/api/judge': async (b) => {
      const verdict = await coach.judge(b.moves ?? [], b.move, b.opening);
      if (verdict.theme) await habits.add(verdict.theme);
      return verdict;
    },
    '/api/reply': (b) => coach.reply(b.moves ?? [], b.level, b.opening),
    '/api/lessons': () => ({ lessons: route() }),
    '/api/try': (b) => coach.tryExercise(b.id, b.move),
    '/api/answer': (b) => coach.answer(b.id),
    '/api/habits': async () => ({ habits: await habits.summary(), practice: PRACTICE }),
  };

  const server = createServer(async (req, res) => {
    const send = (status, type, data) => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(data);
    };
    try {
      // Only answer to local names, so other websites cannot reach the API.
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) return send(403, 'text/plain', 'forbidden');
      const url = req.url.split('?')[0];
      if (req.method === 'POST' && url === '/api/speak') {
        const { text } = await body(req);
        if (typeof text !== 'string' || !text.trim() || text.length > 600) throw new BadRequest('bad text');
        return send(200, 'audio/wav', await voice.say(text));
      }
      if (req.method === 'POST' && Object.hasOwn(api, url))
        return send(200, 'application/json', JSON.stringify(await api[url](await body(req))));
      if (req.method === 'GET' && Object.hasOwn(FILES, url)) {
        const [file, type] = FILES[url];
        return send(200, `${type}; charset=utf-8`, await readFile(path.join(root, 'public', file)));
      }
      send(404, 'text/plain', 'not found');
    } catch (err) {
      const status = err instanceof BadRequest ? 400 : 500;
      if (status === 500) console.error(err);
      send(status, 'application/json', JSON.stringify({ error: err.message }));
    }
  });
  server.on('listening', () => voice.warm?.());
  server.on('close', () => {
    engine.quit();
    voice.quit?.();
  });
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, '127.0.0.1', () => console.log(`Chess coach: http://localhost:${port}`));
}
