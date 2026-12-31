// A read-only second board. Each narrated sentence carries its own position,
// so going backwards or jumping between branches never changes the game.
import { $, el } from './ui.js';
import { chessman } from './art.js';
import { board, piecesFromFen, drawArrows } from './board.js';

import { Chess } from './chess.js';

let active = null;
const names = {p:'Pawn',n:'Knight',b:'Bishop',r:'Rook',q:'Queen',k:'King'};
const tint = kind => 'var(--'+kind+')';

// Connect only relationships mentioned in this sentence. An arrow shows
// control of a square, which can include a friendly piece occupying it.
function relationships(fen, map, spoken, to, arrows) {
  if (!to || !spoken.length || !/attack|cover|control|support|guard|defend|protect|pressure|target|threat|pins?\b/i.test(active.text)) return;
  const game = new Chess(fen, { skipValidation:true });
  const links = new Set(arrows.map(a=>a.uci.slice(0,4)));
  function link(a,b) {
    if (!map[a] || a===b || links.has(a+b) || links.has(b+a)) return;
    if (!game.attackers(b,map[a].color).includes(a)) return;
    const hostile = map[b] && map[a].color!==map[b].color;
    arrows.push({uci:a+b,color:tint(hostile?'danger':map[b]?'good':'neutral')});
    links.add(a+b);
  }
  for (const s of spoken) {
    if (/support|protect|guard|defend/i.test(active.text) && map[s]?.color===map[to]?.color) link(s,to);
    if (s!==active.uci.slice(0,2)) link(to,s);
  }
}

function diagram() {
  if (document.body.dataset.mode !== 'play') return;
  const { fen,flip } = board.position;
  const map = piecesFromFen(active?.fen || fen);
  const move = active?.uci;
  const color = tint(active?.kind || 'neutral');
  const spoken = active?.text.match(/[a-h][1-8]/g) || [];
  const squares = [...new Set([...(active?.squares || []),...spoken])];
  const files = flip ? 'hgfedcba' : 'abcdefgh';
  const ranks = flip ? '12345678' : '87654321';
  const cells=[];
  for (const r of ranks) for (const f of files) {
    const s = f+r;
    const p = map[s];
    const dark = (f.charCodeAt(0)+Number(r))%2===0;
    const cell = el('div',{className:dark?'dark':''});
    cell.dataset.square=s;
    if (p) cell.append(el('span',{innerHTML:chessman(p.type,p.color==='w')}));
    if (r === ranks[7]) cell.append(el('small',{className:'file'},f));
    if (f === files[0]) cell.append(el('small',{className:'rank'},r));
    if (move?.includes(s)) cell.classList.add('inLine');
    if (squares.includes(s)) cell.append(el('b',{},s));
    cells.push(cell);
  }
  $('diagramGrid').replaceChildren(...cells);
  $('diagram').style.setProperty('--ink',color);
  $('playback').style.setProperty('--ink',color);
  const arrows = (active?.arrows || (move ? [move] : [])).map(uci=>({uci,color}));
  relationships(active?.fen || fen,map,spoken,move?.slice(2,4),arrows);
  // Leave the incoming side clear so a label never hides a knight's arrowhead.
  for (const {uci} of arrows) {
    const target=uci.slice(2,4);
    const label=cells[ranks.indexOf(target[1])*8+files.indexOf(target[0])]?.querySelector('b');
    if (!label) continue;
    const dx=files.indexOf(target[0])-files.indexOf(uci[0]);
    const dy=ranks.indexOf(target[1])-ranks.indexOf(uci[1]);
    if (dx<0) Object.assign(label.style,{left:'0',right:'auto'});
    if (dy<0) Object.assign(label.style,{top:'0',bottom:'auto'});
    label.style.borderRadius='3px';
  }
  drawArrows(arrows,squares,color,$('diagramArrows'));
  $('subject').textContent=active?.label || (active ? 'Coach' : 'Live position');
  const from = move?.slice(0,2), to = move?.slice(2,4);
  const piece = active?.piece || names[(map[from] || map[to])?.type] || '';
  $('routeLabel').textContent=move ? `${piece}  ${from} → ${to}` : squares.join(' · ');
  const text=active?.text || ($('support').value === 'after'
    ? 'Choose your move. I’ll explain it once you play.'
    : 'Your game stays on the live board. Explore the coach’s moves here.');
  $('sentence').replaceChildren(...text.split(/([a-h][1-8])/g).map(t=>/^[a-h][1-8]$/.test(t) ? el('b',{},t) : t));
  $('diagram').ariaLabel=[$('subject').textContent,$('routeLabel').textContent,text].filter(Boolean).join('. ');
}
// Enlarge once per explanation. Later sentences (including delayed audio
// events) must respect a manual return to the game.
let autoLarge = false;
function startTeaching() {
  if (document.body.dataset.mode !== 'play' || document.body.classList.contains('analysisLarge')) return;
  autoLarge = true;
  setAnalysisLarge(true);
}
document.addEventListener('coach-start',startTeaching);
document.addEventListener('coach-finished',()=>{
  if (autoLarge) setAnalysisLarge(false);
  autoLarge = false;
});
document.addEventListener('coach-cue', e=>{
  if (document.body.dataset.mode === 'play') {
    if (!e.detail) {
      setAnalysisLarge(false);
      autoLarge = false;
    } else if (!active) startTeaching();
  }
  active=e.detail;
  diagram();
});
$('board').addEventListener('position',diagram);
$('board').addEventListener('orientation',diagram);

// Move the existing boards, preserving the current cue, clock and game.
const compact = matchMedia('(max-width:760px)');
const liveHead = document.querySelector('.boardtop');
function placePlayback() {
  const large = document.body.classList.contains('analysisLarge');
  const parent = $(large && compact.matches ? 'left' : 'studio');
  if ($('playback').parentElement !== parent) parent.append($('playback'));
}
compact.addEventListener('change',placePlayback);

export function setAnalysisLarge(large) {
  if (document.body.classList.contains('analysisLarge') === large) return;
  document.body.classList.toggle('analysisLarge',large);
  const live = $(large ? 'studio' : 'left');
  const analysis = $(large ? 'left' : 'studio');
  live.prepend(liveHead,$('boardwrap'));
  analysis.prepend($('analysisHead'),$('diagram'));
  placePlayback();
  $('board').inert = large;
  $('promo').inert = large;
  $('resumeGame').hidden = !large;
  $('swapBoards').ariaPressed = String(large);
  $('swapBoards').lastElementChild.textContent = large ? 'Back to game' : 'Swap boards';
  $('studio').ariaLabel = large ? 'Live game and coach controls' : 'Coach analysis';
}
function swap() {
  autoLarge = false;
  const large = !document.body.classList.contains('analysisLarge');
  setAnalysisLarge(large);
  $('swapBoards').focus({preventScroll:true});
  const rect = $('left').getBoundingClientRect();
  if (rect.top < 0 || rect.top > innerHeight/3) $('left').scrollIntoView({block:'start'});
}
$('swapBoards').onclick = swap;
$('resumeGame').onclick = swap;
