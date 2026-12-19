// The unenhanced page shows the full list with inline <details>. Keep a
// single copy of each story and move it into the reader only when requested.
export function initCaseStudies(doc) {
  var section = doc.getElementById("cases");
  if (!section) return;

  var list = section.querySelector(".cases__tabs");
  var tabs = Array.from(list.querySelectorAll('[role="tab"]'));
  var dialog = doc.querySelector(".case-dialog");
  var link = doc.querySelector("[data-cases-link]");
  var panels = tabs.map(function (tab) {
    var panel = doc.getElementById(tab.getAttribute("aria-controls"));
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    return panel;
  });

  function select(index) {
    tabs.forEach(function (tab, i) {
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { select(i); });
    tab.addEventListener("keydown", function (event) {
      var next;
      switch (event.key) {
        case "ArrowRight": next = (i + 1) % tabs.length; break;
        case "ArrowLeft": next = (i + tabs.length - 1) % tabs.length; break;
        case "Home": next = 0; break;
        case "End": next = tabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      select(next);
      tabs[next].focus({ preventScroll: true });
    });
  });
  select(0);
  list.hidden = false;

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      var visible = entries[0].isIntersecting;
      section.classList.toggle("is-visible", visible);
      if (visible) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }, { rootMargin: "-10% 0px -45%" }).observe(section);
  }

  if (typeof dialog.showModal !== "function") return;
  var body = dialog.querySelector(".case-dialog__body");
  panels.forEach(function (panel) {
    var details = panel.querySelector("details");
    var summary = details.querySelector("summary");
    var story = details.querySelector(".case-story");
    var button = doc.createElement("button");
    button.type = "button";
    button.className = summary.className;
    button.setAttribute("aria-haspopup", "dialog");
    button.append(...summary.childNodes);
    button.addEventListener("click", function () {
      body.replaceChildren(story);
      dialog.setAttribute("aria-labelledby", story.querySelector("h2").id);
      dialog.showModal();
      dialog.scrollTop = 0;
    });
    details.replaceWith(button);
  });

  dialog.querySelector("button").addEventListener("click", function () { dialog.close(); });
  var outside = false;
  dialog.addEventListener("pointerdown", function (event) { outside = event.target === dialog; });
  dialog.addEventListener("click", function (event) {
    if (outside && event.target === dialog) dialog.close();
    outside = false;
  });
}
