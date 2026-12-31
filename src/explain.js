// Turns moves and engine lines into plain-language coaching.
import { Chess } from 'chess.js';
import {
  NAME, VALUE, other, parseUci, pieces, passTurn, exchange, hanging,
  targets, lineTactics, lineMaterial, sanLine,
} from './tactics.js';

const CENTER = ['d4', 'e4', 'd5', 'e5'];
const at = (p) => `${NAME[p.type]} on ${p.square}`;
const list = (items) => items.join(' and ');
const plural = (n) => `${n} point${n === 1 ? '' : 's'}`;

/** Beginner habits this move breaks. */
export function principles(chess, m) {
  const out = [];
  const moveNo = chess.moveNumber();
  const home = m.color === 'w' ? '1' : '8';
  const undeveloped = pieces(chess, m.color).filter(
    (p) => 'nb'.includes(p.type) && p.square[1] === home,
  ).length;
  if (moveNo <= 8 && m.piece === 'q' && !m.captured && undeveloped >= 2)
    out.push('The queen is out very early: it gets chased while the opponent develops. Bring out knights and bishops first.');
  if (m.piece === 'k' && !/O-O/.test(m.san) && chess.getCastlingRights(m.color).k + chess.getCastlingRights(m.color).q > 0 && !chess.inCheck())
    out.push('This king move gives up castling, so your king is likely to stay stuck in the centre.');
  if (moveNo <= 10 && m.piece === 'p' && m.from[0] === 'f' && !m.captured)
    out.push('Pushing the f-pawn early opens lines toward your own king.');
  if (moveNo <= 8 && m.piece === 'p' && 'ah'.includes(m.from[0]) && !m.captured && undeveloped >= 2)
    out.push('A rook-pawn move does nothing for development. Fight for the centre and get pieces out.');
  if (moveNo <= 8 && 'nb'.includes(m.piece) && m.from[1] !== home && !m.captured && undeveloped >= 2 &&
      !hanging(chess, m.color).some((h) => h.square === m.from))
    out.push('You are moving the same piece again while others are still at home.');
  return out;
}

/**
 * Why a move is good, as short sentences. `you` says whether the user is
 * the one making it, which only changes the wording.
 */
export function ideas(chess, uci, { you = true } = {}) {
  const board = new Chess(chess.fen());
  const m = board.move(parseUci(uci));
  const own = you ? 'your' : 'their';
  const opp = you ? 'their' : 'your';
  if (board.isCheckmate()) return ['Checkmate. The king cannot escape.'];
  const out = [];

  const risk = exchange(board, m.to);
  const won = m.captured ? VALUE[m.captured] : 0;
  if (m.captured) {
    if (risk === 0) out.push(`Wins ${opp} ${NAME[m.captured]} on ${m.to} for free.`);
    else if (won > risk) out.push(`Takes ${opp} ${NAME[m.captured]} and comes out ahead even after the recapture.`);
    else if (won === risk) out.push(`Trades ${NAME[m.piece]} for ${NAME[m.captured]}.`);
    else out.push(`Takes a ${NAME[m.captured]} but gives up material on ${m.to}.`);
  }
  if (m.promotion) out.push(`Promotes to a ${NAME[m.promotion]}.`);
  if (/O-O/.test(m.san)) out.push(`Castles: ${own} king gets safe and the rook joins the game.`);

  const safe = risk <= won;
  const hits = safe ? targets(board, m.to) : [];
  if (hits.length >= 2) out.push(`Fork! The ${NAME[m.piece]} attacks ${list(hits.map((t) => `the ${at(t)}`))} at once.`);
  if (safe) {
    for (const t of lineTactics(board, m.to)) {
      out.push(t.kind === 'pin'
        ? `Pins the ${at(t.front)} against the ${NAME[t.back.type]}: it cannot move away safely.`
        : `Skewers the ${at(t.front)}: when it moves, the ${at(t.back)} falls.`);
    }
  }
  if (board.inCheck() && hits.length < 2) out.push('Gives check.');

  const before = hanging(chess, m.color);
  const after = hanging(board, m.color);
  const saved = before.filter((h) =>
    h.square === m.from
      ? !after.some((a) => a.square === m.to)
      : !after.some((a) => a.square === h.square));
  if (saved.length) out.push(`Saves ${own} ${at(saved[0])}, which was under attack.`);

  if (hits.length === 1 && hits[0].type !== 'k' && !m.captured)
    out.push(`Attacks ${opp} ${at(hits[0])}, so ${you ? 'they have' : 'you have'} to respond.`);

  // A mate threat: if the opponent did nothing, is there mate in one?
  const free = passTurn(board);
  if (free && free.moves().some((s) => s.endsWith('#'))) out.push('Threatens checkmate next move.');

  const home = m.color === 'w' ? '1' : '8';
  const opening = chess.moveNumber() <= 12;
  if (opening && 'nb'.includes(m.piece) && m.from[1] === home)
    out.push(`Develops the ${NAME[m.piece]} off the back rank into the game.`);
  if (m.piece === 'p' && CENTER.includes(m.to) && opening) out.push('Claims the centre and opens lines for the pieces.');
  else if (opening && CENTER.some((s) => board.attackers(s, m.color).includes(m.to)) && !m.captured)
    out.push('Adds control over the central squares.');

  if (m.piece === 'r' && !pieces(board, m.color).some((p) => p.type === 'p' && p.square[0] === m.to[0]))
    out.push('Puts the rook on an open file where it has room to work.');
  if (pieces(board).length <= 12) {
    if (m.piece === 'k') out.push('In the endgame the king is a fighting piece: bring it closer to the action.');
    if (m.piece === 'p') out.push('Pushes a pawn toward promotion.');
  }
  if (!out.length) out.push('A quiet improving move that keeps everything defended.');
  return out.slice(0, 3);
}

