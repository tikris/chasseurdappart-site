/* Menu mobile, consentement (CNIL) et mesure d'audience.
 *
 * Rien n'est chargé avant un « Accepter » explicite. Après accord :
 *  - Google Analytics 4 (data-ga sur <body>)
 *  - Microsoft Clarity, cartes de chaleur et enregistrements anonymisés (data-clarity, si renseigné)
 *
 * Événements envoyés à GA4 (à marquer comme « événements clés » dans GA4) :
 *  - generate_lead : clic vers Calendly (prise de rendez-vous)
 *  - contact       : clic téléphone ou e-mail (method = phone | email)
 *  - select_content: avis Google / Immodvisor / profil réseau, réseaux sociaux
 *  - ai_referral   : arrivée depuis un assistant IA (ChatGPT, Perplexity, Gemini, Copilot, Claude…)
 * Chaque événement porte « placement » (data-track du lien, sinon « auto ») et la langue de la page.
 */
(function () {
  "use strict";

  // ---------- Menu mobile ----------
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // ---------- Consentement ----------
  var KEY = "cdp-consent";
  var MAX_AGE = 1000 * 60 * 60 * 24 * 182; // choix redemandé au bout de 6 mois (CNIL)
  var body = document.body;
  var gaId = body.getAttribute("data-ga");
  var clarityId = body.getAttribute("data-clarity");
  var banner = document.querySelector(".consent");
  var lang = (document.documentElement.getAttribute("lang") || "fr").slice(0, 2);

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

  // ---------- Contexte de la visite ----------
  // Rubrique de la page, pour regrouper les rapports GA4 (« Groupe de contenu »).
  function contentGroup(path) {
    if (path === "/") return "accueil";
    if (/^\/en\/guides\//.test(path)) return "guides-en";
    if (/^\/es\/guias\//.test(path)) return "guias-es";
    if (/^\/en\//.test(path)) return "accueil-en";
    if (/^\/es\//.test(path)) return "accueil-es";
    if (/^\/(guides|pourquoi-avoir-recours)/.test(path)) return "guides-fr";
    var first = path.split("/")[1];
    return first || "autre";
  }

  // Assistants IA connus : référent ou utm_source.
  var AI_SOURCES = [
    ["chatgpt", /(^|\.)chatgpt\.com$|(^|\.)openai\.com$/],
    ["perplexity", /(^|\.)perplexity\.ai$/],
    ["gemini", /^gemini\.google\.com$|^bard\.google\.com$/],
    ["copilot", /^copilot\.microsoft\.com$|(^|\.)bing\.com$/],
    ["claude", /(^|\.)claude\.ai$/],
    ["mistral", /^chat\.mistral\.ai$/],
    ["deepseek", /(^|\.)deepseek\.com$/],
    ["meta-ai", /^www\.meta\.ai$|^meta\.ai$/]
  ];
  function aiSource() {
    var host = "";
    try { host = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) { /* référent illisible */ }
    var utm = (new URLSearchParams(location.search).get("utm_source") || "").toLowerCase();
    for (var i = 0; i < AI_SOURCES.length; i++) {
      var name = AI_SOURCES[i][0], re = AI_SOURCES[i][1];
      if ((host && re.test(host)) || (utm && utm.indexOf(name.split("-")[0]) !== -1)) {
        // bing.com seul = moteur de recherche, sauf si l'URL vient de Copilot
        if (name === "copilot" && /bing\.com$/.test(host) && !/copilot/.test(document.referrer)) return null;
        return name;
      }
    }
    return null;
  }

  // ---------- Chargement des outils ----------
  function loadGA() {
    if (!gaId || window.__gaLoaded) return;
    window.__gaLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", gaId, {
      cookie_expires: 33696000, // 390 jours, sous la limite CNIL de 13 mois
      content_group: contentGroup(location.pathname),
      content_language: lang,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(gaId);
    document.head.appendChild(s);

    var ai = aiSource();
    if (ai) track("ai_referral", { ai_source: ai, landing_page: location.pathname });
  }

  function loadClarity() {
    if (!clarityId || window.__clarityLoaded) return;
    window.__clarityLoaded = true;
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.clarity.ms/tag/" + encodeURIComponent(clarityId);
    document.head.appendChild(s);
    window.clarity("consent");
    window.clarity("set", "lang", lang);
    window.clarity("set", "section", contentGroup(location.pathname));
  }

  function loadAll() { loadGA(); loadClarity(); }

  // Supprime les cookies de mesure (_ga*, _clck, _clsk) quand l'accord est retiré.
  function clearCookies() {
    var host = location.hostname.replace(/^www\./, "");
    document.cookie.split(";").forEach(function (c) {
      var name = c.split("=")[0].trim();
      if (/^(_ga|_clck|_clsk)/.test(name)) {
        document.cookie = name + "=; Max-Age=0; path=/";
        document.cookie = name + "=; Max-Age=0; path=/; domain=." + host;
      }
    });
  }

  function track(event, params) {
    if (!window.gtag) return;
    params = params || {};
    params.page_language = lang;
    window.gtag("event", event, params);
  }

  var choice = readChoice();
  if (choice === "granted") loadAll();
  else if (!choice && banner) banner.hidden = false;

  // ---------- Clics ----------
  function classify(a) {
    var href = a.getAttribute("href") || "";
    if (/calendly\.com/.test(href)) return ["generate_lead", { method: "calendly" }];
    if (/^tel:/.test(href)) return ["contact", { method: "phone" }];
    if (/^mailto:/.test(href)) return ["contact", { method: "email" }];
    if (/maps\.google\.|google\.[a-z.]+\/maps|g\.page/.test(href)) return ["select_content", { content_type: "avis", item_id: "google" }];
    if (/immodvisor\./.test(href)) return ["select_content", { content_type: "avis", item_id: "immodvisor" }];
    if (/monchasseurimmo\.com/.test(href)) return ["select_content", { content_type: "reseau", item_id: "mon-chasseur-immo" }];
    if (/instagram\.com/.test(href)) return ["select_content", { content_type: "social", item_id: "instagram" }];
    if (/linkedin\.com/.test(href)) return ["select_content", { content_type: "social", item_id: "linkedin" }];
    return null;
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-consent],[data-consent-open],a[href]");
    if (!t) return;
    if (t.hasAttribute("data-consent")) {
      var v = t.getAttribute("data-consent") === "grant" ? "granted" : "denied";
      saveChoice(v);
      if (banner) banner.hidden = true;
      if (v === "granted") {
        loadAll();
      } else {
        clearCookies();
        if (window.__gaLoaded || window.__clarityLoaded) location.reload(); // arrête les outils déjà chargés
      }
      return;
    }
    if (t.hasAttribute("data-consent-open")) {
      if (banner) banner.hidden = false;
      return;
    }
    var c = classify(t);
    if (c) {
      c[1].placement = t.getAttribute("data-track") || "auto";
      track(c[0], c[1]);
    }
  });
})();
