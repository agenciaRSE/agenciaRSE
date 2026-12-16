import { solarScene } from "./solar.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const [user = "agenciaRSE", out = "dist"] = process.argv.slice(2);
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("Falta GITHUB_TOKEN");

const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
  totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "faro-svg" },
  body: JSON.stringify({ query, variables: { login: user } }),
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
const cal = json.data.user.contributionsCollection.contributionCalendar;

const scene = solarScene();
console.log("A Coruña", scene);
const isDay = scene === "dia";
const isNight = scene === "noche";
const dawn = scene === "amanecer";
const palette = {
  amanecer: {
    sky: ["694b84","d7829e","ffb696","fff1ab"], sea: ["ffbb91","955985","382f5d"],
    hills: ["#a46b89","#593e67"], stone: ["ffefbf","fbb990","c08389"],
  },
  dia: {
    sky: ["07568c","198fbd","81dcf2","fffae4"], sea: ["49dcd4","067b98","103358"],
    hills: ["#5b99ae","#246780"], stone: ["fff9da","ead2ae","b19b99"],
  },
  atardecer: {
    sky: ["090f2e","282561","965495","ff9974"], sea: ["745686","283967","111d41"],
    hills: ["#51487b","#262b57"], stone: ["ffc880","f4ac78","ba7165"],
  },
  noche: {
    sky: ["03081e","0d1b46","214187","4967a7"], sea: ["29487f","101e4c","080d27"],
    hills: ["#172856","#0d1534"], stone: ["bbbde1","8787b6","515282"],
  },
}[scene];

function skyObject() {
  if (isNight) return `${dot(593,79,79,"url(#aura)")}
    <path fill="#fff9de" d="M602 49a31 31 0 1 0 19 44 31 31 0 0 1-19-44Z"/>`;
  if (isDay) return `${dot(554,78,106,"url(#aura)")}${dot(554,78,34,"#fff9cf")}
    <path fill="#fff" opacity=".8" d="M224 98q16-14 40-12 15-32 49-20 23 7 28 24 31-4 44 8ZM610 146q24-17 48-13 18-21 45-6 10-1 35 19Z"/>`;
  if (dawn) return dot(537,185,143,"url(#aura)") + dot(537,185,40,"#fff8cb");
  return "";
}