/** Win chance (0-100) for the side the engine score belongs to. */
export function winChance({ cp, mate }) {
  if (mate != null) return mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function scoreText({ cp, mate }, whiteSign = 1) {
  if (mate != null) return `${mate * whiteSign > 0 ? '' : '-'}M${Math.abs(mate)}`;
  const v = (cp * whiteSign) / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

export const BAD = ['inaccuracy', 'mistake', 'blunder'];

/**
 * Grade the user's move against the engine's best.
 * `best` and `played` are engine lines from the position before the move.
 */
export function gradeMove(chess, uci, best, played) {
  const loss = Math.max(0, winChance(best) - winChance(played));
  const bestMaterial = lineMaterial(chess, best.pv);
  const playedMaterial = lineMaterial(chess, played.pv);
  const allowsMate = played.mate != null && played.mate < 0 && !(best.mate < 0);
  const missedMate = best.mate > 0 && best.mate <= 3 && !(played.mate > 0);

  let grade;
  if (uci === best.move) grade = 'best';
  else if (allowsMate) grade = 'blunder';
  else if (loss >= 20) grade = 'blunder';
  else if (loss >= 10) grade = 'mistake';
  else if (loss >= 5) grade = 'inaccuracy';
  else if (loss >= 2) grade = 'good';
  else grade = 'excellent';

  // Dropping or missing a piece matters even when the game is already decided.
  if (uci !== best.move && bestMaterial - playedMaterial >= 2 && loss >= 4 && grade !== 'blunder') grade = 'mistake';
  if (missedMate && !BAD.includes(grade)) grade = 'inaccuracy';

  return { grade, loss: Math.round(loss), bestMaterial, playedMaterial, allowsMate, missedMate };
}

/** What went wrong, most important first, plus a theme for the habit log. */
export function explainMistake(chess, uci, best, played, g) {
  const board = new Chess(chess.fen());
  const m = board.move(parseUci(uci));
  const reasons = [];
  let theme = null;
  const add = (tag, text) => {
    theme ??= tag;
    reasons.push(text);
  };

  const reply = played.pv[1];
  const replySan = reply ? sanLine(board, [reply])[0] : null;
  const bestSan = sanLine(chess, [best.move])[0];

  if (g.allowsMate)
    add('allowed-mate', `This lets them force checkmate in ${-played.mate}: ${sanLine(board, played.pv.slice(1)).join(' ')}.`);
  if (g.missedMate) add('missed-mate', `You had checkmate in ${best.mate} starting with ${bestSan}.`);

  if (g.playedMaterial < 0 && g.playedMaterial < g.bestMaterial) {
    const before = hanging(chess, m.color);
    const loose = hanging(board, m.color).find((h) => reply && parseUci(reply).to === h.square);
    if (loose) {
      const fresh = loose.square === m.to || !before.some((h) => h.square === loose.square);
      add('hung-piece', `${fresh ? 'You left' : 'You did not rescue'} your ${at(loose)} ${fresh ? 'hanging' : ''}`.trim() +
        // Name the piece that actually captures in the engine's reply.
        `: their ${at({ type: board.get(parseUci(reply).from).type, square: parseUci(reply).from })} can take it (${replySan}).`);
    }
  }
  if (reply && !g.allowsMate) {
    const r = new Chess(board.fen());
    const rm = r.move(parseUci(reply));
    const hits = exchange(r, rm.to) === 0 ? targets(r, rm.to) : [];
    if (hits.length >= 2)
      add('walked-into-tactic', `It allows ${replySan}, a fork on ${list(hits.map((t) => `your ${at(t)}`))}.`);
    else if (exchange(r, rm.to) === 0) {
      const pin = lineTactics(r, rm.to)[0];
      if (pin) add('walked-into-tactic', `It allows ${replySan}, a ${pin.kind} against your ${at(pin.front)}.`);
    }
  }
  if (g.playedMaterial < 0 && g.playedMaterial < g.bestMaterial)
    add('lost-material', `With best play you end up down ${plural(-g.playedMaterial)} of material: ${sanLine(board, played.pv.slice(1), 5).join(' ')}.`);
  if (!g.missedMate && g.bestMaterial > 0 && g.bestMaterial > g.playedMaterial)
    add('missed-win', `You missed a chance: ${bestSan} wins ${plural(g.bestMaterial)} of material.`);

  for (const p of principles(chess, m)) add('opening', p);

  if (!reasons.length)
    add('positional', replySan
      ? `Nothing is lost at once, but it hands them the initiative: they can answer ${replySan}.`
      : 'It lets much of your advantage slip.');
  return { reasons: reasons.slice(0, 3), theme };
}

/** Things to look at before choosing a move. */
export function watchOut(chess) {
  const me = chess.turn();
  const out = [];
  if (chess.inCheck()) out.push({ kind: 'danger', text: 'You are in check: move the king, block, or capture the checking piece.' });
  const free = passTurn(chess);
  if (free) {
    const mate = free.moves().find((s) => s.endsWith('#'));
    if (mate) out.push({ kind: 'danger', text: `They threaten checkmate with ${mate}. Stop it first.` });
  }
  for (const h of hanging(chess, me).slice(0, 3))
    out.push({ kind: 'danger', square: h.square, text: `Your ${at(h)} can be won by their ${at(h.by)}.` });
  for (const h of hanging(chess, other(me)).slice(0, 3))
    out.push({ kind: 'chance', square: h.square, text: `Their ${at(h)} is loose: check whether you can take it.` });
  return out;
}

/** One question from the actual position, before showing an engine answer. */
export function liveFocus(chess, opening) {
  const me = chess.turn();
  const enemy = other(me);
  const legal = chess.moves({ verbose:true });
  const last = chess.history({ verbose:true }).at(-1);
  const own = pieces(chess, me);
  const home = me === 'w' ? '1' : '8';
  const king = own.find(p => p.type === 'k');
  const mate = legal.find(m => m.san.endsWith('#'));
  if (mate) return { title:'Mate in one', text:'One check ends the game. Look at every escape square, then see if they can capture or block the checking piece.' };
  if (chess.inCheck()) {
    const from = chess.attackers(king.square, enemy);
    return { title:from.length > 1 ? 'Double check' : 'King in check',
      text:from.length > 1 ? 'Two pieces give check. Only a king move can escape.' :
        `The ${NAME[chess.get(from[0]).type]} on ${from[0]} checks your king. Can you take it, block the attack or move to safety?` };
  }
  const threat = passTurn(chess).moves({ verbose:true }).find(m => m.san.endsWith('#'));
  if (threat) {
    const back = king.square[1] === home && threat.to[1] === home && 'rq'.includes(threat.piece);
    return { title:back ? 'Back-rank danger' : 'Stop mate in one',
      text:`They threaten ${threat.san}. Can you cover ${threat.to}, remove the attacker or give your king an escape square?` };
  }
  if (last && exchange(chess, last.to) === 0) {
    const hits = targets(chess, last.to);
    if (hits.length >= 2) return { title:'Spot the fork',
      text:`Their ${NAME[last.piece]} attacks your ${at(hits[0])} and ${at(hits[1])}. Can you take the attacker or save one piece with a threat?` };
  }
  const danger = hanging(chess, me)[0];
  const chance = hanging(chess, enemy)[0];
  if (danger && chance) return { title:'Compare captures',
    text:`Your ${at(danger)} and their ${at(chance)} are both at risk. If you take first and they take back, who gains more?` };
  if (danger) return { title:'Protect your material',
    text:`Their ${at(danger.by)} attacks your ${at(danger)}. Compare moving it, defending it and taking the attacker.` };
  if (chance) return { title:'Find the loose piece',
    text:`Look at their ${at(chance)}. Which of your pieces can take it? Count their cheapest recapture before you decide.` };
  if (last) {
    const tactic = lineTactics(chess, last.to)[0];
    if (tactic) return { title:tactic.kind === 'pin' ? 'Notice the pin' : 'Notice the skewer',
      text:`Their ${NAME[last.piece]} on ${last.to} lines up your ${at(tactic.front)} and ${at(tactic.back)}. How can you break that line?` };
  }
  // Only quiet positions request a plan. Keep a usable prompt while the
  // engine searches or if analysis is unavailable.
  if (!last) return { quiet:true, title:'Control the centre', text:'Which pawn can you move two squares to open a path for a bishop?' };
  if (opening?.idea) return { quiet:true, title:opening.name, text:opening.idea };
  const mobile = own.filter(p => 'nbqr'.includes(p.type)).map(p => ({ ...p, moves:legal.filter(m => m.from === p.square).length }));
  const worst = mobile.sort((a,b) => a.moves-b.moves)[0];
  return worst
    ? { quiet:true, title:'Improve a piece', text:`Consider your ${at(worst)}. What could give it a more active role without leaving anything undefended?` }
    : { quiet:true, title:'Activate the king', text:'Which pawn needs your king’s help? Count how many moves it takes to reach it.' };
}
