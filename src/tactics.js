// Board facts the explanations are built from: what hangs, forks, pins.
import { Chess } from 'chess.js';

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const other = (c) => (c === 'w' ? 'b' : 'w');

export const uciOf = (m) => m.from + m.to + (m.promotion || '');
export const parseUci = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

export function pieces(chess, color) {
  return chess.board().flat().filter((p) => p && (!color || p.color === color));
}

/** Same board with the other side to move, or null if that would be illegal. */
export function passTurn(chess) {
  if (chess.inCheck()) return null;
  const f = chess.fen().split(' ');
  f[1] = other(f[1]);
  f[3] = '-';
  return new Chess(f.join(' '), { skipValidation: true });
}

/** Material the side to move can win by trading on a square (0 if none). */
export function exchange(chess, square) {
  const captures = chess
    .moves({ verbose: true })
    .filter((m) => m.to === square && m.captured)
    .sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
  if (!captures.length) return 0;
  const m = captures[0];
  const gain = VALUE[m.captured] + (m.promotion ? VALUE[m.promotion] - 1 : 0);
  chess.move(m);
  const reply = exchange(chess, square);
  chess.undo();
  return Math.max(0, gain - reply);
}

/** Pieces of `color` that the opponent could win right now. */
export function hanging(chess, color) {
  const view = chess.turn() === color ? passTurn(chess) : chess;
  if (!view) return [];
  const out = [];
  for (const p of pieces(view, color)) {
    if (p.type === 'k') continue;
    const loss = exchange(view, p.square);
    if (loss <= 0) continue;
    const by = view
      .attackers(p.square, other(color))
      .map((s) => ({ square: s, type: view.get(s).type }))
      .sort((a, b) => VALUE[a.type] - VALUE[b.type])[0];
    out.push({ square: p.square, type: p.type, loss, by });
  }
  return out.sort((a, b) => b.loss - a.loss);
}

/** Enemy pieces the piece on `square` threatens in a meaningful way. */
export function targets(chess, square) {
  const me = chess.get(square);
  const enemy = other(me.color);
  return pieces(chess, enemy).filter(
    (t) =>
      chess.attackers(t.square, me.color).includes(square) &&
      (t.type === 'k' ||
        VALUE[t.type] > VALUE[me.type] ||
        (t.type !== 'p' && chess.attackers(t.square, enemy).length === 0)),
  );
}

const DIRS = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
};
DIRS.q = [...DIRS.b, ...DIRS.r];

/** Pins and skewers created by a sliding piece standing on `square`. */
export function lineTactics(chess, square) {
  const me = chess.get(square);
  const out = [];
  for (const [df, dr] of DIRS[me.type] || []) {
    const hit = [];
    let f = square.charCodeAt(0) - 97 + df;
    let r = Number(square[1]) - 1 + dr;
    for (; f >= 0 && f < 8 && r >= 0 && r < 8 && hit.length < 2; f += df, r += dr) {
      const s = 'abcdefgh'[f] + (r + 1);
      const p = chess.get(s);
      if (p) hit.push({ ...p, square: s });
    }
    const [front, back] = hit;
    if (!back || front.color === me.color || back.color === me.color) continue;
    if (front.type !== 'k' && front.type !== 'p' && (back.type === 'k' || VALUE[back.type] > VALUE[front.type])) {
      // A "pin" against a piece we could not profitably take is no pin.
      if (back.type === 'k' || VALUE[back.type] > VALUE[me.type]) out.push({ kind: 'pin', front, back });
    } else if (VALUE[front.type] > VALUE[back.type] && VALUE[front.type] > VALUE[me.type] && back.type !== 'p') {
      out.push({ kind: 'skewer', front, back });
    }
  }
  return out;
}

/** Material balance for `color`. */
export function material(chess, color) {
  return pieces(chess)
    .filter((p) => p.type !== 'k')
    .reduce((sum, p) => sum + (p.color === color ? 1 : -1) * VALUE[p.type], 0);
}

/** Net material the side to move gains along an engine line, once captures settle. */
export function lineMaterial(chess, pv) {
  const me = chess.turn();
  const board = new Chess(chess.fen());
  const start = material(board, me);
  let balance = 0;
  for (let i = 0; i < pv.length; i++) {
    const m = board.move(parseUci(pv[i]));
    balance = material(board, me) - start;
    const next = pv[i + 1] && board.moves({ verbose: true }).find((x) => uciOf(x) === pv[i + 1]);
    // Stop after the opponent has answered and nothing else is being taken.
    if (i >= 3 && i % 2 === 1 && !m.captured && !next?.captured) break;
    if (i >= 9) break;
  }
  return balance;
}

export function sanLine(chess, pv, max = 6) {
  const board = new Chess(chess.fen());
  return pv.slice(0, max).map((u) => board.move(parseUci(u)).san);
}

// A one-turn scan. Compare each legal capture with the possible recaptures
// on its landing square. This is local material arithmetic, not an evaluation.
export function scan(chess) {
  const checks = [], captures = [], threats = [];
  function inspect(position, enemy) {
    for (const m of position.moves({ verbose: true })) {
      const uci = uciOf(m);
      const move = `${NAME[m.piece]} from ${m.from} to ${m.to}`;
      if (/[+#]$/.test(m.san) && (!enemy || m.san.endsWith('#'))) {
        const text = `${enemy ? 'They' : 'You'} can give ${m.san.endsWith('#') ? 'checkmate' : 'check'} with the ${move} (${m.san}).`;
        (enemy ? threats : checks).push({ uci, text });
        if (enemy) continue;
      }
      if (!m.captured) continue;
      position.move(m);
      const cost = exchange(position, m.to);
      position.undo();
      const gain = VALUE[m.captured] + (m.promotion ? VALUE[m.promotion] - 1 : 0) - cost;
      if (enemy && gain <= 0) continue;
      const text = `${m.san} · ${enemy ? 'Their' : 'Your'} ${NAME[m.piece]} on ${m.from} takes the ${NAME[m.captured]}. After trades on ${m.to}, ${enemy ? 'they' : 'you'} ${gain === 0 ? 'break even' : gain > 0 ? 'gain ' + gain : 'lose ' + -gain}.`;
      (enemy ? threats : captures).push({ uci, text, gain });
    }
  }
  inspect(chess, false);
  const enemy = passTurn(chess);
  if (enemy) inspect(enemy, true);
  else threats.push({ text: 'Your king is in check. Capture the attacker, block the check or move your king.' });
  return { checks, captures: captures.sort((a,b) => b.gain - a.gain), threats };
}
