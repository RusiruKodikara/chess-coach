// A small opening book: the lines a beginner meets most, each with its plan.
const line = (name, moves, idea) => ({ name, moves: moves.split(' '), idea });

export const BOOK = [
  line('Italian Game', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O', 'Aim the bishop at f7, castle early, then prepare d4.'),
  line('Italian Game: Two Knights', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O d6 c3', 'Keep e4 defended with d3, castle, and do not rush attacks.'),
  line('Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6', 'Pressure the knight that guards e5, then build the centre.'),
  line('Scotch Game', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3', 'Open the centre early for quick piece play.'),
  line('Petrov Defence', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4', 'Black counterattacks e4 instead of defending e5.'),
  line('Sicilian Defence: Najdorf', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Black trades a side pawn for a centre pawn and fights for d4.'),
  line('Sicilian Defence: Sveshnikov', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5', 'Black trades a side pawn for a centre pawn and fights for d4.'),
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
  line('Sicilian Defence', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', 'In the Dragon, put the bishop on g7 to pressure the long diagonal.'),
  line('Closed Sicilian', 'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6', 'White keeps the centre closed and can build a kingside attack with f4.'),
  line('Alapin Sicilian', 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3', 'Use c3 to prepare d4. Develop quickly if Black attacks the centre first.'),
  line('Vienna Game', 'e4 e5 Nc3 Nf6 Bc4 Nc6 d3 Bc5', 'Keep the option of f4 while the knight on c3 protects e4.'),
  line("King's Gambit", 'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5', 'White offers a pawn to open lines. Watch for checks on h4 before grabbing material.'),
  line('Four Knights', 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O', 'Develop both knights, castle and prepare a central break with d4.'),
  line('Philidor Defence', 'e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7', 'Black supports e5 with a pawn. White can take space while Black prepares to castle.'),
  line('Evans Gambit', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4', 'White gives a pawn to chase the bishop and build a broad centre with tempo.'),
  line('French Advance', 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6', 'Black piles pressure on d4, the base of the advanced pawn chain.'),
  line('French Exchange', 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O', 'The centre is symmetrical. Look for useful rook activity on the open e-file.'),
  line('Pirc Defence', 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O', 'Black allows a large centre and plans to challenge it with e5 or c5.'),
  line("Alekhine's Defence", 'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4', 'Black invites the pawns forward, then attacks their support.'),
  line('Modern Defence', 'e4 g6 d4 Bg7 Nc3 d6 f4 a6 Nf3', 'Black delays the king knight and uses the long diagonal to challenge d4.'),
  line('Nimzo-Indian', 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5', 'Pin the knight to restrain e4. Trading on c3 can double the white pawns.'),
  line("Queen's Indian", 'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O', 'The bishop on b7 fights for e4 from a distance.'),
  line('Grünfeld Defence', 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7', 'White builds a pawn centre. Black attacks d4 with the bishop and a later c5.'),
  line('Catalan', 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O', 'Use the long diagonal to put lasting pressure on the queenside.'),
  line('Dutch Defence', 'd4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O', 'Black controls e4 with the f-pawn but needs to protect the exposed king.'),
  line('Modern Benoni', 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6', 'White has central space. Black can seek queenside play with a6 and b5.'),
  line('Semi-Slav', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5', 'Black defends d5 twice, then gains space by chasing the bishop.'),
  line('Réti Opening', 'Nf3 d5 c4 e6 g3 Nf6 Bg2 Be7 O-O O-O', 'Attack d5 from the wing and keep the central pawns flexible.'),
  line("King's Indian Attack", 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5 e4', 'Support e4 with d3 and the knight on d2 before opening the centre.'),
  line('Danish Gambit', 'e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2', 'White trades two pawns for open diagonals. Look for threats to f7 and g7.'),
  line("Queen's Gambit Exchange", 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O', 'White can advance the b-pawn later to create a weak pawn on c6.'),
];

/** Openings the user can choose to practise, by the colour they play. */
const names = BOOK.map(entry => entry.name);
export const PRACTICE = { w: names, b: names };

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
  const current = history.length >= 2 && (matches.length === 1 || matches[0]?.name === preferred)
    ? matches[0] : null;
  return { name: current?.name ?? null, idea: current?.idea ?? null, next };
}
