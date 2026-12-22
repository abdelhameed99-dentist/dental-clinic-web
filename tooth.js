'use strict';
// Draws one tooth on the chart, in a shape that matches its type (incisor, canine, premolar, molar).
// Every price-list item has a "look" (visual) and a colour. Planned/agreed/scheduled work is a dashed outline, done work is solid,
// an open diagnosis is a problem mark (a decay spot, a crack...) with a white edge, drawn on top so it shows over any work.
// A resolved diagnosis is not drawn (the list keeps it). A missing or extracted tooth disappears.
// The marks are positioned from each shape's own geometry (occlusal point, crown outline, root lines).

// viewBox is 0 0 24 40: crown on top (y 2..17), roots below. Lower teeth are mirrored by CSS.
const CEJ = 17; // where crown meets root

// CLN-09: drawn after the real outline of each tooth type, seen from the cheek side: rounded cusps that run smoothly into each other,
// a crown that bulges and narrows at the neck, and roots that taper to a rounded tip (no sharp corners anywhere).
const crownPaths = {
  incisor: 'M6.8 2.9C7.2 2.1 9.4 1.9 12 1.9C14.6 1.9 16.8 2.1 17.2 2.9C17.5 5 17.2 9 16.5 12.2C15.9 15 14.5 17.3 12 17.4C9.5 17.3 8.1 15 7.5 12.2C6.8 9 6.5 5 6.8 2.9Z',
  canine: 'M12 1.7C13.6 1.7 15.5 3.5 16.7 5.9C17.6 7.8 17.4 11.3 16.5 13.9C15.8 16 14.3 17.4 12 17.4C9.7 17.4 8.2 16 7.5 13.9C6.6 11.3 6.4 7.8 7.3 5.9C8.5 3.5 10.4 1.7 12 1.7Z',
  premolar: 'M6.6 6C6.9 3.7 9 2.3 12 2.3C15 2.3 17.1 3.7 17.4 6C17.7 9.4 17.1 12.6 16 14.8C15.2 16.5 13.8 17.4 12 17.4C10.2 17.4 8.8 16.5 8 14.8C6.9 12.6 6.3 9.4 6.6 6Z',
  molar: 'M3.8 6C3.8 3.6 5.6 2.4 7.8 2.6C9.6 2.8 10.6 4 12 4C13.4 4 14.4 2.8 16.2 2.6C18.4 2.4 20.2 3.6 20.2 6C20.4 9.4 19.8 12.6 18.6 14.8C17.6 16.6 15.2 17.4 12 17.4C8.8 17.4 6.4 16.6 5.4 14.8C4.2 12.6 3.6 9.4 3.8 6Z',
};

// A tapering root with a rounded tip: centre x, top y, bottom y, width at the top, sideways bend of the tip.
const root = (x, top, bottom, w, bend = 0) => {
  const h = bottom - top, tx = x + bend, r = Math.max(1, w * 0.24), f = (v) => +v.toFixed(2);
  return `M${f(x - w / 2)} ${top}C${f(x - w / 2 + bend * 0.15)} ${f(top + h * 0.5)} ${f(tx - r * 1.25)} ${f(bottom - h * 0.18)} ${f(tx - r)} ${f(bottom - r * 0.7)}`
    + `Q${f(tx)} ${f(bottom + r * 0.55)} ${f(tx + r)} ${f(bottom - r * 0.7)}`
    + `C${f(tx + r * 1.25)} ${f(bottom - h * 0.18)} ${f(x + w / 2 + bend * 0.15)} ${f(top + h * 0.5)} ${f(x + w / 2)} ${top}Z`;
};

