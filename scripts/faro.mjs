// Genera dist/faro.svg y dist/faro-dark.svg: la Torre de Hércules, en 3D, barre con su haz el calendario de
// contribuciones, convertido en un mar de columnas (más altas cuanto más trabajo hubo). Sin dependencias (Node 20+).
// Uso: GITHUB_TOKEN=... node scripts/faro.mjs <usuario> [carpeta-salida]
//
// Proyección oblicua: el eje u (semanas) va a la derecha, el v (días) se aleja hacia arriba a la derecha y z sube.
// El haz gira sobre el eje vertical de la torre: cuando apunta al fondo pasa por detrás de la torre, cuando apunta
// hacia quien mira pasa por delante y deslumbra. Cada columna se ilumina en el instante en que el haz la cruza.
// Animaciones: el haz con SMIL (cambia de forma) y el resto con CSS; con prefers-reduced-motion se para lo de CSS.
import { mkdirSync, writeFileSync } from "node:fs";

const [user = "agenciaRSE", out = "dist"] = process.argv.slice(2);
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("Falta GITHUB_TOKEN");

const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
  totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`;
const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "faro-svg" },
  body: JSON.stringify({ query, variables: { login: user } }),
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
const cal = json.data.user.contributionsCollection.contributionCalendar;

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// Lienzo y proyección
const W = 1000, H = 300;
const OY = 268, KX = 0.36, KY = 0.5; // suelo: y de la línea delantera; desplazamiento por unidad de profundidad
const P = (u, v, z = 0) => [u + v * KX, OY - v * KY - z];
const f = (n) => +n.toFixed(1);
const pts = (a) => a.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");

// Calendario: columnas en el plano (u, v)
const STEP_U = 13.4, STEP_V = 13, CELL = 10.4, GU = 196;
const ROT = 16; // segundos por vuelta; dos haces opuestos: cada casilla se ilumina cada ROT/2
const HALF = ROT / 2;
const TOWER = { u: 128, v: -58 }; // eje de la torre en el suelo: delante a la izquierda, para que el haz barra el calendario
const maxN = Math.max(1, ...cal.weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount)));

const cells = [];
const monthLabels = [];
cal.weeks.forEach((w, col) => {
  w.contributionDays.forEach((d) => {
    const date = new Date(d.date + "T00:00:00Z");
    const row = date.getUTCDay(); // 0 = domingo, al fondo, como en GitHub arriba
    const u = GU + col * STEP_U, v = (6 - row) * STEP_V;
    const lvl = LEVEL[d.contributionLevel] ?? 0;
    const h = d.contributionCount ? 4 + 34 * Math.sqrt(d.contributionCount / maxN) : 1.5;
    // Instante en que el haz (ángulo 0 = hacia +u, girando hacia +v) pasa por la columna
    const ang = Math.atan2(v + CELL / 2 - TOWER.v, u + CELL / 2 - TOWER.u);
    const t = ((((ang / (2 * Math.PI)) * ROT) % HALF) + HALF) % HALF;
    cells.push({ u, v, h, lvl, n: d.contributionCount, date: d.date, row, col, delay: (t - HALF).toFixed(3) });
    if (date.getUTCDate() === 1 && col < cal.weeks.length - 1) monthLabels.push({ u, m: MONTHS[date.getUTCMonth()] });
  });
});
// Pintar de atrás hacia delante y de izquierda a derecha
cells.sort((a, b) => b.v - a.v || a.u - b.u);

// Estrellas con semilla fija: el cielo no cambia de un día a otro
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const stars = Array.from({ length: 80 }, () => ({
  x: (rnd() * W).toFixed(1), y: (rnd() * 150).toFixed(1), r: (0.4 + rnd() * 1.1).toFixed(2),
  d: (rnd() * 6).toFixed(2), s: (3 + rnd() * 4).toFixed(2),
}));

const THEMES = {
  dark: {
    sky: ["#04061a", "#101645", "#2a1f5c"], star: "#ffffff", text: "#e0e7ff", sub: "#a5b4fc",
    sea: ["#0d1033", "#070920"], wave: "#6366f1",
    // Color de la cara superior de cada nivel; las caras laterales salen más oscuras
    levels: ["#1b2050", "#3730a3", "#5b4ce6", "#8b5cf6", "#c084fc"],
    lit: "#fde68a", beam: "#fff3c4", beamOp: 0.5,
    rock: ["#1a1c3d", "#0a0b1e"], stone: ["#7c83b8", "#4b5189", "#2f3466"], ramp: "#b9bfe6", glass: "#fde68a",
  },
  light: {
    sky: ["#a5b4fc", "#dbe1fe", "#f5f3ff"], star: "#ffffff", text: "#1e1b4b", sub: "#4f46e5",
    sea: ["#c7cdfa", "#a9b1f0"], wave: "#ffffff",
    levels: ["#d6dbfa", "#b4a7fb", "#8b5cf6", "#6d28d9", "#4c1d95"],
    lit: "#f59e0b", beam: "#fbbf24", beamOp: 0.42,
    rock: ["#6b6fa0", "#454878"], stone: ["#eef0ff", "#c3c8ea", "#9ba1cf"], ramp: "#ffffff", glass: "#fbbf24",
  },
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const fmt = new Intl.NumberFormat("es-ES");

// Mezcla un color #rrggbb con negro (k < 1) o con blanco (k > 1)
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(k <= 1 ? c * k : c + (255 - c) * (k - 1)));
  return "#" + ch.map((c) => c.toString(16).padStart(2, "0")).join("");
}

// Caja en la proyección: devuelve las tres caras visibles (frente, derecha, techo)
function box(u, v, z, w, d, h) {
  return {
    front: [P(u, v, z), P(u + w, v, z), P(u + w, v, z + h), P(u, v, z + h)],
    right: [P(u + w, v, z), P(u + w, v + d, z), P(u + w, v + d, z + h), P(u + w, v, z + h)],
    top: [P(u, v, z + h), P(u + w, v, z + h), P(u + w, v + d, z + h), P(u, v + d, z + h)],
  };
}

function tower(c) {
  const T = TOWER, s = [];
  const B = 46; // lado del cuerpo principal
  const u0 = T.u - B / 2, v0 = T.v - B / 2;
  const body = box(u0, v0, 0, B, B, 150);
  s.push(`<polygon points="${pts(body.right)}" fill="url(#stoneR)"/>`);
  s.push(`<polygon points="${pts(body.front)}" fill="url(#stoneF)"/>`);
  // Rampa exterior en espiral: en las caras visibles (frente: u crece; derecha: v crece)
  const LAP = 4 * B, RISE = 34;
  for (let z0 = 4; z0 < 140; z0 += RISE) {
    const fz = (sPos) => z0 + (sPos / LAP) * RISE;
    const a = P(u0, v0, fz(0)), b = P(u0 + B, v0, fz(B));
    const cpt = P(u0 + B, v0 + B, fz(2 * B));
    s.push(`<path d="M${pts([a])} L${pts([b])}" stroke="${c.ramp}" stroke-opacity=".55" stroke-width="3.2" stroke-linecap="round"/>`);
    s.push(`<path d="M${pts([b])} L${pts([cpt])}" stroke="${c.ramp}" stroke-opacity=".3" stroke-width="3.2" stroke-linecap="round"/>`);
  }
  // Ventanas
  for (const [du, z] of [[14, 40], [30, 76], [14, 112], [30, 128], [22, 20]]) {
    const q = box(u0 + du, v0, z, 4, 0, 8).front;
    s.push(`<polygon points="${pts(q)}" fill="${c.rock[1]}" fill-opacity=".85"/>`);
  }
  // Parapeto y segundo cuerpo
  const par = box(u0 - 2, v0 - 2, 150, B + 4, B + 4, 5);
  s.push(`<polygon points="${pts(par.right)}" fill="${c.stone[2]}"/><polygon points="${pts(par.front)}" fill="${c.stone[1]}"/><polygon points="${pts(par.top)}" fill="${c.stone[0]}"/>`);
  const b2 = 30, u2 = T.u - b2 / 2, v2 = T.v - b2 / 2;
  const sec = box(u2, v2, 155, b2, b2, 22);
  s.push(`<polygon points="${pts(sec.right)}" fill="${c.stone[2]}"/><polygon points="${pts(sec.front)}" fill="${c.stone[1]}"/><polygon points="${pts(sec.top)}" fill="${c.stone[0]}"/>`);
  // Linterna de cristal
  const b3 = 16, u3 = T.u - b3 / 2, v3 = T.v - b3 / 2;
  const lan = box(u3, v3, 177, b3, b3, 15);
  s.push(`<polygon points="${pts(lan.right)}" fill="${shade(c.glass, 0.8)}"/><polygon points="${pts(lan.front)}" fill="${c.glass}"/>`);
  // Cúpula
  const [dx, dy] = P(T.u, T.v, 192);
  s.push(`<path d="M${f(dx - 13)} ${f(dy)} Q${f(dx)} ${f(dy - 16)} ${f(dx + 13)} ${f(dy)} Z" fill="${c.stone[1]}"/>`);
  s.push(`<line x1="${f(dx)}" y1="${f(dy - 8)}" x2="${f(dx)}" y2="${f(dy - 16)}" stroke="${c.stone[1]}" stroke-width="2"/>`);
  return s.join("");
}

// Haz: polígono desde la lámpara, con forma muestreada para cada ángulo (SMIL), y visible delante o detrás
const LAMP = P(TOWER.u, TOWER.v, 184);
// Dos haces opuestos. Cada uno es un cono ancho y suave (halo) con un núcleo más brillante, que nace de toda la
// linterna y cae sobre el mar, sin salir de la escena: así barre el calendario.
const N = 72, OUTER = 0.21, CORE = 0.07, ARC = 6;
function reach(th) {
  const c = Math.cos(th), si = Math.sin(th), lim = [];
  if (si > 1e-6) lim.push((112 - TOWER.v) / si);
  if (si < -1e-6) lim.push((-170 - TOWER.v) / si);
  if (c > 1e-6) lim.push((1100 - TOWER.u) / c);
  if (c < -1e-6) lim.push((-260 - TOWER.u) / c);
  return Math.min(...lim);
}
const at = (a, L, z) => P(TOWER.u + Math.cos(a) * L, TOWER.v + Math.sin(a) * L, z);
function cone(th, spread) {
  const p0 = at(th - Math.PI / 2, 7, 184), p1 = at(th + Math.PI / 2, 7, 184); // ancho de la linterna
  const arc = Array.from({ length: ARC + 1 }, (_, i) => { const a = th - spread + (2 * spread * i) / ARC; return at(a, reach(a), 0); });
  return `M${f(p0[0])} ${f(p0[1])}` + arc.map(([x, y]) => `L${f(x)} ${f(y)}`).join("") + `L${f(p1[0])} ${f(p1[1])}Z`;
}
function beamFrames(offset) {
  const outer = [], core = [], front = [], glare = [];
  for (let k = 0; k <= N; k++) {
    const th = (k / N) * 2 * Math.PI + offset;
    outer.push(cone(th, OUTER));
    core.push(cone(th, CORE));
    // Detrás de la torre solo cuando apunta al fondo; si no, por delante de todo
    front.push(Math.sin(th) > 0.55 ? 0 : 1);
    glare.push(Math.max(0, -Math.sin(th)) ** 6);
  }
  return { outer: outer.join(";"), core: core.join(";"), front, glare };
}

// Sincronía: cada columna se enciende cuando el eje del haz, tal como se ve en pantalla, pasa por encima de su techo.
// (El haz va por el aire y cae al mar, así que el ángulo en el suelo no sirve: hay que medirlo en la proyección.)
{
  const S = 1440, axes = [];
  for (let k = 0; k < S; k++) {
    const th = (k / S) * 2 * Math.PI;
    const [x, y] = at(th, reach(th), 0);
    axes.push({ a: Math.atan2(y - LAMP[1], x - LAMP[0]), len: Math.hypot(x - LAMP[0], y - LAMP[1]) });
  }
  for (const k of cells) {
    const [cx, cy] = P(k.u + CELL / 2, k.v + CELL * 0.41, k.h);
    const a = Math.atan2(cy - LAMP[1], cx - LAMP[0]), d = Math.hypot(cx - LAMP[0], cy - LAMP[1]);
    let best = 0, diff = Infinity;
    axes.forEach((ax, i) => {
      if (ax.len < d) return;
      const df = Math.abs(Math.atan2(Math.sin(ax.a - a), Math.cos(ax.a - a)));
      if (df < diff) { diff = df; best = i; }
    });
    const t = ((best / S) * ROT) % HALF;
    k.delay = (t - HALF).toFixed(3);
  }
}

function svg(th) {
  const c = THEMES[th];
  const beams = [0, Math.PI].map(beamFrames);
  const anim = (vals) => `values="${vals.join(";")}" dur="${ROT}s" repeatCount="indefinite"`;
  const beam = (b, layer) => {
    const op = b.front.map((x) => (layer === "front" ? x : 1 - x));
    const vis = `<animate attributeName="opacity" ${anim(op)} calcMode="discrete"/>`;
    return `<g>${vis}<path fill="url(#beam)" filter="url(#wide)"><animate attributeName="d" values="${b.outer}" dur="${ROT}s" repeatCount="indefinite"/></path>` +
      `<path fill="url(#core)" filter="url(#soft)"><animate attributeName="d" values="${b.core}" dur="${ROT}s" repeatCount="indefinite"/></path></g>`;
  };
  const glare = beams[0].glare.map((g, k) => Math.max(g, beams[1].glare[k]).toFixed(2));
  const groundTL = P(-40, 140), groundTR = P(W + 40, 140), groundBR = P(W + 40, -80), groundBL = P(-40, -80);
  const labelY = OY + 18;

  const cellSvg = cells.map((k) => {
    const q = box(k.u, k.v, 0, CELL, CELL * 0.82, k.h);
    const top = c.levels[k.lvl];
    return `<g><title>${k.date}: ${k.n} contribuciones</title>` +
      `<polygon points="${pts(q.right)}" fill="${shade(top, th === "dark" ? 0.55 : 0.78)}"/>` +
      `<polygon points="${pts(q.front)}" fill="${shade(top, th === "dark" ? 0.72 : 0.88)}"/>` +
      `<polygon points="${pts(q.top)}" fill="${top}"/>` +
      `<polygon class="lit" points="${pts(q.top)}" fill="${c.lit}" fill-opacity="${(0.45 + 0.13 * k.lvl).toFixed(2)}" style="animation-delay:${k.delay}s"/>` +
      `<polygon class="lit" points="${pts(q.front)}" fill="${c.lit}" fill-opacity="${(0.2 + 0.08 * k.lvl).toFixed(2)}" style="animation-delay:${k.delay}s"/></g>`;
  }).join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">
<title id="t">El faro de mis contribuciones</title>
<desc id="d">La Torre de Hércules de A Coruña, de noche y en 3D, barre con su haz el calendario de contribuciones de GitHub de ${esc(user)}: ${fmt.format(cal.totalContributions)} contribuciones en el último año. Cada día es una columna, más alta cuanto más trabajo hubo, y se ilumina al pasar la luz.</desc>
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${c.sky[0]}"/><stop offset=".6" stop-color="${c.sky[1]}"/><stop offset="1" stop-color="${c.sky[2]}"/>
  </linearGradient>
  <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.sea[0]}"/><stop offset="1" stop-color="${c.sea[1]}"/></linearGradient>
  <radialGradient id="beam" cx="${f(LAMP[0])}" cy="${f(LAMP[1])}" r="720" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="${c.beam}" stop-opacity="${c.beamOp}"/>
    <stop offset=".4" stop-color="${c.beam}" stop-opacity="${c.beamOp / 2.5}"/>
    <stop offset="1" stop-color="${c.beam}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="core" cx="${f(LAMP[0])}" cy="${f(LAMP[1])}" r="640" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="${c.beam}" stop-opacity="${Math.min(1, c.beamOp + 0.45)}"/>
    <stop offset=".3" stop-color="${c.beam}" stop-opacity="${c.beamOp / 1.6}"/>
    <stop offset="1" stop-color="${c.beam}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="halo"><stop offset="0" stop-color="${c.beam}" stop-opacity="1"/><stop offset=".3" stop-color="${c.beam}" stop-opacity=".5"/><stop offset="1" stop-color="${c.beam}" stop-opacity="0"/></radialGradient>
  <linearGradient id="stoneF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.stone[0]}"/><stop offset="1" stop-color="${c.stone[1]}"/></linearGradient>
  <linearGradient id="stoneR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.stone[1]}"/><stop offset="1" stop-color="${c.stone[2]}"/></linearGradient>
  <linearGradient id="rock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.rock[0]}"/><stop offset="1" stop-color="${c.rock[1]}"/></linearGradient>
  <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.5"/></filter>
  <filter id="wide" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
  <clipPath id="frame"><rect width="${W}" height="${H}" rx="18"/></clipPath>
</defs>
<style>
  .sans{font-family:"Segoe UI",Inter,"Helvetica Neue",Arial,sans-serif}
  .mono{font-family:"Cascadia Code","SFMono-Regular",Consolas,Menlo,monospace}
  .lit{opacity:0;animation:flash ${HALF}s linear infinite}
  .st{animation:tw ease-in-out infinite alternate}
  .wv{animation:wv 7s linear infinite}
  .halo{transform-box:fill-box;transform-origin:center;animation:pulse 2.4s ease-in-out infinite}
  @keyframes flash{0%{opacity:1}12%{opacity:0}98.5%{opacity:0}100%{opacity:1}}
  @keyframes tw{from{opacity:.15}to{opacity:.9}}
  @keyframes wv{to{stroke-dashoffset:-60}}
  @keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}
  @media (prefers-reduced-motion:reduce){.lit,.st,.wv,.halo{animation:none}.lit{opacity:0}}
</style>
<g clip-path="url(#frame)">
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${stars.map((s) => `<circle class="st" cx="${s.x}" cy="${s.y}" r="${s.r}" fill="${c.star}" style="animation-duration:${s.s}s;animation-delay:-${s.d}s"/>`).join("")}
<polygon points="${pts([groundTL, groundTR, groundBR, groundBL])}" fill="url(#sea)"/>
${[20, 50, 80, 110].map((v, i) => `<path class="wv" d="M${pts([P(-40, v)])} L${pts([P(W + 40, v)])}" stroke="${c.wave}" stroke-opacity="${0.1 + i * 0.02}" stroke-dasharray="18 42" style="animation-duration:${6 + i}s"/>`).join("")}
${beams.map((b) => beam(b, "back")).join("")}
<!-- Roca y Torre de Hércules -->
<path d="M0 ${H} L0 ${OY - 34} Q30 ${OY - 52} 62 ${OY - 46} Q92 ${OY - 60} 128 ${OY - 44} Q160 ${OY - 40} 178 ${OY - 18} Q190 ${OY - 4} 196 ${H} Z" fill="url(#rock)"/>
${tower(c)}
<path d="M0 ${H} L0 ${OY - 10} Q40 ${OY - 22} 80 ${OY - 12} Q120 ${OY - 4} 150 ${OY + 6} L160 ${H} Z" fill="${c.rock[1]}"/>
<g>
${cellSvg}
</g>
${monthLabels.map((m) => { const [x] = P(m.u, 0); return `<text class="mono" x="${f(x)}" y="${labelY}" font-size="10" fill="${c.sub}">${m.m}</text>`; }).join("")}
${beams.map((b) => beam(b, "front")).join("")}
<circle class="halo" cx="${f(LAMP[0])}" cy="${f(LAMP[1])}" r="30" fill="url(#halo)"/>
<circle cx="${f(LAMP[0])}" cy="${f(LAMP[1])}" r="90" fill="url(#halo)" opacity="0"><animate attributeName="opacity" ${anim(glare)}/></circle>
<text class="sans" x="${W - 24}" y="44" text-anchor="end" font-size="22" font-weight="700" fill="${c.text}">${fmt.format(cal.totalContributions)} contribuciones</text>
<text class="mono" x="${W - 24}" y="66" text-anchor="end" font-size="12" fill="${c.sub}">último año · faro de Hércules · A Coruña</text>
</g>
</svg>`;
}

mkdirSync(out, { recursive: true });
writeFileSync(`${out}/faro.svg`, svg("light"));
writeFileSync(`${out}/faro-dark.svg`, svg("dark"));
console.log(`OK ${user}: ${cal.totalContributions} contribuciones, ${cells.length} días`);
