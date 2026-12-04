// Nordlicht Outdoor · konto.js
// Registrieren, Anmelden und Mein Konto (anmelden.html, registrieren.html, konto.html).
// Die Anmeldung übernimmt Supabase Auth: Passwörter sieht und speichert dieser
// Code nie. Welche Daten jemand bekommt, entscheiden die Rechte (RLS) in der
// Datenbank. Texte aus der Datenbank nur mit textContent anzeigen.

(function () {
  var db = window.nordlichtDb;

  // Fehler des Login-Dienstes auf Deutsch, erkannt am Fehlercode, nicht am englischen Text.
  var AUTH_TEXTE = {
    invalid_credentials: 'E-Mail-Adresse oder Passwort stimmt nicht.',
    user_already_exists: 'Mit dieser E-Mail-Adresse gibt es schon ein Konto. Melde dich bitte an.',
    email_exists: 'Mit dieser E-Mail-Adresse gibt es schon ein Konto. Melde dich bitte an.',
    weak_password: 'Das Passwort ist zu schwach. Nimm mindestens 8 Zeichen.',
    email_address_invalid: 'Diese E-Mail-Adresse nimmt der Login-Dienst nicht an. Nimm bitte eine andere.',
    email_not_confirmed: 'Bestätige bitte zuerst deine E-Mail-Adresse über den Link in der E-Mail.',
    over_request_rate_limit: 'Zu viele Versuche. Warte bitte kurz und versuch es dann noch einmal.',
    over_email_send_rate_limit: 'Gerade wurden zu viele E-Mails verschickt. Versuch es bitte später noch einmal.',
    email_address_not_authorized: 'An diese Adresse darf der Login-Dienst gerade keine E-Mail schicken.',
    signup_disabled: 'Registrieren ist gerade nicht möglich.',
    validation_failed: 'Bitte prüf deine Angaben.'
  };

  function authText(error) {
    if (error && AUTH_TEXTE[error.code]) return AUTH_TEXTE[error.code];
    if (error && error.status === 429) return AUTH_TEXTE.over_request_rate_limit;
    if (error && error.name === 'AuthRetryableFetchError') return 'Der Login-Dienst ist gerade nicht erreichbar. Versuch es bitte später noch einmal.';
    return 'Das hat nicht geklappt. Versuch es bitte noch einmal.';
  }

  // ---- Hilfen -------------------------------------------------------------

  function sagen(ziel, text) {
    if (!ziel) return;
    ziel.textContent = text;
    ziel.hidden = text === '';
  }

  function zeigen(wurzel, selektor, sichtbar) {
    wurzel.querySelectorAll(selektor).forEach(function (el) { el.hidden = !sichtbar; });
  }

  // Markiert ein Feld als fehlerhaft und setzt den Fokus darauf.
  function feldFehler(form, name, meldung, text) {
    var feld = form.elements[name];
    if (feld) {
      feld.setAttribute('aria-invalid', 'true');
      feld.focus();
    }
    sagen(meldung, text);
    return false;
  }

  function fehlerZuruecksetzen(form) {
    form.querySelectorAll('[aria-invalid]').forEach(function (f) { f.removeAttribute('aria-invalid'); });
  }

  var EMAIL_MUSTER = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PASSWORT_MIN = 8;

  function nameText(profil) {
    return ((profil.first_name || '') + ' ' + (profil.last_name || '')).trim();
  }

  var seiten = document.querySelectorAll('[data-login-page], [data-signup-page], [data-account-page]');
  if (seiten.length === 0) return;

  // Datenbank nicht erreichbar: Hinweis statt Formular.
  if (!db) {
    seiten.forEach(function (s) {
      zeigen(s, '[data-db-fehlt]', true);
      zeigen(s, 'form, [data-laden]', false);
    });
    return;
  }

  // Auf Anmelden und Registrieren: Wer schon angemeldet ist, bekommt einen Hinweis.
  function schonAngemeldet(seite) {
    db.auth.getSession().then(function (r) {
      if (r.data && r.data.session) zeigen(seite, '[data-schon-angemeldet]', true);
    });
  }

  // ---- Registrieren -------------------------------------------------------

  var registrieren = document.querySelector('[data-signup-page]');
  if (registrieren) {
    schonAngemeldet(registrieren);
    var formR = registrieren.querySelector('[data-signup-form]');
    formR.addEventListener('submit', function (event) {
      event.preventDefault();
      var f = formR.elements;
      var meldung = formR.querySelector('[data-form-message]');
      var button = formR.querySelector('button[type="submit"]');
      fehlerZuruecksetzen(formR);
      sagen(meldung, '');

      var vorname = f.first_name.value.trim();
      var nachname = f.last_name.value.trim();
      var email = f.email.value.trim();
      var passwort = f.password.value;

      if (!vorname) return feldFehler(formR, 'first_name', meldung, 'Bitte gib deinen Vornamen ein.');
      if (vorname.length > 100) return feldFehler(formR, 'first_name', meldung, 'Der Vorname darf höchstens 100 Zeichen haben.');
      if (!nachname) return feldFehler(formR, 'last_name', meldung, 'Bitte gib deinen Nachnamen ein.');
      if (nachname.length > 100) return feldFehler(formR, 'last_name', meldung, 'Der Nachname darf höchstens 100 Zeichen haben.');
      if (!EMAIL_MUSTER.test(email)) return feldFehler(formR, 'email', meldung, 'Bitte gib eine gültige E-Mail-Adresse ein.');
      if (passwort.length < PASSWORT_MIN) return feldFehler(formR, 'password', meldung, 'Das Passwort braucht mindestens 8 Zeichen.');

      button.disabled = true;
      db.auth.signUp({
        email: email,
        password: passwort,
        options: {
          // Landet in raw_user_meta_data; der Trigger legt daraus das Profil an.
          data: { first_name: vorname, last_name: nachname },
          emailRedirectTo: new URL('konto.html', window.location.href).href
        }
      }).then(function (r) {
        button.disabled = false;
        if (r.error) {
          sagen(meldung, authText(r.error));
          return;
        }
        if (r.data && r.data.session) {
          window.location.href = 'konto.html'; // E-Mail-Bestätigung ist aus: direkt angemeldet.
        } else {
          formR.reset();
          sagen(meldung, 'Fast geschafft: Bestätige bitte deine E-Mail-Adresse über den Link in der E-Mail. Danach kannst du dich anmelden.');
        }
      }, function (e) {
        button.disabled = false;
        console.error('Registrieren fehlgeschlagen:', e);
        sagen(meldung, authText(e));
      });
    });
  }

  // ---- Anmelden -----------------------------------------------------------

  var anmelden = document.querySelector('[data-login-page]');
  if (anmelden) {
    schonAngemeldet(anmelden);
    var formA = anmelden.querySelector('[data-login-form]');
    formA.addEventListener('submit', function (event) {
      event.preventDefault();
      var meldung = formA.querySelector('[data-form-message]');
      var button = formA.querySelector('button[type="submit"]');
      fehlerZuruecksetzen(formA);
      sagen(meldung, '');

      var email = formA.elements.email.value.trim();
      var passwort = formA.elements.password.value;
      if (!EMAIL_MUSTER.test(email)) return feldFehler(formA, 'email', meldung, 'Bitte gib eine gültige E-Mail-Adresse ein.');
      if (!passwort) return feldFehler(formA, 'password', meldung, 'Bitte gib dein Passwort ein.');

      button.disabled = true;
      db.auth.signInWithPassword({ email: email, password: passwort }).then(function (r) {
        button.disabled = false;
        if (r.error) {
          formA.elements.password.value = '';
          sagen(meldung, authText(r.error));
          return;
        }
        window.location.href = 'konto.html';
      }, function (e) {
        button.disabled = false;
        console.error('Anmelden fehlgeschlagen:', e);
        sagen(meldung, authText(e));
      });
    });
  }

  // ---- Mein Konto ---------------------------------------------------------

  var konto = document.querySelector('[data-account-page]');
  if (!konto) return;

  zeigen(konto, '[data-laden]', true);

  window.nordlichtProfil().then(function (ergebnis) {
    zeigen(konto, '[data-laden]', false);
    var user = ergebnis.user;
    var profil = ergebnis.profil;
    if (!user || !profil) {
      zeigen(konto, '[data-abgemeldet]', true);
      return;
    }

    zeigen(konto, '[data-angemeldet]', true);
    konto.querySelector('[data-feld="name"]').textContent = nameText(profil) || '(noch kein Name)';
    konto.querySelector('[data-feld="email"]').textContent = user.email || '';
    zeigen(konto, '[data-admin-link]', profil.role === 'admin');

    var form = konto.querySelector('[data-profile-form]');
    ['first_name', 'last_name', 'street', 'postal_code', 'city'].forEach(function (name) {
      form.elements[name].value = typeof profil[name] === 'string' ? profil[name] : '';
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var f = form.elements;
      var meldung = form.querySelector('[data-form-message]');
      var button = form.querySelector('button[type="submit"]');
      fehlerZuruecksetzen(form);
      sagen(meldung, '');

      var werte = {
        first_name: f.first_name.value.trim(),
        last_name: f.last_name.value.trim(),
        street: f.street.value.trim(),
        postal_code: f.postal_code.value.trim(),
        city: f.city.value.trim()
      };

      if (!werte.first_name) return feldFehler(form, 'first_name', meldung, 'Bitte gib deinen Vornamen ein.');
      if (werte.first_name.length > 100) return feldFehler(form, 'first_name', meldung, 'Der Vorname darf höchstens 100 Zeichen haben.');
      if (!werte.last_name) return feldFehler(form, 'last_name', meldung, 'Bitte gib deinen Nachnamen ein.');
      if (werte.last_name.length > 100) return feldFehler(form, 'last_name', meldung, 'Der Nachname darf höchstens 100 Zeichen haben.');
      if (werte.street.length > 200) return feldFehler(form, 'street', meldung, 'Straße und Hausnummer dürfen höchstens 200 Zeichen haben.');
      if (werte.postal_code && !/^[0-9]{5}$/.test(werte.postal_code)) return feldFehler(form, 'postal_code', meldung, 'Die Postleitzahl hat genau 5 Ziffern.');
      if (werte.city.length > 100) return feldFehler(form, 'city', meldung, 'Der Ort darf höchstens 100 Zeichen haben.');

      // Leere Adressfelder als "nicht angegeben" speichern.
      ['street', 'postal_code', 'city'].forEach(function (name) {
        if (werte[name] === '') werte[name] = null;
      });

      button.disabled = true;
      db.from('profiles')
        .update(werte)
        .eq('id', user.id)
        .select('id')
        .then(function (r) {
          button.disabled = false;
          // Blockiert eine Regel die Änderung, kommt kein Fehler, sondern 0 Zeilen: darum zählen.
          if (r.error || !Array.isArray(r.data) || r.data.length !== 1) {
            if (r.error) console.error('Profil nicht gespeichert:', r.error.message);
            sagen(meldung, 'Speichern hat nicht geklappt. Bitte prüf deine Angaben und versuch es noch einmal.');
            return;
          }
          konto.querySelector('[data-feld="name"]').textContent = (werte.first_name + ' ' + werte.last_name).trim();
          sagen(meldung, 'Gespeichert.');
        }, function (e) {
          button.disabled = false;
          console.error('Profil nicht gespeichert:', e);
          sagen(meldung, 'Speichern hat nicht geklappt. Versuch es bitte später noch einmal.');
        });
    });
  });

  // ---- Abmelden -----------------------------------------------------------

  konto.querySelectorAll('[data-logout]').forEach(function (button) {
    button.addEventListener('click', function () {
      button.disabled = true;
      db.auth.signOut().then(function (r) {
        if (r && r.error) console.error('Abmelden:', r.error.message);
        window.location.href = 'index.html';
      }, function (e) {
        console.error('Abmelden:', e);
        window.location.href = 'index.html';
      });
    });
  });
})();
