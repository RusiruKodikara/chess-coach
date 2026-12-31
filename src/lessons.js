// The learning route. Each exercise has a goal a move either meets or does not.
import { Chess } from 'chess.js';
import { hanging, targets, lineTactics, exchange, uciOf } from './tactics.js';

const safe = (after, m) => exchange(after, m.to) === 0;
const noMate = (after) => !after.moves().some((s) => s.endsWith('#'));

const GOALS = {
  safe: (after, m) => hanging(after, m.color).length === 0 && noMate(after),
  mate: (after) => after.isCheckmate(),
  stopMate: (after, m) => noMate(after) && hanging(after, m.color).every((h) => h.loss < 3),
  fork: (after, m) => safe(after, m) && targets(after, m.to).length >= 2,
  pin: (after, m) => safe(after, m) && lineTactics(after, m.to).some((t) => t.kind === 'pin'),
  skewer: (after, m) => safe(after, m) && lineTactics(after, m.to).some((t) => t.kind === 'skewer'),
};

// goal is a name from GOALS, or a list of accepted moves.
const ex = (id, fen, goal, prompt, explain) => ({ id, fen, goal, prompt, explain });

export const LESSONS = [
  {
    id: 'safety',
    title: 'Keep your pieces safe',
    why: 'Most games at your level are decided by pieces left where they can simply be taken.',
    do: ['Before every move ask: what can they capture after this?', 'When a piece is attacked, move it, defend it, or capture the attacker.'],
    dont: ['Do not put a piece on a square a cheaper piece attacks.', 'Do not forget the piece you moved away from: what was it guarding?'],
    exercises: [
      ex('safety-1', '4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1', 'safe', 'Their pawn attacks your knight. Keep it safe.', 'A knight is worth three pawns, so it must step away.'),
      ex('safety-2', '4k3/1r6/8/8/8/8/1B6/4K3 w - - 0 1', 'safe', 'Something is aimed at your bishop. Deal with it.', 'The rook looks down the whole file. Leaving the file ends the threat.'),
      ex('safety-3', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'safe', 'You are Black. The knight attacks your e5 pawn. Keep everything safe.', 'Defending is as good as moving: now a capture on e5 can be answered.'),
    ],
  },
  {
    id: 'free',
    title: 'Take free pieces',
    why: 'Your opponents leave pieces undefended too. Winning one is often winning the game.',
    do: ['Each turn, check every enemy piece: who defends it?', 'Count attackers and defenders before you capture.'],
    dont: ['Do not grab a defended pawn with your queen.', 'Do not take the first thing you see: look for the biggest loose piece.'],
    exercises: [
      ex('free-1', '4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1', ['Nxd5'], 'Win something big.', 'The queen had no defender, and even with one a knight for a queen is a huge gain.'),
      ex('free-2', '4k3/8/4p3/3n4/6b1/8/8/3QK3 w - - 0 1', ['Qxg4'], 'You can take two pieces. Only one is really free.', 'The knight is defended by a pawn, so taking it costs your queen. The bishop has no defender.'),
    ],
  },
  {
    id: 'mate',
    title: 'Checkmate, and stopping it',
    why: 'Checkmate ends the game whatever the material is.',
    do: ['Look at every check you can give.', 'Before moving, look at every check they can give.'],
    dont: ['Do not leave your king boxed in on the back row.', 'Do not ignore a queen and bishop both aiming at f7.'],
    exercises: [
      ex('mate-1', '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'mate', 'Checkmate in one move.', 'Their own pawns trap the king on the back row.'),
      ex('mate-2', '7k/8/6K1/8/8/8/8/1Q6 w - - 0 1', 'mate', 'Checkmate with queen and king.', 'Your king covers the escape squares while the queen gives check.'),
      ex('mate-3', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', 'stopMate', 'You are Black. They threaten a quick mate. Stop it.', 'f7 was attacked twice and defended once. Now the mate is gone.'),
    ],
  },
  {
    id: 'forks',
    title: 'Forks',
    why: 'One piece attacking two things wins one of them.',
    do: ['Look for checks that also hit a second piece.', 'Watch knights: their attacks are the easiest to miss.'],
    dont: ['Do not fork from a square where your piece is simply taken.', 'Do not leave your king and a big piece a knight jump apart.'],
    exercises: [
      ex('forks-1', 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'fork', 'Fork with the knight.', 'Check the king and the rook at once: the king must move, the rook is yours.'),
      ex('forks-2', '4k3/8/8/2n1b3/8/2P5/3P4/4K3 w - - 0 1', 'fork', 'Even a pawn can fork.', 'The pawn is defended and hits two pieces worth more than itself.'),
      ex('forks-3', '4k3/8/8/8/7n/8/8/3QK3 w - - 0 1', 'fork', 'Win the knight with a queen fork.', 'Give check while attacking the loose knight.'),
    ],
  },
  {
    id: 'pins',
    title: 'Pins and skewers',
    why: 'Pieces on one line can be attacked through each other.',
    do: ['Aim bishops, rooks and queens at enemy pieces that line up.', 'Attack a pinned piece again: it cannot run.'],
    dont: ['Do not rely on a pinned piece to defend anything.', 'Do not line your king up with your queen.'],
    exercises: [
      ex('pins-1', '4k3/8/2n5/8/8/8/4B3/4K3 w - - 0 1', 'pin', 'Pin the knight to the king.', 'The knight cannot legally move: the king stands behind it.'),
      ex('pins-2', '4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1', 'skewer', 'Skewer the king and win the queen.', 'The king must step off the line, and the queen behind it falls.'),
    ],
  },
  {
    id: 'openings',
    title: 'Openings: the Italian Game',
    why: 'A good first few moves give you a safe king and active pieces without having to calculate.',
    do: ['Put a pawn in the centre.', 'Bring out knights, then bishops, then castle.'],
    dont: ['Do not bring the queen out early.', 'Do not move the same piece twice without a reason.'],
    exercises: [
      ex('openings-1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['e4', 'd4'], 'Make a first move that fights for the centre.', 'A centre pawn takes space and frees your pieces.'),
      ex('openings-2', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', ['Nf3'], 'Develop a piece and attack e5.', 'Nf3 develops and makes a threat at the same time.'),
      ex('openings-3', 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', ['Bc4', 'Bb5'], 'Bring out your bishop to an active square.', 'Bc4 aims at f7; Bb5 presses the knight that guards e5.'),
      ex('openings-4', 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', ['O-O', 'c3', 'd3'], 'Make your king safe, or prepare the centre.', 'Castle, or support a later d4. Attacking now would be too early.'),
    ],
  },
  {
    id: 'endgames',
    title: 'Endgame basics',
    why: 'With few pieces left, one pawn can decide the game.',
    do: ['Push a passed pawn when its path is safe.', 'Use your king: it is strong now.'],
    dont: ['Do not leave your king far from their pawns.', 'Do not push a pawn where it just gets taken.'],
    exercises: [
      ex('endgames-1', '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', ['e8=Q'], 'Cash in your pawn.', 'A new queen against a bare king wins.'),
      ex('endgames-2', '7k/8/8/p7/8/8/8/4K3 w - - 0 1', ['Kd2', 'Kd1', 'Ke2'], 'Their pawn is running. Keep your king able to catch it.', 'Draw a square from the pawn to its last row: your king must stay inside it.'),
    ],
  },
];

export const findExercise = (id) => LESSONS.flatMap((l) => l.exercises).find((e) => e.id === id);

const bare = (san) => san.replace(/[+#]/g, '');

export function meetsGoal(exercise, uci) {
  const chess = new Chess(exercise.fen);
  const m = chess.moves({ verbose: true }).find((x) => uciOf(x) === uci);
  if (!m) return false;
  if (Array.isArray(exercise.goal)) return exercise.goal.includes(bare(m.san));
  chess.move(m);
  return GOALS[exercise.goal](chess, m);
}

export const solutions = (exercise) =>
  new Chess(exercise.fen).moves({ verbose: true }).map(uciOf).filter((u) => meetsGoal(exercise, u));

/** The route as the screen needs it: no answers included. */
export function route() {
  return LESSONS.map((lesson) => ({
    ...lesson,
    exercises: lesson.exercises.map(({ id, fen, prompt }) => {
      const chess = new Chess(fen);
      return { id, fen, prompt, turn: chess.turn(), check: chess.inCheck(), legal: chess.moves({ verbose: true }).map(uciOf) };
    }),
  }));
}
