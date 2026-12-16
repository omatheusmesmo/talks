/**
 * Light and dark theme for the talks index and decks.
 * Runs in <head> so the saved or system theme is set before the first paint.
 * Any [data-theme-toggle] button flips it; in a deck, the T key does too.
 */
(function () {
  var KEY = "om-theme";
  var root = document.documentElement;
  var LIGHT_BG = "#f4eee6";
  var DARK_BG = "#1d1922";

  function saved() {
    try {
      var value = localStorage.getItem(KEY);
      return value === "light" || value === "dark" ? value : null;
    } catch (e) {
      return null;
    }
  }

  function system() {
    return window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? LIGHT_BG : DARK_BG);
    var buttons = document.querySelectorAll("[data-theme-toggle]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("aria-pressed", theme === "light" ? "true" : "false");
    }
  }

  function toggle() {
    var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
    try {
      localStorage.setItem(KEY, next);
    } catch (e) {}
    apply(next);
  }

  apply(saved() || system());

  if (window.matchMedia) {
    matchMedia("(prefers-color-scheme: light)").addEventListener("change", function () {
      if (!saved()) apply(system());
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    apply(root.getAttribute("data-theme"));
    document.addEventListener("click", function (event) {
      if (event.target.closest && event.target.closest("[data-theme-toggle]")) toggle();
    });
    if (window.Reveal && typeof Reveal.addKeyBinding === "function") {
      Reveal.addKeyBinding({ keyCode: 84, key: "T", description: "Light / dark theme" }, toggle);
    }
  });
})();
