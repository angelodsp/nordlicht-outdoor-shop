// Nordlicht Outdoor · admin.js
// Verwaltung (admin.html), nur für die Rolle admin.
// Die Prüfung "ist Admin?" blendet nur die Oberfläche ein. Geschützt sind die
// Daten durch die Rechte (RLS) in der Datenbank: Wer kein Admin ist, bekommt
// keine fremden Profile und kann keine Preise ändern, auch nicht über die Adresse
// oder mit verändertem Code. Texte aus der Datenbank nur mit textContent anzeigen.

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