// One entry per anatomical shape. `lines` are the root canals, `occlusal` the centre of the biting surface, `shine` the light on the enamel.
const SHAPES = {
  incisor: { crown: crownPaths.incisor, roots: [root(12, 14, 37.6, 8)], lines: ['M12 19C12 25 12 30 12 34.5'], occlusal: [12, 6.4], shine: [9.6, 7.4] },
  canine: { crown: crownPaths.canine, roots: [root(12, 14, 39, 8.4)], lines: ['M12 19C12 26 12 31 12 36'], occlusal: [12, 6.4], shine: [9.8, 8] },
  premolar: { crown: crownPaths.premolar, roots: [root(12, 14, 36, 7.8)], lines: ['M12 19C12 25 12 29 12 33'], occlusal: [12, 7.2], shine: [9.6, 7.6] },
  premolar2: { crown: crownPaths.premolar, roots: [root(9.6, 14, 35.4, 5.2, -0.7), root(14.4, 14, 35.4, 5.2, 0.7)], lines: ['M9.6 19C9.4 25 9.2 29 9 32.6', 'M14.4 19C14.6 25 14.8 29 15 32.6'], occlusal: [12, 7.2], shine: [9.6, 7.6] },
  molarU: { crown: crownPaths.molar, roots: [root(6.9, 14, 34.4, 6.4, -1.3), root(12, 14, 36, 5.2), root(17.1, 14, 34.4, 6.4, 1.3)], lines: ['M6.8 19C6.4 24 6 28 5.6 31.6', 'M12 19C12 25 12 29 12 33.4', 'M17.2 19C17.6 24 18 28 18.4 31.6'], occlusal: [12, 8.6], shine: [7, 7.6] },
  molarL: { crown: crownPaths.molar, roots: [root(8.1, 14, 35.4, 7.4, -1), root(15.9, 14, 35.4, 7.4, 1)], lines: ['M8 19C7.6 24 7.4 28 7 32.4', 'M16 19C16.4 24 16.6 28 17 32.4'], occlusal: [12, 8.6], shine: [7, 7.6] },
};

// Which shape a tooth number (FDI) has: the first digit is the quadrant (1-2 upper, 3-4 lower; 5-6 upper and 7-8 lower for the baby
// teeth), the second the position. Baby teeth have no premolars: positions 4 and 5 are their molars.
function toothShapeKey(n) {
  const quadrant = Math.floor(Number(n) / 10), pos = Number(n) % 10, upper = [1, 2, 5, 6].includes(quadrant);
  if (pos <= 2) return 'incisor';
  if (pos === 3) return 'canine';
  if (quadrant >= 5) return upper ? 'molarU' : 'molarL';
  if (pos === 4) return upper ? 'premolar2' : 'premolar';
  if (pos === 5) return 'premolar';
  return upper ? 'molarU' : 'molarL';
}
// "incisor" | "canine" | "premolar" | "molar" (used for sizing)
function toothKind(n) { const p = Number(n) % 10; return p <= 2 ? 'incisor' : p === 3 ? 'canine' : Math.floor(Number(n) / 10) >= 5 || p > 5 ? 'molar' : 'premolar'; }

