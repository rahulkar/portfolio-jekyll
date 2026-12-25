// Brand assets in the datum identity, rendered reproducibly with Node:
//   npm run brand
// Writes the v3 favicon family, the share card and the banners for LinkedIn,
// GitHub and the email signature. All text is set as outlines with
// opentype.js, so the renderer never has to match font names. Versioned
// filenames are deliberate: the live site caches /assets/* for a year.
// Not part of `npm run build`; outputs are committed.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";
import subsetFont from "subset-font";
import { Resvg } from "@resvg/resvg-js";
import pngToIco from "png-to-ico";

// Bump on any change to the output, then update the matching names in
// _includes/head.html and _config.yml: /assets/* is cached for a year.
const V = "v5";

export const BG = "#F6F5F1";
export const INK = "#161615";
export const INK2 = "#4A4945";
export const INK3 = "#6A6964";
const DARK_BG = "#121211";
const DARK_INK = "#ECEAE4";

const ROLE = "Enterprise Solution Architect & Technology Lead";
const YEARS = "11+ years in IT";
// The same facts as the home page hero.
const FACTS = [
  ["NOW", "Generative AI, AI agents and AI loops"],
  ["BEFORE", "Test automation, CI/CD, DevOps and cloud"],
];

const toArrayBuffer = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

// `extra` adds characters beyond printable ASCII to the subsets.
export async function loadFonts(extra = "") {
  const sans = readFileSync("assets/fonts/instrument-sans-v1.woff2");
  const mono = readFileSync("assets/fonts/fragment-mono-v1.woff2");
  let latin = "";
  for (let c = 0x20; c < 0x7f; c++) latin += String.fromCharCode(c);
  latin += "·–—’×" + extra;
  const instance = async (buf, axes) => {
    const opts = { targetFormat: "sfnt" };
    if (axes) opts.variationAxes = axes; // Fragment Mono is static: no axes
    return opentype.parse(toArrayBuffer(await subsetFont(buf, latin, opts)));
  };
  return {
    s600: await instance(sans, { wght: 600 }),
    s500: await instance(sans, { wght: 500 }),
    s450: await instance(sans, { wght: 450 }),
    mono: await instance(mono),
  };
}

// Lays out a string glyph by glyph (kerning plus optional tracking in em)
// and returns one <path>, along with its width.
export function layout(font, str, size, tracking = 0) {
  const glyphs = font.stringToGlyphs(str);
  const scale = size / font.unitsPerEm;
  const pos = [];
  let x = 0;
  glyphs.forEach((g, i) => {
    pos.push(x);
    x += g.advanceWidth * scale + tracking * size;
    if (i < glyphs.length - 1) x += font.getKerningValue(g, glyphs[i + 1]) * scale;
  });
  return { glyphs, pos, width: x - (glyphs.length ? tracking * size : 0) };
}

// A glyph outline as SVG path data, to two decimal places. opentype.js 2.0's
// own toPathData() turns a coordinate a hair off a whole number
// (431.0000000000001) into NaN, and a renderer stops drawing a path at the
// first bad number, which cut a line of text short; so the data is written here.
const num = (v) => String(+v.toFixed(2));
function pathData(path) {
  let d = "";
  for (const c of path.commands) {
    if (c.type === "M" || c.type === "L") d += `${c.type}${num(c.x)} ${num(c.y)}`;
    else if (c.type === "Q") d += `Q${num(c.x1)} ${num(c.y1)} ${num(c.x)} ${num(c.y)}`;
    else if (c.type === "C") d += `C${num(c.x1)} ${num(c.y1)} ${num(c.x2)} ${num(c.y2)} ${num(c.x)} ${num(c.y)}`;
    else if (c.type === "Z") d += "Z";
  }
  return d;
}

export function text(font, str, x, y, size, fill, { tracking = 0, anchor = "start", cls = "" } = {}) {
  const l = layout(font, str, size, tracking);
  const x0 = anchor === "end" ? x - l.width : anchor === "middle" ? x - l.width / 2 : x;
  const d = l.glyphs.map((g, i) => pathData(g.getPath(x0 + l.pos[i], y, size))).join("");
  return `<path${cls ? ` class="${cls}"` : ""} d="${d}" fill="${fill}"/>`;
}

// The datum without its copper tick: a still image cannot know the time.
function datum(f, { x, w, labelY, lineY, marksY, labelSize = 15, markSize = 16, stroke = 1.5 }) {
  let out = text(f.mono, "KOLKATA · IST · UTC+05:30", x, labelY, labelSize, INK2, { tracking: 0.06 });
  out += `<rect x="${x}" y="${lineY}" width="${w}" height="${stroke}" fill="${INK3}"/>`;
  for (let h = 0; h <= 24; h++) {
    const tx = Math.min(x + (w * h) / 24, x + w - stroke);
    const len = h % 6 === 0 ? 12 : 6;
    out += `<rect x="${tx.toFixed(2)}" y="${lineY}" width="${stroke}" height="${len}" fill="${INK3}"/>`;
  }
  ["00", "06", "12", "18", "24"].forEach((label, i) => {
    const mx = x + (w * i * 6) / 24;
    const anchor = i === 0 ? "start" : i === 4 ? "end" : "middle";
    out += text(f.mono, label, mx, marksY, markSize, INK3, { anchor });
  });
  return out;
}

