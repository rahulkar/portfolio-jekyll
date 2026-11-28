import { mountOrbitalHero, SOLAR_SYSTEM, type OrbitalHero, type OrbitalHeroOptions } from "./orbital-hero";

// The component draws Mars in red. On this site red only means "now", so Mars
// is drawn in a pale tan here.
const PLANETS = SOLAR_SYSTEM.map((p) => (p.name === "Mars" ? { ...p, color: "#e8b48c" } : p));

const BASE: Partial<OrbitalHeroOptions> = {
  background: "#121211",
  planets: PLANETS,
};

// The wide stage behind the home hero. The copy is on the left and the contact
// column on the right, so the Sun sits low on the right, clear of the contact
// column, and a scrim keeps the left-hand copy readable.
const STAGE: Partial<OrbitalHeroOptions> = {
  ...BASE,
  focus: [0.75, 0.5],
  scrim: "left",
  scrimStrength: 0.9,
  viewRadius: 2.6,
  lead: 0.12,
  glow: 0.9,
  scrollTilt: 16,
  scrollZoom: 0.22,
};

// The band below 1024px. Nothing sits over it, so the Sun can sit mid-band.
const BAND: Partial<OrbitalHeroOptions> = {
  ...BASE,
  focus: [0.6, 0.5],
  scrim: "none",
  viewRadius: 2.2,
  lead: 0.1,
  glow: 1,
  scrollTilt: 10,
  scrollZoom: 0.12,
};

const wide = window.matchMedia("(min-width: 64em)");

// The visitor can pause the orbit (src/js/motion.js): the choice is a class
// on <html>, set before first paint by theme.js, and a change arrives as a
// "motionchange" event on the document.
const paused = () => document.documentElement.classList.contains("motion-paused");
const inspected = () => document.documentElement.classList.contains("orbit-inspect");

// Each host names its own layout: data-orbital-hero="wide" or "narrow".
function start() {
  const active = new Set<OrbitalHero>();
  document.querySelectorAll<HTMLElement>("[data-orbital-hero]").forEach((host) => {
    const isWide = host.dataset.orbitalHero === "wide";
    const frame = isWide ? STAGE : BAND;
    let hero: OrbitalHero | null = null;
    const sync = () => {
      const shouldMount = isWide ? wide.matches : !wide.matches;
      if (shouldMount && !hero) {
        hero = mountOrbitalHero(host, { ...frame, paused: paused(), inspect: inspected() });
        active.add(hero);
      } else if (!shouldMount && hero) {
        active.delete(hero);
        hero.destroy();
        hero = null;
      }
    };
    sync();
    wide.addEventListener("change", sync);
  });
  document.addEventListener("motionchange", () => {
    const isPaused = paused();
    active.forEach((hero) => hero.setPaused(isPaused));
  });
  document.addEventListener("orbitinspect", () => {
    const isInspect = inspected();
    active.forEach((hero) => hero.setInspect(isInspect));
  });
}

if (document.readyState !== "loading") start();
else document.addEventListener("DOMContentLoaded", start);
