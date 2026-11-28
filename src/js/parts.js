// Touch and keyboard pairing for the 6502 parts key (_includes/figure-6502.html).
// Desktop hover is handled in pure CSS (:has()); tapping or activating a part
// button pins its highlight on the board until tapped again, another part is
// chosen, Escape is pressed, or the visitor taps outside the figure.
export function initParts(doc) {
  [].forEach.call(doc.querySelectorAll(".figure--parts"), function (fig) {
    var items = [].slice.call(fig.querySelectorAll(".parts > li"));
    var buttons = items.map(function (li) { return li.querySelector(".parts__btn"); }).filter(Boolean);
    if (!buttons.length) return;

    function setActive(targetLi) {
      items.forEach(function (li) {
        var on = li === targetLi;
        li.classList.toggle("is-active", on);
        var btn = li.querySelector(".parts__btn");
        if (btn) btn.setAttribute("aria-pressed", String(on));
      });
    }

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var li = btn.closest("li");
        setActive(li && li.classList.contains("is-active") ? null : li);
      });
    });

    fig.addEventListener("keydown", function (e) {
      if (e.key === "Escape") setActive(null);
    });

    doc.addEventListener("pointerdown", function (e) {
      if (!fig.contains(e.target)) setActive(null);
    });
  });
}