export const svg = (w, h, body, bg = BG) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/>${body}</svg>`;

export const render = (markup, width) =>
  new Resvg(markup, { fitTo: { mode: "width", value: width }, font: { loadSystemFonts: false } }).render().asPng();

// ---------------------------------------------------------------- favicon --
function favicon(f, { dark = false } = {}) {
  const l = layout(f.s600, "RK", 96, -0.02);
  const mark = text(f.s600, "RK", 90 - l.width / 2, 90 + 96 * 0.35, 96, BG, { tracking: -0.02, cls: "mark" });
  // In a dark browser tab the tile turns light and the letters dark.
  const style = dark
    ? `<style>@media (prefers-color-scheme: dark){.tile{fill:${DARK_INK}}.mark{fill:${DARK_BG}}}</style>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" role="img" aria-label="Rahul Kar">${style}<rect class="tile" width="180" height="180" fill="${INK}"/>${mark}</svg>\n`;
}

// --------------------------------------------------------------- og card --
function og(f) {
  let body = text(f.mono, "www.rahulkar.com", 80, 76, 18, INK3);
  body += text(f.s600, "Rahul Kar", 76, 222, 120, INK, { tracking: -0.04 });
  body += text(f.s500, `${ROLE} · ${YEARS}`, 80, 276, 30, INK2, { tracking: -0.01 });
  FACTS.forEach(([label, value], i) => {
    body += text(f.mono, label, 80, 352 + i * 52, 16, INK3, { tracking: 0.06 });
    body += text(f.s450, value, 210, 352 + i * 52, 32, INK, { tracking: -0.01 });
  });
  body += datum(f, { x: 80, w: 1040, labelY: 516, lineY: 548, marksY: 582 });
  return svg(1200, 630, body);
}

const RULE = "#D6D4CD";
const INSET = "#ECEAE4";
const ART_STYLE = `<style>
.art{fill:none;stroke:${INK2};stroke-width:1.25;stroke-linecap:round;stroke-linejoin:round}
.art__key{stroke:${INK}}
.art__guide{stroke:${INK3};stroke-width:1}
.art__faint{stroke:${INK3};stroke-width:1;stroke-dasharray:3 3}
.art__columns{stroke:${RULE};stroke-width:1;stroke-dasharray:2 3}
.art__paper{fill:${BG}}
.art__fill,.art__glass{fill:${INSET}}
.art__ink{fill:${INK};stroke:none}
.art__notch{fill:${INSET};stroke:none}
.art__pins{stroke:${INK};stroke-width:1.75;stroke-linecap:butt}
.art__wire{stroke-width:2}
.art__holes{stroke:${INK3};stroke-width:2;stroke-linecap:butt;stroke-dasharray:2 6}
.art__holes--grid{stroke:${INK2};stroke-dasharray:2 5}
.art__holes--cells{stroke:${RULE};stroke-width:7;stroke-dasharray:2.5 1}
.art__holes--ticks{stroke-width:4;stroke-dasharray:1 8.5}
</style>`;

function inlineArt(name, x, y, w) {
  const file = `_includes/art/${name}.html`;
  if (!existsSync(file)) return "";
  const markup = readFileSync(file, "utf8").replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, "").trim();
  const view = /viewBox="0 0 (\d+) (\d+)"/.exec(markup);
  const h = view ? (w * Number(view[2])) / Number(view[1]) : (w * 4) / 7;
  return markup.replace(/<svg\b[^>]*>/, (tag) =>
    tag
      .replace(/\swidth="[^"]*"/, ` x="${x}" y="${y.toFixed(1)}" width="${w}"`)
      .replace(/\sheight="[^"]*"/, ` height="${h.toFixed(1)}"`)
      .replace(/\s(aria-hidden|focusable)="[^"]*"/g, "")
  );
}

// ------------------------------------------------------ subpage og cards --
function ogHowIWork(f) {
  let body = text(f.mono, "www.rahulkar.com/how-i-work", 80, 86, 18, INK3);
  body += `<rect x="80" y="114" width="1040" height="2" fill="${INK}"/>`;
  body += text(f.s600, "How I work", 76, 206, 84, INK, { tracking: -0.035 });
  body += text(f.s450, "A four-step playbook for enterprise delivery.", 80, 256, 28, INK2, { tracking: -0.01 });
  const steps = [
    ["01", "Discover", "discover"],
    ["02", "Prototype", "prototype"],
    ["03", "Architect", "architect"],
    ["04", "Scale", "scale"],
  ];
  body += `<rect x="80" y="330" width="1040" height="1.5" fill="${INK3}"/>`;
  steps.forEach(([num, label, artName], i) => {
    const x = 80 + i * 268;
    body += `<rect x="${x}" y="294" width="38" height="22" fill="${INK}"/>`;
    body += text(f.mono, num, x + 19, 310, 13, BG, { anchor: "middle" });
    body += text(f.s600, label, x + 48, 313, 24, INK, { tracking: -0.02 });
    body += `<rect x="${x}" y="350" width="236" height="156" fill="none" stroke="${RULE}" stroke-width="1.5"/>`;
    body += inlineArt(artName, x + 14, 362, 208);
  });
  body += text(f.mono, "RAHUL KAR · ENTERPRISE SOLUTION ARCHITECT", 80, 566, 17, INK3, { tracking: 0.06 });
  return svg(1200, 630, ART_STYLE + body);
}

