// Describe observable changes in an engine line. A sample reply is conditional.
import { Chess, SQUARES } from 'chess.js';
import { NAME, pieces, other, parseUci, passTurn, exchange, targets, lineTactics } from './tactics.js';

const centre = ['d4', 'e4', 'd5', 'e5'];
const fileGap = (a,b) => Math.abs(a.charCodeAt(0) - b.charCodeAt(0));
const distance = (a,b) => Math.max(fileGap(a,b), Math.abs(a[1]-b[1]));
const forward = color => color === 'w' ? 1 : -1;
const controls = (board, from, to, color) => board.attackers(to, color).includes(from);
const names = squares => squares.slice(0,2).join(' and ');
const pieceAt = p => `${NAME[p.type]} on ${p.square}`;
const passed = (pawn, enemies) => !enemies.some(p => p.type === 'p' &&
  fileGap(p.square,pawn.square) <= 1 && (p.square[1]-pawn.square[1])*forward(pawn.color) > 0);

// Count legal destinations, including captures. A pinned piece may have very few.
function mobility(board, square) {
  return board.moves({ square, verbose:true }).length;
}

function improvement(before, after, m) {
  const { color, from, to, piece } = m;
  const home = color === 'w' ? '1' : '8';
  const own = pieces(after,color);
  const enemy = pieces(after,other(color));
  const pawns = own.filter(p => p.type === 'p');
  const theirs = enemy.filter(p => p.type === 'p');
  const subject = `Your ${NAME[piece]} on ${from}`;
  const gained = squares => squares.filter(s => controls(after,to,s,color) && !controls(before,from,s,color));
  const central = gained(centre);
  const plan = (title, text) => ({ title, text });
  if (m.san.endsWith('#')) return plan('Finish the game', 'The king has no legal escape from this check.');
  if (m.promotion) return plan('Promote the pawn', `The pawn on ${from} becomes a ${NAME[m.promotion]} on ${to}.`);
  if (m.san.startsWith('O-O')) {
    const rook = (to[0] === 'g' ? 'f' : 'd') + home;
    return plan('Castle and activate a rook', `Castling moves your king off the central e-file and brings the rook to ${rook}. Look for a file it can use once the centre opens.`);
  }
  if (!m.captured && !after.inCheck() && before.isAttacked(from,other(color)) &&
      !after.isAttacked(to,other(color)) && exchange(passTurn(before) ?? before,from) > 0)
    return plan('Save a piece', `Their attack on ${from} could win material. Moving your ${NAME[piece]} to ${to} takes it out of danger.`);
  const hits = targets(after,to);
  if (hits.length >= 2 && !exchange(after,to)) {
    return plan('Create a fork', `From ${to} your ${NAME[piece]} attacks the ${pieceAt(hits[0])} and the ${pieceAt(hits[1])} at once. Which one can they save?`);
  }
  if (m.captured) return plan('Calculate the exchange', `${subject} takes the ${NAME[m.captured]} on ${m.isEnPassant() ? to[0]+from[1] : to}. Count what they can take in return before planning a quiet move.`);
  if (after.inCheck()) return plan('Use a forcing check', `Moving the ${NAME[piece]} from ${from} to ${to} gives check. See how their reply changes the squares you can use.`);
  const tactic = lineTactics(after,to)[0];
  if (tactic?.kind === 'pin') return plan('Restrict a defender', `From ${to} your ${NAME[piece]} pins the ${pieceAt(tactic.front)} against the ${pieceAt(tactic.back)}. Look for another attacker on ${tactic.front.square}.`);

  const support = after.attackers(to,color).find(s => after.get(s).type === 'p');
  if (piece === 'n' && support && (Number(to[1])-4.5)*forward(color) > 0 &&
      !theirs.some(p => fileGap(p.square,to) === 1 && (p.square[1]-to[1])*forward(color) > 0)) {
    return plan('Build a knight outpost', `Put the knight from ${from} on ${to}. Your pawn on ${support} protects it and no enemy pawn can chase it away. They would need a piece to challenge it.`);
  }
  if (piece === 'r') {
    const f = to[0];
    const target = theirs.find(p => p.square[0] === f && controls(after,to,p.square,color));
    if (to[1] === (color === 'w' ? '7' : '2') && from[1] !== to[1])
      return plan('Invade with the rook', `From ${to} your rook can work across their second rank. Look sideways for pawns to attack and ways to keep their king near the edge.`);
    if (from[0] !== f && !pawns.some(p => p.square[0] === f)) {
      if (!theirs.some(p => p.square[0] === f))
        return plan('Use the open file', `Shift the rook from ${from} to ${to}. Neither side has a pawn on the ${f}-file. Look for an entry square where the rook can attack from behind.`);
      if (target) return plan('Pressure a pawn', `The ${f}-file is half-open. No pawn of yours stands in the way, so the rook from ${from} can attack ${target.square} from ${to}.`);
    }
  }
  if (piece === 'p') {
    const breaks = theirs.filter(p => controls(after,to,p.square,color));
    if (breaks.length) return plan('Challenge the pawn chain', `Push the ${from} pawn to ${to} to attack ${names(breaks.map(p => p.square))}. If the pawns trade, check which rook or bishop can use the newly cleared squares.`);
    if (passed({ square:to, color },theirs))
      return plan('Advance a passed pawn', `No enemy pawn can stop the ${from} pawn from ahead or either adjacent file. Advancing to ${to} leaves ${Math.abs(to[1]-(color === 'w' ? 8 : 1))} more steps to promotion. Watch for a blockade by a piece.`);
    // A pawn can prepare a central break even when it attacks nothing yet.
    const push = central.find(s => {
      const behind = s[0] + (Number(s[1])-forward(color));
      const start = s[0] + (Number(s[1])-2*forward(color));
      const ownPawn = sq => after.get(sq)?.color === color && after.get(sq).type === 'p';
      return !after.get(s) && (ownPawn(behind) || (!after.get(behind) &&
        start[1] === (color === 'w' ? '2' : '7') && ownPawn(start)));
    });
    if (push) {
      const guards = enemy.filter(p => controls(after,p.square,push,p.color));
      if (guards.length) return plan('Prepare a central pawn push',
        `Their ${pieceAt(guards[0])} covers ${push}. A pawn on ${to} would support a later push to ${push}, giving you a way to recapture there. Check the pressure again after their reply.`);
    }
    const next = passTurn(after);
    const freed = own.filter(p => 'brq'.includes(p.type)).map(p => ({
      p, gain:mobility(next,p.square)-mobility(before,p.square),
    })).sort((a,b) => b.gain-a.gain)[0];
    if (freed?.gain > 0 && mobility(before,freed.p.square) === 0 && freed.p.type === 'b')
      return plan(central.length ? 'Take space and develop' : 'Free your bishop',
        `Your bishop on ${freed.p.square} had no legal moves before this push. Pushing the pawn from ${from} to ${to} opens its diagonal through ${from}.${central.length ? ' The pawn also controls '+names(central)+'.' : ''}`);
    if (freed?.gain > 0) return plan(central.length ? 'Take space and develop' : 'Free a blocked piece',
      `Moving the pawn from ${from} to ${to} gives your ${pieceAt(freed.p)} ${freed.gain} more legal ${freed.gain === 1 ? 'move' : 'moves'}.${central.length ? ' The pawn also controls '+names(central)+'.' : ' Look along the line the pawn just cleared.'}`);
    const shelter = own.find(p => p.type === 'k' && distance(p.square,from) === 1);
    if (shelter && !after.isAttacked(from,other(color)))
      return plan('Give the king room', `Moving the pawn to ${to} clears ${from} beside your king on ${shelter.square}. That gives the king a possible escape if a rook comes in.`);
  }
  if (piece === 'k' && [...own,...enemy].filter(p => 'nbrq'.includes(p.type)).length <= 4) {
    const closer = [...theirs,...pawns].filter(p => distance(to,p.square) < distance(from,p.square))
      .sort((a,b) => distance(to,a.square)-distance(to,b.square))[0];
    if (closer) return plan('Activate your king', `Moving from ${from} to ${to} brings the king one square closer to ${closer.square}. Use it to ${closer.color === color ? 'escort your pawn' : 'put pressure on their pawn'} so your other pieces can work elsewhere.`);
  }
  const weak = theirs.find(p => gained([p.square]).length && !theirs.some(q => fileGap(q.square,p.square) === 1));
  if (weak) return plan('Target an isolated pawn', `From ${to} your ${NAME[piece]} attacks ${weak.square}. There are no enemy pawns on the neighboring files to defend it, so a piece may have to stay behind.`);
  const attacked = enemy.filter(p => gained([p.square]).length);
  for (const target of attacked) {
    const partner = after.attackers(target.square,color).find(s => s !== to);
    if (partner) return plan('Combine your attackers',
      `From ${to} your ${NAME[piece]} joins the ${NAME[after.get(partner).type]} on ${partner} in attacking their ${pieceAt(target)}. Count their defenders before you take.`);
    const guarded = theirs.find(p => controls(after,target.square,p.square,target.color) && after.isAttacked(p.square,color));
    if (guarded) return plan('Pressure a defender',
      `From ${to} your ${NAME[piece]} attacks the ${pieceAt(target)} that guards ${guarded.square}. If it moves, count the defenders of ${guarded.square} again.`);
  }
  const defended = own.find(p => p.type !== 'k' && gained([p.square]).length && after.isAttacked(p.square,other(color)));
  if (defended) return plan('Reinforce a target', `Moving your ${NAME[piece]} from ${from} to ${to} adds a defender to your ${pieceAt(defended)}. Now count the attackers again before trading.`);
  if (attacked.length && piece !== 'k') {
    const target = attacked[0];
    return plan(centre.includes(target.square) ? 'Challenge the centre' : 'Create pressure',
      `Moving the ${NAME[piece]} from ${from} to ${to} attacks their ${pieceAt(target)}.${central.some(s => s !== target.square) ? ' It also covers '+central.find(s => s !== target.square)+'.' : ''} How could they defend it?`);
  }
  if ('bn'.includes(piece) && from[1] === home && 'fg'.includes(from[0]) &&
      before.getCastlingRights(color).k && !after.get('f'+home) && !after.get('g'+home))
    return plan('Prepare to castle', `Moving your ${NAME[piece]} from ${from} to ${to} clears the last piece between your king and rook. Before castling, check that the king’s path is safe.`);
  if (central.length) return plan('Fight for the centre', `From ${to} your ${NAME[piece]} controls ${names(central)}, which it did not cover on ${from}. That makes it harder for their pieces to settle there.`);
  if (piece !== 'p') {
    const old = mobility(before,from);
    const now = mobility(passTurn(after),to);
    if (now > old) return plan('Improve piece activity', `${subject} has ${old} legal ${old === 1 ? 'move' : 'moves'}. From ${to} it would have ${now} before their reply. More options make it easier to switch between attack and defense.`);
  }
  const newSquares = gained(SQUARES)
    .filter(s => !after.get(s)).sort((a,b) => distance(a,'e4')-distance(b,'e4'));
  if (newSquares.length) return plan('Cover new squares', `Moving the ${NAME[piece]} from ${from} to ${to} adds control of ${names(newSquares)}. Check what it stops guarding before you move.`);
  return null;
}

