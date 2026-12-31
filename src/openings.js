// A small opening book: the lines a beginner meets most, each with its plan.
const line = (name, moves, idea) => ({ name, moves: moves.split(' '), idea });

export const BOOK = [
  line('Italian Game', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O', 'Aim the bishop at f7, castle early, then prepare d4.'),
  line('Italian Game: Two Knights', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O d6 c3', 'Keep e4 defended with d3, castle, and do not rush attacks.'),
  line('Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6', 'Pressure the knight that guards e5, then build the centre.'),
  line('Scotch Game', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3', 'Open the centre early for quick piece play.'),
  line('Petrov Defence', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4', 'Black counterattacks e4 instead of defending e5.'),
  line('Sicilian Defence', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Black trades a side pawn for a centre pawn and fights for d4.'),
  line('Sicilian Defence', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5', 'Black trades a side pawn for a centre pawn and fights for d4.'),
  line('French Defence', 'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5', 'Black builds a solid chain and hits back with c5.'),
  line('Caro-Kann Defence', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6', 'Support d5 with c6 and get the light bishop out before e6.'),
  line('Caro-Kann: Advance', 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5', 'Bishop out first, then e6, then attack d4 with c5.'),
  line('Scandinavian Defence', 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6', 'Black challenges e4 at once but the queen comes out early.'),
  line('London System', 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3', 'The same solid setup against most replies: Bf4, e3, c3, Bd3.'),
  line("Queen's Gambit Declined", 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6', 'White pressures d5 with c4; Black holds it and develops calmly.'),
  line("Queen's Gambit Accepted", 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5', 'White wins the pawn back and gets more of the centre.'),
  line('Slav Defence', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5', 'Defend d5 with c6 so the light bishop stays free.'),
  line("King's Indian Defence", 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O', 'Black lets White take the centre, then strikes it with e5.'),
  line('English Opening', 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5', 'Control d5 from the side.'),
];

/** Openings the user can choose to practise, by the colour they play. */
export const PRACTICE = {
  w: ['Italian Game', 'London System', 'Ruy Lopez', "Queen's Gambit Declined"],
  b: ['Italian Game', 'Caro-Kann Defence', 'Sicilian Defence', "Queen's Gambit Declined"],
};

const clean = (san) => san.replace(/[+#]/g, '');
const follows = (entry, history) =>
  history.length <= entry.moves.length && history.every((san, i) => clean(san) === entry.moves[i]);

/**
 * Where the game stands in the book. `next` lists book continuations;
 * a preferred opening, if still reachable, comes first.
 */
export function bookInfo(history, preferred) {
  let matches = BOOK.filter((e) => follows(e, history));
  matches.sort((a, b) => (b.name === preferred) - (a.name === preferred));
  const next = [];
  for (const e of matches) {
    const san = e.moves[history.length];
    if (san && !next.some((n) => n.san === san)) next.push({ san, name: e.name, idea: e.idea });
  }
  const current = history.length >= 2 ? matches[0] : null;
  return { name: current?.name ?? null, idea: current?.idea ?? null, next };
}
