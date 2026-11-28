/* Menu mobile, consentement cookies (CNIL) et mesure des clics de contact. */
(function () {
  "use strict";

  // Menu mobile
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // Consentement : Google Analytics n'est chargé qu'après un "Accepter" explicite.
  var KEY = "cdp-consent";
  var gaId = document.body.getAttribute("data-ga");
  var banner = document.querySelector(".consent");

  var MAX_AGE = 1000 * 60 * 60 * 24 * 182; // choix redemandé au bout de 6 mois (CNIL)

  function readChoice() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!raw || !raw.v || Date.now() - raw.t > MAX_AGE) return null;
      return raw.v;
    } catch (e) { return null; }
  }
  function saveChoice(v) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: v, t: Date.now() })); } catch (e) { /* navigation privée */ }
  }
  function loadGA() {
    if (!gaId || window.__gaLoaded) return;
    window.__gaLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", gaId, { cookie_expires: 33696000 }); // 390 jours, sous la limite CNIL de 13 mois
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(gaId);
    document.head.appendChild(s);
  }

  // Supprime les cookies Google Analytics (_ga, _ga_XXXX) quand l'accord est retiré.
  function clearGA() {
    var host = location.hostname.replace(/^www\./, "");
    document.cookie.split(";").forEach(function (c) {
      var name = c.split("=")[0].trim();
      if (name.indexOf("_ga") === 0) {
        document.cookie = name + "=; Max-Age=0; path=/";
        document.cookie = name + "=; Max-Age=0; path=/; domain=." + host;
      }
    });
  }

  var choice = readChoice();
  if (choice === "granted") loadGA();
  else if (!choice && banner) banner.hidden = false;

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-consent],[data-consent-open],[data-track]");
    if (!t) return;
    if (t.hasAttribute("data-consent")) {
      var v = t.getAttribute("data-consent") === "grant" ? "granted" : "denied";
      saveChoice(v);
      if (banner) banner.hidden = true;
      if (v === "granted") {
        loadGA();
      } else {
        clearGA();
        if (window.__gaLoaded) location.reload(); // arrête Google Analytics déjà chargé
      }
    } else if (t.hasAttribute("data-consent-open")) {
      if (banner) banner.hidden = false;
    } else if (t.hasAttribute("data-track") && window.gtag) {
      // Conversions à marquer comme "événements clés" dans GA4
      window.gtag("event", "contact_click", { method: t.getAttribute("data-track") });
    }
  });
})();