// Look for a longer goal behind the immediate move. Stop at a forcing
// exchange rather than presenting an unrelated later move as the objective.
function longerGoal(chess, line, trace) {
  const board = new Chess(chess.fen());
  const me = board.turn();
  const routes = new Map();
  for (const uci of line.pv.slice(0,7)) {
    const m = board.move(parseUci(uci));
    trace.push({uci,fen:board.fen(),san:m.san,you:m.color===me});
    if (m.captured || board.inCheck() || board.isGameOver()) break;
    if (m.color !== me || m.san.startsWith('O-O')) continue;
    if ('nbr'.includes(m.piece)) {
      const origin = routes.get(m.from);
      if (origin && origin !== m.to) {
        const controlsNow = centre.filter(s => controls(board,m.to,s,me) && !controls(chess,origin,s,me));
        const pressure = pieces(board,other(me)).find(p => controls(board,m.to,p.square,me));
        const purpose = pressure ? 'attack the '+pieceAt(pressure)
          : controlsNow.length ? 'cover '+names(controlsNow) : null;
        if (purpose) return `Watch the ${NAME[m.piece]} on ${origin}. If the route stays clear, it can go through ${m.from} to ${m.to} to ${purpose}. The first stop is a stepping stone.`;
      }
      routes.delete(m.from);
      routes.set(m.to,origin ?? m.from);
    }
    if (m.piece === 'p' && centre.includes(m.to)) {
      const helper = board.attackers(m.to,me).find(s => routes.has(s) && !controls(chess,routes.get(s),m.to,me));
      if (helper) return `The longer idea is a pawn push to ${m.to}. The ${NAME[board.get(helper).type]} on ${routes.get(helper)} can support it from ${helper}. Recount the defenders before pushing.`;
    }
  }
  return null;
}

