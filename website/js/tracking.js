// Nordlicht Outdoor · tracking.js
// Einwilligungsbanner und Statistik. Der ganze Tracking-Code steht in dieser Datei.
// Lädt nach js/supabase-client.js und vor js/app.js, mit defer.
//
// Regeln (siehe implementierungsplan.md):
// - Vor dem Ja wird nichts gezählt, gesendet oder gespeichert, außer der
//   Entscheidung selbst: localStorage "nordlicht-einwilligung" = "ja" oder "nein".
// - Erst nach dem Ja: "nordlicht-statistik-sitzung" = { id, zuletzt }, eine
//   Zufallszahl (uuid v4), neu nach 30 Minuten ohne Aktivität.
// - Widerruf: ab sofort nichts mehr senden, Sitzungsnummer löschen.
// - Ist ein Admin angemeldet, wird nichts gesendet (die Datenbank lehnt es auch ab).
// - Eintragen ohne .select(): Besucher dürfen nichts lesen, auch nicht die eigene Zeile.
// - Fehler nur in der Konsole. Der Shop läuft immer weiter.
//
// Für alle Ereignisse: window.nordlichtTracking.ereignis(name, angaben)
//   angaben: { product_id: 'fonna', value_cents: 12900 } je nach Ereignis.

(function () {
  var EINWILLIGUNG = 'nordlicht-einwilligung';
  var SITZUNG = 'nordlicht-statistik-sitzung';
  var PAUSE_MS = 30 * 60 * 1000;
  var MAX_WERT = 1000000;

  var NAMEN = ['page_view', 'view_item', 'add_to_cart', 'remove_from_cart', 'view_cart', 'purchase'];
  var MIT_PRODUKT = ['view_item', 'add_to_cart', 'remove_from_cart'];
  // Ereignisse, die beim Laden einer Seite entstehen. Kommt das Ja erst auf
  // dieser Seite, werden sie einmal nachgeholt. Sie liegen bis dahin nur im
  // Arbeitsspeicher, nicht im Browser-Speicher, und gehen nirgendwohin.
  var ANFANG = ['page_view', 'view_item', 'view_cart'];

  var PFAD_MUSTER = /^[a-z0-9-]+(\/[a-z0-9-]+)*\.html$/;
  var PRODUKT_MUSTER = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  var UUID_MUSTER = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  // Ordner der Startseite aus der Adresse dieses Skripts: …/js/tracking.js -> …/
  // So stimmt der Pfad auch im Unterordner von GitHub Pages.
  var skript = document.currentScript;
  var basis = skript ? new URL('../', skript.src) : new URL('./', window.location.href);

  var vorgemerkt = [];   // Anfangsereignisse vor dem Ja
  var schlange = [];     // Ereignisse, bis die Rolle feststeht
  var adminPruefung = null;
  var istAdmin = null;   // null = noch unbekannt

  // ---- Speicher -----------------------------------------------------------

  function lesen(schluessel) {
    try { return window.localStorage.getItem(schluessel); } catch (e) { return null; }
  }

  function schreiben(schluessel, wert) {
    try { window.localStorage.setItem(schluessel, wert); } catch (e) { /* Speicher gesperrt */ }
  }

  function loeschen(schluessel) {
    try { window.localStorage.removeItem(schluessel); } catch (e) { /* Speicher gesperrt */ }
  }

  function entscheidung() {
    var wert = lesen(EINWILLIGUNG);
    return wert === 'ja' || wert === 'nein' ? wert : null;
  }

  // ---- Sitzungsnummer (erst nach dem Ja) ----------------------------------

  function uuidV4() {
    var b = new Uint8Array(16);
    window.crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; // Version 4
    b[8] = (b[8] & 0x3f) | 0x80; // Variante
    var h = Array.prototype.map.call(b, function (x) { return (x + 0x100).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  // Liefert die Sitzungsnummer und merkt sich die Zeit. Nach 30 Minuten ohne
  // Aktivität gibt es eine neue. Was im Speicher steht, wird erst geprüft.
  function sitzungsnummer() {
    var jetzt = Date.now();
    var s = null;
    try { s = JSON.parse(lesen(SITZUNG)); } catch (e) { s = null; }
    var gueltig = s && typeof s.id === 'string' && UUID_MUSTER.test(s.id) &&
      typeof s.zuletzt === 'number' && s.zuletzt <= jetzt && jetzt - s.zuletzt <= PAUSE_MS;
    var id = gueltig ? s.id : uuidV4();
    schreiben(SITZUNG, JSON.stringify({ id: id, zuletzt: jetzt }));
    return id;
  }

  // ---- Pfad der aktuellen Seite -------------------------------------------

  // Relativ zur Startseite, ohne ?… und #…, z. B. "produkte/regenjacke-fonna.html".
  function seitenPfad() {
    var pfad = window.location.pathname;
    if (pfad.indexOf(basis.pathname) !== 0) return null;
    var relativ = pfad.slice(basis.pathname.length);
    if (relativ === '' || relativ.slice(-1) === '/') relativ += 'index.html';
    return PFAD_MUSTER.test(relativ) && relativ.length <= 100 ? relativ : null;
  }

  // ---- Ereignis prüfen und bauen ------------------------------------------

  function istWert(w) {
    return Number.isInteger(w) && w >= 0 && w <= MAX_WERT;
  }

  // Baut die Zeile für die Tabelle oder liefert null, wenn etwas nicht passt.
  // Die Datenbank prüft dasselbe noch einmal.
  function zeileBauen(name, angaben) {
    if (NAMEN.indexOf(name) === -1) return null;
    var zeile = { event_name: name };
    if (name === 'page_view') {
      if (typeof angaben.path !== 'string' || !PFAD_MUSTER.test(angaben.path)) return null;
      zeile.path = angaben.path;
      return zeile;
    }
    if (MIT_PRODUKT.indexOf(name) !== -1) {
      var id = angaben.product_id;
      if (typeof id !== 'string' || id.length > 50 || !PRODUKT_MUSTER.test(id)) return null;
      zeile.product_id = id;
    }
    if (!istWert(angaben.value_cents)) return null;
    zeile.value_cents = angaben.value_cents;
    return zeile;
  }

  // ---- Senden -------------------------------------------------------------

  function senden(zeile) {
    var db = window.nordlichtDb;
    if (!db) return;
    // Ohne .select(): Besucher dürfen die Zeile nicht zurücklesen.
    db.from('tracking_events').insert(zeile).then(function (r) {
      if (r.error) console.error('Statistik nicht gesendet:', r.error.message);
    }, function (e) {
      console.error('Statistik nicht gesendet:', e);
    });
  }

  // Ist ein Admin angemeldet? Erst nach dem Ja gefragt, einmal pro Seite.
  function adminPruefen() {
    if (adminPruefung) return adminPruefung;
    var profil = typeof window.nordlichtProfil === 'function'
      ? window.nordlichtProfil()
      : Promise.resolve({ profil: null });
    adminPruefung = profil.then(function (e) {
      istAdmin = !!(e && e.profil && e.profil.role === 'admin');
    }, function () {
      istAdmin = false;
    }).then(schlangeLeeren);
    return adminPruefung;
  }

  function schlangeLeeren() {
    var warten = schlange;
    schlange = [];
    if (istAdmin || entscheidung() !== 'ja') return;
    warten.forEach(senden);
  }

  // Nimmt ein Ereignis an, dessen Einwilligung schon geprüft ist.
  function weitergeben(zeile) {
    zeile.session_id = sitzungsnummer();
    if (istAdmin === true) return;
    if (istAdmin === false) {
      senden(zeile);
      return;
    }
    schlange.push(zeile);
    adminPruefen();
  }

  function ereignis(name, angaben) {
    try {
      var zeile = zeileBauen(name, angaben || {});
      if (!zeile) {
        console.warn('Statistik: Ereignis passt nicht zum Messplan und wird nicht gesendet:', name);
        return;
      }
      var stand = entscheidung();
      if (stand === 'ja') {
        weitergeben(zeile);
      } else if (ANFANG.indexOf(name) !== -1) {
        vorgemerkt.push(zeile); // nur im Arbeitsspeicher, für ein Ja auf dieser Seite
      }
    } catch (e) {
      console.error('Statistik:', e);
    }
  }

  window.nordlichtTracking = { ereignis: ereignis };

  // ---- Banner -------------------------------------------------------------

  var banner = null;
  var ausloeser = null; // Button im Fuß, der das Banner geöffnet hat

  function element(tag, klasse, text) {
    var el = document.createElement(tag);
    if (klasse) el.className = klasse;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function knopf(text, wert) {
    var b = element('button', 'btn', text);
    b.type = 'button';
    b.dataset.consentWahl = wert;
    return b;
  }

  // Das Banner verdeckt unten einen Teil der Seite. Damit man trotzdem bis zum
  // Ende scrollen kann, bekommt die Seite unten so viel Platz wie das Banner.
  function platzAnpassen() {
    if (!banner || banner.hidden) {
      document.body.classList.remove('consent-offen');
      document.body.style.removeProperty('--consent-hoehe');
      return;
    }
    document.body.classList.add('consent-offen');
    document.body.style.setProperty('--consent-hoehe', (banner.offsetHeight + 32) + 'px');
  }

  function bannerBauen() {
    banner = element('section', 'consent');
    banner.setAttribute('aria-labelledby', 'consent-titel');
    banner.hidden = true;

    var titel = element('h2', '', 'Darf Nordlicht mitzählen, wie der Shop genutzt wird?');
    titel.id = 'consent-titel';
    titel.tabIndex = -1;

    var link = element('a', '', 'Mehr in der Datenschutzerklärung');
    link.href = new URL('datenschutz.html', basis).href;
    var linkZeile = element('p');
    linkZeile.appendChild(link);

    var knoepfe = element('div', 'consent-knoepfe');
    knoepfe.appendChild(knopf('Ablehnen', 'nein'));
    knoepfe.appendChild(knopf('Annehmen', 'ja'));

    banner.appendChild(titel);
    banner.appendChild(element('p', '', 'Mit deiner Einwilligung zählen wir, welche Seiten und Produkte angesehen werden, was in den Warenkorb kommt und ob bestellt wird. Ohne Namen, ohne Adresse. Die Daten liegen in unserer Datenbank, nur wir sehen sie, und nach 30 Tagen werden sie gelöscht.'));
    banner.appendChild(element('p', '', 'Ändern kannst du deine Entscheidung jederzeit unten auf jeder Seite unter „Datenschutz-Einstellungen“.'));
    banner.appendChild(linkZeile);
    banner.appendChild(knoepfe);

    knoepfe.addEventListener('click', function (event) {
      var b = event.target.closest('[data-consent-wahl]');
      if (b) entscheiden(b.dataset.consentWahl);
    });

    // Escape schließt nur, wenn schon eine Entscheidung gespeichert ist.
    banner.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && entscheidung() !== null) schliessen();
    });

    // Früh im DOM, damit man es mit der Tastatur schnell erreicht:
    // direkt nach dem Demo-Hinweis. Auf dem Bildschirm sitzt es unten.
    var demo = document.querySelector('.demo');
    if (demo && demo.parentNode) {
      demo.parentNode.insertBefore(banner, demo.nextSibling);
    } else {
      document.body.insertBefore(banner, document.body.firstChild);
    }
    window.addEventListener('resize', platzAnpassen);
  }

  function oeffnen(vonKnopf) {
    if (!banner) bannerBauen();
    ausloeser = vonKnopf || null;
    banner.hidden = false;
    platzAnpassen();
    if (ausloeser) banner.querySelector('#consent-titel').focus();
  }

  function schliessen() {
    banner.hidden = true;
    platzAnpassen();
    if (ausloeser) ausloeser.focus();
    ausloeser = null;
  }

  function melden(text) {
    if (typeof window.nordlichtMelden === 'function') window.nordlichtMelden(text);
  }

  function entscheiden(wert) {
    if (wert === 'ja') {
      schreiben(EINWILLIGUNG, 'ja');
      // Anfangsereignisse dieser Seite einmal nachholen.
      var nachholen = vorgemerkt;
      vorgemerkt = [];
      nachholen.forEach(weitergeben);
      melden('Danke! Ab jetzt zählt Nordlicht mit, ohne Namen und ohne Adresse.');
    } else {
      schreiben(EINWILLIGUNG, 'nein');
      // Widerruf: nichts mehr senden, Sitzungsnummer löschen.
      loeschen(SITZUNG);
      vorgemerkt = [];
      schlange = [];
      melden('Alles klar, es wird nichts gezählt.');
    }
    schliessen();
  }

  // ---- Start --------------------------------------------------------------

  // "Datenschutz-Einstellungen" im Fuß: ohne JavaScript versteckt, weil es
  // dann nichts zu entscheiden gibt.
  document.querySelectorAll('[data-consent-open]').forEach(function (b) {
    b.hidden = false;
    b.addEventListener('click', function () { oeffnen(b); });
  });

  if (entscheidung() === null) oeffnen(null);

  var pfad = seitenPfad();
  if (pfad) {
    ereignis('page_view', { path: pfad });
  } else {
    console.warn('Statistik: Pfad dieser Seite passt nicht zum Messplan:', window.location.pathname);
  }
})();