// CLN-01b: the baby (primary) teeth, FDI 51 to 85, in chart order (the patient's right on the left of the screen)
const PRIMARY_UPPER = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
const PRIMARY_LOWER = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];
const isPrimaryTooth = (n) => Math.floor(Number(n) / 10) >= 5;
// The number shown for a tooth. The app keeps FDI numbers; Universal (1-32, baby teeth A-T) and Palmer (1-8 / A-E with the quadrant's corner)
// are only how they are written on the screen.
function toothLabel(n, system) {
  const v = Number(n), q = Math.floor(v / 10), p = v % 10;
  if (!Number.isInteger(v) || q < 1 || q > 8 || p < 1 || p > (q >= 5 ? 5 : 8)) return String(n == null ? '' : n);
  if (system === 'universal') {
    if (q <= 4) return String(q === 1 ? 9 - p : q === 2 ? 8 + p : q === 3 ? 25 - p : 24 + p);
    return 'ABCDEFGHIJKLMNOPQRST'[q === 5 ? 5 - p : q === 6 ? 4 + p : q === 7 ? 15 - p : 14 + p];
  }
  if (system === 'palmer') {
    const s = q >= 5 ? 'ABCDE'[p - 1] : String(p), k = q >= 5 ? q - 4 : q;
    return k === 1 ? `${s}┘` : k === 2 ? `└${s}` : k === 3 ? `┌${s}` : `${s}┐`;   // upper right, upper left, lower left, lower right
  }
  return String(v);
}
let TOOTH_SYSTEM = 'fdi';   // set from the clinic's setting (tooth_numbering)
const TN = (n) => toothLabel(n, TOOTH_SYSTEM);
// Which teeth a patient's chart shows: their own choice, or by age (under 6 the baby teeth, 6 to 12 both, older the adult teeth;
// unknown age: adult). A tooth that already has something recorded is never hidden: then both sets are shown.
function dentitionOf(p, age) {
  if (p && ['permanent', 'primary', 'mixed'].includes(p.dentition)) return p.dentition;
  if (age == null || !Number.isFinite(Number(age))) return 'permanent';
  return age < 6 ? 'primary' : age <= 12 ? 'mixed' : 'permanent';
}
// the rows of the chart: [teeth, lower?, baby?]
function chartRows(dentition, recordedTeeth = []) {
  const PU = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28], PL = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
  let d = dentition;
  const has = (set) => recordedTeeth.some((t) => set.includes(Number(t)));
  if (d === 'primary' && has([...PU, ...PL])) d = 'mixed';
  if (d === 'permanent' && has([...PRIMARY_UPPER, ...PRIMARY_LOWER])) d = 'mixed';
  if (d === 'primary') return [[PRIMARY_UPPER, false, true], [PRIMARY_LOWER, true, true]];
  if (d === 'mixed') return [[PU, false, false], [PRIMARY_UPPER, false, true], [PRIMARY_LOWER, true, true], [PL, true, false]];
  return [[PU, false, false], [PL, true, false]];
}
if (typeof module === 'object' && module.exports) module.exports = { toothLabel, dentitionOf, chartRows, toothShapeKey, toothKind, PRIMARY_UPPER, PRIMARY_LOWER, isPrimaryTooth, get surfLabel() { return surfLabel; }, get surfaceSide() { return surfaceSide; }, get occlusalView() { return occlusalView; } };

// CLN-09: the soft enamel and root colours the teeth are painted with (one set for the whole chart; the computer and the phone put it once inside .chart)
const TOOTH_DEFS = `<svg class="tc-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
  <linearGradient id="tc-enamel" x1="0" y1="0" x2="1" y2=".35"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#f3f6fa"/><stop offset="1" stop-color="#d9e1ec"/></linearGradient>
  <linearGradient id="tc-root" x1="0" y1="0" x2="1" y2=".2"><stop offset="0" stop-color="#fcf6ea"/><stop offset=".6" stop-color="#f1e6d1"/><stop offset="1" stop-color="#e2d2b4"/></linearGradient>
  <radialGradient id="tc-occ" cx=".42" cy=".4" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f1f4f9"/><stop offset="1" stop-color="#dde4ee"/></radialGradient>
</defs></svg>`;

// Drawing order: big areas first, small marks on top.
const LAYER_ORDER = ['crown', 'veneer', 'bridge', 'implant', 'denture', 'filling', 'decay', 'rootcanal', 'fracture', 'braces', 'whitening', 'cleaning', 'extraction', 'generic'];
const SPARK = (x, y, r) => `M${x} ${y - r}L${x + r * .3} ${y - r * .3}L${x + r} ${y}L${x + r * .3} ${y + r * .3}L${x} ${y + r}L${x - r * .3} ${y + r * .3}L${x - r} ${y}L${x - r * .3} ${y - r * .3}Z`;

