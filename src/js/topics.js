// The topic filter on /notes/. A topic link (in the filter, or on a card)
// narrows the grid to that topic's notes without leaving the page, and the
// address keeps the choice (?topic=), so Back undoes it and a topic link on a
// note lands on the filtered list. Cards leave the grid rather than hide, so
// its quantity queries count only the cards that are shown.

function topicOf(search) {
  return new URLSearchParams(search).get("topic") || "";
}

export function initTopics(doc) {
  var nav = doc.querySelector("[data-topics]");
  var grid = doc.querySelector("[data-note-grid]");
  if (!nav || !grid || !window.history || !history.pushState) return;
  var cards = [].slice.call(grid.children);
  var links = [].slice.call(nav.querySelectorAll("[data-topic]"));
  var list = nav.querySelector(".topics__list");
  var status = nav.querySelector("[data-topics-status]");

  // Keep the selected filter visible without scrolling the page vertically
  // on first load, including when following a link from a note.
  function reveal(link) {
    if (list.scrollWidth <= list.clientWidth) return;
    var view = list.getBoundingClientRect();
    var chip = link.getBoundingClientRect();
    if (chip.left < view.left + 6) list.scrollLeft += chip.left - view.left - 6;
    else if (chip.right > view.right - 6) list.scrollLeft += chip.right - view.right + 6;
  }

  function apply(topic, announce) {
    var link = links.filter(function (a) { return a.getAttribute("data-topic") === topic; })[0];
    // An unknown topic shows everything.
    if (!link) {
      topic = "";
      link = links[0];
    }
    var shown = cards.filter(function (card) {
      return !topic || (" " + (card.getAttribute("data-topics") || "") + " ").indexOf(" " + topic + " ") >= 0;
    });
    cards.forEach(function (card) {
      if (shown.indexOf(card) < 0 && card.parentNode) card.remove();
    });
    shown.forEach(function (card) { grid.appendChild(card); });
    links.forEach(function (a) {
      if (a === link) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
    reveal(link);
    if (announce && status) {
      var name = topic ? link.querySelector(".topic__name").textContent.trim() : "";
      status.textContent = (shown.length === 1 ? "1 note" : shown.length + " notes") + (name ? " on " + name : "");
    }
    return link;
  }

  doc.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("main a[href]") : null;
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.origin !== location.origin || a.pathname !== location.pathname || a.hash) return;
    e.preventDefault();
    if (a.search !== location.search) history.pushState(null, "", a.pathname + a.search);
    var selected = apply(topicOf(a.search), true);
    if (grid.contains(a)) selected.focus({ preventScroll: true });
    // A topic picked further down the page brings the filter back into view.
    if (nav.getBoundingClientRect().top < 64) nav.scrollIntoView();
  });
  window.addEventListener("popstate", function () { apply(topicOf(location.search), true); });

  function revealSelected() {
    reveal(nav.querySelector("[aria-current]"));
  }

  nav.hidden = false;
  apply(topicOf(location.search), false);
  if (doc.fonts) doc.fonts.ready.then(revealSelected);
  if (window.ResizeObserver) new ResizeObserver(revealSelected).observe(list);
}
