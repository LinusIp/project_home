/* Hovli Explorer · parts: the shaped pieces that boxes cannot carry. Cars, plant-room machines and real foliage.
   makeFurniture (explore-look.js) hands over its drawing helpers; everything stays inside the plan rectangle it is given.
   Exposes window.HX_PARTS. */
(function(){
'use strict';
const T = THREE;

window.HX_PARTS = function(H){
const {P, add, MAT, CUT, rr, rnd, pickR, rb, cyl, ball, seg, at, pt, frame, facing, BACK} = H;

/* ---------- lofted skins: rings of [u, v, z] in a piece's own frame, joined into a smooth surface ---------- */
function loft(F, rings, mat){
  const n = rings[0].length, pos = [], idx = [];
  for(const r of rings) for(const [u, v, z] of r){ const [x, y] = pt(F, u, v), p = P(x, Math.min(z, CUT), y); pos.push(p.x, p.y, p.z); }
  for(let i = 0; i < rings.length - 1; i++) for(let j = 0; j < n; j++){ const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
  for(const [i, flip] of [[0, 1], [rings.length - 1, 0]]) for(let j = 1; j < n - 1; j++){ const a = i * n, b = a + j, c = a + j + 1; flip ? idx.push(a, b, c) : idx.push(a, c, b); }
  let vol = 0; const q = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];               // frames can mirror: turn the skin the right way out
  for(let i = 0; i < idx.length; i += 3){ const [a, b, c] = [q(idx[i]), q(idx[i + 1]), q(idx[i + 2])];
    vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
  if(vol < 0) for(let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new T.Mesh(g, mat); add(m); return m; }
/* mirror half a cross-section (v offsets from the centre line) into a closed ring */
const ring = (u, C, half) => [...half.map(([v, z]) => [u, C + v, z]), ...half.slice(1, -1).reverse().map(([v, z]) => [u, C - v, z])];

/* ---------- a long, low estate car; u runs nose to tail ---------- */
function car(x, y, w, d, z){
  const along = w > d, L = along ? w : d, W = along ? d : w, F = frame(x, y, w, d, along ? 'W' : 'N'), C = W / 2, hw = W / 2 - .03;
  const paint = [MAT.carA, MAT.carB, MAT.carC][Math.round((x * 2 + y) / 2.7) % 3], u = t => t * L, s = [z];
  const body = [[.004, .78, .32, .60, .00], [.02, .90, .25, .68, .01], [.07, .97, .20, .75, .02], [.18, 1, .19, .82, .035], [.29, 1, .19, .90, .03], [.45, 1, .19, .93, .01], [.70, 1, .19, .95, .01], [.86, .99, .21, .96, .01], [.955, .95, .26, .93, .01], [.99, .87, .32, .86, .00], [.998, .80, .38, .78, .00]];
  loft(F, body.map(([t, k, b, tp, cr]) => { const q = hw * k; return ring(u(t), C, [[0, s[0] + b], [q * .84, s[0] + b], [q * .97, s[0] + b + .09], [q, s[0] + b + (tp - b) * .52], [q * .985, s[0] + tp - .10], [q * .93, s[0] + tp - .015], [q * .6, s[0] + tp + cr * .7], [0, s[0] + tp + cr]]); }), paint);
  const cabin = [[.275, .86, .80, .915, .93], [.40, .90, .73, .92, 1.33], [.48, .905, .72, .93, 1.41], [.62, .905, .72, .94, 1.43], [.78, .895, .71, .95, 1.39], [.90, .87, .70, .95, 1.27], [.955, .84, .76, .94, .99]];
  loft(F, cabin.map(([t, wb, wt, b, tp]) => ring(u(t), C, [[0, z + b - .03], [hw * wb, z + b - .03], [hw * wb * .99, z + b + .02], [hw * wt, z + Math.max(b + .03, tp - .06)], [hw * wt * .93, z + Math.max(b + .035, tp - .01)], [0, z + tp + .01]])), MAT.smoked);
  loft(F, cabin.slice(1, 6).map(([t, , wt, , tp]) => ring(u(t), C, [[0, z + tp - .03], [hw * wt * .985, z + tp - .062], [hw * wt * .955, z + tp + .004], [hw * wt * .7, z + tp + .022], [0, z + tp + .03]])), paint);
  const pl = (t, k, h) => sg => [...pt(F, u(t), C + sg * hw * k), z + h];
  for(const sg of [-1, 1]){                                                                             // pillars, sills, mirrors, wheels
    seg(pl(.28, .85, .92)(sg), pl(.405, .735, 1.30)(sg), .026, paint); seg(pl(.60, .905, .94)(sg), pl(.60, .725, 1.38)(sg), .022, MAT.blackMatte); seg(pl(.925, .80, 1.0)(sg), pl(.875, .67, 1.27)(sg), .05, paint);
    { const [a, b, c, e] = F.R(u(.33) - .06, u(.33) + .08, C + (sg > 0 ? hw * .97 : -hw * .97 - .16), C + (sg > 0 ? hw * .97 + .16 : -hw * .97)); rb(a, b, c, e, z + .93, z + 1.04, paint, .03); }
    for(const t of [.185, .80]){ const o = v => [...pt(F, u(t), C + sg * v), z + .345], e = hw + .012;
      seg(o(e - .20), o(e - .004), .415, MAT.blackMatte, 28); seg(o(e - .24), o(e + .004), .345, MAT.tyre, 28); seg(o(e - .10), o(e + .009), .245, MAT.blackMatte, 24);
      for(let i = 0; i < 5; i++){ const a = i / 5 * 6.283 + .3, q = r => { const [px, py] = pt(F, u(t) + Math.cos(a) * r, C + sg * (e + .011)); return [px, py, z + .345 + Math.sin(a) * r]; }; seg(q(.03), q(.235), .022, MAT.steel, 6); }
      seg(o(e), o(e + .02), .05, MAT.steel, 12); } }
  for(const v of [-1, 1]){ at(F, .012, .06, C + (v > 0 ? .34 : -.80), C + (v > 0 ? .80 : -.34), z + .60, z + .655, MAT.headlamp, .01); }
  at(F, .0, .03, C - .42, C + .42, z + .36, z + .52, MAT.blackMatte, .01); at(F, L - .035, L - .004, C - .74, C + .74, z + .74, z + .775, MAT.taillamp, .008);
  at(F, L - .02, L, C - .26, C + .26, z + .50, z + .61, MAT.ceramic, .004); }

/* ---------- plant-room machines, shaped by their label ---------- */
function louvres(F, u, v1, v2, z1, z2, mat = MAT.blackMatte, pitch = .07){ for(let h = z1; h < z2 - .02; h += pitch) at(F, u, u + .012, v1, v2, h, h + pitch * .45, mat, 0); }
function fan(x, y, r, z){ cyl(x, y, r, r, z, z + .06, MAT.blackMatte, 28); cyl(x, y, r * .9, r * .9, z + .06, z + .064, MAT.chest, 28);
  for(let i = 0; i < 6; i++){ const a = i / 6 * 6.283; seg([x, y, z + .075], [x + Math.cos(a) * r * .92, y + Math.sin(a) * r * .92, z + .075], .008, MAT.steel, 5); } cyl(x, y, r * .22, r * .22, z + .06, z + .1, MAT.steel, 16); }
function cabinets(F, z, h, mat, pitch = .6){ const D = F.L, W = F.W, n = Math.max(1, Math.round(W / pitch)), c = W / n;
  at(F, .02, D - .03, .01, W - .01, z, z + .1, MAT.blackMatte, 0); at(F, 0, D, 0, W, z + .1, z + h, mat, .006);
  for(let i = 0; i < n; i++){ const a = i * c, b = a + c; at(F, D, D + .012, a + .012, b - .012, z + .13, z + h - .03, mat, .004); at(F, D + .012, D + .04, b - .075, b - .055, z + h * .48, z + h * .6, MAT.steel, .004);
    louvres(F, D + .012, a + .1, b - .12, z + .2, z + .42, MAT.blackMatte, .05); if(i % 2 === 0) at(F, D + .012, D + .018, a + .14, b - .16, z + h * .74, z + h * .84, MAT.screen, 0); at(F, D + .012, D + .022, a + .1, a + .13, z + h * .66, z + h * .685, i % 3 ? MAT.ledGreen : MAT.orange, 0); } }
function drum(x, y, r, z, h, mat){ cyl(x, y, r, r, z + .08, z + h, mat, 36); const dome = new T.Mesh(new T.SphereGeometry(r, 32, 8, 0, 6.2832, 0, Math.PI / 2), mat); dome.scale.y = .28; dome.position.copy(P(x, z + h, y)); if(z + h + r * .28 < CUT) add(dome);
  for(const t of [.12, .5, .9]) cyl(x, y, r + .012, r + .012, z + h * t, z + h * t + .035, MAT.steel, 36); for(let i = 0; i < 4; i++){ const a = i * 1.571 + .78; cyl(x + Math.cos(a) * r * .8, y + Math.sin(a) * r * .8, .04, .04, z, z + .1, MAT.blackMatte, 8); }
  cyl(x, y, .09, .09, z + h + r * .26, z + h + r * .26 + .06, MAT.steel, 16); }
function pump(x, y, z, k = 1){ cyl(x, y, .15 * k, .17 * k, z, z + .12, MAT.chest, 20); cyl(x, y, .085 * k, .085 * k, z + .12, z + .55 * k, MAT.steel, 18); cyl(x, y, .12 * k, .12 * k, z + .55 * k, z + .9 * k, MAT.machine, 22); for(let h = .58; h < .86; h += .05) cyl(x, y, .13 * k, .13 * k, z + h * k, z + (h + .018) * k, MAT.machine, 22); cyl(x, y, .1 * k, .12 * k, z + .9 * k, z + .97 * k, MAT.blackMatte, 20); }

function equip(x, y, w, d, l, z){
  const F = frame(x, y, w, d, BACK[facing(x, y, w, d)]), D = F.L, W = F.W, cx = x + w / 2, cy = y + d / 2, long = w >= d, A = Math.max(w, d), B = Math.min(w, d);
  const on = (t, o = 0) => long ? [x + t, cy + o] : [cx + o, y + t];                                     // a point t along the long side, o off its centre line
  if(l === 'TANK'){ const n = Math.max(1, Math.floor(A / B)), r = Math.min(B, A / n) / 2 - .05; for(let i = 0; i < n; i++) drum(...on(A * (i + .5) / n), r, z, 1.62, MAT.machine);
    for(const o of [-.12, .12]) seg([...on(.25, o * 2.2), z + .3], [...on(A - .25, o * 2.2), z + .3], .035, MAT.copper, 10); return; }
  if(l === 'BALANCE TANK'){ at(F, 0, D, 0, W, z, z + 1.7, MAT.machine, .03); for(let v = .3; v < W - .1; v += .45) at(F, D, D + .035, v, v + .05, z + .05, z + 1.66, MAT.steel, 0); at(F, D * .3, D * .3 + .6, W * .3, W * .3 + .6, z + 1.7, z + 1.76, MAT.chest, .02);
    seg([...pt(F, D + .08, .2), z + .25], [...pt(F, D + .08, W - .2), z + .25], .05, MAT.copper, 12); return; }
  if(l === 'CHILLER' || l === 'HEAT PUMPS' || l === 'HEAT PUMP'){ const n = Math.max(1, Math.round(A / 1.05)), top = l === 'CHILLER' ? 1.5 : 1.25;
    for(let i = 0; i < n; i++){ const a = A * i / n + .02, b = A * (i + 1) / n - .02, [x1, y1] = on(a, -B / 2 + .02), [x2, y2] = on(b, B / 2 - .02);
      rb(Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2), z + .12, z + top, MAT.machine, .025); fan(...on((a + b) / 2), Math.min(b - a, B) * .4, z + top); }
    for(const o of [-1, 1]){ const [p, q] = [on(.05, o * (B / 2 - .1)), on(A - .05, o * (B / 2 - .1))]; seg([...p, z + .06], [...q, z + .06], .05, MAT.blackMatte, 6); }
    louvres(F, D - .02, .12, W - .12, z + .3, z + top - .18, MAT.chest, .075); return; }
  if(l && l.startsWith('AHU')){ const n = Math.max(2, Math.round(W / 1.1)); at(F, .03, D - .03, .03, W - .03, z, z + .12, MAT.blackMatte, 0);
    for(let i = 0; i < n; i++){ const a = W * i / n + .012, b = W * (i + 1) / n - .012; at(F, .02, D - .02, a, b, z + .12, z + 1.45, MAT.machine, .02); at(F, D - .02, D, a + .1, b - .1, z + .24, z + 1.33, MAT.equip, .01); for(const h of [.5, 1.05]) at(F, D, D + .025, b - .2, b - .15, z + h, z + h + .12, MAT.blackMatte, .006); }
    for(const v of [W * .2, W * .8]){ const [px, py] = pt(F, D * .5, v); cyl(px, py, .32, .32, z + 1.45, CUT, MAT.steel, 30); for(let h = 1.52; h < CUT; h += .16) cyl(px, py, .335, .335, z + h, z + h + .02, MAT.metal, 30); }
    seg([...pt(F, D * .5, W * .35), z + 1.62], [...pt(F, D * .5, W * .65), z + 1.62], .13, MAT.steel, 24); return; }
  if(l && l.startsWith('GEN')){ at(F, .02, D - .02, 0, W, z, z + .16, MAT.blackMatte, .01); at(F, .06, D - .06, .06, W - .06, z + .16, z + 1.5, MAT.genset, .05); louvres(F, D - .06, W * .06, W * .34, z + .35, z + 1.2, MAT.blackMatte, .085); louvres(F, D - .06, W * .7, W * .94, z + .35, z + 1.2, MAT.blackMatte, .085);
    at(F, D - .06, D - .035, W * .42, W * .62, z + .75, z + 1.25, MAT.chest, .01); at(F, D - .035, D - .03, W * .45, W * .59, z + 1.02, z + 1.18, MAT.screen, 0); at(F, .055, D - .055, .055, W - .055, z + 1.3, z + 1.34, MAT.orange, .004);
    { const [px, py] = pt(F, D * .5, W * .84); cyl(px, py, .12, .12, z + 1.5, z + 1.58, MAT.blackMatte, 22); cyl(px, py, .08, .08, z + 1.58, CUT, MAT.steel, 22); } return; }
  if(l === 'PUMPS' || (l && l.startsWith('BOOSTER'))){ const n = Math.max(2, Math.round(A / .55)); { const [x1, y1] = on(.04, -B * .4), [x2, y2] = on(A - .04, B * .4); rb(x1, x2, y1, y2, z, z + .1, MAT.blackMatte, .01); }
    for(let i = 0; i < n; i++) pump(...on(A * (i + .5) / n), z + .1); for(const [o, h] of [[-B * .3, .26], [B * .3, .26]]){ seg([...on(.08, o), z + h], [...on(A - .08, o), z + h], .055, MAT.copper, 14); for(let i = 0; i < n; i++) seg([...on(A * (i + .5) / n, 0), z + h], [...on(A * (i + .5) / n, o), z + h], .04, MAT.copper, 10); }
    if(/UV/.test(l)) seg([...on(.3, -B * .3), z + 1.25], [...on(A - .3, -B * .3), z + 1.25], .11, MAT.steel, 22); return; }
  if(l === 'PUMP'){ rb(x + .08, x + w - .08, y + .1, y + d - .1, z, z + .1, MAT.blackMatte, .01); seg([...on(.18), z + .36], [...on(A * .62), z + .36], .2, MAT.machine, 26); seg([...on(A * .62), z + .36], [...on(A - .16), z + .36], .16, MAT.blackMatte, 24); cyl(...on(A * .3), .13, .13, z + .5, z + .72, MAT.smoked, 24); cyl(...on(A * .3), .15, .15, z + .72, z + .76, MAT.steel, 24); return; }
  if(l === 'UV'){ rb(x + .1, x + w - .1, y + d * .2, y + d * .8, z, z + .5, MAT.chest, .01); for(const h of [.72, 1.12]){ seg([...on(.1), z + h], [...on(A - .1), z + h], .13, MAT.steel, 26); for(const t of [.14, A - .18]) seg([...on(t), z + h], [...on(t + .05), z + h], .165, MAT.metal, 26); } return; }
  if(l === 'CL'){ for(const t of [.3, .7]){ const p = on(A * t); cyl(...p, .23, .23, z, z + .78, MAT.ceramic, 28); for(const h of [.2, .55]) cyl(...p, .24, .24, z + h, z + h + .03, MAT.ceramic, 28); cyl(...p, .1, .1, z + .78, z + .84, MAT.red, 18); } return; }
  if(l && l.startsWith('EV')){ for(const v of [W * .14, W * .5]){ at(F, .1, .34, v - .16, v + .16, z, z + 1.45, MAT.cabinet, .03); at(F, .34, .4, v - .12, v + .12, z + .8, z + 1.38, MAT.ceramic, .03); at(F, .4, .405, v - .05, v + .05, z + 1.26, z + 1.3, MAT.ledGreen, 0); } at(F, 0, D, W * .72, W, z + .5, z + .9, MAT.steel, .01); return; }
  cabinets(F, z, l === 'UPS' || l === 'BMS' ? 1.8 : 1.95, MAT.equip); }
function sandFilter(x, y, r, z){ drum(x, y, r, z, r > .3 ? 1.15 : .95, r > .3 ? MAT.genset : MAT.machine); if(r > .3){ seg([x + r * .5, y, z + 1.32], [x + r * 1.15, y, z + 1.32], .04, MAT.copper, 10); seg([x + r * 1.15, y, z + .2], [x + r * 1.15, y, z + 1.32], .04, MAT.copper, 10); } }

/* ---------- foliage: clouds of small leaf cards that take their shading from the cloud they belong to ---------- */
function cards(list, mat){ // [px,py,pz, ax,ay,az, bx,by,bz, nx,ny,nz]: centre, half-length axis, half-width axis, shading normal (world)
  const pos = new Float32Array(list.length * 18), nor = new Float32Array(list.length * 18); let o = 0;
  for(const c of list){ const [px, py, pz, ax, ay, az, bx, by, bz, nx, ny, nz] = c, q = [[px - ax, py - ay, pz - az], [px + bx, py + by, pz + bz], [px + ax, py + ay, pz + az], [px - bx, py - by, pz - bz]];
    for(const i of [0, 1, 2, 0, 2, 3]){ pos.set(q[i], o); nor.set([nx, ny, nz], o); o += 3; } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); const m = new T.Mesh(g, mat); add(m); return m; }
const unit = () => { let x, y, z, l; do { x = rr(-1, 1); y = rr(-1, 1); z = rr(-1, 1); l = Math.hypot(x, y, z); } while(l > 1 || l < .05); return [x / l, y / l, z / l]; };
function cloud(x, y, z, r, n, size, squash = .8, list = []){ const c = P(x, z, y);
  for(let i = 0; i < n; i++){ const d = unit(), k = r * Math.pow(rnd(), .4), a = unit(), t = unit(), b = [a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0]], bl = Math.hypot(...b) || 1, s = size * rr(.6, 1.25), w = s * rr(.3, .42);
    const n2 = [d[0], d[1] * .8 + .45, d[2]], nl = Math.hypot(...n2); list.push([c.x + d[0] * k, c.y + d[1] * k * squash, c.z + d[2] * k, a[0] * s, a[1] * s, a[2] * s, b[0] / bl * w, b[1] / bl * w, b[2] / bl * w, n2[0] / nl, n2[1] / nl, n2[2] / nl]); }
  return list; }
function leaf(x, y, z, r, mat){ if(z + r * .8 > CUT + .04) z = CUT - r * .8; return cards(cloud(x, y, z, r * 1.25, Math.max(9, Math.round(130 * r)), Math.min(.075, .03 + r * .32)), mat); }

return {car, equip, sandFilter, leaf, cards, cloud, loft};
};

/* ---------- garden and forest trees ---------- */
window.HX_TREES = function({P, add, MAT, rr, rnd}){
  const H = window.HX_PARTS({P, add, MAT, CUT:1e3, rr, rnd}), V = (x, z, y) => P(x, z, y);
  function limb(a, b, r1, r2, mat){ const A = V(a[0], a[2], a[1]), B = V(b[0], b[2], b[1]), m = new T.Mesh(new T.CylinderGeometry(r2, r1, A.distanceTo(B), 7), mat); m.position.copy(A).add(B).multiplyScalar(.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()); add(m); }
  /* a broad olive or maple: forked trunk, limbs, and a crown built from overlapping leaf clouds */
  function broad(x, y, sc = 1, z = 0, dense = 1){ const f = [x + rr(-.12, .12) * sc, y + rr(-.12, .12) * sc, z + 1.35 * sc]; limb([x, y, z - .1], f, .15 * sc, .1 * sc, MAT.bark); const A = [], B = [];
    const n = 7; for(let i = 0; i < n; i++){ const a = i / n * 6.283 + rr(-.3, .3), r = (i % 2 ? .55 : 1.05) * sc * rr(.85, 1.15), e = [x + Math.cos(a) * r, y + Math.sin(a) * r, z + rr(2.3, 3.4) * sc]; limb(f, e, .06 * sc, .025 * sc, MAT.bark);
      H.cloud(e[0], e[1], e[2] + .15 * sc, .78 * sc, Math.round(85 * dense), .13 * Math.sqrt(sc), .72, i % 2 ? A : B); }
    H.cloud(x, y, z + 3.5 * sc, .8 * sc, Math.round(80 * dense), .13 * Math.sqrt(sc), .7, A); H.cards(A, MAT.leafA); H.cards(B, MAT.leafB); }
  /* a fir: whorls of drooping boughs, each a pair of long cards */
  function fir(x, y, h = 10, z = 0){ limb([x, y, z - .1], [x, y, z + h * .97], h * .018, .02, MAT.bark); const L = []; const c = P(x, z, y), tiers = 20;
    for(let i = 0; i < tiers; i++){ const t = i / tiers, zz = h * (.12 + .84 * t), len = h * .2 * Math.pow(1 - t, .85) + .25, n = Math.round(10 - 4 * t); for(let j = 0; j < n; j++){ const a = j / n * 6.283 + i * .7 + rr(-.18, .18), l = len * rr(.8, 1.15), dx = Math.cos(a), dz = Math.sin(a), dr = .55 + .25 * (1 - t);
        for(const tilt of [-.5, .5]){ const w = l * .2, bx = -dz * w, bz = dx * w, by = tilt * w; L.push([c.x + dx * l * .5, c.y + zz - l * dr * .5, c.z + dz * l * .5, dx * l * .52, -l * dr * .5, dz * l * .52, bx, by, bz, dx * .7, .7, dz * .7]); } } }
    L.push([c.x, c.y + h * .96, c.z, 0, h * .06, 0, .09, 0, .09, 0, 1, 0]); H.cards(L, MAT.fir); }
  const bush = (x, y, z, r) => { H.cards(H.cloud(x, y, z + r * .7, r, Math.round(120 * r), .09, .8), rnd() < .5 ? MAT.leafA : MAT.leafB); };
  return {broad, fir, bush}; };
})();
