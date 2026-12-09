/*
  Nordlicht Outdoor · Shop-Chatbot · chat-widget.js · nach Vorlage Tag 53, Version 2 mit Chat-Protokoll
  Chatfenster unten rechts auf jeder Seite. Schickt die Fragen an die Supabase-Funktion „chat“.

  Einbinden auf jeder Seite (Pfade an die Seite anpassen, in produkte/ mit ../):
    im <head>:  <link rel="stylesheet" href="css/chat-widget.css">
    danach:     <script src="js/chat-widget.js" defer></script>   (nach supabase-config.js)

  Sicherheit und Datenschutz:
  - Hier steht kein geheimer Schlüssel. Adresse und Publishable Key kommen aus supabase-config.js.
  - Antworten werden nur als Text eingesetzt (textContent), nie als HTML.
  - Im Browser wird nichts gespeichert: Beim Neuladen der Seite ist der Verlauf weg.
  - Für das Chat-Protokoll schickt das Fenster eine zufällige Gesprächs-ID, die Nummer der Frage,
    die Seite (ohne Parameter) und Handy oder Desktop mit. Keine IP-Adresse, kein Konto.
*/
(function () {
  "use strict";

  // ================= 1. Einstellungen: hier anpassen =================

  // Objekt aus eurer supabase-config.js mit url und publishableKey.
  // Heißt es bei euch anders, hier den Namen ändern, z. B. window.NORDLICHT_SUPABASE.
  const SUPABASE = window.NORDLICHT_SUPABASE || {};

  const TITEL = "Nordlicht-Assistent";
  const BEGRUESSUNG = "Hallo! Ich bin der Chat-Assistent von Nordlicht Outdoor. Frag mich gern zu unseren Produkten, zum Versand oder zur Rückgabe.";
  const SCHNELLFRAGEN = [];          // Bonus, z. B. ["Was kostet der Versand?", "Wie funktioniert die Rückgabe?"]
  const DATENSCHUTZ_SEITE = "datenschutz.html#chat";   // vom Hauptordner der Website aus; leer = kein Link
  // Hinweis auf das Chat-Protokoll. Leer lassen, wenn in index.ts TEXTE_SPEICHERN = false steht.
  const SPEICHER_HINWEIS = "Zur Qualitätssicherung speichern wir den Chat 30 Tage.";
  const MAX_ZEICHEN = 500;           // wie MAX_ZEICHEN_JE_NACHRICHT in der Funktion
  const MAX_VERLAUF = 10;            // wie MAX_NACHRICHTEN_IM_VERLAUF in der Funktion
  const WARTEZEIT_MS = 30000;        // so lange wartet das Fenster höchstens auf eine Antwort

  // ================= 2. Ab hier nichts ändern =================

  const skript = document.currentScript;
  // Hauptordner der Website: eine Ebene über dem Ordner js/, in dem dieses Skript liegt.
  const basis = skript && skript.src ? new URL("../", skript.src) : new URL("./", location.href);
  const FUNKTION_URL = String(SUPABASE.url || "").replace(/\/+$/, "") + "/functions/v1/chat";
  const verlauf = [];
  let wartet = false;
  let gespraechId = "";   // zufällige Kennung dieses Gesprächs, entsteht mit der ersten Frage
  let fragenNr = 0;       // Nummer der Frage im Gespräch

  function neueId() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, function (x) { return x.toString(16).padStart(2, "0"); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }

  function el(tag, klasse, text) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text) e.textContent = text;
    return e;
  }

  function sprechblasenSymbol() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const pfad = document.createElementNS(ns, "path");
    pfad.setAttribute("d", "M4 5h16v11H9l-5 4z");
    svg.appendChild(pfad);
    return svg;
  }

  // ---------- Aufbau ----------
  const wurzel = el("div", "kc");

  const knopf = el("button", "kc-knopf");
  knopf.type = "button";
  knopf.setAttribute("aria-expanded", "false");
  knopf.setAttribute("aria-controls", "kc-fenster");
  knopf.appendChild(sprechblasenSymbol());
  knopf.appendChild(el("span", "", "Fragen? Chat"));

  const fenster = el("section", "kc-fenster");
  fenster.id = "kc-fenster";
  fenster.setAttribute("role", "dialog");
  fenster.setAttribute("aria-labelledby", "kc-titel");
  fenster.hidden = true;

  const kopf = el("div", "kc-kopf");
  const kopfText = el("div", "kc-kopf-text");
  const titel = el("p", "kc-titel", TITEL);
  titel.id = "kc-titel";
  kopfText.appendChild(titel);
  kopfText.appendChild(el("p", "kc-untertitel", "KI-Assistent"));
  const schliessen = el("button", "kc-schliessen", "×");
  schliessen.type = "button";
  schliessen.setAttribute("aria-label", "Chat schließen");
  kopf.appendChild(kopfText);
  kopf.appendChild(schliessen);

  // Hinweis nach Art. 50 KI-Verordnung: vor der ersten Nachricht sichtbar.
  const hinweis = el("p", "kc-hinweis", "Du chattest mit einer KI. Antworten können Fehler enthalten. Bitte gib keine persönlichen Daten ein."
    + (SPEICHER_HINWEIS ? " " + SPEICHER_HINWEIS : ""));
  if (DATENSCHUTZ_SEITE) {
    hinweis.appendChild(document.createTextNode(" "));
    const link = el("a", "", "Datenschutz");
    link.href = new URL(DATENSCHUTZ_SEITE, basis).href;
    hinweis.appendChild(link);
  }

  const liste = el("div", "kc-verlauf");
  liste.setAttribute("role", "log");
  liste.setAttribute("aria-live", "polite");

  const schnell = el("div", "kc-schnell");
  schnell.hidden = SCHNELLFRAGEN.length === 0;
  SCHNELLFRAGEN.forEach(function (frage) {
    const b = el("button", "", frage);
    b.type = "button";
    b.addEventListener("click", function () { senden(frage); });
    schnell.appendChild(b);
  });

  const formular = el("form", "kc-form");
  formular.noValidate = true;
  const label = el("label", "kc-unsichtbar", "Deine Frage");
  label.htmlFor = "kc-eingabe";
  const eingabe = el("textarea", "kc-eingabe");
  eingabe.id = "kc-eingabe";
  eingabe.rows = 1;
  eingabe.maxLength = MAX_ZEICHEN;
  eingabe.placeholder = "Deine Frage …";
  eingabe.setAttribute("autocomplete", "off");
  const leiste = el("div", "kc-leiste");
  const zaehler = el("span", "kc-zaehler", "0 / " + MAX_ZEICHEN);
  zaehler.setAttribute("aria-hidden", "true");
  const sendenKnopf = el("button", "kc-senden", "Senden");
  sendenKnopf.type = "submit";
  leiste.appendChild(zaehler);
  leiste.appendChild(sendenKnopf);
  formular.appendChild(label);
  formular.appendChild(eingabe);
  formular.appendChild(leiste);

  fenster.appendChild(kopf);
  fenster.appendChild(hinweis);
  fenster.appendChild(liste);
  fenster.appendChild(schnell);
  fenster.appendChild(formular);
  wurzel.appendChild(knopf);
  wurzel.appendChild(fenster);
  document.body.appendChild(wurzel);

  // ---------- Verhalten ----------
  function blase(art, text) {   // art: frage, antwort, fehler
    const b = el("div", "kc-blase kc-" + art, text);
    liste.appendChild(b);
    liste.scrollTop = liste.scrollHeight;
    return b;
  }

  function zaehlen() {
    zaehler.textContent = eingabe.value.length + " / " + MAX_ZEICHEN;
    eingabe.style.height = "auto";
    eingabe.style.height = Math.min(eingabe.scrollHeight, 120) + "px";
  }

  function oeffnen(auf) {
    fenster.hidden = !auf;
    knopf.setAttribute("aria-expanded", String(auf));
    if (auf) {
      if (liste.childElementCount === 0) blase("antwort", BEGRUESSUNG);
      eingabe.focus();
    } else {
      knopf.focus();
    }
  }

  async function senden(text) {
    text = String(text || "").trim();
    if (!text || wartet) return;
    if (!SUPABASE.url) {
      blase("fehler", "Der Chat ist noch nicht eingerichtet.");
      return;
    }
    if (text.length > MAX_ZEICHEN) {
      blase("fehler", "Bitte höchstens " + MAX_ZEICHEN + " Zeichen.");
      return;
    }
    schnell.hidden = true;
    if (!gespraechId) gespraechId = neueId();
    fragenNr += 1;
    blase("frage", text);
    verlauf.push({ role: "user", content: text });
    eingabe.value = "";
    zaehlen();
    wartet = true;
    sendenKnopf.disabled = true;
    const tippt = blase("antwort kc-tippt", "Antwort kommt …");
    const abbruch = new AbortController();
    const timer = setTimeout(function () { abbruch.abort(); }, WARTEZEIT_MS);
    let meldung = "";
    try {
      const r = await fetch(FUNKTION_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": SUPABASE.publishableKey || "" },
        body: JSON.stringify({
          nachrichten: verlauf.slice(-MAX_VERLAUF),
          gespraech_id: gespraechId,
          nachricht_nr: fragenNr,
          seite: location.pathname,
          geraet: window.matchMedia("(max-width: 600px)").matches ? "handy" : "desktop",
        }),
        signal: abbruch.signal,
      });
      let daten = {};
      try { daten = await r.json(); } catch (e) { daten = {}; }
      if (r.ok && typeof daten.antwort === "string") {
        tippt.remove();
        blase("antwort", daten.antwort + (daten.abgeschnitten ? " …" : ""));
        verlauf.push({ role: "assistant", content: daten.antwort });
      } else {
        meldung = daten.fehler || "Der Chat ist gerade nicht erreichbar. Bitte versuch es später noch einmal.";
      }
    } catch (e) {
      meldung = e && e.name === "AbortError"
        ? "Keine Antwort erhalten. Bitte versuch es noch einmal."
        : "Der Chat ist gerade nicht erreichbar. Bitte versuch es später noch einmal.";
    } finally {
      clearTimeout(timer);
      wartet = false;
      sendenKnopf.disabled = false;
    }
    if (meldung) {
      tippt.remove();
      verlauf.pop();   // die Frage ohne Antwort nicht weiter mitschicken
      blase("fehler", meldung);
    }
    eingabe.focus();
  }

  knopf.addEventListener("click", function () { oeffnen(true); });
  schliessen.addEventListener("click", function () { oeffnen(false); });
  fenster.addEventListener("keydown", function (e) {
    if (e.key === "Escape") oeffnen(false);
  });
  eingabe.addEventListener("input", zaehlen);
  eingabe.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      senden(eingabe.value);
    }
  });
  formular.addEventListener("submit", function (e) {
    e.preventDefault();
    senden(eingabe.value);
  });
})();
