// Shared line icons and chessmen. All chessmen sit on the same baseline.
const paths = {
  menu:'M4 6H20M4 12H20M4 18H20',
  expand:'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15',
  shrink:'M9 4V9H4M20 9H15V4M15 20V15H20M4 15H9V20',
  learn:'M2 5Q7 3 12 6Q17 3 22 5V20Q17 18 12 21Q7 18 2 20ZM12 6V21',
  play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',
  sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19',
  help:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17v.1',
  safety:'M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6ZM8 12L11 15L16 9',
  free:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 12v.1',
  mate:'M3 6L8 11L12 4L16 11L21 6L19 17H5ZM6 21H18',
  backrank:'M5 3H8V6H11V3H13V6H16V3H19V9L16 12L17 18H19V21H5V18H7L8 12L5 9ZM8 12H16M7 18H17',
  forks:'M12 21V14L5 7V3M2 6L5 3L8 6M12 14L19 7V3M16 6L19 3L22 6',
  pins:'M14 3L21 10M15 4L8 10L4 11L13 20L14 16L20 9M8 16L2 22',
  openings:'M5 22V3M5 4C11 0 13 8 20 4V15C13 19 11 11 5 15',
  endgames:'M8 3H16V10Q16 15 12 15Q8 15 8 10ZM8 5H3Q3 12 8 12M16 5H21Q21 12 16 12M12 15V20M7 21H17',
  settings:'M3 6H6M10 6H21M3 12H14M18 12H21M3 18H7M11 18H21M6 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  flip:'M4 10V7Q4 5 6 5H19L16 2M19 5L16 8M20 14V17Q20 19 18 19H5L8 22M5 19L8 16',
  reset:'M4 4V10H10M4 10A8.5 8.5 0 1 1 5 17',
  prev:'M15 5L8 12L15 19',next:'M9 5L16 12L9 19',
  hint:'M9 17Q9 15 7 13A7 7 0 1 1 17 13Q15 15 15 17ZM10 21H14',
  eye:'M1 12Q12 -4 23 12Q12 28 1 12ZM16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12',
  threats:'M11 4Q12 2 13 4L22 19Q23 21 21 21H3Q1 21 2 19ZM12 9V13M12 17V17.1',
  checks:'M14 2L4 14H11L10 22L20 10H13Z',
  strategy:'M3 20L9 14L13 17L21 5M14 5H21V12',
  count:'M4 6H20M4 12H20M4 18H20M9 3V9M15 9V15M7 15V21',
  path:'M4 4H9V9H4ZM15 15H20V20H15ZM13 6H17Q23 6 20 12M11 18H7Q1 18 4 12',
  tick:'M4 12L10 18L21 6',down:'M5 9L12 16L19 9',
};
export function icon(name) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
  return span;
}
const shapes = {
  p:['M12 40Q12 36 16 33Q19 30 19 24A9 9 0 1 1 29 24Q29 30 32 33Q36 36 36 40Z','M18 25H30'],
  r:['M10 40L14 33L15 18L9 14V5H16V10H21V5H27V10H32V5H39V14L33 18L34 33L38 40Z','M11 14H37M15 19H33M14 33H34'],
  b:['M10 40Q12 36 19 34L20 29Q7 23 24 8Q41 23 28 29L29 34Q36 36 38 40ZM24 3A3 3 0 1 0 24 9A3 3 0 1 0 24 3','M29 14L23 21M18 29H30M18 34H30'],
  n:['M10 40C12 32 25 30 25 21L18 24L13 29Q10 30 6 26L6 23L14 11L13 4L20 8L25 5L26 9C38 12 40 26 39 40Z','M16 16L19 15M9 24L10 23M27 14Q35 20 34 32'],
  k:['M11 39L13 32Q-2 13 12 13Q18 13 21 19Q18 13 24 9Q30 13 27 19Q30 13 36 13Q50 13 35 32L37 39Z','M21 19L24 27L27 19M12 31Q24 26 36 31'],
  q:['M11 39L13 32L5 12L16 22L14 8L21 21L24 5L27 21L34 8L32 22L43 12L35 32L37 39Z','M12 30Q24 25 36 30'],
};
export function chessman(type, white) {
  const [shape, detail] = shapes[type];
  const ink = '#17191c';
  const base = type === 'p' ? 12 : 9;
  return `<svg aria-hidden="true" viewBox="0 0 48 48" stroke="${ink}" fill="${white ? '#fffcf2' : '#25282d'}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">
    ${type === 'k' ? '<path d="M24 2V10M19 5H29" stroke-width="2.8"/>' : ''}
    <path d="${shape}"/>
    ${type === 'q' ? [[5,12],[14,8],[24,5],[34,8],[43,12]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.4"/>`).join('') : ''}
    <path d="M${base} 39H${48-base}Q${51-base} 39 ${51-base} 44H${base-3}Q${base-3} 39 ${base} 39Z"/>
    <path d="${detail}${white?'':`M${base+2} 39H${46-base}`}" fill="none" stroke="${white ? ink : '#c3c9c6'}" stroke-width="${white?2.1:1.55}"/>
  </svg>`;
}