// state: 'done' | 'finding' (solid), 'resolved' (solid but faded), anything else (planned / agreed / scheduled) = outline
function toothMark(visual, c, state, id, shape) {
  const solid = state === 'done' || state === 'finding' || state === 'resolved';
  const fade = state === 'resolved' ? ' opacity=".4"' : '';
  const fill = (solid ? `fill="${c}"` : `fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="1.2" stroke-dasharray="1.8 1.4"`) + fade;
  const line = (w) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${solid ? '' : ' stroke-dasharray="2 1.8" opacity=".9"'}${fade}`;
  const [ox, oy] = shape.occlusal;
  const wide = shape === SHAPES.molarU || shape === SHAPES.molarL;
  switch (visual) {
    case 'decay': return `<circle cx="${ox}" cy="${oy}" r="${wide ? 3.5 : 2.9}" ${fill}/>`;
    case 'filling': {   // CLN-10: on the surfaces it was recorded on (the biting surface when none was chosen)
      if (!SURF_NOW) return `<rect x="${ox - (wide ? 5 : 4)}" y="${oy - 2.6}" width="${wide ? 10 : 8}" height="5.4" rx="2.5" ${fill}/>`;
      return surfacePoints(id, SURF_NOW, shape).map(([x, y]) => (y === oy && x === ox
        ? `<rect x="${ox - (wide ? 5 : 4)}" y="${oy - 2.6}" width="${wide ? 10 : 8}" height="5.4" rx="2.5" ${fill}/>`
        : `<rect x="${x - 2.4}" y="${y - 2.8}" width="4.8" height="5.6" rx="2.2" ${fill}/>`)).join('');
    }
    case 'crown': return `<path d="${shape.crown}" ${fill}/>`;
    case 'veneer': return `<g clip-path="url(#cp-${id})"><rect x="0" y="0" width="${wide ? 9 : 10}" height="${CEJ + 1}" ${fill}/></g>`;
    case 'bridge': return `<rect x="0.5" y="3.4" width="23" height="3.2" rx="1.6" ${fill}/>`;
    case 'implant': return `<path d="${shape.crown}" ${fill}/><rect x="10.2" y="${CEJ + 0.4}" width="3.6" height="19.6" rx="1.4" ${fill}/>${solid ? '<path d="M8.6 21.4h6.8M9 24.4h6M9.4 27.4h5.2M9.8 30.4h4.4M10.2 33.4h3.6" stroke="#fff" stroke-width=".9" fill="none"/>' : ''}`;
    case 'rootcanal': return shape.lines.map((l) => `<path d="${l}" ${line(1.8)}/>`).join('');
    case 'fracture': return `<path d="M${ox + 0.6} 1.8L${ox - 1.8} 6.4L${ox + 1.6} 8.6L${ox - 1.2} 13.4" ${line(1.8)}/>`;
    case 'braces': return `<path d="M0.5 9.2H23.5" ${line(1.3)}/><rect x="${ox - 3.4}" y="6.6" width="6.8" height="5.2" rx="1.2" ${fill}/>`;
    case 'denture': return `<path d="M2.5 ${CEJ + 4}Q12 ${CEJ - 2.4} 21.5 ${CEJ + 4}" ${line(2.6)}/>`;
    case 'cleaning': return `<path d="${SPARK(18, 6, 4)}" ${fill}/>`;
    case 'whitening': return `<path d="${SPARK(6.4, 7, 4)}" ${fill}/><path d="${SPARK(17.4, 12.4, 2.4)}" ${fill}/>`;
    case 'extraction': return `<path d="M5 3L19 36M19 3L5 36" ${line(2.2)}/>`;
    default: return `<circle cx="${ox}" cy="${oy}" r="2.6" ${fill}/>`;
  }
}

// CLN-10: where a surface is on the tooth seen from the cheek (the big drawing): the biting surface at the top, mesial and distal at the
// sides (towards the middle of the arch or away from it), buccal and lingual on the face of the crown.
function surfacePoints(tooth, surfaces, shape) {
  const wide = shape === SHAPES.molarU || shape === SHAPES.molarL;
  const [ox, oy] = shape.occlusal, side = wide ? 6.4 : 4.4;
  const at = { c: [ox, oy], l: [12 - side, 9.4], r: [12 + side, 9.4], t: [12, 11.6], b: [12, 11.6] };
  const pts = [...new Set(String(surfaces || '').split('').map((sf) => surfaceSide(tooth, sf)).filter(Boolean).map((k) => (k === 'b' ? 't' : k)))];
  return pts.length ? pts.map((k) => at[k]) : [[ox, oy]];
}
// a small cavity with an uneven edge (always the same shape, so the chart does not flicker)
const blob = (x, y, r) => {
  const k = [1, .82, 1.06, .9, 1.1, .86], n = k.length, pt = (i) => { const a = (i / n) * Math.PI * 2 - .4; return [x + Math.cos(a) * r * k[i % n], y + Math.sin(a) * r * k[i % n] * .9]; };
  let d = `M${pt(0).map((v) => v.toFixed(2)).join(' ')}`;
  for (let i = 0; i < n; i++) { const [ax, ay] = pt(i), [bx, by] = pt(i + 1), mx = (ax + bx) / 2, my = (ay + by) / 2; d += `Q${ax.toFixed(2)} ${ay.toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`; }
  return d + 'Z';
};
// An open diagnosis: the problem itself, in the finding's colour, with a white edge so it reads over the tooth and over any work.
function findingMark(tooth, visual, c, shape) {
  const wide = shape === SHAPES.molarU || shape === SHAPES.molarL;
  const [ox] = shape.occlusal;
  const halo = (d, w) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  switch (visual) {
    case 'decay': return surfacePoints(tooth, SURF_NOW, shape).map(([x, y]) => {
      const d = blob(x, y, wide ? 2.9 : 2.4);
      return `${halo(d, 1.6)}<path d="${d}" fill="${c}"/><path d="${blob(x + .3, y + .2, wide ? 1.3 : 1.05)}" fill="#000" fill-opacity=".28"/>`;
    }).join('');
    case 'fracture': {
      const d = `M${ox + 1.2} 1.4L${ox - 1.6} 5.4L${ox + 1.5} 8.2L${ox - 1.1} 11.6L${ox + .7} 14.6`, br = `M${ox + 1.5} 8.2L${ox + 3.6} 9.8`;
      return `${halo(d, 3.4)}${halo(br, 2.8)}<path d="${d}" fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="${br}" fill="none" stroke="${c}" stroke-width="1.2" stroke-linecap="round"/>`;
    }
    default: {   // any other look: the same drawing as the work, with the white edge and a warning ring around it
      const m = toothMark(visual, c, 'finding', tooth, shape);
      return `<g filter="url(#fx-${tooth})">${m}</g>`;
    }
  }
}
let SURF_NOW = null;   // the surfaces of the mark being drawn (set by toothMarks just before each mark)

// items: everything recorded for this tooth: {visual, color, status, surfaces}. Treatments use their treatment status
// (declined ones are ignored); diagnoses use 'finding' while open ('resolved' ones are not drawn).
function toothMarks(tooth, items, forceShape) {
  const live = items.filter((i) => i.status !== 'declined' && i.status !== 'resolved');
  const gone = live.some((i) => i.visual === 'missing' || (i.visual === 'extraction' && i.status === 'done'));
  // the dots under the tooth: a diamond for a diagnosis, a ring for planned work, a full dot for done work
  const dots = live.filter((i) => i.visual !== 'missing').map((i) => ({ c: i.color || '#98989d', kind: i.status === 'finding' ? 'dx' : i.status === 'done' ? '' : 'hollow' }))
    .sort((a, b) => (a.kind === 'dx' ? 0 : 1) - (b.kind === 'dx' ? 0 : 1)).slice(0, 4);
  const dotsHtml = dots.map((d) => `<b style="${d.kind === 'hollow' ? `border-color:${d.c}` : `background:${d.c}`}" class="${d.kind}"></b>`).join('');
  const shape = SHAPES[forceShape || toothShapeKey(tooth)];
  const sig = gone ? `gone|${dotsHtml}` : live.map((i) => `${i.visual}:${i.color}:${i.status}:${i.surfaces || ''}`).sort().join(',');
  if (gone) return { gone, sig, dotsHtml, svg: `<path class="ghost" d="${shape.crown}"/>${shape.roots.map((r) => `<path class="ghost" d="${r}"/>`).join('')}` };
  const id = String(tooth);
  const byLayer = (a, b) => LAYER_ORDER.indexOf(a.visual || 'generic') - LAYER_ORDER.indexOf(b.visual || 'generic');
  const sorted = live.filter((i) => i.status !== 'finding').sort(byLayer), found = live.filter((i) => i.status === 'finding').sort(byLayer);
  const hasImplant = live.some((i) => i.visual === 'implant' && i.status === 'done');
  const pontic = live.some((i) => i.pontic);   // CLN-01c: a bridge's pontic has a crown but no root of its own
  const roots = hasImplant ? '' : shape.roots.map((r) => `<path class="${pontic ? 'ghost' : 'base root'}" d="${r}"/>`).join('');
  const mark = (i) => { SURF_NOW = i.surfaces || null; return toothMark(i.visual || 'generic', i.color || '#98989d', i.status, id, shape); };
  const marks = sorted.map(mark).join('');
  const problems = found.map((i) => { SURF_NOW = i.surfaces || null; return findingMark(id, i.visual || 'generic', i.color || '#8b5e34', shape); }).join('');
  SURF_NOW = null;
  const halo = `<filter id="fx-${id}" x="-30%" y="-30%" width="160%" height="160%"><feMorphology in="SourceAlpha" operator="dilate" radius=".7" result="d"/>`
    + `<feFlood flood-color="#fff"/><feComposite in2="d" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  return { gone, sig, dotsHtml, svg: `<defs><clipPath id="cp-${id}"><path d="${shape.crown}"/></clipPath>${found.length ? halo : ''}</defs>${roots}<path class="base crown" d="${shape.crown}"/>`
    + `<ellipse class="shine" cx="${shape.shine[0]}" cy="${shape.shine[1]}" rx="1.3" ry="3.4"/>${marks}${problems}` };
}

// CLN-01c: the surfaces of a tooth. M mesial, O occlusal (incisal "I" on a front tooth), D distal, B buccal / labial, L lingual / palatal.
const isFrontTooth = (n) => Number(n) % 10 <= 3;   // incisors and canines (milk teeth too)
const surfLabel = (tooth, s) => (s ? (isFrontTooth(tooth) ? String(s).replace('O', 'I') : String(s)) : '');
// where each surface is in the small map drawn under a tooth (seen from the biting side, as the chart shows the mouth):
// mesial points to the middle of the arch, buccal to the outside (up for upper teeth, down for lower teeth)
function surfaceSide(tooth, surf) {
  const q = Math.floor(Number(tooth) / 10), right = [1, 4, 5, 8].includes(q), upper = [1, 2, 5, 6].includes(q);
  return { O: 'c', M: right ? 'r' : 'l', D: right ? 'l' : 'r', B: upper ? 't' : 'b', L: upper ? 'b' : 't' }[surf];
}
// CLN-10: who colours a surface: an open diagnosis first (it is the problem to see), then planned work, then done work.
// A diagnosis is striped in its colour, planned work is light, done work is solid.
const SURF_RANK = (i) => (i.status === 'finding' ? 3 : i.status === 'done' ? 1 : 2);
function surfaceOwners(tooth, items) {
  const on = {};
  for (const i of items) if (i.surfaces && i.status !== 'declined' && i.status !== 'resolved') for (const sf of String(i.surfaces)) {
    const side = surfaceSide(tooth, sf);
    if (side && (!on[side] || SURF_RANK(i) >= SURF_RANK(on[side]))) on[side] = i;
  }
  return on;
}
const hatchId = (pre, tooth, c) => `${pre}-${tooth}-${String(c).replace(/[^a-z0-9]/gi, '')}`;
const hatchDefs = (pre, tooth, on) => [...new Set(Object.values(on).filter((i) => i.status === 'finding').map((i) => i.color || '#8b5e34'))]
  .map((c) => `<pattern id="${hatchId(pre, tooth, c)}" patternUnits="userSpaceOnUse" width="2.6" height="2.6" patternTransform="rotate(45)"><rect width="2.6" height="2.6" fill="#fff"/><rect width="1.3" height="2.6" fill="${c}"/></pattern>`).join('');
const SURF_SHAPES = { t: '0,0 12,0 8.6,3.4 3.4,3.4', r: '12,0 12,12 8.6,8.6 8.6,3.4', b: '12,12 0,12 3.4,8.6 8.6,8.6', l: '0,12 0,0 3.4,3.4 3.4,8.6' };
// items: {surfaces, color, status}; the last one on a surface colours it (solid when done or a finding, light when only planned)
function surfaceMap(tooth, items) {
  const on = surfaceOwners(tooth, items);
  if (!Object.keys(on).length) return { svg: '', sig: '' };
  const style = (i) => { if (!i) return 'class="sf"'; const c = i.color || '#98989d';
    if (i.status === 'finding') return `fill="url(#${hatchId('sm', tooth, c)})" stroke="${c}" stroke-width=".6"`;
    return `fill="${c}" ${i.status === 'done' ? '' : 'fill-opacity=".28"'} stroke="${c}" stroke-width=".6"`; };
  const svg = `<defs>${hatchDefs('sm', tooth, on)}</defs>` + ['t', 'r', 'b', 'l'].map((k) => `<polygon points="${SURF_SHAPES[k]}" ${style(on[k])}/>`).join('') + `<rect x="3.4" y="3.4" width="5.2" height="5.2" ${style(on.c)}/>`;
  return { svg, sig: Object.entries(on).map(([k, i]) => `${k}${i.color}${i.status}`).sort().join('') };
}

// CLN-09: the biting surface of every tooth, drawn under it on the computer's chart (as dental charts show it): the outline of the
// tooth seen from above, split into its five surfaces. A surface with something recorded is coloured like the small map above.
const OCC = {
  molar: { o: 'M5 4.5C8 2.6 16 2.6 19 4.5C21.4 6.4 21.6 17.6 19 19.5C16 21.4 8 21.4 5 19.5C2.6 17.6 2.4 6.4 5 4.5Z', c: [8.4, 8.4, 7.2, 7.2] },
  premolar: { o: 'M6.6 4.2C9.6 2.4 14.4 2.4 17.4 4.2C20.2 6.4 20.2 17.6 17.4 19.8C14.4 21.6 9.6 21.6 6.6 19.8C3.8 17.6 3.8 6.4 6.6 4.2Z', c: [9, 8.6, 6, 6.8] },
  canine: { o: 'M12 4C15.6 4 19.6 8 19.6 12C19.6 16 15.6 20 12 20C8.4 20 4.4 16 4.4 12C4.4 8 8.4 4 12 4Z', c: [9.6, 9.6, 4.8, 4.8] },
  incisor: { o: 'M4.2 9C6.2 6.2 17.8 6.2 19.8 9C21.2 11 21.2 13 19.8 15C17.8 17.8 6.2 17.8 4.2 15C2.8 13 2.8 11 4.2 9Z', c: [7.4, 10.9, 9.2, 2.2] },
};
function occlusalView(tooth, items) {
  const on = surfaceOwners(tooth, items);
  const kind = toothKind(tooth), g = OCC[kind] || OCC.molar, [x, y, w, h] = g.c, x2 = x + w, y2 = y + h, id = 'oc-' + tooth;
  const sides = { t: `0,0 24,0 ${x2},${y} ${x},${y}`, r: `24,0 24,24 ${x2},${y2} ${x2},${y}`, b: `24,24 0,24 ${x},${y2} ${x2},${y2}`, l: `0,24 0,0 ${x},${y} ${x},${y2}` };
  const style = (i) => { if (!i) return 'class="sf"'; const c = i.color || '#98989d';
    if (i.status === 'finding') return `class="sf on dx" style="fill:url(#${hatchId('oh', tooth, c)});stroke:${c}"`;
    return `class="sf on" style="fill:${c}${i.status === 'done' ? '' : ';fill-opacity:.35'}"`; };
  const svg = `<defs><clipPath id="${id}"><path d="${g.o}"/></clipPath>${hatchDefs('oh', tooth, on)}</defs><path class="oc-base" d="${g.o}"/>`
    + `<g clip-path="url(#${id})">${['t', 'r', 'b', 'l'].map((k) => `<polygon points="${sides[k]}" ${style(on[k])}/>`).join('')}`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) / 2.6}" ${style(on.c)}/></g><path class="oc-edge" d="${g.o}"/>`;
  return { svg, sig: Object.entries(on).map(([k, i]) => `${k}${i.color}${i.status}`).sort().join('') };
}

// Small preview used in the price lists.
function toothPreview(visual, color, kind = 'molar') {
  const shape = { incisor: 'incisor', canine: 'canine', premolar: 'premolar', molar: 'molarL' }[kind] || 'molarL';
  const r = toothMarks('pv' + visual + color.replace('#', ''), [{ visual, color, status: visual === 'extraction' ? 'planned' : 'done' }], shape);
  return `<svg viewBox="0 0 24 40" class="tooth-prev ${r.gone ? 'gone' : ''}">${r.svg}</svg>`;
}