function ogNotes(f) {
  let body = text(f.mono, "www.rahulkar.com/notes", 80, 86, 18, INK3);
  body += `<rect x="80" y="114" width="1040" height="2" fill="${INK}"/>`;
  body += text(f.s600, "Notes", 76, 214, 92, INK, { tracking: -0.035 });
  body += text(f.s450, "AI agents, solution architecture, 6502 hardware,", 80, 272, 28, INK2, { tracking: -0.01 });
  body += text(f.s450, "vintage silicon, and minimal web engineering.", 80, 310, 28, INK2, { tracking: -0.01 });
  const plates = ["agent-loop", "silicon", "breadboard"];
  plates.forEach((name, i) => {
    const artName = existsSync(`_includes/art/${name}.html`) ? name : "site";
    const x = 702 + (i % 2) * 214;
    const y = i < 2 ? 168 : 338;
    const w = i === 2 ? 418 : 204;
    const h = 154;
    body += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${RULE}" stroke-width="1.5"/>`;
    body += inlineArt(artName, x + (w - 180) / 2, y + 26, 180);
  });
  body += text(f.mono, "RAHUL KAR · TECHNICAL WRITE-UPS", 80, 566, 17, INK3, { tracking: 0.06 });
  return svg(1200, 630, ART_STYLE + body);
}

// ------------------------------------------------------ banners and cards --
function banner(f, o) {
  let body = text(f.s600, "Rahul Kar", o.x - o.name * 0.03, o.nameY, o.name, INK, { tracking: -0.04 });
  body += text(f.s500, `${ROLE} · ${YEARS}`, o.x, o.roleY, o.role, INK2, { tracking: -0.01 });
  if (o.datum) body += datum(f, { x: o.x, ...o.datum });
  if (o.line) body += text(f.mono, o.line.text, o.x, o.line.y, o.line.size, INK3);
  return svg(o.w, o.h, body);
}

async function main() {
  const f = await loadFonts();
  const cache = join("node_modules", ".cache", "brand");
  mkdirSync(cache, { recursive: true });
  mkdirSync("assets/brand", { recursive: true });

  // Favicon family: an ink tile with the initials.
  writeFileSync(`assets/icons/favicon-${V}.svg`, favicon(f, { dark: true }));
  const tile = favicon(f);
  const ico = await pngToIco([16, 32, 48].map((w) => render(tile, w)));
  writeFileSync(`assets/favicon-${V}.ico`, ico);
  writeFileSync("favicon.ico", ico);
  writeFileSync(`assets/icons/apple-touch-icon-${V}.png`, render(tile, 180));

  // Share cards.
  const card = og(f);
  writeFileSync(join(cache, "og.svg"), card);
  writeFileSync(`assets/og-${V}.png`, render(card, 1200));
  mkdirSync("assets/og", { recursive: true });
  writeFileSync(`assets/og/how-i-work-${V}.png`, render(ogHowIWork(f), 1200));
  writeFileSync(`assets/og/notes-${V}.png`, render(ogNotes(f), 1200));

  // LinkedIn keeps the left 440 px clear for the profile photo overlay.
  writeFileSync(`assets/brand/linkedin-banner-${V}.png`, render(banner(f, {
    w: 1584, h: 396, x: 470, name: 84, nameY: 140, role: 26, roleY: 186,
    datum: { w: 1034, labelY: 252, lineY: 284, marksY: 314, labelSize: 14, markSize: 15 },
  }), 1584));
  writeFileSync(`assets/brand/github-header-${V}.png`, render(banner(f, {
    w: 1280, h: 320, x: 72, name: 76, nameY: 120, role: 24, roleY: 162,
    datum: { w: 1136, labelY: 222, lineY: 252, marksY: 280, labelSize: 13, markSize: 14 },
  }), 1280));
  writeFileSync(`assets/brand/email-signature-${V}.png`, render(banner(f, {
    w: 600, h: 200, x: 30, name: 40, nameY: 74, role: 16, roleY: 102,
    line: { text: "kar.rahul@pm.me · www.rahulkar.com", y: 146, size: 14 },
  }), 1200));

  console.log(`brand assets written (${V}): favicon (svg, ico, apple-touch), favicon.ico, og card, LinkedIn banner, GitHub header, email signature`);
}

// Run as a script; tools/note-cards.mjs imports the helpers above.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
