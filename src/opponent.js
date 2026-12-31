// Explain the last move from the receiving side. A pass is only a way to
// test one-move threats, never a prediction of the computer's actual reply.
import { Chess } from 'chess.js';
import { NAME, VALUE, pieces, passTurn, uciOf, scan, lineTactics, exchange, targets } from './tactics.js';

const centre = ['d4','e4','d5','e5'];
const describe = p => `${NAME[p.type]} on ${p.square}`;
const list = squares => squares.slice(0,2).join(' and ');

function purpose(board, m, us, them) {
  const before = new Chess(m.before);
  const controls = square => board.attackers(square,m.color).includes(m.to);
  const newTarget = p => controls(p.square) && !before.attackers(p.square,m.color).includes(m.from);
  const piece = NAME[m.promotion || m.piece];
  if (m.san.startsWith('O-O')) return 'Castling moves their king away from the centre and brings a rook into play.';
  if (m.promotion) return `Their pawn reached the last rank and became a ${piece}.`;
  if (board.inCheck()) {
    const king = us.find(p => p.type === 'k');
    const attackers = board.attackers(king.square,m.color);
    return `They give check from ${list(attackers)}, forcing you to respond before you can carry out your plan.`;
  }
  const hits = us.filter(newTarget).sort((a,b) => VALUE[b.type]-VALUE[a.type]);
  const support = them.find(p => newTarget(p) && board.isAttacked(p.square,board.turn()));
  const central = centre.filter(controls);
  const tactic = lineTactics(board,m.to)[0];
  if (tactic?.kind === 'pin') return `Their ${piece} pins your ${describe(tactic.front)} against your ${describe(tactic.back)}. They may add pressure on ${tactic.front.square}.`;
  if (m.captured) return `They took your ${NAME[m.captured]}.` + (hits.length ? ` Their ${piece} now attacks your ${describe(hits[0])}.` : ' Check whether you can recapture safely.');
  if (hits.length) {
    const target = hits[0];
    const partner = board.attackers(target.square,m.color).find(s => s !== m.to);
    if (partner) return `Their ${piece} joins the ${NAME[board.get(partner).type]} on ${partner} in attacking your ${describe(target)}.`;
    if (hits.length > 1) return `Their ${piece} now attacks your ${describe(target)} and your ${describe(hits[1])}.`;
    return `Their ${piece} attacks your ${describe(target)}.` + (central.includes(target.square) ? ' They are challenging your centre.' : '');
  }
  if (support) return `Their ${piece} adds a defender to their ${describe(support)}. Taking there may now cost you more.`;
  if (m.piece === 'p') {
    const freed = them.find(p => p.type === 'b' && board.attackers(m.from,m.color).includes(p.square) &&
      !before.moves({square:p.square}).length);
    if (freed) return `Their pawn opens the diagonal for the bishop on ${freed.square}.` + (central.length ? ` It also controls ${list(central)}.` : '');
  }
  if (central.length) return `Their ${piece} controls ${list(central)}. They may be trying to keep your pieces out of the centre.`;
  if (piece === 'rook' && !them.some(p => p.type === 'p' && p.square[0] === m.to[0]))
    return `Their rook has no friendly pawn ahead on the ${m.to[0]}-file. Watch for an entry into your half of the board.`;
  if (before.isAttacked(m.from,board.turn()) && !board.isAttacked(m.to,board.turn()))
    return `Your attack on ${m.from} made that square uncomfortable. Their ${piece} is out of immediate reach on ${m.to}.`;
  const squares = [...'abcdefgh'].flatMap(f => [...'3456'].map(r => f+r))
    .filter(s => controls(s) && !before.attackers(s,m.color).includes(m.from));
  return squares.length ? `Their ${piece} now covers ${list(squares)}. Check those squares before using them.`
    : `Their ${piece} moved from ${m.from} to ${m.to}. There is no clear target for that piece yet.`;
}

