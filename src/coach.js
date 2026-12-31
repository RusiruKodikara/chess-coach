// The three things the game asks for: look at a position, judge a move, reply.
import { Chess } from 'chess.js';
import { uciOf, parseUci, sanLine, exchange } from './tactics.js';
import { bookInfo } from './openings.js';
import {
  ideas, watchOut, gradeMove, explainMistake, principles, winChance, scoreText, BAD,
} from './explain.js';
import { narrate, planFor } from './story.js';
import { findExercise, meetsGoal, solutions } from './lessons.js';

export class BadRequest extends Error {}

/** Rebuild a game from UCI moves (the client holds the move list). */
export function replay(moves = []) {
  if (!Array.isArray(moves) || moves.length > 1000) throw new BadRequest('bad move list');
  const chess = new Chess();
  for (const u of moves) {
    if (typeof u !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)) throw new BadRequest('bad move');
    try {
      chess.move(parseUci(u));
    } catch {
      throw new BadRequest(`illegal move ${u}`);
    }
  }
  return chess;
}

function result(chess) {
  if (chess.isCheckmate()) return { over: true, winner: chess.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' };
  if (chess.isStalemate()) return { over: true, winner: null, reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { over: true, winner: null, reason: 'not enough material' };
  if (chess.isThreefoldRepetition()) return { over: true, winner: null, reason: 'repetition' };
  if (chess.isDraw()) return { over: true, winner: null, reason: 'fifty-move rule' };
  return { over: false };
}

/** Plain facts about a position, no engine needed. */
export function state(moves, preferred) {
  const chess = replay(moves);
  const book = bookInfo(chess.history(), preferred);
  return {
    fen: chess.fen(),
    turn: chess.turn(),
    check: chess.inCheck(),
    history: chess.history(),
    legal: chess.moves({ verbose: true }).map(uciOf),
    opening: { name: book.name, idea: book.idea },
    ...result(chess),
  };
}

const whiteSign = (chess) => (chess.turn() === 'w' ? 1 : -1);
const evalOf = (chess, line) => ({
  text: scoreText(line, whiteSign(chess)),
  white: Math.round(chess.turn() === 'w' ? winChance(line) : 100 - winChance(line)),
});

export class Coach {
  constructor(engine) {
    this.engine = engine;
  }

  #search(moves) {
    return this.engine.analyse(moves, { multipv: 3, depth: 15, movetime: 1500 });
  }

  /** Suggested moves and warnings for the side to move. */
  async advise(moves, preferred) {
    const chess = replay(moves);
    if (result(chess).over) return { suggestions: [], warnings: [] };
    const lines = await this.#search(moves);
    const book = bookInfo(chess.history(), preferred);
    const describe = (line) => {
      const san = sanLine(chess, [line.move])[0];
      const entry = book.next.find((n) => n.san === san.replace(/[+#]/g, ''));
      const why = ideas(chess, line.move);
      if (entry) why.unshift(`Book move (${entry.name}). ${entry.idea}`);
      return {
        uci: line.move,
        san,
        why: why.slice(0, 3),
        line: sanLine(chess, line.pv, 5),
        score: scoreText(line, whiteSign(chess)),
        chance: Math.round(winChance(line)),
      };
    };
    const suggestions = lines.map(describe);

    // While practising an opening, put its move first if the engine agrees it is sound.
    const wanted = preferred && book.next.find((n) => n.name === preferred);
    if (wanted) {
      const uci = uciOf(chess.moves({ verbose: true }).find((m) => m.san.replace(/[+#]/g, '') === wanted.san));
      const [line] = await this.engine.analyse(moves, { searchmoves: [uci], depth: 14, movetime: 800 });
      if (winChance(lines[0]) - winChance(line) < 10) {
        const at = suggestions.findIndex((s) => s.uci === uci);
        if (at >= 0) suggestions.splice(at, 1);
        suggestions.unshift(describe(line));
        suggestions.length = Math.min(suggestions.length, 3);
      }
    }
    const top = lines.find((l) => l.move === suggestions[0].uci) ??
      { ...lines[0], pv: [suggestions[0].uci] };
    return {
      suggestions,
      story: narrate(chess, top),
      avoid: await this.#avoid(moves, chess),
      plan: planFor(chess),
      warnings: watchOut(chess),
      eval: evalOf(chess, lines[0]),
    };
  }

  /** Moves that look attractive here but lose, with the reply that punishes them. */
  async #avoid(moves, chess) {
    const legal = chess.moves({ verbose: true });
    const all = await this.engine.analyse(moves, { multipv: Math.min(legal.length, 64), depth: 8, movetime: 900 });
    if (!all.length) return [];
    const top = winChance(all[0]);
    // Captures and checks tempt most, then piece moves.
    const appeal = (m) => (m.captured ? 3 : 0) + (m.san.includes('+') ? 2 : 0) + ('nbrq'.includes(m.piece) ? 1 : 0);
    return all
      .filter((l) => top - winChance(l) >= 15 && l.pv.length > 1)
      .map((line) => ({ line, move: legal.find((m) => uciOf(m) === line.move) }))
      .sort((a, b) => appeal(b.move) - appeal(a.move))
      .slice(0, 2)
      .map(({ line, move }) => ({ san: move.san, story: narrate(chess, line) }));
  }

  /** Check a lesson answer, showing where the move leads. */
  async tryExercise(id, uci) {
    const exercise = findExercise(id);
    if (!exercise) throw new BadRequest('unknown exercise');
    const chess = new Chess(exercise.fen);
    if (!chess.moves({ verbose: true }).some((m) => uciOf(m) === uci)) throw new BadRequest('illegal move');
    const correct = meetsGoal(exercise, uci);
    const after = new Chess(exercise.fen);
    after.move(parseUci(uci));
    // A finished game has nothing left to search.
    const [line] = after.isGameOver()
      ? [{ pv: [uci] }]
      : await this.engine.analyse([], { fen: exercise.fen, searchmoves: [uci], depth: 12, movetime: 800 });
    const story = narrate(chess, line);
    return {
      correct,
      san: sanLine(chess, [uci])[0],
      title: correct ? 'Correct!' : story.tone === 'bad' ? 'That was a stupid move' : 'Not the move this is looking for',
      reason: correct ? exercise.explain : story.tone === 'bad'
        ? 'Follow the moves below to see what it costs you.'
        : 'Nothing is lost at once, but the chance is gone. Look again at the task.',
      story,
    };
  }

  answer(id) {
    const exercise = findExercise(id);
    if (!exercise) throw new BadRequest('unknown exercise');
    const [uci] = solutions(exercise);
    return { uci, san: sanLine(new Chess(exercise.fen), [uci])[0], reason: exercise.explain };
  }

  /** Grade the move the user just played from the position after `moves`. */
  async judge(moves, uci, preferred) {
    const chess = replay(moves);
    replay([...moves, uci]);
    const lines = await this.#search(moves);
    const best = lines[0];
    const played =
      lines.find((l) => l.move === uci) ??
      (await this.engine.analyse(moves, { searchmoves: [uci], depth: 15, movetime: 1500 }))[0];
    const g = gradeMove(chess, uci, best, played);
    const san = sanLine(chess, [uci])[0];
    const bestSan = sanLine(chess, [best.move])[0];

    // A sound book move is never a mistake, whatever a shallow search prefers.
    const inBook = bookInfo(chess.history(), preferred).next.some((n) => n.san === san.replace(/[+#]/g, ''));
    if (inBook && g.loss < 10 && BAD.includes(g.grade)) g.grade = 'good';

    const bad = BAD.includes(g.grade);
    const mistake = bad ? explainMistake(chess, uci, best, played, g) : null;
    const habitNotes = !bad && g.grade !== 'best' && !inBook
      ? principles(chess, chess.moves({ verbose: true }).find((m) => uciOf(m) === uci))
      : [];
    return {
      grade: g.grade,
      loss: g.loss,
      san,
      eval: evalOf(chess, played),
      reasons: mistake ? mistake.reasons : [...habitNotes, ...ideas(chess, uci)].slice(0, 3),
      theme: mistake?.theme ?? null,
      best: uci === best.move ? null : { uci: best.move, san: bestSan, why: ideas(chess, best.move), line: sanLine(chess, best.pv, 5) },
      punish: bad ? played.pv[1] ?? null : null,
      story: bad ? narrate(chess, played) : null,
      bestStory: bad ? narrate(chess, best) : null,
    };
  }

  /** Choose the computer's move at the requested strength. */
  async reply(moves, level = 'beginner', preferred, random = Math.random) {
    const chess = replay(moves);
    if (result(chess).over) return null;
    const legal = chess.moves({ verbose: true });
    const book = bookInfo(chess.history(), preferred);
    let uci = null;
    if (book.next.length) {
      const choice = book.next.find((n) => n.name === preferred) ?? book.next[Math.floor(random() * book.next.length)];
      uci = uciOf(legal.find((m) => m.san.replace(/[+#]/g, '') === choice.san));
    }
    uci ??= await this.#pick(chess, moves, level, legal, random);
    const san = sanLine(chess, [uci])[0];
    return { uci, san, why: ideas(chess, uci, { you: false }) };
  }

  async #pick(chess, moves, level, legal, random) {
    const cfg = LEVELS[level] ?? LEVELS.beginner;
    const lines = await this.engine.analyse(moves, { multipv: cfg.multipv, depth: cfg.depth, movetime: 1000 });
    if (random() < cfg.wild) {
      // A careless move, but not one that simply throws a piece away.
      const tame = legal.filter((m) => {
        const after = new Chess(chess.fen());
        after.move(m);
        return exchange(after, m.to) <= 1;
      });
      const pool = tame.length ? tame : legal;
      return uciOf(pool[Math.floor(random() * pool.length)]);
    }
    if (!cfg.spread) return lines[0].move;
    const top = winChance(lines[0]);
    const weights = lines.map((l) => Math.exp((winChance(l) - top) / cfg.spread));
    let pick = random() * weights.reduce((a, b) => a + b, 0);
    return (lines.find((_, i) => (pick -= weights[i]) <= 0) ?? lines[0]).move;
  }
}

export const LEVELS = {
  beginner: { depth: 4, multipv: 8, spread: 15, wild: 0.25 },
  improver: { depth: 6, multipv: 6, spread: 8, wild: 0.1 },
  club: { depth: 8, multipv: 4, spread: 4, wild: 0 },
  full: { depth: 16, multipv: 1, spread: 0, wild: 0 },
};
