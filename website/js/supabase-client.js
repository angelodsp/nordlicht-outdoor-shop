// Nordlicht Outdoor · supabase-client.js
// Ein gemeinsamer Supabase-Client für alle Seiten: window.nordlichtDb.
// Lädt nach js/vendor/supabase-2.120.0.js und js/supabase-config.js, vor app.js.
//
// Die Anmeldung merkt sich die Bibliothek im localStorage des Browsers
// (Schlüssel sb-…-auth-token), aber erst, wenn sich jemand anmeldet.
// Was jemand lesen oder ändern darf, entscheiden die Rechte (RLS) in der
// Datenbank, nicht dieser Code.

(function () {
  window.nordlichtDb = null;

  var config = window.NORDLICHT_SUPABASE;
  if (!config || typeof config.url !== 'string' || typeof config.publishableKey !== 'string') {
    console.error('Supabase: Adresse oder Publishable Key fehlt in js/supabase-config.js.');
    return;
  }

  // Ein geheimer Schlüssel hat in der Website nichts zu suchen: dann lieber gar keine Verbindung.
  if (config.publishableKey.indexOf('sb_secret_') === 0) {
    console.error('supabase-config.js enthält einen Secret Key (sb_secret_). Er gehört nie in die Website. Bitte den Publishable Key eintragen und den Secret Key in Supabase erneuern.');
    return;
  }

  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    console.error('Supabase: Die Bibliothek js/vendor/supabase-2.120.0.js wurde nicht geladen.');
    return;
  }

  try {
    window.nordlichtDb = window.supabase.createClient(config.url, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
  } catch (e) {
    console.error('Supabase: Verbindung konnte nicht angelegt werden.', e);
    return;
  }

  var db = window.nordlichtDb;

  // ---- Wer ist angemeldet, mit welchem Profil? ----------------------------
  // Ergebnis: { user, profil }. Beides null, wenn niemand angemeldet ist.
  // Pro Seite nur einmal gefragt; mit neu = true wird neu geladen.
  var profilAnfrage = null;

  function profilLaden() {
    return db.auth.getSession().then(function (antwort) {
      var session = antwort && antwort.data ? antwort.data.session : null;
      if (!session || !session.user) return { user: null, profil: null };
      return db.from('profiles')
        .select('first_name, last_name, street, postal_code, city, role')
        .eq('id', session.user.id)
        .maybeSingle()
        .then(function (r) {
          if (r.error) console.error('Profil nicht geladen:', r.error.message);
          return { user: session.user, profil: r.error ? null : r.data };
        });
    }).catch(function (e) {
      console.error('Anmeldung nicht geprüft:', e);
      return { user: null, profil: null };
    });
  }

  window.nordlichtProfil = function (neu) {
    if (!profilAnfrage || neu) profilAnfrage = profilLaden();
    return profilAnfrage;
  };

  // ---- Menü: "Anmelden" oder "Mein Konto" ---------------------------------
  // Nur der Dateiname wird getauscht, damit ../ auf Unterseiten bleibt.
  function kontoLinks(session) {
    document.querySelectorAll('[data-account-link]').forEach(function (link) {
      var ziel = session ? 'konto.html' : 'anmelden.html';
      link.setAttribute('href', link.getAttribute('href').replace(/[^/]*$/, ziel));
      link.textContent = session ? 'Mein Konto' : 'Anmelden';
    });
  }

  // Meldet sich auch beim Laden der Seite (INITIAL_SESSION). Im Rückruf nur
  // die Anzeige ändern, keine weiteren Supabase-Aufrufe.
  db.auth.onAuthStateChange(function (ereignis, session) {
    kontoLinks(session);
    if (ereignis === 'SIGNED_IN' || ereignis === 'SIGNED_OUT') profilAnfrage = null;
  });
})();