export function opponentPlan(board) {
  const m = board.history({verbose:true}).at(-1);
  if (!m || board.isGameOver()) return null;
  const us = pieces(board,board.turn());
  const them = pieces(board,m.color);
  const why = purpose(board,m,us,them);
  const result = (priority,decision,text,arrow) => ({
    san:m.san, move:uciOf(m), why, priority, decision, text, arrow,
  });
  const win = board.moves({ verbose:true }).find(x => x.san.endsWith('#'));
  if (win) return result('counter','Finish the game','You can checkmate in one. Look at your checks first.',uciOf(win));
  const king = us.find(p => p.type === 'k');
  if (board.inCheck()) {
    const attackers = board.attackers(king.square,m.color);
    return result('stop','Answer the check',attackers.length > 1 ? 'Only a king move can escape this double check.' :
      'Look for a capture, a block or a safe king move.',attackers[0]+king.square);
  }
  const { threats, captures } = scan(board);
  const mate = threats.find(t => t.gain == null);
  if (mate) return result('stop','Stop mate first',`If you ignore this, ${mate.text.replace('They','they')} Cover the mating square or create an escape.`,mate.uci);
  const danger = threats.sort((a,b) => b.gain-a.gain)[0];
  const chance = captures.find(c => c.gain > 0);
  if (danger) {
    const target = danger.uci.slice(2,4);
    const attacker = danger.uci.slice(0,2);
    const threat = `Their ${NAME[board.get(attacker).type]} on ${attacker} can take on ${target} for a net gain of ${danger.gain}.`;
    if (chance) return result('compare','Compare both captures',`${threat} You can gain ${chance.gain} on ${chance.uci.slice(2,4)}. Check the order of the trades first.`,danger.uci);
    return result('stop','Deal with the threat',`${threat} Move the target, defend it or remove the attacker.`,danger.uci);
  }
  if (chance) return result('counter','Look for a counterattack',`You may gain material on ${chance.uci.slice(2,4)}. Count the trades before following your original plan.`,chance.uci);
  const pass = passTurn(board);
  for (const jump of pass.moves({verbose:true}).filter(x => x.piece === 'n' && x.san.endsWith('+'))) {
    pass.move(jump);
    const victim = targets(pass,jump.to).find(p => 'qr'.includes(p.type));
    const fork = victim && !exchange(pass,jump.to);
    pass.undo();
    if (fork) return result('stop','Prevent a knight fork',`They could play ${jump.san}, checking your king and attacking your ${describe(victim)}. Cover ${jump.to} or move one target.`,uciOf(jump));
  }
  const options = pass.moves({verbose:true});
  const castle = options.find(x => x.san === 'O-O');
  if (castle && 'bn'.includes(m.piece) && 'fg'.includes(m.from[0]) && castle.to[0] === 'g')
    return result('continue','Continue your plan','They can castle next. There is no immediate material threat, so keep improving your own position.',uciOf(castle));
  // A plausible continuation must be legal on the unchanged board and
  // connected to the last move. Do not assume an opponent's intentions.
  const before = new Chess(m.before);
  const ideas = options.filter(x => !x.captured && !x.promotion && !x.san.endsWith('+'));
  for (const move of ideas) {
    const push = move.piece === 'p' && centre.includes(move.to) && board.attackers(move.to,m.color).includes(m.to);
    const develop = move.piece === 'b' && m.piece === 'p' &&
      !before.moves({square:move.from}).length && board.attackers(m.from,m.color).includes(move.from);
    if (!push && !develop) continue;
    pass.move(move);
    const useful = !exchange(pass,move.to) && (push || centre.some(s => pass.attackers(s,m.color).includes(move.to)));
    pass.undo();
    if (!useful) continue;
    const idea = push ? `Their ${NAME[m.piece]} supports a possible ${move.san} push. You can keep developing while watching ${move.to}.`
      : `They could develop the bishop with ${move.san} to influence the centre. You have time to improve a piece too.`;
    return result('continue','Continue your plan',idea,uciOf(move));
  }
  return result('continue','Continue your plan','I see no immediate mate or winning capture for them. Keep improving your position.');
}