// Proyección oblicua del calendario. El domingo queda al fondo.
const startOffset = 1.35; // Iniciar con el haz sobre el calendario.
const months = "ene feb mar abr may jun jul ago sep oct nov dic".split(" ");
const days = cal.weeks.flatMap(w => w.contributionDays);
const peak = Math.max(1, ...days.map(d => d.contributionCount));
const fmt = new Intl.NumberFormat("es-ES", {useGrouping:"always"});
const repeat = (n, fn) => Array.from({length:n}, (_,i) => fn(i)).join("");
const path = (d, color, opacity=1) => `<path fill="${color}" opacity="${opacity}" d="${d}"/>`;
const dot = (x,y,r,color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const gradient = (id, colors, horizontal=false) =>
  `<linearGradient id="${id}" x2="${+horizontal}" y2="${+!horizontal}">` +
  colors.map(([offset,color,alpha=1]) =>
    `<stop offset="${offset}" stop-color="#${color}" stop-opacity="${alpha}"/>`).join("") + "</linearGradient>";

function calendar() {
  const pitch = 827 / cal.weeks.length;
  const labels = [];
  const rows = Array(7).fill("");
  for (const [i, week] of cal.weeks.entries()) {
    for (const {date, contributionCount:n} of week.contributionDays) {
      const day = new Date(date);
      const row = day.getUTCDay();
      const u = Math.round(277 + i*pitch);
      if (day.getUTCDate() === 1 && i < cal.weeks.length-1)
        labels.push(`<text x="${u+8}" y="383">${months[day.getUTCMonth()]}</text>`);
      const x = u + (6-row)*8;
      const y = 349 - (6-row)*14;
      const h = n ? 4 + Math.round(66*Math.sqrt(n/peak)) : 3;
      const level = n ? Math.min(4,1+Math.floor(4*Math.sqrt(n/peak))) : 0;
      // El haz recorre 60 grados en seis segundos. Iluminar la tapa al cruzar su centro.
      const angle = Math.atan2(y-h-5-72,x+10-155)*180/Math.PI;
      const delay = ((angle-6)/10-6-startOffset).toFixed(2);
      rows[row] += `<g transform="translate(${x} ${y-h})"><title>${date} · ${n} ${n===1?"contribución":"contribuciones"}</title>
<path fill="url(#wall${level})" d="M0 0h13v${h}H0Z"/><path fill="${sides[level]}" d="M13 0l6-11v${h}l-6 11Z"/>
<use href="#cap" fill="${tops[level]}"/>${isDay?"":`<use href="#cap" class="flash" style="animation-delay:${delay}s"/>`}</g>\n`;
    }
  }
  return rows.join("") + `<g fill="#c6d6f1" font-size="23" text-anchor="middle">${labels.join("")}</g>`;
}

const tops = ["#465584","#939bff","#64d5ff","#62ffeb","#fff5b4"];
const sides = ["#172245","#363481","#2050a6","#107794","#dd764f"];
const fronts = ["#303c69","#6858dc","#398ee7","#27c7d4","#ffbb65"];

function coast() {
  let seed = 193;
  const random = n => Math.floor(n*(seed=seed*16807%2147483647)/2147483647);
  const stars = repeat(105, i => {
    const x=random(1200), y=random(152);
    if(x>720 && y<125) return "";
    return i%13 ? dot(x,y,0.5+random(10)/10,"#fff9") :
      path(`M${x} ${y-5}l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z`,"#fff6d8");
  });
  const lights = repeat(90, () => dot(random(1200),199+random(6),0.6+random(9)/10,"#ffda9d"));
  const ripples = repeat(270, () => {
    const y=207+random(146);
    return path(`M${random(1200)} ${y}h${5+random(55)}l-8 1.6Z`,isDay?"#affff4":isNight?"#739adc":y<235?"#ffc4ac":"#839eef",0.15+random(30)/100);
  });
  return `<rect width="1200" height="210" fill="url(#sky)"/>${isDay || dawn ? "" : stars}${skyObject()}
  <path fill="${isDay?"#ffffff":"#ffb5ad"}" opacity=".24" d="M0 131l92 7 147-1-135 7H0ZM383 168l124-12 44 2 50-5 149 15-199-5ZM865 137l225-18 110 3v16l-119-10Z"/>
  <path fill="${palette.hills[0]}" d="M0 172l61 4 109 23 72-13 30 1 36-9 68 18 105 8 179-4 52-12 43 2 86-23 42 3 35-6 96 24 186-22v44H0Z"/>
  <path fill="${palette.hills[1]}" d="M0 184l132 9 63-4 42 9 63-4 62 8 77 2 42-5 66 4 74-1 40-7 54 3 72-9 87 4 56-12 44 3 54-12 46 2 126-26v63H0Z"/>
  ${isDay ? "" : lights}<path fill="url(#sea)" d="M0 206h1200v204H0Z"/>${ripples}
  <g opacity="${isNight?0:1}" stroke="#262448" stroke-width="2.8" fill="none" stroke-linecap="round">
    <path d="M382 119q10-2 17 7 3-10 15-12M428 100q6-1 11 5 4-8 12-8M459 130q7-2 13 4 3-7 11-8"/>
  </g>`;
}

// Las dos fachadas comparten la esquina y las bandas de la antigua rampa.
function tower() {
  const stones = repeat(23,i => {
    const y = 133+i*6;
    return path(`M120 ${y}l46 5 25-8v1l-25 8-46-5Z`,"#512e53",.19)
      + path(`M${125+(i*17)%32} ${y+2}h7v4h-7Z`,"#fff8cd",.16);
  });
  const windows = repeat(3,i => `<g transform="translate(0 ${i*41})">
    <path d="M139 149l9 1v15l-9-1Z" fill="#ffefb3"/>
    <path d="M139 149l8 1v12l-8-1Z" fill="#432c49"/>
    <path d="M142 152h5v10l-5-1Z" fill="${!isDay && (isNight || i===1)?"#ffbb57":"#201f3a"}"/>
    <path d="M175 149l6-2v13l-6 2Z" fill="#191d3e"/>
    ${i<2 ? `<path d="M119 178l47-18 25-30v5l-25 30-47 18Z" fill="#623952" opacity=".8"/>
    <path d="M119 183l47-18v2l-47 18Z" fill="#fff3ba"/>` : ""}
  </g>`);
  return `<path fill="#141b36" d="M0 257l61-13 65 6 54-3 40 14 12 23 22 17-11 20 24 30-30 11 25 48H0Z"/>
  <path fill="#474171" d="M0 284l54-20 65 14-50 13-22 40-47 21ZM137 276l68-7-10 33-24 8-28 37-28-14ZM212 285l42 16-27 12 10 29-34-34Z"/>
  <path fill="#28274e" d="M0 298l69-7-22 40 66-29-12 44-67 23L0 356ZM166 275l-29 45 10-48ZM171 310l24-8-7 54-55 54H93Z"/>
  <path fill="#78608c" d="M0 287l54-23-15 17ZM119 278l47-3-52 17-45-1ZM204 269l16-8 12 23-22-9-15 27Z"/>
  <path fill="#23736e" d="M0 248l64-10 82 1 74 22-38 15-70 2-38-10-74 13Z"/>
  <path fill="#61aa83" d="M0 248l64-10 82 1 74 22-105 1-41-6-74 13Z"/>
  <path fill="#f3bf83" d="M0 255l63-9 85 5-6 5-78-7-64 12Z"/>
  <path fill="#443858" d="M102 242l67 9 36-12v15l-36 12-67-11Z"/>
  <path fill="#e28c66" d="M102 242l67 9v15l-67-11Z"/>
  <path fill="#ffda94" d="M102 242l38-10 65 7-36 12Z"/>
  <path fill="url(#stone)" d="M120 129l46 5v115l-47-6Z"/>
  <path fill="${isNight?"#333456":isDay?"#80778a":"#77536c"}" d="M166 134l25-8 1 115-26 8Z"/>
  ${stones}${windows}
  <path fill="#fff1bc" d="M120 130h3l-1 112h-3ZM162 134h4v115l-4-1Z"/>
  <path fill="#453251" d="M115 121l51 5 30-8v9l-30 10-51-6Z"/>
  <path fill="#ffe1a3" d="M115 121l51 5v8l-51-6Z"/>
  <path fill="#d78a65" d="M115 121l30-7 51 4-30 8Z"/>
  <path fill="#684560" d="M130 94l30 2 20-5v28l-20 5-30-3Z"/>
  <path fill="#ffc985" d="M130 94l30 2v28l-30-3Z"/>
  <path fill="#382943" d="M141 117v-11a4 4 0 0 1 8 0v12ZM166 117v-12q3-9 6-2v12Z"/>
  <path fill="${isDay?"#252b4a":"#fead64"}" d="M143 116v-9q2-6 4 0v10Z"/>
  <path fill="#241f3f" d="M126 86h58v7l-24 6-34-3Z"/>
  <path fill="#ffd49c" d="M126 87l34 2v7l-34-3Z"/>
  <path stroke="#302442" stroke-width="2" fill="none" d="M127 86v-7l32 2 24-4v9M136 80v7m23-6v8m15-10v9M155 51V30"/>
  <path fill="${isDay?"#a8e7f5":"#ffdf72"}" d="M142 60h26v26h-26Z"/>
  <path fill="#2a223d" d="M138 60l5-5q2-8 12-10 10 2 12 10l5 5ZM142 60h3v25h-3ZM165 60h3v25h-3Z"/>
  <path fill="#ef9869" d="M143 55q2-8 12-10-5 5-5 10Z"/>
  ${isNight?path("M0 248l64-10 38 1 1 16 66 11 36-12 15 7 12 23 22 17-11 20 24 30-30 11 25 48H0Z","#040d30",.62):""}
  ${dot(155,35,3,"#fbab68")}`;
}

function svg(dark) {
  const {sky, sea, stone} = palette;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="410" viewBox="0 0 1200 410" role="img" aria-labelledby="title desc">
<title id="title">Torre de Hércules · A Coruña · ${scene==="dia"?"día":scene}</title>
<desc id="desc">${cal.totalContributions} contribuciones de ${user} en GitHub del ${days[0].date} al ${days.at(-1).date}. Cada columna representa un día. Su altura refleja la actividad.</desc>
<defs>
${gradient("sky",[[0,sky[0]],[.47,sky[1]],[.82,sky[2]],[1,sky[3]]])}
${gradient("sea",[[0,sea[0]],[.21,sea[1]],[.68,sea[2]],[1,"090f28"]])}
${gradient("stone",[[0,stone[0]],[.7,stone[1]],[1,stone[2]]],true)}
${gradient("beam",[[0,"fffbd1",.97],[.35,"ffda83",.39],[1,"ffd991",0]],true)}
<radialGradient id="aura"><stop stop-color="${isNight?"#b1daff":"#fff7b2"}" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="halo"><stop stop-color="#fff"/><stop offset=".14" stop-color="#ffea93" stop-opacity=".85"/><stop offset="1" stop-color="#ff973c" stop-opacity="0"/></radialGradient>
${fronts.map((color,i)=>gradient("wall"+i,[[0,color.slice(1)],[1,sides[i].slice(1)]])).join("")}
<path id="cap" d="M0 0l6-11h13L13 0Z"/>
${gradient("fade",[[0,"ffffff"],[.75,"ffffff"],[1,"ffffff",0]])}
<mask id="water" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="355"><rect width="1200" height="355" fill="url(#fade)"/></mask>
<clipPath id="frame"><rect width="1200" height="410" rx="22"/></clipPath>
</defs>
<style>
text{font-family:Arial,sans-serif}
.flash{opacity:0;fill:#fff6bd}
.light{transform-origin:155px 72px;transform:rotate(21deg)}
@media(prefers-reduced-motion:no-preference){
 .light{animation:sweep 6s linear -${startOffset}s infinite}
 .flash{animation:lit 6s linear infinite}
}
@keyframes sweep{0%{transform:rotate(6deg);opacity:0}6%,92%{opacity:1}100%{transform:rotate(66deg);opacity:0}}
@keyframes lit{0%{opacity:1}15%,97%{opacity:0}}
</style>
<g clip-path="url(#frame)">
${coast()}
${dark ? path("M0 0h1200v206H0Z","#020827",.13) : ""}
${tower()}
${calendar()}
${isDay ? "" : `<g opacity="${dawn ? .58 : 1}"><g mask="url(#water)"><g class="light">
<path fill="url(#beam)" d="M155 66L1280 -21V165L155 78Z"/>
<path fill="url(#beam)" opacity=".28" d="M155 66L1280 -68V212L155 78Z"/>
</g></g>
${dot(155,72,60,"url(#halo)")}${dot(155,72,11,"#fffde4")}</g>`}
<g fill="#fff" text-anchor="end" style="filter:drop-shadow(0 1px 3px #12204c99)">
<text x="1155" y="71" font-size="34" font-weight="600"><tspan font-size="62" font-weight="700">${fmt.format(cal.totalContributions)}</tspan> contribuciones</text>
<text x="1155" y="104" font-size="22" letter-spacing="1">TORRE DE HÉRCULES · A CORUÑA</text>
</g></g></svg>`;
}

mkdirSync(out, {recursive:true});
writeFileSync(`${out}/faro.svg`, svg(false));
writeFileSync(`${out}/faro-dark.svg`, svg(true));