// Use only moves in this line. Never combine two variations into one plan.
export function strategy(chess, line) {
  if (!line?.pv?.length || chess.isGameOver()) return null;
  const board = new Chess(chess.fen());
  const steps = [];
  for (const uci of line.pv.slice(0,3)) {
    const before = new Chess(board.fen());
    const m = board.move(parseUci(uci));
    const you = steps.length !== 1;
    const idea = you ? improvement(before,board,m) : null;
    steps.push({ uci, san:m.san, fen:board.fen(), you, ...idea });
    if (board.isGameOver()) break;
  }
  const [first,reply,next] = steps;
  if (line.mate != null) {
    first.title = line.mate > 0 ? 'Look for forced mate' : 'King under attack';
    first.text = line.mate > 0 ? `Stockfish sees mate in ${line.mate} starting with ${first.san}. Check every possible defense.`
      : 'Stockfish sees a forced mate against you. Trace the checks to see how the king gets trapped.';
  }
  if (!first.title) return null;
  const follow = next && `If they play ${reply.san}, consider ${next.san}. ${next.text || 'Check how the position has changed before continuing.'}`;
  const trace = [];
  const goal = line.mate == null && line.pv.length > 2 ? longerGoal(chess,line,trace) : null;
  if (goal) steps.push(...trace.slice(3));
  return { title:first.title, text:first.text, follow, steps, goal };
}
