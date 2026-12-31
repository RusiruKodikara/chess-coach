// Analyze a copy. The game, habit log and exercise progress are never updated.
import { Chess } from 'chess.js';
import { NAME, VALUE, pieces, uciOf, parseUci, other, targets, lineTactics, exchange } from './tactics.js';

function defenses(before, after, move) {
  const removed = [];
  for (const p of pieces(after, move.color)) {
    if (p.type === 'k' || p.square === move.to || before.get(p.square)?.type !== p.type) continue;
    const was = before.attackers(p.square, move.color);
    const now = after.attackers(p.square, move.color);
    if (now.length >= was.length) continue;
    removed.push({
      square:p.square, piece:NAME[p.type], left:now.length,
      attacked:after.isAttacked(p.square, other(move.color)),
    });
  }
  return removed.sort((a,b) => Number(b.attacked)-Number(a.attacked) || a.left-b.left);
}

function replyInfo(after, uci) {
  const next = new Chess(after.fen());
  const m = next.move(parseUci(uci));
  const gain = (m.captured ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion]-1 : 0) - exchange(next, m.to);
  const hits = targets(next,m.to);
  const pin = lineTactics(next,m.to)[0];
  let text = `Their ${NAME[m.piece]} moves from ${m.from} to ${m.to}.`;
  let danger = false;
  if (next.isCheckmate()) {
    text = 'Checkmate. Your king has no escape.';
    danger = true;
  } else if (hits.length >= 2 && gain >= 0) {
    text = `Their ${NAME[m.piece]} forks your ${NAME[hits[0].type]} on ${hits[0].square} and ${NAME[hits[1].type]} on ${hits[1].square}.`;
    danger = true;
  } else if (m.captured) {
    text = `Their ${NAME[m.piece]} takes your ${NAME[m.captured]}${m.isEnPassant() ? ' en passant' : ''}${next.inCheck() ? ' with check' : ''}.`;
    danger = gain > 0;
  } else if (m.promotion) {
    text = `They promote to a ${NAME[m.promotion]}.`;
    danger = true;
  } else if (next.inCheck()) {
    text = `Their ${NAME[m.piece]} gives check. You must respond.`;
    danger = true;
  } else if (pin) {
    text = `Their ${NAME[m.piece]} creates a ${pin.kind} against your ${NAME[pin.front.type]} on ${pin.front.square}.`;
    danger = true;
  } else if (hits.length) {
    text = `Their ${NAME[m.piece]} attacks your ${NAME[hits[0].type]} on ${hits[0].square}.`;
  }
  return { uci, san:m.san, text, danger };
}

export async function previewMove(board, move, engine) {
  const before = new Chess(board.fen());
  const m = board.move(move);
  const lost = defenses(before,board,m);
  const result = { san:m.san, lost, reply:null, risk:null };
  if (board.isGameOver()) {
    result.outcome = board.isCheckmate() ? 'You give checkmate.' : board.isStalemate() ? 'Stalemate. The game is drawn.' : 'The game ends in a draw.';
    return result;
  }
  const hits = targets(board,m.to);
  result.outcome = m.captured ? `You take their ${NAME[m.captured]}.` :
    m.san.startsWith('O-O') ? 'You castle.' : `Your ${NAME[m.piece]} moves to ${m.to}.`;
  if (m.promotion) result.outcome += ` You promote to a ${NAME[m.promotion]}.`;
  if (board.inCheck()) result.outcome += ' Check.';
  else if (hits.length) result.outcome += ` You attack their ${NAME[hits[0].type]} on ${hits[0].square}.`;

  const legal = board.moves({verbose:true});
  const mate = legal.find(r => r.san.endsWith('#'));
  if (mate) {
    result.reply = replyInfo(board,uciOf(mate));
    return result;
  }
  // Include an immediate winning capture even if the engine prefers another line.
  const captures = legal.filter(r => r.captured).map(r => {
    board.move(r);
    const gain = VALUE[r.captured] + (r.promotion ? VALUE[r.promotion]-1 : 0) - exchange(board,r.to);
    board.undo();
    return { r, gain };
  }).filter(c => c.gain > 0).sort((a,b) => b.gain-a.gain);
  const [line] = await engine.analyse([], { fen:board.fen(), depth:12, movetime:240 });
  const reply = line?.move || (captures.length && uciOf(captures[0].r));
  if (reply) {
    result.reply = replyInfo(board,reply);
    if (line?.mate > 0) {
      result.reply.danger = true;
      result.reply.text = `Stockfish sees a forced mate for them in ${line.mate}.`;
    }
  }
  if (captures.length && uciOf(captures[0].r) !== reply)
    result.risk = replyInfo(board,uciOf(captures[0].r));
  return result;
}
