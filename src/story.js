// "If I do this, they take that": an engine line told one move at a time.
import { Chess } from 'chess.js';
import { NAME, material, parseUci, uciOf, pieces } from './tactics.js';

const points = (n) => `${n} point${n === 1 ? '' : 's'}`;

/** `line.pv` starts with the move in question; "you" is the side to move. */
export function narrate(chess, line) {
  const me = chess.turn();
  const board = new Chess(chess.fen());
  const start = material(board, me);
  const steps = [];
  let balance = 0;
  for (let i = 0; i < line.pv.length && i < 8; i++) {
    const m = board.move(parseUci(line.pv[i]));
    const you = m.color === me;
    balance = material(board, me) - start;
    let text = `${you ? 'You play' : 'They play'} ${m.san}`;
    if (m.captured) text += you ? `: you take their ${NAME[m.captured]}` : `: their ${NAME[m.piece]} takes your ${NAME[m.captured]}`;
    if (m.promotion) text += `, making a ${NAME[m.promotion]}`;
    if (board.isCheckmate()) text += '. Checkmate';
    else if (board.inCheck()) text += ', with check';
    steps.push({ uci: line.pv[i], san: m.san, you, text: `${text}.`, balance, fen: board.fen() });

    // Stop after a few moves, once nothing more is being captured.
    const next = line.pv[i + 1] && board.moves({ verbose: true }).find((x) => uciOf(x) === line.pv[i + 1]);
    if (i >= 3 && i % 2 === 1 && !next?.captured && !(line.mate && Math.abs(line.mate) <= 4)) break;
  }

  let summary;
  let tone = 'even';
  if (line.mate < 0) {
    summary = `They can force checkmate in ${-line.mate}. You are lost.`;
    tone = 'bad';
  } else if (line.mate > 0) {
    summary = `You can force checkmate in ${line.mate}.`;
    tone = 'good';
  } else if (balance < 0) {
    summary = `You end up ${points(-balance)} of material worse off.`;
    tone = 'bad';
  } else if (balance > 0) {
    summary = `You come out ${points(balance)} of material ahead.`;
    tone = 'good';
  } else summary = 'Material stays level.';
  return { steps, summary, tone };
}

/** What this stage of the game asks of you. */
export function planFor(chess) {
  const officers = pieces(chess).filter((p) => !'kp'.includes(p.type)).length;
  if (officers <= 4)
    return 'Endgame: bring your king forward, push passed pawns, and stop theirs.';
  if (chess.moveNumber() <= 10)
    return 'Opening: take the centre, bring out knights and bishops, castle. Do not go hunting with the queen.';
  return 'Middlegame: keep everything defended, look for loose enemy pieces, and improve your worst piece.';
}
