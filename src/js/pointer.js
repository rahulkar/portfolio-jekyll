// Buttons that lean toward the pointer. The script writes numbers into custom
// properties and the stylesheet draws with them (_effects.scss); it sets no
// other style, which the CSP lint checks.
//
//   data-magnet  --tx, --ty: how far to lean, in px, a quarter of the
//                pointer's offset from the element's centre, at most 8.
//
// Never under reduced motion.
export function initPointer(doc) {
  if (typeof window.matchMedia !== "function") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) follow(doc);
}

function follow(doc) {
  var x = 0;
  var y = 0;
  var magnet = null;
  var raf = 0;

  function lean(v) {
    return Math.max(-8, Math.min(8, v * 0.25)).toFixed(2);
  }

  function paint() {
    raf = 0;
    if (magnet) {
      var r = magnet.getBoundingClientRect();
      magnet.style.setProperty("--tx", lean(x - (r.left + r.width / 2)));
      magnet.style.setProperty("--ty", lean(y - (r.top + r.height / 2)));
    }
  }

  function rest(el) {
    el.style.setProperty("--tx", "0");
    el.style.setProperty("--ty", "0");
  }

  doc.addEventListener("pointermove", function (ev) {
    if (ev.pointerType && ev.pointerType !== "mouse") return;
    var t = ev.target && ev.target.closest ? ev.target : null;
    var m = t ? t.closest("[data-magnet]") : null;
    if (magnet && magnet !== m) rest(magnet);
    magnet = m;
    x = ev.clientX;
    y = ev.clientY;
    if (!raf && magnet) raf = requestAnimationFrame(paint);
  }, { passive: true });

  doc.documentElement.addEventListener("pointerleave", function () {
    if (magnet) rest(magnet);
    magnet = null;
  });
}
