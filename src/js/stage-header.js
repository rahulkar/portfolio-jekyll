// The sticky header follows the page theme once the hero scrolls away.
export function initStageHeader(root) {
  var stage = document.querySelector(".orbit-stage");
  if (!stage || !("IntersectionObserver" in window)) return;
  new IntersectionObserver(function (entries) {
    root.classList.toggle("is-past-stage", !entries[0].isIntersecting);
  }, { rootMargin: "-64px 0px 0px 0px" }).observe(stage);
}
