// Nordlicht Outdoor · admin.js
// Verwaltung (admin.html), nur für die Rolle admin.
// Die Prüfung "ist Admin?" blendet nur die Oberfläche ein. Geschützt sind die
// Daten durch die Rechte (RLS) in der Datenbank: Wer kein Admin ist, bekommt
// keine fremden Profile und kann keine Preise ändern, auch nicht über die Adresse
// oder mit verändertem Code. Texte aus der Datenbank nur mit textContent anzeigen.
// Bereiche: Produkte, Kunden, Statistik, Chatbot (Kosten, Anfragen, Antwortvorschläge).

(function () {
  var seite = document.querySelector('[data-admin-page]');
  if (!seite) return;

  var db = window.nordlichtDb;
  var euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

  function zeigen(selektor, sichtbar) {
    seite.querySelectorAll(selektor).forEach(function (el) { el.hidden = !sichtbar; });
  }

  function element(tag, klasse, text) {
    var el = document.createElement(tag);
    if (klasse) el.className = klasse;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function sagen(ziel, text) {
    ziel.textContent = text;
    ziel.hidden = text === '';
  }

  // "89,90" oder "89.90" -> 8990. Ohne Kommazahl-Rechnung. Ungültig -> null.
  function euroInCent(text) {
    var treffer = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(String(text).trim());
    if (!treffer) return null;
    var cent = treffer[2] ? (treffer[2] + '0').slice(0, 2) : '00';
    return parseInt(treffer[1], 10) * 100 + parseInt(cent, 10);
  }

  // 8990 -> "89,90" für das Eingabefeld.
  function centAlsEingabe(cent) {
    return Math.floor(cent / 100) + ',' + String(cent % 100).padStart(2, '0');
  }

  if (!db) {
    zeigen('[data-db-fehlt]', true);
    return;
  }

  zeigen('[data-laden]', true);

  window.nordlichtProfil().then(function (ergebnis) {
    zeigen('[data-laden]', false);
    if (!ergebnis.user) {
      zeigen('[data-kein-zugriff]', true);
      zeigen('[data-abgemeldet]', true);
      return;
    }
    if (!ergebnis.profil || ergebnis.profil.role !== 'admin') {
      zeigen('[data-kein-zugriff]', true);
      return;
    }
    zeigen('[data-admin-bereich]', true);
    tabsEinrichten();
    produkteLaden();
    kundenLaden();
  });

  // ---- Tabs (ARIA-Muster: Pfeiltasten, Pos1, Ende) ------------------------

  function tabsEinrichten() {
    var tabs = Array.prototype.slice.call(seite.querySelectorAll('[role="tab"]'));

    function waehlen(tab, fokus) {
      tabs.forEach(function (t) {
        var aktiv = t === tab;
        t.setAttribute('aria-selected', aktiv ? 'true' : 'false');
        t.tabIndex = aktiv ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !aktiv;
      });
      if (fokus) tab.focus();
      seite.dispatchEvent(new CustomEvent('nordlicht:tab', { detail: tab.id }));
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { waehlen(tab, false); });
      tab.addEventListener('keydown', function (event) {
        var ziel = null;
        if (event.key === 'ArrowRight') ziel = tabs[(i + 1) % tabs.length];
        if (event.key === 'ArrowLeft') ziel = tabs[(i - 1 + tabs.length) % tabs.length];
        if (event.key === 'Home') ziel = tabs[0];
        if (event.key === 'End') ziel = tabs[tabs.length - 1];
        if (ziel) {
          event.preventDefault();
          waehlen(ziel, true);
        }
      });
    });
  }

  // ---- Produkte -----------------------------------------------------------

  var meldung = seite.querySelector('[data-admin-meldung]');

  function istGueltigesProdukt(p) {
    return p && typeof p.id === 'string' && typeof p.name === 'string' &&
      Number.isInteger(p.price_cents) && p.price_cents >= 0 && typeof p.active === 'boolean';
  }

  function produktZeile(p) {
    var zeile = element('tr');
    zeile.dataset.id = p.id;

    var name = element('td');
    name.appendChild(element('span', 'tabelle-name', p.name));
    name.appendChild(element('span', 'tabelle-klein', p.id));

    var preisZelle = element('td');
    var preis = element('input', 'preis-feld');
    preis.type = 'text';
    preis.inputMode = 'decimal';
    preis.autocomplete = 'off';
    preis.value = centAlsEingabe(p.price_cents);
    preis.dataset.feld = 'preis';
    preis.setAttribute('aria-label', 'Preis in Euro: ' + p.name);
    preisZelle.appendChild(preis);

    var aktivZelle = element('td');
    var aktiv = element('input');
    aktiv.type = 'checkbox';
    aktiv.checked = p.active;
    aktiv.dataset.feld = 'aktiv';
    aktiv.setAttribute('aria-label', 'Im Shop: ' + p.name);
    aktivZelle.appendChild(aktiv);

    var aktionZelle = element('td');
    var speichern = element('button', 'btn klein', 'Speichern');
    speichern.type = 'button';
    speichern.dataset.speichern = '';
    speichern.setAttribute('aria-label', 'Speichern: ' + p.name);
    aktionZelle.appendChild(speichern);

    zeile.appendChild(name);
    zeile.appendChild(preisZelle);
    zeile.appendChild(aktivZelle);
    zeile.appendChild(aktionZelle);
    return zeile;
  }

  function produkteLaden() {
    var tbody = seite.querySelector('[data-admin-produkte]');
    // Der Admin sieht durch die Rechte auch inaktive Produkte.
    db.from('products')
      .select('id, name, price_cents, active')
      .order('name')
      .then(function (r) {
        if (r.error || !Array.isArray(r.data)) {
          if (r.error) console.error('Produkte nicht geladen:', r.error.message);
          sagen(meldung, 'Die Produkte lassen sich gerade nicht laden.');
          return;
        }
        tbody.textContent = '';
        r.data.filter(istGueltigesProdukt).forEach(function (p) {
          tbody.appendChild(produktZeile(p));
        });
      });

    tbody.addEventListener('click', function (event) {
      var button = event.target.closest('[data-speichern]');
      if (!button) return;
      var zeile = button.closest('tr');
      var name = zeile.querySelector('.tabelle-name').textContent;
      var preisFeld = zeile.querySelector('[data-feld="preis"]');
      var cent = euroInCent(preisFeld.value);
      preisFeld.removeAttribute('aria-invalid');

      if (cent === null) {
        preisFeld.setAttribute('aria-invalid', 'true');
        preisFeld.focus();
        sagen(meldung, 'Preis für ' + name + ' bitte als Zahl mit höchstens zwei Nachkommastellen, z. B. 89,90.');
        return;
      }

      var aktiv = zeile.querySelector('[data-feld="aktiv"]').checked;
      button.disabled = true;
      sagen(meldung, '');
      db.from('products')
        .update({ price_cents: cent, active: aktiv })
        .eq('id', zeile.dataset.id)
        .select('id')
        .then(function (r) {
          button.disabled = false;
          // Blockiert eine Regel die Änderung, kommt kein Fehler, sondern 0 Zeilen.
          if (r.error || !Array.isArray(r.data) || r.data.length !== 1) {
            if (r.error) console.error('Produkt nicht gespeichert:', r.error.message);
            sagen(meldung, 'Nicht gespeichert: ' + name + '. Keine Berechtigung oder ungültige Eingabe.');
            return;
          }
          preisFeld.value = centAlsEingabe(cent);
          sagen(meldung, 'Gespeichert: ' + name + ', ' + euro.format(cent / 100) + ', ' + (aktiv ? 'im Shop.' : 'nicht im Shop.'));
        }, function (e) {
          button.disabled = false;
          console.error('Produkt nicht gespeichert:', e);
          sagen(meldung, 'Nicht gespeichert: ' + name + '. Die Datenbank antwortet gerade nicht.');
        });
    });
  }

  // ---- Kunden -------------------------------------------------------------

  function kundenLaden() {
    var tbody = seite.querySelector('[data-admin-kunden]');
    // Die Rechte geben dem Admin alle Profile, allen anderen nur das eigene.
    db.from('profiles')
      .select('first_name, last_name, city, role, created_at')
      .order('created_at')
      .then(function (r) {
        tbody.textContent = '';
        if (r.error || !Array.isArray(r.data)) {
          if (r.error) console.error('Kunden nicht geladen:', r.error.message);
          var fehler = element('tr');
          var zelle = element('td', '', 'Die Kunden lassen sich gerade nicht laden.');
          zelle.colSpan = 3;
          fehler.appendChild(zelle);
          tbody.appendChild(fehler);
          return;
        }
        r.data.forEach(function (k) {
          var zeile = element('tr');
          var name = ((k.first_name || '') + ' ' + (k.last_name || '')).trim();
          [name || '(ohne Namen)', k.city || '–', k.role === 'admin' ? 'Admin' : 'Kunde'].forEach(function (wert) {
            zeile.appendChild(element('td', '', String(wert)));
          });
          tbody.appendChild(zeile);
        });
      });
  }

  // ---- Statistik ----------------------------------------------------------
  // Die Datenbank zählt (Funktion tracking_statistik) und liefert nur Summen.
  // So greift die Grenze von 1000 Zeilen je Anfrage nicht. Wer kein Admin ist,
  // bekommt von der Funktion einen Fehler, keine Zahlen.
  // Quoten rechnet dieser Code aus den Summen; ist die Basis 0, steht "–".
  // Balken: Breite über eine CSS-Variable (style.setProperty), das erlaubt die
  // Content-Security-Policy, ein style-Attribut im HTML nicht.

  var zahl = new Intl.NumberFormat('de-DE');
  var prozent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 1 });
  var zeit = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' });
  var statistikLaeuft = false;

  function istZahl(n) {
    return Number.isInteger(n) && n >= 0;
  }

  function quote(teil, basis) {
    return basis > 0 ? prozent.format(teil / basis) : '–';
  }

  // Prüft die Antwort der Datenbank, bevor etwas angezeigt wird.
  function istGueltigeStatistik(s) {
    var felder = ['sitzungen', 'seitenaufrufe', 'produktansichten', 'sitzungen_warenkorb',
      'sitzungen_bestellt', 'sitzungen_abbruch', 'trichter_warenkorb', 'trichter_angesehen',
      'trichter_bestellt', 'bestellungen', 'umsatz_cents'];
    return s !== null && typeof s === 'object' &&
      felder.every(function (f) { return istZahl(s[f]); }) &&
      Array.isArray(s.produkte);
  }

  function kachel(name, wert, detail) {
    var li = element('li', 'kachel');
    li.appendChild(element('span', 'kachel-name', name));
    li.appendChild(element('span', 'kachel-wert', wert));
    if (detail) li.appendChild(element('span', 'kachel-detail', detail));
    return li;
  }

  function stufe(name, anzahl, alle) {
    var li = element('li', 'stufe');
    var anteil = alle > 0 ? anzahl / alle : 0;
    li.appendChild(element('span', 'stufe-name', name));
    var balken = element('span', 'balken');
    balken.setAttribute('aria-hidden', 'true');
    var fuellung = element('span', 'balken-fuellung');
    fuellung.style.setProperty('--anteil', (anteil * 100).toFixed(1) + '%');
    balken.appendChild(fuellung);
    li.appendChild(balken);
    li.appendChild(element('span', 'stufe-zahl',
      zahl.format(anzahl) + (anzahl === 1 ? ' Sitzung' : ' Sitzungen') + ' · ' + quote(anzahl, alle)));
    return li;
  }

  function statistikZeigen(s) {
    var bereich = seite.querySelector('[data-statistik-inhalt]');

    var zeitraum = seite.querySelector('[data-statistik-zeitraum]');
    var von = s.von ? new Date(s.von) : null;
    var bis = s.bis ? new Date(s.bis) : null;
    if (von && bis && !isNaN(von) && !isNaN(bis)) {
      zeitraum.textContent = 'Daten vom ' + zeit.format(von) + ' bis ' + zeit.format(bis) + ' Uhr.';
    } else {
      zeitraum.textContent = 'Noch keine Daten. Gezählt wird erst, wenn Besucher im Banner zustimmen.';
    }

    var kacheln = seite.querySelector('[data-statistik-kacheln]');
    kacheln.textContent = '';
    [
      kachel('Sitzungen', zahl.format(s.sitzungen)),
      kachel('Seitenaufrufe', zahl.format(s.seitenaufrufe)),
      kachel('Produktansichten', zahl.format(s.produktansichten)),
      kachel('Warenkorb-Quote', quote(s.sitzungen_warenkorb, s.sitzungen),
        zahl.format(s.sitzungen_warenkorb) + ' von ' + zahl.format(s.sitzungen) + ' Sitzungen'),
      kachel('Bestellquote', quote(s.sitzungen_bestellt, s.sitzungen),
        zahl.format(s.sitzungen_bestellt) + ' von ' + zahl.format(s.sitzungen) + ' Sitzungen'),
      kachel('Abbruch im Warenkorb', quote(s.sitzungen_abbruch, s.sitzungen_warenkorb),
        zahl.format(s.sitzungen_abbruch) + ' von ' + zahl.format(s.sitzungen_warenkorb) + ' Sitzungen mit Warenkorb'),
      kachel('Demo-Bestellungen', zahl.format(s.bestellungen)),
      kachel('Demo-Umsatz', euro.format(s.umsatz_cents / 100), 'Warenwert ohne Versand')
    ].forEach(function (k) { kacheln.appendChild(k); });

    var trichter = seite.querySelector('[data-statistik-trichter]');
    trichter.textContent = '';
    trichter.appendChild(stufe('Sitzungen', s.sitzungen, s.sitzungen));
    trichter.appendChild(stufe('In den Warenkorb gelegt', s.trichter_warenkorb, s.sitzungen));
    trichter.appendChild(stufe('Warenkorb angesehen', s.trichter_angesehen, s.sitzungen));
    trichter.appendChild(stufe('Demo-Bestellung', s.trichter_bestellt, s.sitzungen));

    var tbody = seite.querySelector('[data-statistik-produkte]');
    tbody.textContent = '';
    s.produkte.filter(function (p) {
      return p && typeof p.name === 'string' && istZahl(p.ansichten) && istZahl(p.warenkorb);
    }).forEach(function (p) {
      var zeile = element('tr');
      var name = element('th', '', p.name);
      name.scope = 'row';
      zeile.appendChild(name);
      zeile.appendChild(element('td', '', zahl.format(p.ansichten)));
      zeile.appendChild(element('td', '', zahl.format(p.warenkorb)));
      tbody.appendChild(zeile);
    });

    bereich.hidden = false;
  }

  function statistikLaden() {
    if (statistikLaeuft) return;
    statistikLaeuft = true;
    var meldungS = seite.querySelector('[data-statistik-meldung]');
    var knopf = seite.querySelector('[data-statistik-neu]');
    knopf.disabled = true;
    sagen(meldungS, 'Die Statistik wird geladen …');

    db.rpc('tracking_statistik').then(function (r) {
      statistikLaeuft = false;
      knopf.disabled = false;
      if (r.error) {
        console.error('Statistik nicht geladen:', r.error.code, r.error.message);
        seite.querySelector('[data-statistik-inhalt]').hidden = true;
        if (r.error.code === '42501') {
          sagen(meldungS, 'Keine Berechtigung: Die Statistik ist nur für Admins.');
        } else if (r.error.code === 'PGRST202') {
          sagen(meldungS, 'Die Statistik-Funktion fehlt in der Datenbank. Bitte supabase/tracking.sql im SQL Editor ausführen.');
        } else {
          sagen(meldungS, 'Die Statistik lässt sich gerade nicht laden.');
        }
        return;
      }
      if (!istGueltigeStatistik(r.data)) {
        sagen(meldungS, 'Die Statistik hat ein unerwartetes Format.');
        return;
      }
      statistikZeigen(r.data);
      sagen(meldungS, 'Statistik geladen: ' + zahl.format(r.data.sitzungen) + (r.data.sitzungen === 1 ? ' Sitzung.' : ' Sitzungen.'));
    }, function (e) {
      statistikLaeuft = false;
      knopf.disabled = false;
      console.error('Statistik nicht geladen:', e);
      sagen(meldungS, 'Die Statistik lässt sich gerade nicht laden. Die Datenbank antwortet nicht.');
    });
  }

  // Geladen wird erst, wenn jemand den Tab öffnet, und auf Knopfdruck neu.
  seite.addEventListener('nordlicht:tab', function (event) {
    if (event.detail === 'tab-statistik') statistikLaden();
  });
  seite.querySelector('[data-statistik-neu]').addEventListener('click', statistikLaden);

  // ---- Chatbot --------------------------------------------------------------
  // Zahlen aus den Views chat_admin_uebersicht und chat_admin_gespraeche (die
  // Datenbank rechnet, security_invoker: nur Admins sehen Werte). Anfragen aus
  // dem Kontaktformular mit Status offen/erledigt. Den Antwortvorschlag schreibt
  // die Funktion "chat" (prüft Token und Rolle); gesendet wird nichts.

  var dollar = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 4 });
  var chatbotLaeuft = false;

  function istBetrag(n) {
    return typeof n === 'number' && isFinite(n) && n >= 0;
  }

  function usd(n) {
    return istBetrag(n) ? dollar.format(n) : '–';
  }

  function istGueltigeUebersicht(u) {
    var felder = ['kosten_heute_usd', 'kosten_monat_usd', 'hochrechnung_monat_usd', 'gespraeche_monat',
      'kosten_je_gespraech_usd', 'teuerstes_gespraech_usd', 'aufrufe_monat', 'vorschlaege_monat',
      'probleme_monat', 'tokens_eingabe_monat', 'tokens_ausgabe_monat', 'tokens_cache_lesen_monat',
      'tokens_cache_schreiben_monat', 'anfragen_offen'];
    return u !== null && typeof u === 'object' && felder.every(function (f) { return istBetrag(u[f]); });
  }

  function uebersichtZeigen(u) {
    var kosten = seite.querySelector('[data-chatbot-kosten]');
    kosten.textContent = '';
    [
      kachel('Kosten heute', usd(u.kosten_heute_usd)),
      kachel('Kosten im Monat', usd(u.kosten_monat_usd), 'bisher, alle Aufrufe von Claude'),
      kachel('Hochrechnung Monat', usd(u.hochrechnung_monat_usd), 'wenn es so weitergeht'),
      kachel('Je Gespräch', usd(u.kosten_je_gespraech_usd), 'Durchschnitt im Monat'),
      kachel('Teuerstes Gespräch', usd(u.teuerstes_gespraech_usd), 'im Monat')
    ].forEach(function (k) { kosten.appendChild(k); });

    var nutzung = seite.querySelector('[data-chatbot-nutzung]');
    nutzung.textContent = '';
    [
      kachel('Gespräche', zahl.format(u.gespraeche_monat)),
      kachel('Aufrufe von Claude', zahl.format(u.aufrufe_monat),
        'davon ' + zahl.format(u.vorschlaege_monat) + ' Antwortvorschläge'),
      kachel('Fehlerquote', quote(u.probleme_monat, u.aufrufe_monat),
        zahl.format(u.probleme_monat) + ' von ' + zahl.format(u.aufrufe_monat) + ' Aufrufen nicht ok'),
      kachel('Tokens Eingabe', zahl.format(u.tokens_eingabe_monat)),
      kachel('Tokens Ausgabe', zahl.format(u.tokens_ausgabe_monat), 'mit Nachdenken des Modells'),
      kachel('Tokens Cache', zahl.format(u.tokens_cache_lesen_monat + u.tokens_cache_schreiben_monat),
        zahl.format(u.tokens_cache_lesen_monat) + ' gelesen · ' + zahl.format(u.tokens_cache_schreiben_monat) + ' geschrieben'),
      kachel('Offene Anfragen', zahl.format(u.anfragen_offen))
    ].forEach(function (k) { nutzung.appendChild(k); });
  }

  function gespraecheZeigen(liste) {
    var tbody = seite.querySelector('[data-chatbot-gespraeche]');
    tbody.textContent = '';
    var gueltig = (Array.isArray(liste) ? liste : []).filter(function (g) {
      return g && typeof g.beginn === 'string' && istZahl(g.fragen) && istBetrag(g.kosten_usd);
    });
    if (gueltig.length === 0) {
      var leer = element('tr');
      var zelle = element('td', '', 'Noch keine Gespräche in diesem Monat.');
      zelle.colSpan = 6;
      leer.appendChild(zelle);
      tbody.appendChild(leer);
      return;
    }
    gueltig.forEach(function (g) {
      var zeile = element('tr');
      var beginn = new Date(g.beginn);
      var kopf = element('th', '', isNaN(beginn) ? '–' : zeit.format(beginn));
      kopf.scope = 'row';
      zeile.appendChild(kopf);
      zeile.appendChild(element('td', '', zahl.format(g.fragen)));
      zeile.appendChild(element('td', '', istZahl(g.tokens_eingabe) ? zahl.format(g.tokens_eingabe) : '–'));
      zeile.appendChild(element('td', '', istZahl(g.tokens_ausgabe) ? zahl.format(g.tokens_ausgabe) : '–'));
      zeile.appendChild(element('td', '', usd(g.kosten_usd)));
      zeile.appendChild(element('td', '', istZahl(g.probleme) ? zahl.format(g.probleme) : '–'));
      tbody.appendChild(zeile);
    });
  }

  function istGueltigeAnfrage(a) {
    return a && istZahl(a.id) && typeof a.name === 'string' && typeof a.email === 'string' &&
      typeof a.anliegen === 'string' && typeof a.erstellt_am === 'string' &&
      (a.status === 'offen' || a.status === 'erledigt');
  }

  // Fehlermeldung aus der Antwort der Funktion lesen (bei Status 4xx/5xx).
  function funktionsFehler(fehler) {
    var antwortF = fehler && fehler.context;
    if (antwortF && typeof antwortF.json === 'function') {
      return antwortF.json().then(function (d) {
        return d && typeof d.fehler === 'string' ? d.fehler : 'Der Vorschlag ließ sich gerade nicht erzeugen.';
      }, function () { return 'Der Vorschlag ließ sich gerade nicht erzeugen.'; });
    }
    return Promise.resolve('Der Vorschlag ließ sich gerade nicht erzeugen.');
  }

  function anfrageKarte(a, meldungA) {
    var li = element('li', 'anfrage' + (a.status === 'erledigt' ? ' ist-erledigt' : ''));
    var kopfA = element('div', 'anfrage-kopf');
    var datum = new Date(a.erstellt_am);
    kopfA.appendChild(element('h4', 'anfrage-titel', 'Anfrage ' + a.id + ' · ' + (isNaN(datum) ? '' : zeit.format(datum) + ' Uhr')));
    var status = element('span', 'anfrage-status', a.status === 'erledigt' ? 'Erledigt' : 'Offen');
    kopfA.appendChild(status);
    li.appendChild(kopfA);

    var wer = element('p', 'anfrage-wer');
    wer.appendChild(document.createTextNode(a.name + ' · '));
    var mail = element('a', '', a.email);
    mail.href = 'mailto:' + encodeURIComponent(a.email).replace(/%40/g, '@');
    wer.appendChild(mail);
    li.appendChild(wer);
    li.appendChild(element('p', 'anfrage-text', a.anliegen));

    var aktionen = element('div', 'anfrage-aktionen');
    var vorschlagKnopf = element('button', 'btn klein', 'Antwortvorschlag');
    vorschlagKnopf.type = 'button';
    var statusKnopf = element('button', 'btn zweit klein', a.status === 'erledigt' ? 'Wieder öffnen' : 'Als erledigt markieren');
    statusKnopf.type = 'button';
    aktionen.appendChild(vorschlagKnopf);
    aktionen.appendChild(statusKnopf);
    li.appendChild(aktionen);

    var bereich = element('div', 'anfrage-vorschlag');
    bereich.hidden = true;
    var feldId = 'vorschlag-' + a.id;
    var lab = element('label', '', 'Antwortvorschlag (bearbeitbar, wird nicht gesendet)');
    lab.htmlFor = feldId;
    var text = element('textarea');
    text.id = feldId;
    text.rows = 8;
    var kopieren = element('button', 'btn zweit klein', 'Text kopieren');
    kopieren.type = 'button';
    bereich.appendChild(lab);
    bereich.appendChild(text);
    bereich.appendChild(kopieren);
    li.appendChild(bereich);

    statusKnopf.addEventListener('click', function () {
      var neu = a.status === 'erledigt' ? 'offen' : 'erledigt';
      statusKnopf.disabled = true;
      db.from('anfragen').update({ status: neu }).eq('id', a.id).select('id').then(function (r) {
        statusKnopf.disabled = false;
        if (r.error || !Array.isArray(r.data) || r.data.length !== 1) {
          if (r.error) console.error('Status nicht gespeichert:', r.error.code, r.error.message);
          sagen(meldungA, 'Der Status ließ sich nicht speichern. Nur Admins dürfen Anfragen ändern.');
          return;
        }
        a.status = neu;
        li.classList.toggle('ist-erledigt', neu === 'erledigt');
        status.textContent = neu === 'erledigt' ? 'Erledigt' : 'Offen';
        statusKnopf.textContent = neu === 'erledigt' ? 'Wieder öffnen' : 'Als erledigt markieren';
        sagen(meldungA, 'Anfrage ' + a.id + (neu === 'erledigt' ? ' ist erledigt.' : ' ist wieder offen.'));
      }, function (e) {
        statusKnopf.disabled = false;
        console.error('Status nicht gespeichert:', e);
        sagen(meldungA, 'Der Status ließ sich nicht speichern. Die Datenbank antwortet nicht.');
      });
    });

    vorschlagKnopf.addEventListener('click', function () {
      vorschlagKnopf.disabled = true;
      sagen(meldungA, 'Claude schreibt einen Vorschlag für Anfrage ' + a.id + ' …');
      db.functions.invoke('chat', { body: { typ: 'vorschlag', anfrage_id: a.id } }).then(function (r) {
        vorschlagKnopf.disabled = false;
        if (r.error) {
          return funktionsFehler(r.error).then(function (t) { sagen(meldungA, t); });
        }
        if (!r.data || typeof r.data.vorschlag !== 'string') {
          sagen(meldungA, 'Der Vorschlag hat ein unerwartetes Format.');
          return;
        }
        text.value = r.data.vorschlag;
        bereich.hidden = false;
        text.focus();
        sagen(meldungA, 'Vorschlag für Anfrage ' + a.id + ' ist da. Bitte prüfen und selbst per E-Mail antworten.' +
          (r.data.abgeschnitten ? ' Der Text wurde gekürzt.' : ''));
      }, function (e) {
        vorschlagKnopf.disabled = false;
        console.error('Vorschlag:', e);
        sagen(meldungA, 'Der Vorschlag ließ sich gerade nicht erzeugen.');
      });
    });

    kopieren.addEventListener('click', function () {
      if (!navigator.clipboard) {
        text.select();
        sagen(meldungA, 'Text markiert. Kopieren mit Strg+C.');
        return;
      }
      navigator.clipboard.writeText(text.value).then(function () {
        sagen(meldungA, 'Text kopiert.');
      }, function () {
        text.select();
        sagen(meldungA, 'Text markiert. Kopieren mit Strg+C.');
      });
    });

    return li;
  }

  function anfragenZeigen(liste) {
    var ul = seite.querySelector('[data-anfragen-liste]');
    var meldungA = seite.querySelector('[data-anfragen-meldung]');
    ul.textContent = '';
    sagen(meldungA, '');
    var gueltig = (Array.isArray(liste) ? liste : []).filter(istGueltigeAnfrage);
    if (gueltig.length === 0) {
      ul.appendChild(element('li', 'anfrage-leer', 'Noch keine Anfragen.'));
      return;
    }
    gueltig.forEach(function (a) { ul.appendChild(anfrageKarte(a, meldungA)); });
  }

  function chatbotLaden() {
    if (chatbotLaeuft) return;
    chatbotLaeuft = true;
    var meldungC = seite.querySelector('[data-chatbot-meldung]');
    var inhalt = seite.querySelector('[data-chatbot-inhalt]');
    var knopf = seite.querySelector('[data-chatbot-neu]');
    knopf.disabled = true;
    sagen(meldungC, 'Die Zahlen werden geladen …');

    Promise.all([
      db.from('chat_admin_uebersicht').select('*').maybeSingle(),
      db.from('chat_admin_gespraeche').select('beginn, fragen, tokens_eingabe, tokens_ausgabe, kosten_usd, probleme').limit(5),
      db.from('anfragen').select('id, erstellt_am, name, email, anliegen, status')
        .order('status', { ascending: false }).order('erstellt_am', { ascending: false }).limit(50)
    ]).then(function (r) {
      chatbotLaeuft = false;
      knopf.disabled = false;
      var fehler = r[0].error || r[1].error || r[2].error;
      if (fehler) {
        console.error('Chatbot-Zahlen nicht geladen:', fehler.code, fehler.message);
        inhalt.hidden = true;
        if (fehler.code === '42P01' || fehler.code === 'PGRST205') {
          sagen(meldungC, 'Tabellen oder Auswertungen fehlen. Bitte supabase/chat_protokoll.sql und supabase/chatbot.sql im SQL Editor ausführen.');
        } else if (fehler.code === '42501') {
          sagen(meldungC, 'Keine Berechtigung: Der Bereich Chatbot ist nur für Admins.');
        } else {
          sagen(meldungC, 'Die Zahlen lassen sich gerade nicht laden.');
        }
        return;
      }
      if (!istGueltigeUebersicht(r[0].data)) {
        inhalt.hidden = true;
        sagen(meldungC, 'Die Auswertung hat ein unerwartetes Format.');
        return;
      }
      uebersichtZeigen(r[0].data);
      gespraecheZeigen(r[1].data);
      anfragenZeigen(r[2].data);
      inhalt.hidden = false;
      sagen(meldungC, 'Zahlen geladen. Offene Anfragen: ' + zahl.format(r[0].data.anfragen_offen) + '.');
    }, function (e) {
      chatbotLaeuft = false;
      knopf.disabled = false;
      console.error('Chatbot-Zahlen nicht geladen:', e);
      sagen(meldungC, 'Die Zahlen lassen sich gerade nicht laden. Die Datenbank antwortet nicht.');
    });
  }

  seite.addEventListener('nordlicht:tab', function (event) {
    if (event.detail === 'tab-chatbot') chatbotLaden();
  });
  seite.querySelector('[data-chatbot-neu]').addEventListener('click', chatbotLaden);

  // ---- Abmelden -----------------------------------------------------------

  seite.querySelectorAll('[data-logout]').forEach(function (button) {
    button.addEventListener('click', function () {
      button.disabled = true;
      db.auth.signOut().then(function () {
        window.location.href = 'index.html';
      }, function (e) {
        console.error('Abmelden:', e);
        window.location.href = 'index.html';
      });
    });
  });
})();
