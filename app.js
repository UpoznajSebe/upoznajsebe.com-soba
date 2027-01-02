/* Prostor Upoznaj Sebe
   Jedna stranica, bez build koraka. Radi na GitHub Pages.
   Bez Supabase podešavanja radi u DEMO režimu (sve se čuva u ovom pregledaču). */
(function () {
  "use strict";
  var C = window.SOBA_CONFIG || {};
  var S = window.SOBA_SADRZAJ || { programi: [], biblioteka: [] };
  var OSNOVNI = JSON.parse(JSON.stringify(S));
  // Programi iz sadrzaj.js koje sačuvani sadržaj još nema (npr. Kutak) se dodaju na kraj.
  function dopuni(s) {
    OSNOVNI.programi.forEach(function (p) {
      var x = s.programi.filter(function (y) { return y.id === p.id; })[0];
      if (!x) s.programi.push(JSON.parse(JSON.stringify(p)));
      else { x.tip = p.tip; x.mesecno = p.mesecno; } // pravila programa uvek iz sadrzaj.js
    });
    // Relaksacije iz sadrzaj.js koje sačuvana Biblioteka još nema se dodaju na kraj.
    s.biblioteka = s.biblioteka || [];
    (OSNOVNI.biblioteka || []).forEach(function (b) {
      if (!s.biblioteka.some(function (y) { return y.id === b.id || (b.program !== "koren" && y.program === b.program); })) s.biblioteka.push(JSON.parse(JSON.stringify(b)));
    });
    return s;
  }
  var PRISTUP_INFO = {};
  // Pristup Prostoru uz Koren i Povratak sebi stiže kao poseban red u bazi (6 meseci).
  // Relaksacije su deo Prostora: ko ima pristup Prostoru, ima i sve relaksacije.
  // Ko je relaksaciju ranije kupio posebno, zadržava je i bez Prostora.
  function jeRelaksacija(id) {
    id = String(id || ""); if (!id || id === "mesecna-soba") return false;
    return /^relaksacija-/.test(id) || (S.biblioteka || []).some(function (b) { return b.id === id && b.program === id; });
  }
  function prosiri(pristup) {
    var l = (pristup || []).slice();
    if (l.indexOf("mesecna-soba") >= 0) (S.biblioteka || []).forEach(function (b) { if (jeRelaksacija(b.program) && l.indexOf(b.program) < 0) l.push(b.program); });
    return l;
  }
  // Uplata u celosti: sve je otvoreno. Na rate: deo modula za svaku ratu (Koren 4 rate: 3, 5, 7, 9 modula).
  // Ručno dodat polaznik bez broja rata: broj uplata = broj otvorenih modula.
  function otvoreno(p) {
    var info = PRISTUP_INFO[p.id] || {}, n = p.moduli.length;
    if (info.uplate == null || clanstvo(p)) return n;
    var r = info.rate || n;
    return Math.max(1, Math.min(n, Math.ceil(n * info.uplate / r)));
  }
  function zakljucan(p, m) { return p.moduli.indexOf(m) >= otvoreno(p); }
  function clanstvo(p) { return p && p.tip === "clanstvo"; }
  // Video polje prima Vimeo broj ili YouTube link/ID (YouTube "Unlisted" za početak).
  function youtubeId(v) {
    v = String(v || "").trim();
    var m = v.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{11}$/.test(v) && /[A-Za-z_-]/.test(v) ? v : null;
  }
  // Fajlovi otpremljeni u Prostor (privatna Supabase Storage kanta "biblioteka"): vrednost "fajl:program/ime.mp3"
  function jeFajl(v) { return /^fajl:/.test(String(v || "")); }
  function putanja(v) { return String(v || "").replace(/^fajl:/, ""); }
  function jeZvuk(v) { return /\.(mp3|m4a|aac|wav|ogg|oga)$/i.test(String(v || "")); }
  function driveId(v) { var m = String(v || "").match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([A-Za-z0-9_-]{20,})/); return m ? m[1] : null; }
  function imeFajla(v) { return putanja(v).split("/").pop().replace(/^\d+-/, ""); }
  function videoOkvir(v, naslov, id) {
    if (jeFajl(v)) {
      var pt = putanja(v);
      return jeZvuk(pt) ? '<div class="zvuk"><audio controls preload="none" data-fajl="' + esc(pt) + '" title="' + esc(naslov) + '"></audio></div>'
        : '<video controls preload="none" playsinline data-fajl="' + esc(pt) + '" title="' + esc(naslov) + '"></video>';
    }
    var dr = driveId(v);
    if (dr) return '<iframe src="https://drive.google.com/file/d/' + dr + '/preview" allow="autoplay; fullscreen" allowfullscreen title="' + esc(naslov) + '"></iframe>';
    var yt = youtubeId(v);
    var src = yt ? "https://www.youtube-nocookie.com/embed/" + yt + "?rel=0&modestbranding=1&playsinline=1"
      : "https://player.vimeo.com/video/" + encodeURIComponent(String(v).replace(/\D/g, "")) + "?dnt=1&title=0&byline=0&portrait=0";
    return '<iframe' + (id && !yt ? ' id="' + id + '"' : "") + ' src="' + src + '" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen title="' + esc(naslov) + '"></iframe>';
  }
  function oznaka(p, m) { return clanstvo(p) ? (m.mesec || "Ovog meseca") : "Modul " + brojM(m); }
  // Broj modula arapskim brojem (u bazi i dalje stoji rimski).
  function brojM(m) { return RIM.indexOf(m.rim) + 1 || m.rim; }
  function redosled(p) { return clanstvo(p) ? p.moduli.slice().reverse() : p.moduli; }
  var DEMO = !(C.SUPABASE_URL && C.SUPABASE_KLJUC);
  var app = document.getElementById("app");
  function potpisi(pt) {
    var k = POTPISI[pt]; if (k && k.do > Date.now()) return Promise.resolve(k.url);
    return baza.potpisFajla(pt).then(function (url) { POTPISI[pt] = { url: url, do: Date.now() + 50 * 60000 }; return url; });
  }
  function razresiFajlove() {
    app.querySelectorAll('a[href^="fajl:"]').forEach(function (a) {
      var pt = putanja(a.getAttribute("href")); a.removeAttribute("href");
      potpisi(pt).then(function (u) { a.setAttribute("href", u); }).catch(function () { a.classList.add("nedostupno"); });
    });
    app.querySelectorAll("[data-fajl]:not([data-ceka])").forEach(function (el) {
      el.dataset.ceka = "1";
      potpisi(el.dataset.fajl).then(function (u) { el.src = u; }).catch(function () {});
    });
  }
  if (app && window.MutationObserver) new MutationObserver(razresiFajlove).observe(app, { childList: true, subtree: true });
  var sb = null;
  var korisnik = null;
  var JE_UREDNIK = false;
  var PODESAVANJA = {};
  var SADRZAJ_UCITAN = false;
  var POTPISI = {};
  // Sve što može da se kupi: programi + snimci koji se prodaju posebno (snimak čiji je "program" njegov sopstveni kod).
  var PROGRAMI_SVI = function () {
    var l = S.programi.map(function (p) { return { id: p.id, naziv: p.naziv }; });
    S.biblioteka.forEach(function (b) { if (b.program === b.id && !l.some(function (x) { return x.id === b.id; })) l.push({ id: b.id, naziv: b.naziv }); });
    if (!l.some(function (x) { return x.id === "relaksacija-novac"; })) l.push({ id: "relaksacija-novac", naziv: "Relaksacija za rad sa novcem" });
    return l;
  };

  /* ---------- pomoćno ---------- */
  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function link(v) { return v && C[v] ? C[v] : v || ""; }
  function program(id) { return S.programi.filter(function (p) { return p.id === id; })[0]; }
  function citaj(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function pisi(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function danas() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  var DANI = ["Nedelja", "Ponedeljak", "Utorak", "Sreda", "Četvrtak", "Petak", "Subota"];
  var MESECI = ["januar", "februar", "mart", "april", "maj", "jun", "jul", "avgust", "septembar", "oktobar", "novembar", "decembar"];
  function lepDatum(iso) { var p = iso.split("-"); var d = new Date(+p[0], +p[1] - 1, +p[2]); return DANI[d.getDay()] + ", " + d.getDate() + ". " + MESECI[d.getMonth()]; }
  function pozdrav() { var h = new Date().getHours(); return h < 11 ? "Dobro jutro" : h < 18 ? "Dobar dan" : "Dobro veče"; }
  function vreme(s) { s = Math.floor(s || 0); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  var IKONA = {
    soba: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
    tekst: '<path d="M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5zM12 6.5v13"/>',
    dnevnik: '<path d="M5 19l1-4L16 5l3 3L9 18z"/><path d="M14 7l3 3"/>',
    prog: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    ured: '<circle cx="12" cy="12" r="3"/><path d="M12 4v2.500M12 17.500V20M4 12h2.500M17.500 12H20M6.300 6.300l1.800 1.800M15.900 15.900l1.800 1.800M17.700 6.300l-1.800 1.800M8.100 15.900l-1.800 1.800"/>',
    vezba: '<path d="M19 5C10 4.5 5 9 5.5 18.5 14 19 19.5 14 19 5zM5.5 18.500L13 11"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10.5 9.200v5.600l4.600-2.800z"/>',
    mejl: '<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M4 8l8 5.500L20 8"/>',
    kart: '<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M3 10h18"/>',
    vrata: '<path d="M6 20V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v15M3.500 20h17M14 12v1"/>',
    nazad: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    kvaka: '<path d="M6 12.500l4 4 8-9"/>',
    nota: '<path d="M9 17.500V6l10-2v11.500"/><circle cx="6.5" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>',
    tiho: '<path d="M9 17.500V6l10-2v11.500M4 4l16 16"/>'
  };
  function ikona(d, v) { return '<svg width="' + (v || 22) + '" height="' + (v || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; }
  var STRELICA = '<svg class="strelica" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  /* ---------- baza ---------- */
  var baza = {
    init: function () {
      if (DEMO) { var m = citaj("soba_demo_mejl", null); korisnik = m ? { email: m } : null; return Promise.resolve(); }
      sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KLJUC);
      sb.auth.onAuthStateChange(function (_e, sesija) {
        var bio = !!korisnik; korisnik = sesija ? sesija.user : null;
        if (korisnik) kodZaboravi();
        if (bio !== !!korisnik) prikazi();
      });
      return sb.auth.getSession().then(function (r) { korisnik = r.data.session ? r.data.session.user : null; });
    },
    prijava: function (mejl) {
      if (DEMO) { pisi("soba_demo_mejl", mejl); korisnik = { email: mejl }; return Promise.resolve({ demo: true }); }
      return sb.auth.signInWithOtp({ email: mejl, options: { emailRedirectTo: location.href.split("#")[0], shouldCreateUser: true } })
        .then(function (r) { if (r.error) throw r.error; return {}; });
    },
    // Ulaz kodom iz mejla (za aplikaciju na telefonu). Prima i nalepljen ceo link iz mejla.
    potvrdiKod: function (mejl, unos) {
      if (DEMO) { pisi("soba_demo_mejl", mejl); korisnik = { email: mejl }; return Promise.resolve(); }
      var hes = /[?&]token(?:_hash)?=([^&\s]+)/.exec(unos), vrsta = /[?&]type=([a-z_]+)/.exec(unos);
      var zahtev = hes ? { token_hash: decodeURIComponent(hes[1]), type: vrsta ? vrsta[1] : "email" }
        : { email: mejl, token: unos.replace(/\D/g, ""), type: "email" };
      return sb.auth.verifyOtp(zahtev).then(function (r) { if (r.error) throw r.error; });
    },
    odjava: function () {
      if (DEMO) { localStorage.removeItem("soba_demo_mejl"); korisnik = null; return Promise.resolve(); }
      return sb.auth.signOut();
    },
    pristup: function () {
      if (DEMO) {
        var za6 = new Date(Date.now() + 9 * 864e5).toISOString();
        PRISTUP_INFO = { povratak: { uplate: 3, rate: 8, istice: null }, koren: { uplate: 2, rate: 4 }, "mesecna-soba": { istice: za6, poklon: true } };
        return Promise.resolve(citaj("soba_demo_pristup", ["koren", "povratak", "relaksacija-novac", "mesecna-soba"]));
      }
      return sb.from("pristup").select("program,istice,uplate,rate").eq("aktivan", true).eq("email", String(korisnik.email || "").toLowerCase())
        .then(function (r) {
          if (r.error) throw r.error;
          var sad = new Date(); PRISTUP_INFO = {};
          return r.data.filter(function (x) { return !x.istice || new Date(x.istice) > sad; })
            .map(function (x) { PRISTUP_INFO[x.program] = { uplate: x.uplate, istice: x.istice, rate: x.rate }; return x.program; });
        });
    },
    napredak: function () {
      if (DEMO) return Promise.resolve(citaj("soba_napredak", {}));
      return sb.from("napredak").select("program,modul,pozicija,gotovo,azurirano").then(function (r) {
        if (r.error) throw r.error; var o = {};
        r.data.forEach(function (x) { o[x.program + "/" + x.modul] = x; }); return o;
      });
    },
    sacuvajNapredak: function (programId, modul, izmene) {
      var sad = new Date().toISOString();
      if (DEMO) {
        var o = citaj("soba_napredak", {}); var k = programId + "/" + modul;
        o[k] = Object.assign({ program: programId, modul: modul, pozicija: 0, gotovo: false }, o[k] || {}, izmene, { azurirano: sad });
        pisi("soba_napredak", o); return Promise.resolve();
      }
      var red = Object.assign({ user_id: korisnik.id, program: programId, modul: modul, azurirano: sad }, izmene);
      return sb.from("napredak").upsert(red, { onConflict: "user_id,program,modul" });
    },
    dnevnik: function () {
      if (DEMO) return Promise.resolve(citaj("soba_dnevnik", []).sort(function (a, b) { return a.datum < b.datum ? 1 : -1; }));
      return sb.from("dnevnik").select("id,datum,tekst").order("datum", { ascending: false }).order("azurirano", { ascending: false })
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    sacuvajStranicu: function (stranica) {
      if (DEMO) {
        var sve = citaj("soba_dnevnik", []);
        if (!stranica.id) stranica.id = "d" + Date.now();
        var i = sve.findIndex(function (x) { return x.id === stranica.id; });
        if (i >= 0) sve[i] = stranica; else sve.push(stranica);
        pisi("soba_dnevnik", sve); return Promise.resolve(stranica);
      }
      var red = { user_id: korisnik.id, datum: stranica.datum, tekst: stranica.tekst, azurirano: new Date().toISOString() };
      if (stranica.id) red.id = stranica.id;
      return sb.from("dnevnik").upsert(red).select("id,datum,tekst").single()
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    jeUrednik: function () {
      if (DEMO) return Promise.resolve(true);
      return sb.rpc("je_urednik").then(function (r) { return !r.error && r.data === true; });
    },
    ucitajSadrzaj: function () {
      if (DEMO) return Promise.resolve(citaj("soba_sadrzaj", null));
      return sb.from("sadrzaj").select("podaci").eq("id", "glavni").maybeSingle()
        .then(function (r) { return r.data ? r.data.podaci : null; });
    },
    otpremiFajl: function (fajl, folder) {
      var ime = fajl.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj").replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "");
      var pt = folder + "/" + Date.now() + "-" + ime;
      if (DEMO) { POTPISI[pt] = { url: URL.createObjectURL(fajl), do: Date.now() + 864e5 }; return Promise.resolve(pt); }
      return sb.storage.from("biblioteka").upload(pt, fajl, { contentType: fajl.type || undefined, upsert: false })
        .then(function (r) { if (r.error) throw r.error; return pt; });
    },
    potpisFajla: function (pt) {
      if (DEMO) return Promise.reject(new Error("demo"));
      return sb.storage.from("biblioteka").createSignedUrl(pt, 3600)
        .then(function (r) { if (r.error) throw r.error; return r.data.signedUrl; });
    },
    tekstovi: function (gde) {
      if (DEMO) return Promise.resolve(citaj("soba_tekstovi", []).filter(function (t) { return t.vidljivost === gde && t.objavljeno; }));
      return sb.from("tekstovi").select("id,naslov,sazetak,slika,vidljivost,datum").eq("vidljivost", gde).eq("objavljeno", true).order("datum", { ascending: false })
        .then(function (r) { if (r.error) throw r.error; return r.data || []; });
    },
    tekst: function (id) {
      if (DEMO) return Promise.resolve(citaj("soba_tekstovi", []).filter(function (t) { return t.id === id; })[0] || null);
      return sb.from("tekstovi").select("*").eq("id", id).maybeSingle().then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    sviTekstovi: function () {
      if (DEMO) return Promise.resolve(citaj("soba_tekstovi", []));
      return sb.from("tekstovi").select("*").order("datum", { ascending: false }).then(function (r) { if (r.error) throw r.error; return r.data || []; });
    },
    sacuvajTekst: function (t) {
      if (DEMO) { var l = citaj("soba_tekstovi", []); if (!t.id) t.id = "t" + Date.now(); l = l.filter(function (x) { return x.id !== t.id; }); l.unshift(t); pisi("soba_tekstovi", l); return Promise.resolve(t); }
      var z = { naslov: t.naslov, sazetak: t.sazetak, telo: t.telo, slika: t.slika, vidljivost: t.vidljivost, objavljeno: t.objavljeno, datum: t.datum, azurirano: new Date().toISOString() };
      var q = t.id ? sb.from("tekstovi").update(z).eq("id", t.id).select().single() : sb.from("tekstovi").insert(z).select().single();
      return q.then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    obrisiTekst: function (id) {
      if (DEMO) { pisi("soba_tekstovi", citaj("soba_tekstovi", []).filter(function (x) { return x.id !== id; })); return Promise.resolve(); }
      return sb.from("tekstovi").delete().eq("id", id).then(function (r) { if (r.error) throw r.error; });
    },
    sacuvajSadrzaj: function (podaci) {
      if (DEMO) { pisi("soba_sadrzaj", podaci); return Promise.resolve(); }
      return sb.from("sadrzaj").upsert({ id: "glavni", podaci: podaci, azurirano: new Date().toISOString() })
        .then(function (r) { if (r.error) throw r.error; });
    },
    podesavanja: function () {
      if (DEMO) return Promise.resolve(citaj("soba_podesavanja", {}));
      return sb.from("podesavanja").select("kljuc,vrednost").then(function (r) {
        var o = {}; (r.data || []).forEach(function (x) { o[x.kljuc] = x.vrednost; }); return o;
      });
    },
    sacuvajPodesavanje: function (kljuc, vrednost) {
      if (DEMO) { var o = citaj("soba_podesavanja", {}); o[kljuc] = vrednost; pisi("soba_podesavanja", o); return Promise.resolve(); }
      return sb.from("podesavanja").upsert({ kljuc: kljuc, vrednost: vrednost, azurirano: new Date().toISOString() })
        .then(function (r) { if (r.error) throw r.error; });
    },
    promocije: function () {
      if (DEMO) return Promise.resolve(citaj("soba_promocije", []));
      return sb.from("promocije").select("*").order("napravljeno", { ascending: false })
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    sacuvajPromociju: function (p) {
      if (DEMO) {
        var sve = citaj("soba_promocije", []); if (!p.id) { p.id = "p" + Date.now(); p.napravljeno = new Date().toISOString(); }
        var i = sve.findIndex(function (x) { return x.id === p.id; }); if (i >= 0) sve[i] = p; else sve.unshift(p);
        pisi("soba_promocije", sve); return Promise.resolve(p);
      }
      return sb.from("promocije").upsert(p).select("*").single().then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    obrisiPromociju: function (id) {
      if (DEMO) { pisi("soba_promocije", citaj("soba_promocije", []).filter(function (x) { return x.id !== id; })); return Promise.resolve(); }
      return sb.from("promocije").delete().eq("id", id).then(function (r) { if (r.error) throw r.error; });
    },
    sviPristupi: function () {
      if (DEMO) return Promise.resolve(citaj("soba_pristupi", [{ email: "test@mejl.com", program: "koren", aktivan: true }, { email: "test@mejl.com", program: "povratak", aktivan: true }]));
      return sb.from("pristup").select("email,program,aktivan,izvor,istice,uplate,azurirano").order("azurirano", { ascending: false })
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    dodajPristup: function (email, programi, uplate) {
      email = email.toLowerCase().trim();
      if (DEMO) {
        var sve = citaj("soba_pristupi", []);
        programi.forEach(function (pr) {
          var i = sve.findIndex(function (x) { return x.email === email && x.program === pr; });
          var mes = program(pr) && program(pr).mesecno;
          if (i >= 0) { sve[i].aktivan = true; if (mes) sve[i].uplate = uplate; } else sve.unshift({ email: email, program: pr, aktivan: true, izvor: "rucno", uplate: mes ? uplate : null });
        });
        pisi("soba_pristupi", sve); return Promise.resolve();
      }
      var redovi = programi.map(function (pr) {
        var r = { email: email, program: pr, aktivan: true, izvor: "rucno", azurirano: new Date().toISOString() };
        if (program(pr) && program(pr).mesecno) r.uplate = uplate; // koliko modula je otvoreno (null = sve)
        if (pr === "koren" || pr === "povratak") r.istice = new Date(Date.now() + 3 * 365 * 864e5).toISOString();
        return r;
      });
      var poklon = programi.some(function (pr) { return pr === "koren" || pr === "povratak"; }) && programi.indexOf("mesecna-soba") < 0;
      return sb.from("pristup").upsert(redovi, { onConflict: "email,program" }).then(function (r) {
        if (r.error) throw r.error;
        if (!poklon) return;
        // 6 meseci pristupa Prostoru; ako Kutak već postoji, ne diramo ga.
        return sb.from("pristup").upsert([{ email: email, program: "mesecna-soba", aktivan: true, izvor: "poklon", azurirano: new Date().toISOString(),
          istice: new Date(Date.now() + 182 * 864e5).toISOString() }], { onConflict: "email,program", ignoreDuplicates: true })
          .then(function (r2) { if (r2.error) throw r2.error; });
      });
    },
    promeniPristup: function (email, program, aktivan) {
      if (DEMO) {
        var sve = citaj("soba_pristupi", []); sve.forEach(function (x) { if (x.email === email && x.program === program) x.aktivan = aktivan; });
        pisi("soba_pristupi", sve); return Promise.resolve();
      }
      return sb.from("pristup").update({ aktivan: aktivan, azurirano: new Date().toISOString() }).eq("email", email).eq("program", program)
        .then(function (r) { if (r.error) throw r.error; });
    },
    postaviUplate: function (email, programId, n) {
      if (DEMO) {
        var sve = citaj("soba_pristupi", []); sve.forEach(function (x) { if (x.email === email && x.program === programId) x.uplate = n; });
        pisi("soba_pristupi", sve); return Promise.resolve();
      }
      return sb.from("pristup").update({ uplate: n, azurirano: new Date().toISOString() }).eq("email", email).eq("program", programId)
        .then(function (r) { if (r.error) throw r.error; });
    },
    zbunCrtezi: function () {
      if (DEMO) return Promise.resolve(citaj("soba_zbun", []).slice().sort(function (a, b) { return a.datum < b.datum ? 1 : -1; }));
      return sb.from("zbun_crtezi").select("id,datum,slika,odgovori,deli,trajanje").eq("user_id", korisnik.id).order("datum", { ascending: false })
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    sacuvajCrtez: function (o) {
      if (DEMO) { var l = citaj("soba_zbun", []); l.push(Object.assign({ id: "z" + Date.now(), datum: new Date().toISOString(), user_id: "demo", email: korisnik.email }, o)); pisi("soba_zbun", l); return Promise.resolve(); }
      return sb.from("zbun_crtezi").insert(Object.assign({ user_id: korisnik.id, email: String(korisnik.email || "").toLowerCase() }, o)).then(function (r) { if (r.error) throw r.error; });
    },
    deljenjeCrteza: function (id, deli) {
      if (DEMO) { var l = citaj("soba_zbun", []); l.forEach(function (x) { if (x.id === id) x.deli = deli; }); pisi("soba_zbun", l); return Promise.resolve(); }
      return sb.from("zbun_crtezi").update({ deli: deli }).eq("id", id).then(function (r) { if (r.error) throw r.error; });
    },
    sviCrtezi: function () {
      if (DEMO) return Promise.resolve(citaj("soba_zbun", []).filter(function (x) { return x.deli; }));
      return sb.from("zbun_crtezi").select("id,user_id,email,datum,slika,odgovori,trajanje").eq("deli", true).order("datum", { ascending: false }).limit(500)
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    mojePoruke: function () {
      if (DEMO) return Promise.resolve(citaj("soba_zbun_poruke", []).slice().reverse());
      return sb.from("zbun_poruke").select("id,tekst,datum,procitano").eq("user_id", korisnik.id).order("datum", { ascending: false }).limit(20)
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    procitanaPoruka: function (id) {
      if (DEMO) { var l = citaj("soba_zbun_poruke", []); l.forEach(function (x) { if (x.id === id) x.procitano = new Date().toISOString(); }); pisi("soba_zbun_poruke", l); return Promise.resolve(); }
      return sb.from("zbun_poruke").update({ procitano: new Date().toISOString() }).eq("id", id).then(function (r) { if (r.error) throw r.error; });
    },
    porukeUrednika: function () {
      if (DEMO) return Promise.resolve(citaj("soba_zbun_poruke", []).map(function (x) { return Object.assign({ user_id: "demo" }, x); }));
      return sb.from("zbun_poruke").select("id,user_id,tekst,datum,procitano").order("datum", { ascending: false }).limit(1000)
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    posaljiPoruku: function (userId, tekst) {
      if (DEMO) { var l = citaj("soba_zbun_poruke", []); l.push({ id: "p" + Date.now(), user_id: userId, tekst: tekst, datum: new Date().toISOString(), procitano: null }); pisi("soba_zbun_poruke", l); return Promise.resolve(); }
      return sb.from("zbun_poruke").insert({ user_id: userId, tekst: tekst }).then(function (r) { if (r.error) throw r.error; });
    },
    upitnikPopunjen: function () {
      if (DEMO) { var du = citaj("soba_upitnik", null); return Promise.resolve(!!(du && !du.preskocio && du.dovodi)); }
      // Popunjen = postoji red sa pravim odgovorima (stari "preskočio" se ne računa).
      return sb.from("upitnik").select("odgovori").eq("user_id", korisnik.id).maybeSingle()
        .then(function (r) { if (r.error) throw r.error; return !!(r.data && r.data.odgovori && !r.data.odgovori.preskocio && r.data.odgovori.dovodi); });
    },
    sacuvajUpitnik: function (odgovori) {
      if (DEMO) { pisi("soba_upitnik", odgovori); return Promise.resolve(); }
      return sb.from("upitnik").upsert({ user_id: korisnik.id, email: String(korisnik.email || "").toLowerCase(), odgovori: odgovori }, { onConflict: "user_id" })
        .then(function (r) { if (r.error) throw r.error; });
    },
    sviUtisci: function () {
      if (DEMO) return Promise.resolve(citaj("soba_utisci", []));
      return sb.from("utisci").select("id,datum,proizvod,odgovori").order("datum", { ascending: false }).limit(500)
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    obrisiUtisak: function (id) {
      if (DEMO) { pisi("soba_utisci", citaj("soba_utisci", []).filter(function (u) { return String(u.id) !== String(id); })); return Promise.resolve(); }
      return sb.from("utisci").delete().eq("id", id).then(function (r) { if (r.error) throw r.error; });
    },
    sviUpitnici: function () {
      if (DEMO) { var u = citaj("soba_upitnik", null); return Promise.resolve(u ? [{ email: "proba@mejl.com", odgovori: u, napravljeno: new Date().toISOString() }] : []); }
      return sb.from("upitnik").select("email,odgovori,napravljeno").order("napravljeno", { ascending: false }).limit(50)
        .then(function (r) { if (r.error) throw r.error; return r.data; });
    },
    licno: function () {
      if (DEMO) return Promise.resolve(citaj("soba_licno", {}));
      return sb.from("licno").select("podaci").eq("user_id", korisnik.id).maybeSingle()
        .then(function (r) { if (r.error) throw r.error; return (r.data && r.data.podaci) || {}; });
    },
    sacuvajLicno: function (izmene) {
      LICNO = Object.assign({}, LICNO, izmene);
      if (DEMO) { pisi("soba_licno", LICNO); return Promise.resolve(); }
      return sb.from("licno").upsert({ user_id: korisnik.id, podaci: LICNO, azurirano: new Date().toISOString() }, { onConflict: "user_id" })
        .then(function (r) { if (r.error) throw r.error; });
    },
    mojUpitnik: function () {
      if (DEMO) return Promise.resolve(citaj("soba_upitnik", null));
      return sb.from("upitnik").select("odgovori").eq("user_id", korisnik.id).maybeSingle()
        .then(function (r) { return r.data ? r.data.odgovori : null; });
    },
    pregledLicno: function () {
      if (DEMO) {
        var l = citaj("soba_licno", {}), o = [];
        if (l.tema) o.push({ vrsta: "tema", vrednost: l.tema, broj: 1 });
        if (l.test) o.push({ vrsta: "koren", vrednost: l.test.vodeci, broj: 1 });
        if (l.stanje) o.push({ vrsta: "stanje", vrednost: l.stanje.id, broj: 1 });
        return Promise.resolve(o);
      }
      return sb.rpc("pregled_licno").then(function (r) { if (r.error) throw r.error; return r.data || []; });
    },
    pregled: function () {
      if (DEMO) return baza.sviPristupi().then(function (sve) {
        var n = citaj("soba_napredak", {});
        return sve.map(function (x) {
          var moji = Object.keys(n).map(function (k) { return n[k]; }).filter(function (y) { return y.program === x.program; });
          var posl = moji.map(function (y) { return y.azurirano; }).sort().pop() || null;
          return { email: x.email, program: x.program, aktivan: x.aktivan, poslednja_aktivnost: posl,
            odgledano_modula: moji.filter(function (y) { return y.gotovo; }).length,
            udaljava_se: !posl || (Date.now() - new Date(posl)) > 14 * 864e5 };
        });
      });
      return sb.rpc("pregled_polaznika").then(function (r) { if (r.error) throw r.error; return r.data; });
    },
  };

  /* ---------- lično iskustvo: ime, tema, Kako si danas, test korena ---------- */
  var LICNO = {}, IME = "";
  var ISKUSTVO_OSNOVNO = {
    dobrodoslica: {
      naslov: "Drago mi je što si tu.",
      tekst: "Ovo je tvoj prostor. Ovde nema žurbe i niko ne meri koliko brzo ideš. Kreni od onoga što ti je danas najbliže. Ako jednog dana nemaš snage ni za šta, dovoljno je da uđeš i zapišeš jednu rečenicu u dnevnik.",
      video: ""
    },
    teme: [
      { id: "nemir", naziv: "Nemir i anksioznost", ponuda: "koren", recenica: "Za nemir koji se vraća i posle svake tehnike. Koren te vodi do perioda u kom je nastao." },
      { id: "odnosi", naziv: "Odnosi i bliskost", ponuda: "koren", recenica: "U Korenu je ceo modul o tome zašto čekanje na poruku boli više nego što bi trebalo." },
      { id: "vrednost", naziv: "Osećaj da nisam dovoljno dobar", ponuda: "koren", recenica: "Modul o školi i ocenama je o tome odakle dolazi glas koji te stalno meri." },
      { id: "vidljivost", naziv: "Da me vide, da kažem svoje", ponuda: "relaksacija-za-rad-na-vidljivosti", recenica: "Za trenutke kad treba da se javiš, objaviš ili tražiš više, a telo kaže stani." },
      { id: "novac", naziv: "Novac i primanje", ponuda: "relaksacija-novac", recenica: "Vođena fantazija o tome šta ti je o novcu rečeno dok si bio mali." },
      { id: "teze", naziv: "Ne znam tačno, samo mi je teško", ponuda: "mesecna-soba", recenica: "Prostor ti svakog meseca donosi jedan video, tekst i vežbu, bez pritiska." }
    ],
    stanja: [
      { id: "napet", naziv: "Napeto mi je", tekst: "Pre bilo čega, spusti ramena i izdahni duže nego što udišeš, tri puta. Telo koje je napeto ne treba savet, treba da uspori.", dugme: "Otvori relaksaciju", link: "#/biblioteka" },
      { id: "umoran", naziv: "Umoran sam", tekst: "Danas ne moraš ništa da gledaš do kraja. Pročitaj jedan kratak tekst ili zapiši jednu rečenicu u dnevnik. I to se računa.", dugme: "Otvori tekstove", link: "#/citanje" },
      { id: "mirno", naziv: "Mirno mi je", tekst: "Mir je dobar trenutak za vežbu. Ono što uradiš kad je mirno, telo lakše zapamti za dane kad nije.", dugme: "Vežba ovog meseca", link: "#/program/mesecna-soba" },
      { id: "neznam", naziv: "Ne znam", tekst: "I to je odgovor. Sedi minut, stavi ruku na stomak i primeti šta se tu dešava. Ne moraš to da imenuješ.", dugme: "Zapiši u dnevnik", link: "#/dnevnik" }
    ]
  };
  var KORENI_OSNOVNO = [
    { id: "post", naziv: "Koren postojanja", modul: "02", preporuka: "mesecna-soba",
      opis: "Najjače se javlja najraniji deo tebe, iz vremena pre prvih reči. Tvoje telo je tada naučilo da stražari, jer briga nije stizala uvek kad je trebalo. Zato nemir dolazi bez povoda, baš kad je mirno i niko ništa ne traži od tebe.",
      saveti: ["Obrati pažnju šta tvoje telo radi kad u modulu dođe scena nedeljne večeri.", "Ne očekuj sećanje u slikama. Ovaj period se pamti telom, pa beleži osećaje, ne priče.", "Zadatak ovog modula, razgovor sa nekim iz porodice, uradi bez žurbe."],
      recenica: "Tu sam. Ne moraš ništa da uradiš.",
      tvrdnje: ["Nemir se javi baš kad je mirno i niko ništa ne traži od mene.", "Budim se noću napet, kao da sam nešto propustio.", "Kad bliska osoba nije kod kuće, teško zaspim."] },
    { id: "istr", naziv: "Koren istraživanja", modul: "03", preporuka: "relaksacija-za-rad-na-vidljivosti",
      opis: "Najjače se javlja deo tebe iz vremena prvih koraka. Kad je dete krenulo da istražuje, uz njega su češće stizali strah i zabrane nego podrška. Telo je zaključilo da je mirovanje bezbednije od pokreta, pa danas odlažeš baš ono što želiš.",
      saveti: ["Zapiši rečenice iz detinjstva koje ti padnu na pamet dok slušaš deo o tome odakle dolazi.", "Primeti razliku između straha od početka i stvarne procene da je nešto loša ideja.", "Zadatak sa jednim malim korakom uradi te nedelje, ne odlaži ga."],
      recenica: "Smem da probam i da se vratim.",
      tvrdnje: ["Ono što zaista želim ostavljam za sutra.", "Pred novi početak telo mi je teško, kao da mi treba sila da se pomerim.", "Biram poznato, iako mi ne prija, jer me novo plaši."] },
    { id: "nesl", naziv: "Koren neslaganja", modul: "04", preporuka: "relaksacija-za-rad-na-vidljivosti",
      opis: "Najjače se javlja deo tebe iz vremena prvog „ne“. Kad si se kao malo dete ljutio ili protivio, to je koštalo: ćutanjem, uvredom ili povlačenjem. Zaključio si da je bezbednije da pristaneš, pa danas kažeš „da“ kad misliš „ne“, a ljutnja ostaje u telu.",
      saveti: ["Dok gledaš, primeti gde u telu osetiš ljutnju: vilica, stomak, glava.", "Seti se šta se kod vas dešavalo posle svađe. Ko je ćutao i koliko dugo.", "Zadatak sa jednim malim „ne“ je za tebe najvažniji u celom programu."],
      recenica: "Mogu da se ne slažem i da me i dalje vole.",
      tvrdnje: ["Kažem „da“ kad mislim „ne“.", "Kad je neko nezadovoljan mnome, ne mogu da se smirim dok se to ne popravi.", "Ljutnju progutam, pa me zaboli glava ili stomak."] },
    { id: "snag", naziv: "Koren sopstvene snage", modul: "05", preporuka: "mesecna-soba",
      opis: "Najjače se javlja deo tebe iz vremena kad je mašta bila najjača. Strah tada nije imao kome da se preda, pa je mašta naučila da unapred gradi najgore, da bi dete bilo spremno. Danas za deset minuta kašnjenja odigraš ceo katastrofični film.",
      saveti: ["Primeti da li si se u detinjstvu osećao krivim za stvari koje nisu bile tvoje.", "Obrati pažnju na deo o tome šta su odrasli radili sa tvojim strahovima.", "U zadatku ne preskači dobar ishod. Upravo njega tvoja mašta ne ume da napiše."],
      recenica: "Hajde da pogledamo zajedno.",
      tvrdnje: ["Kad neko kasni ili se ne javlja, u glavi već vidim najgori ishod.", "Pitanja „šta ako“ se vrte i kad znam da je sve u redu.", "Kad nešto krene loše, prvo pomislim da sam ja kriv."] },
    { id: "gres", naziv: "Koren greške", modul: "06", preporuka: "relaksacija-za-rad-na-vidljivosti",
      opis: "Najjače se javlja deo tebe iz školskih godina. Pažnja i toplina su tada najčešće stizale uz uspeh, a greška je donosila stid. Zaključio si da vrediš koliko postigneš. Zato posle uspeha osećaš olakšanje umesto radosti, a odmor ti je sumnjiv.",
      saveti: ["Zapiši doslovno reči koje čuješ u glavi posle greške i seti se čije su.", "Primeti šta se u tebi dešava dok gledaš scenu sa četvorkom iz matematike.", "Popodne bez ičeg korisnog biće ti teže nego što misliš. To je znak da je zadatak pogodio pravo mesto."],
      recenica: "Vredan sam i kad ništa ne uradim.",
      tvrdnje: ["Posle uspeha osećam olakšanje, a ne radost.", "Posle greške mi je glas u glavi strog, stroži od bilo koga oko mene.", "Kad se odmaram, osećam da nešto propuštam."] },
    { id: "prip", naziv: "Koren pripadanja", modul: "07", preporuka: "relaksacija-novac",
      opis: "Najjače se javlja deo tebe iz tinejdžerskih godina. Kući je tada bila potrebna tvoja snaga, pa si brinuo o drugima umesto da odrastaš. Odlazak od kuće nosi krivicu, a briga o drugima postala je način da pripadaš.",
      saveti: ["Dok gledaš, napravi spisak svega što si u tim godinama radio, a nije bio tvoj posao.", "Primeti krivicu koja se javi kad zamisliš da kažeš porodici „ne mogu“.", "Pismo tinejdžeru sa fotografije piši polako, u više navrata ako treba."],
      recenica: "Smem da odem i da i dalje pripadam.",
      tvrdnje: ["Lakše mi je da brinem o drugima nego da neko brine o meni.", "Posle posete roditeljima danima sam iscrpljen.", "Osećam krivicu kad je meni dobro, a mojima nije."] },
    { id: "blis", naziv: "Koren bliskosti", modul: "08", preporuka: "mesecna-soba",
      opis: "Najjače se javlja u bliskim odnosima. Kad neko važan ćuti ili se udalji, budi se najstariji deo tebe, onaj koji ne razlikuje zauzetog od otišlog. Ako je ljubav u detinjstvu dolazila zajedno sa neizvesnošću, nemir ti se danas oseća kao bliskost, a mir kao nešto sumnjivo.",
      saveti: ["Primeti koliko godina se osećaš dok čekaš nečiji odgovor.", "Obrati pažnju na deo o drugom licu istog mehanizma: zašto ostaješ tamo gde boli.", "Pauza od dvadeset minuta pre poruke je tvoj najvažniji zadatak."],
      recenica: "Ovo što osećam starije je od ove poruke.",
      tvrdnje: ["Kad mi neko važan ne odgovori, iznova proveravam telefon.", "Kad je u vezi mirno, čekam da se nešto pokvari.", "Ostajem u odnosima duže nego što je dobro za mene."] }
  ];
  function iskustvo() {
    var i = PODESAVANJA.iskustvo || {};
    return { dobrodoslica: Object.assign({}, ISKUSTVO_OSNOVNO.dobrodoslica, i.dobrodoslica || {}),
      teme: i.teme && i.teme.length ? i.teme : ISKUSTVO_OSNOVNO.teme,
      stanja: i.stanja && i.stanja.length ? i.stanja : ISKUSTVO_OSNOVNO.stanja };
  }
  function testKorena() {
    var t = PODESAVANJA.testKorena || {};
    return { program: t.program || "koren", koreni: t.koreni && t.koreni.length ? t.koreni : KORENI_OSNOVNO };
  }
  function korenPo(id) { return testKorena().koreni.filter(function (r) { return r.id === id; })[0]; }
  // Ponuda po kodu, a ako kod ne postoji, po delu naziva (npr. "vidljiv").
  function nadjiPonudu(x) {
    if (!x) return null; if (jeRelaksacija(x)) return "mesecna-soba"; if (ponudaZa(x)) return x;
    var l = String(x).toLowerCase();
    return redosledPonude().filter(function (id) { var o = ponudaZa(id); return o && String(o.naziv).toLowerCase().indexOf(l) >= 0; })[0] || null;
  }
  function prvoIme() { return String(IME || "").trim().split(/\s+/)[0] || ""; }
  function daniOd(iso) { var p = String(iso).split("-"); return Math.round((new Date(new Date().toDateString()) - new Date(+p[0], +p[1] - 1, +p[2])) / 864e5); }
  // Stranica dnevnika od pre najmanje 14 dana (najbliža toj granici), da polaznik vidi promenu.
  function staraStranica(stranice) {
    return (stranice || []).filter(function (s) { var d = daniOd(s.datum); return (s.tekst || "").trim().length > 20 && d >= 14 && d <= 120; })
      .sort(function (a, b) { return daniOd(a.datum) - daniOd(b.datum); })[0] || null;
  }
  function karticaSecanja(s, uDnevniku) {
    if (!s) return "";
    return '<section class="secanje" aria-label="Iz tvog dnevnika"><div class="nadnaslov">Iz tvog dnevnika</div>' +
      '<p class="tiho">Pre ' + daniOd(s.datum) + " dana si zapisao:</p><blockquote>„" + esc(skrati(s.tekst, 220)) + '“</blockquote>' +
      '<p class="tekst" style="font-family:var(--serif);font-style:italic;font-size:20px;color:var(--pl)">Šta je danas drugačije?</p>' +
      (uDnevniku ? '<button class="malo-dugme unos" data-id="' + esc(s.id) + '" style="color:var(--pl);align-self:flex-start">Otvori tu stranicu</button>' : '<a class="malo-dugme" href="#/dnevnik" style="color:var(--pl);align-self:flex-start">Zapiši u dnevnik →</a>') + "</section>";
  }
  function predlogStanja(st) {
    return '<p class="tekst">' + esc(st.tekst) + "</p>" + (st.link ? '<a class="dugme obrub" href="' + esc(st.link) + '">' + esc(st.dugme || "Otvori") + "</a>" : "");
  }
  function karticaStanja() {
    var I = iskustvo(), s = LICNO.stanje;
    if (s && s.datum === danas()) {
      var st = I.stanja.filter(function (x) { return x.id === s.id; })[0];
      if (st) return '<section class="stanje" id="stanje-k" aria-label="Kako si danas"><div class="nadnaslov">Danas · ' + esc(st.naziv) + '</div>' + predlogStanja(st) +
        '<button class="tihi-link" id="stanje-promeni" style="align-self:flex-start">Promeni</button></section>';
    }
    return '<section class="stanje" id="stanje-k" aria-label="Kako si danas"><div class="nadnaslov">Kako si danas?</div><div class="cipovi">' +
      I.stanja.map(function (x) { return '<button class="cip" data-stanje="' + esc(x.id) + '">' + esc(x.naziv) + "</button>"; }).join("") + "</div></section>";
  }
  function poveziStanje() {
    var k = document.getElementById("stanje-k"); if (!k) return;
    var pr = document.getElementById("stanje-promeni");
    if (pr) pr.addEventListener("click", function () { LICNO.stanje = null; k.outerHTML = karticaStanja(); poveziStanje(); });
    k.querySelectorAll("[data-stanje]").forEach(function (b) {
      b.addEventListener("click", function () {
        baza.sacuvajLicno({ stanje: { id: b.dataset.stanje, datum: danas() } }).catch(function (e) { console.error(e); });
        LICNO.stanje = { id: b.dataset.stanje, datum: danas() };
        k.outerHTML = karticaStanja(); poveziStanje();
      });
    });
  }
  function karticaTeme() {
    if (LICNO.tema) return "";
    return '<section class="stanje" id="tema-k" aria-label="Šta ti je najvažnije"><div class="nadnaslov">Šta ti je sada najvažnije?</div>' +
      '<p class="tiho">Izaberi jedno. Prema tome ti predlažem odakle da kreneš.</p><div class="cipovi">' +
      iskustvo().teme.map(function (t) { return '<button class="cip" data-tema="' + esc(t.id) + '">' + esc(t.naziv) + "</button>"; }).join("") + "</div></section>";
  }
  // Predlozi samo za ono što polaznik još nema: prvo po rezultatu testa, pa po temi.
  function personalniPredlozi(pristup) {
    var I = iskustvo(), lista = [], vidljivo = vidljivePonude().map(function (o) { return o.id; });
    function dodaj(id, razlog) {
      id = nadjiPonudu(id); if (!id || pristup.indexOf(id) >= 0 || vidljivo.indexOf(id) < 0) return;
      if (lista.some(function (x) { return x.o.id === id; })) return;
      lista.push({ o: ponudaZa(id), razlog: razlog });
    }
    if (LICNO.test) { var r = korenPo(LICNO.test.vodeci); if (r && r.preporuka) dodaj(r.preporuka, "Uz tvoj " + r.naziv.charAt(0).toLowerCase() + r.naziv.slice(1) + "."); }
    var t = I.teme.filter(function (x) { return x.id === LICNO.tema; })[0];
    if (t) dodaj(t.ponuda, t.recenica);
    return lista.slice(0, 2);
  }
  function karticePredloga(lista) {
    if (!lista.length) return "";
    return '<section class="za-tebe" aria-label="Za tebe"><div class="nadnaslov">Za tebe</div>' + lista.map(function (x) {
      return '<a class="za-tebe-k" href="#/ponuda/' + esc(x.o.id) + '"><img src="' + esc(x.o.slika) + '" alt=""><span><span class="ime">' + esc(x.o.naziv) + "</span>" +
        '<span class="tiho">' + esc(x.razlog || x.o.podnaslov || "") + "</span></span>" + STRELICA + "</a>";
    }).join("") + "</section>";
  }
  function karticaDobrodoslice() {
    if (LICNO.dobrodoslica) return "";
    var d = iskustvo().dobrodoslica, ime = prvoIme();
    return '<section class="dobrodoslica" id="dobrodoslica" aria-label="Dobrodošlica"><div class="glava"><img src="' + MILICA + '" alt="Milica Bilbija"><span><span class="nadnaslov" style="font-size:10px">Dobrodošlica</span>' +
      '<span style="display:block;font-family:var(--serif);font-size:24px;color:var(--ink)">' + esc(ime ? ime + ", " + d.naslov.charAt(0).toLowerCase() + d.naslov.slice(1) : d.naslov) + "</span></span></div>" +
      (d.video ? '<div class="video">' + videoOkvir(d.video, "Dobrodošlica") + "</div>" : "") +
      (d.tekst ? '<p class="tekst">' + esc(d.tekst) + '</p><span class="potpis">Milica</span>' : "") +
      '<button class="dugme obrub" id="dobrodoslica-ok">Hvala, idem dalje</button></section>';
  }

  /* ---------- test korena u Prostoru ---------- */
  function ekranTestKorena(pristup) {
    var T = testKorena(), K = T.koreni, p = program(T.program);
    if (!p || pristup.indexOf(p.id) < 0) { location.hash = "#/"; return; }
    var stavke = [];
    for (var k = 0; k < 3; k++) K.forEach(function (r, ri) { if (r.tvrdnje && r.tvrdnje[k]) stavke.push({ t: r.tvrdnje[k], r: ri }); });
    var OPC = ["Nikad", "Ponekad", "Često", "Skoro uvek"];
    app.innerHTML = '<main class="ekran test">' + demoTraka() + '<div class="okvir pozdrav"><a class="malo-dugme" href="#/program/' + p.id + '">← ' + esc(p.naziv) + "</a>" +
      '<div class="nadnaslov">Test korena</div><h1>Koji koren je u tebi <em>najglasniji</em></h1>' +
      '<p class="tekst">' + stavke.length + " rečenica, oko tri minuta. Za svaku izaberi koliko često je bila tačna za tebe poslednjih nekoliko meseci. Prvi odgovor je obično tačniji.</p>" +
      '<p class="tiho">Ovo nije dijagnoza. Rezultat vidiš samo ti, a pokazuje na koji modul da zastaneš duže.</p></div>' +
      '<form id="test" class="okvir test-lista">' + stavke.map(function (s, i) {
        return '<fieldset class="test-stavka"><legend><span class="broj">' + (i + 1) + "</span>" + esc(s.t) + '</legend><div class="test-izbor">' +
          OPC.map(function (o, v) { return '<label><input type="radio" name="q' + i + '" value="' + v + '"><span>' + o + "</span></label>"; }).join("") + "</div></fieldset>";
      }).join("") +
      '<div class="test-dno"><span class="tiho" id="test-broj" role="status">0 od ' + stavke.length + ' odgovoreno</span><button class="dugme" type="submit" id="test-pokazi" disabled>Pokaži rezultat</button></div></form></main>' + meni("soba");
    var f = document.getElementById("test");
    f.addEventListener("change", function () {
      var n = stavke.filter(function (_, i) { return f.querySelector('input[name="q' + i + '"]:checked'); }).length;
      document.getElementById("test-broj").textContent = n + " od " + stavke.length + " odgovoreno";
      document.getElementById("test-pokazi").disabled = n < stavke.length;
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var s = K.map(function () { return 0; });
      stavke.forEach(function (st, i) { var c = f.querySelector('input[name="q' + i + '"]:checked'); if (c) s[st.r] += +c.value; });
      var rez = {}; K.forEach(function (r, i) { rez[r.id] = s[i]; });
      var max = Math.max.apply(null, s);
      var unos = { datum: danas(), rez: rez, vodeci: K[s.indexOf(max)].id, max: max }; // izjednačeni: raniji koren
      var istorija = (LICNO.testovi || []).concat([unos]).slice(-10);
      document.getElementById("test-pokazi").disabled = true;
      baza.sacuvajLicno({ test: unos, testovi: istorija }).catch(function (er) { console.error(er); })
        .then(function () { location.hash = "#/test-korena/rezultat"; });
    });
  }
  function procenat(r, v) { return Math.round(v / Math.max(1, (r.tvrdnje || []).length * 3) * 100); }
  function ekranRezultatKorena(pristup) {
    var T = testKorena(), K = T.koreni, p = program(T.program), t = LICNO.test;
    if (!t || !p) { location.hash = "#/test-korena"; return; }
    var red = K.map(function (r) { return { r: r, v: t.rez[r.id] || 0 }; }).sort(function (a, b) { return b.v - a.v || K.indexOf(a.r) - K.indexOf(b.r); });
    var max = red[0].v, lead = korenPo(t.vodeci) || red[0].r;
    var izj = red.filter(function (x) { return x.v === max; });
    var drugi = red.filter(function (x) { return x.v < max; })[0];
    if (!drugi || drugi.v < Math.max(3, max - 2)) drugi = null;
    var m = p.moduli.filter(function (x) { return x.id === lead.modul; })[0];
    var ist = LICNO.testovi || [], pre = ist.length > 1 ? ist[ist.length - 2] : null;
    var ponId = nadjiPonudu(lead.preporuka), pon = ponId && pristup.indexOf(ponId) < 0 && ponudaZa(ponId);
    if (pon && pon.skrivena) pon = null;
    var h = '<main class="ekran test">' + demoTraka() + '<div class="okvir pozdrav"><a class="malo-dugme" href="#/program/' + p.id + '">← ' + esc(p.naziv) + "</a>" +
      '<div class="nadnaslov">' + (max <= 2 ? "Najizraženiji, ali blago" : "Tvoj najglasniji koren") + "</div><h1>" + esc(lead.naziv) + "</h1>" +
      (m ? '<p class="tiho" style="letter-spacing:.2em;text-transform:uppercase;font-size:11px;color:var(--go)">Modul ' + esc(brojM(m)) + " · " + esc(m.naziv) + "</p>" : "") +
      '<p class="tekst">' + esc(lead.opis) + "</p>" + (lead.recenica ? '<p class="recenica-velika">„' + esc(lead.recenica) + "“</p>" : "") + "</div>";
    if (max <= 2) h += '<div class="okvir"><p class="poruka-meseca">Nijedan koren se kod tebe trenutno ne javlja jako. Gledaj module redom i u dnevnik upisuj trenutke kad telo ipak odreaguje. Često se koren pokaže tek kad scena iz modula pogodi pravo mesto.</p></div>';
    else if (izj.length > 1) h += '<div class="okvir"><p class="poruka-meseca">Kod tebe su podjednako glasni: ' + izj.map(function (x) { return x.r.naziv; }).join(" i ") + ". To se često dešava, jer se periodi odrastanja nastavljaju jedan na drugi. Kreni od ranijeg, jer kasniji koren obično raste iz njega.</p></div>";
    h += '<section class="okvir blok"><div class="nadnaslov">Na šta da obratiš pažnju dok gledaš</div><ul class="lista-saveta">' +
      (lead.saveti || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      (m ? '<p class="tiho">Gledaj sve module redom, od prvog. Na Modulu ' + esc(brojM(m)) + " zastani duže, pogledaj ga dva puta i ne žuri sa zadatkom. U programu je označen kao tvoj modul.</p>" : "") + "</section>";
    if (drugi) h += '<section class="okvir blok"><div class="nadnaslov">Drugi po jačini</div><p class="tekst"><strong style="font-weight:500">' + esc(drugi.r.naziv) + "</strong>. " + esc((drugi.r.saveti || [])[0] || "") + "</p></section>";
    h += '<section class="okvir blok"><div class="nadnaslov">' + (pre ? "Pre i sada" : "Svi koreni") + '</div><div class="koreni-trake">' + red.map(function (x) {
      var sad = procenat(x.r, x.v), ranije = pre ? procenat(x.r, pre.rez[x.r.id] || 0) : null;
      return '<div class="koren-traka' + (x.r.id === lead.id && max > 2 ? " vodeci" : "") + '"><span class="ime">' + esc(x.r.naziv) + '</span><span class="pct">' +
        (ranije != null ? ranije + "% → " : "") + sad + '%</span><div class="traka">' + (ranije != null ? '<div class="ranije" style="width:' + Math.max(2, ranije) + '%"></div>' : "") +
        '<div class="sada" style="width:' + Math.max(2, sad) + '%"></div></div></div>';
    }).join("") + "</div>" + (pre ? '<p class="tiho">Svetlija traka je test od ' + esc(lepDatum(pre.datum)) + ". Manji procenat znači da se taj koren sada ređe javlja.</p>" : "") + "</section>";
    if (pon) h += '<section class="okvir">' + karticePredloga([{ o: pon, razlog: "Uz " + lead.naziv.charAt(0).toLowerCase() + lead.naziv.slice(1) + " ljudima često pomaže i ovo." }]) + "</section>";
    h += '<div class="okvir" style="display:flex;flex-direction:column;gap:8px;margin-top:28px">' +
      (m ? '<a class="dugme" href="#/modul/' + p.id + "/" + m.id + '">Otvori svoj modul</a>' : "") +
      '<a class="dugme obrub" href="#/program/' + p.id + '">Nazad na program</a><a class="tihi-link" href="#/test-korena">Uradi test ponovo</a></div></main>' + meni("soba");
    app.innerHTML = h;
  }
  // Kartica testa na stranici programa.
  function karticaTesta(p, napredak) {
    var T = testKorena(); if (p.id !== T.program) return "";
    var t = LICNO.test, sve = p.moduli.length && p.moduli.every(function (m) { var x = napredak[p.id + "/" + m.id]; return x && x.gotovo; });
    if (!t) return '<section class="okvir test-poziv"><div class="nadnaslov">Pre prvog modula</div><h3>Koji koren je u tebi najglasniji?</h3>' +
      '<p class="tekst">Kratak test od tri minuta pokazuje na koji modul da zastaneš duže. Rezultat vidiš samo ti.</p><a class="dugme obrub" href="#/test-korena">Uradi test</a></section>';
    var r = korenPo(t.vodeci), m = r && p.moduli.filter(function (x) { return x.id === r.modul; })[0];
    if (sve && (LICNO.testovi || []).length < 2) return '<section class="okvir test-poziv"><div class="nadnaslov">Prošao si ceo program</div><h3>Uradi test još jednom</h3>' +
      '<p class="tekst">Uporedi sa prvim rezultatom, koren po koren. Promena se često vidi tek kad se stavi jedno pored drugog.</p><a class="dugme obrub" href="#/test-korena">Ponovi test</a></section>';
    return '<a class="okvir test-poziv mali" href="#/test-korena/rezultat"><span class="nadnaslov">Tvoj koren</span><span class="ime">' + esc(r ? r.naziv : "") + (m ? " · Modul " + esc(brojM(m)) : "") + "</span>" +
      (r && r.recenica ? '<span class="tiho" style="font-family:var(--serif);font-style:italic;font-size:18px;color:var(--pl)">„' + esc(r.recenica) + "“</span>" : "") + "</a>";
  }
  function tvojModul(p, m) {
    var T = testKorena(); if (p.id !== T.program || !LICNO.test) return null;
    var r = korenPo(LICNO.test.vodeci); return r && r.modul === m.id ? r : null;
  }

  function ucitajLicno() {
    if (!korisnik) return;
    return Promise.all([baza.licno().catch(function (e) { console.error("licno", e); return {}; }), baza.mojUpitnik().catch(function () { return null; })])
      .then(function (r) { LICNO = r[0] || {}; IME = (r[1] && r[1].ime) || ""; });
  }
  function porukaPosle(p, m) {
    app.innerHTML = '<main class="pauza posle"><div style="display:flex;flex-direction:column;gap:18px;align-items:center;width:100%">' +
      '<img src="' + MILICA + '" alt="Milica Bilbija" class="posle-foto"><div class="nadnaslov">Posle modula ' + esc(brojM(m)) + "</div>" +
      (m.posle ? '<p class="posle-tekst">' + esc(m.posle) + "</p>" : "") +
      (m.posleZvuk ? '<div class="video" style="width:100%">' + videoOkvir(m.posleZvuk, "Poruka od Milice") + "</div>" : "") +
      '<span class="potpis">Milica</span></div><div style="width:100%;display:flex;flex-direction:column;gap:6px">' +
      '<a class="dugme" href="#/program/' + p.id + '">Nazad na program</a><a class="tihi-link" href="#/dnevnik">Zapiši šta osećaš u dnevnik</a></div></main>';
    window.scrollTo(0, 0);
  }

  /* ---------- prodajne stranice: uvod, utisci, česta pitanja ---------- */
  var UTISCI_OSNOVNI = [
    "„Skoro vantelesno iskustvo, jako emotivno, ali i pozitivno. Nakon radionice sam se osećala otvorenije i bliže samoj sebi. Mogla sam razumeti bolje i sebe sada, a i moje roditelje u prošlosti.“\n- Polaznica radionice",
    "„Nisam znala da dete doživi ogroman strah u periodu simbioze kada je samo. Ja nisam nikada bila sama, ali Milica je osvestila da je osoba od poverenja ona koja čuva taj mir kod deteta. A onda sam shvatila da sam zaista bila sama, iako nisam.“\n- Polaznica radionice",
    "„Činjenica da su 4 sata prošla ekstra brzo govori sve. Sve je kako treba: interaktivno je, zanimljivo, edukativno.“\n- Polaznik radionice",
    "„Pogodilo me je gotovo sve što su moji saučesnici podelili o sebi. Bilo je jako lepo, intimno i bezbedno.“\n- Polaznica radionice",
    "„Konačno sam osvestio neke stvari i sve što sam mislio je realno.“\n- Polaznik radionice",
    "„Njen pristup je odličan i vidi se da radi profesionalno i iskustveno.“\n- Polaznik radionice"
  ].join("\n\n");
  // Novi utisci po ponudi (januar 2027). Stoje na vrhu i kad je stranica ponude ranije sačuvana u Uređivanju.
  // Čim se ta stranica ponovo sačuva (utisciV), važi samo ono što piše u polju Utisci, pa mogu da se menjaju i brišu.
  var UTISCI_NOVI = {
    "mesecna-soba": "„Platforma je fenomenalna, intuitivna, lepa i laka. Inače nisam tip koji lako ulazi u relaksacije, ali ove mi baš prijaju. Slušam ih i kad šetam pse, i uspevaju da me umire.“\n- Korisnica Prostora",
    koren: "„Koren anksioznosti je sjajan i puno mi znači. Desi se nekad da odlutam mislima, pa želim da ga slušam ponovo i ponovo, jer u telu osećam koliki je značaj svega toga. Nekad nisam spremna skroz da uđem u to.“\n- Korisnica Korena anksioznosti"
  };
  function utisciPonude(o) {
    var t = poljePonude(o, "utisci", UTISCI_OSNOVNI), novi = UTISCI_NOVI[o.id], iz = (PODESAVANJA.ponuda || {})[o.id] || {};
    return novi && !iz.utisciV ? novi + (t ? "\n\n" + t : "") : t;
  }
  var PITANJA_OSNOVNA = {
    koren: [
      "Šta ako mi bude teško dok gledam?\nSvaki modul počinje kratkom pauzom za disanje i možeš da staneš kad god želiš. Program je edukativan i ne zamenjuje rad sa stručnjakom. Ako ti je sada veoma teško, potraži podršku uživo.",
      "Kojim tempom idem?\nSvojim. Devet modula, svaki ima video, zadatak za nedelju i stranu u dnevniku. Pristup imaš 3 godine, pa možeš da se vraćaš koliko god puta želiš.",
      "Kako funkcionišu rate?\nPlaćaš 4 jednake rate, jednom mesečno. Sa svakom ratom otvara se novi deo programa. Rate se naplaćuju same.",
      "Šta dobijam uz program?\n6 meseci pristupa Prostoru: svakog meseca novi video, tekstovi i vežba. Na početku te čeka i kratak test koji pokazuje na koji modul da zastaneš duže."
    ].join("\n\n"),
    "mesecna-soba": [
      "Mogu li da otkažem?\nMožeš, kad god želiš. Otkazuješ preko linka u mejlu koji dobiješ posle uplate, ili mi pišeš i ja to uradim. Pristup ti ostaje do kraja plaćenog meseca.",
      "Šta ako jednog meseca nemam vremena?\nNe propuštaš ništa. Raniji meseci ostaju u Prostoru dok si član, pa nastavljaš kad se vratiš.",
      "Da li je ovo terapija?\nNije. Prostor je edukativan i namenjen samostalnom radu. Pomaže ti da razumeš svoju priču, ali ne zamenjuje rad sa stručnjakom uživo."
    ].join("\n\n"),
    snimak: [
      "Koliko puta mogu da slušam?\nKoliko god želiš. Snimak ostaje u tvojoj Biblioteci u Prostoru.",
      "Kada je najbolje da slušam?\nKad imaš mir i niko te ne prekida. Sedi ili lezi udobno i stavi slušalice.",
      "Šta ako mi bude teško dok slušam?\nMožeš da staneš kad god želiš. Otvori oči, pogledaj oko sebe i imenuj tri stvari koje vidiš. Snimak te čeka kad budeš spreman."
    ].join("\n\n")
  };
  // Vrednost polja prodajne stranice; ako polje nikad nije sačuvano, uzmi osnovnu.
  function poljePonude(o, k, osnovno) {
    var iz = (PODESAVANJA.ponuda || {})[o.id] || {};
    return Object.prototype.hasOwnProperty.call(iz, k) ? iz[k] : osnovno;
  }
  function osnovnaPitanja(o) { return PITANJA_OSNOVNA[o.id] || (program(o.id) ? "" : PITANJA_OSNOVNA.snimak); }
  function blokovi(t) { return String(t || "").split(/\n\s*\n/).map(function (b) { return b.trim(); }).filter(Boolean); }
  function htmlUtisaka(t) {
    var b = blokovi(t); if (!b.length) return "";
    return '<section><div class="nadnaslov">Utisci</div><div class="utisci-lista">' + b.map(function (x) {
      var l = x.split(/\n/), potpis = /^[-–]\s*/.test(l[l.length - 1]) && l.length > 1 ? l.pop().replace(/^[-–]\s*/, "") : "";
      return '<figure class="utisak"><blockquote>' + esc(l.join(" ")) + "</blockquote>" + (potpis ? "<figcaption>" + esc(potpis) + "</figcaption>" : "") + "</figure>";
    }).join("") + "</div></section>";
  }
  function htmlPitanja(t) {
    var b = blokovi(t); if (!b.length) return "";
    return '<section><div class="nadnaslov">Česta pitanja</div><div class="pitanja">' + b.map(function (x) {
      var l = x.split(/\n/); return "<details><summary>" + esc(l[0]) + '</summary><p class="tekst">' + esc(l.slice(1).join(" ")) + "</p></details>";
    }).join("") + "</div></section>";
  }

  /* ---------- delovi ekrana ---------- */
  function meni(aktivno) {
    var stavke = [["#/", "soba", "Početna"], ["#/citanje", "tekst", "Tekstovi"], ["#/dnevnik", "dnevnik", "Dnevnik"], ["#/programi", "prog", "Programi"]];
    if (JE_UREDNIK) stavke.push(["#/uredjivanje", "ured", "Uređivanje"]);
    return '<nav class="meni" aria-label="Glavni meni"><div class="u"><a class="logo meni-logo" href="#/">Upoznaj Sebe</a>' + stavke.map(function (s) {
      return '<a href="' + s[0] + '"' + (s[1] === aktivno ? ' aria-current="page"' : "") + ">" + ikona(IKONA[s[1]]) + s[2] + "</a>";
    }).join("") + "</div></nav>";
  }
  function zaglavlje(desno) {
    var nota = korisnik && MUZIKA.ima ? '<button class="krug-dugme bre" data-muzika aria-label="' + (MUZIKA.radi ? "Isključi" : "Uključi") + ' muziku">' + ikona(IKONA[MUZIKA.radi ? "nota" : "tiho"], 20) + "</button>" : "";
    return '<header class="zaglavlje"><a class="logo" href="#/">Upoznaj Sebe</a><span class="zag-desno">' + (desno || "") + nota + "</span></header>";
  }
  function demoTraka() { return DEMO ? '<div class="demo-traka">Probna verzija · sve što upišeš ostaje samo u ovom pregledaču</div>' : ""; }
  function naslovna(p, visina, velicina, klasa) {
    var natpis = p.naslovnaTekst ? '<div class="natpis"><span class="k" style="font-size:' + Math.round(velicina * 0.42) + 'px">' + esc(p.naziv.split(" ")[0]) +
      '</span><span class="a" style="font-size:' + velicina + 'px">' + esc(p.naziv.split(" ").slice(1).join(" ")) + "</span></div>" : "";
    return '<div class="naslovna ' + (klasa || "") + '" style="--v:' + visina + 'px"><img src="' + p.slika + '" alt="' + esc(p.naziv) + '"><div class="sloj"></div>' + natpis + "</div>";
  }
  function greska(e) {
    console.error(e);
    app.innerHTML = '<div class="ekran">' + zaglavlje() + '<div class="okvir" style="padding-top:48px;display:flex;flex-direction:column;gap:18px">' +
      '<h1>Nešto <em>nije stiglo.</em></h1><p class="tekst">Osveži stranicu za minut. Ako se ponovi, piši na <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + "</a>.</p></div></div>";
  }

  /* ---------- ulaz kodom ---------- */
  // Mejl se pamti sat vremena: iPhone ume da ponovo učita aplikaciju dok je čovek u mejlu po kod.
  function kodCeka() { var k = citaj("soba_kod", null); return k && k.mejl && k.istice > Date.now() ? k : null; }
  function kodZapamti(mejl) { pisi("soba_kod", { mejl: mejl, istice: Date.now() + 36e5 }); }
  function kodZaboravi() { try { localStorage.removeItem("soba_kod"); } catch (_) {} }
  var U_APLIKACIJI = navigator.standalone === true || !!(window.matchMedia && matchMedia("(display-mode: standalone)").matches);

  /* ---------- ekrani ---------- */
  function ekranKod(mejl, poruka) {
    app.innerHTML = '<main class="ekran ulaz2 bez-menija ulaz-kod">' + demoTraka() +
      '<div class="ulaz-vrh ulaz-puna" style="background-image:url(slike/more/03.jpg)"><div class="okvir ulaz-red"><span class="logo">Upoznaj Sebe</span></div>' +
      '<div class="okvir ulaz-naslov"><h1>Otvori<br><em>mejl.</em></h1></div></div>' +
      '<form id="forma-kod" class="kartica ulaz-forma2" novalidate>' +
      (poruka ? '<div class="poruka" role="alert">' + poruka + "</div>" : "") +
      '<p class="tekst">Poslali smo ti kod na <strong>' + esc(mejl) + "</strong>. Upiši ga ovde." + (U_APLIKACIJI ? "" : " Možeš i samo da klikneš na dugme u mejlu.") + "</p>" +
      '<label class="vidljivo-citacu" for="kod">Kod iz mejla</label><input class="polje polje-kod" id="kod" type="text" inputmode="numeric" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" placeholder="Kod iz mejla">' +
      '<button class="dugme strela" type="submit">Uđi</button>' +
      '<p class="tiho" style="text-align:center">Kod važi sat vremena. Ako ne stigne za par minuta, pogledaj i u Promocije ili Spam.</p>' +
      '<button class="tihi-link" type="button" id="kod-ponovo">Pošalji nov kod ili promeni mejl</button></form></main>';
    document.getElementById("kod-ponovo").addEventListener("click", function () { kodZaboravi(); ekranUlaz(null, mejl); document.getElementById("forma").scrollIntoView({ block: "center" }); });
    document.getElementById("forma-kod").addEventListener("submit", function (e) {
      e.preventDefault();
      var polje = document.getElementById("kod"), unos = polje.value.trim();
      if (!/^https?:/.test(unos) && unos.replace(/\D/g, "").length < 6) { polje.focus(); return; }
      var dugme = e.target.querySelector("button[type=submit]"); dugme.disabled = true; dugme.textContent = "Otvaram...";
      baza.potvrdiKod(mejl, unos).then(function () { kodZaboravi(); if (DEMO) { location.hash = "#/"; prikazi(); } }).catch(function (err) {
        console.error(err);
        ekranKod(mejl, "Kod nije prošao. Proveri cifre i uzmi kod iz poslednjeg mejla. Ako si već kliknuo na dugme u tom mejlu, zatraži nov kod.");
        window.scrollTo(0, 0);
      });
    });
  }
  function ekranUlaz(poruka, upisanMejl) {
    var o = ponudaZa("mesecna-soba") || {}, cena = String(o.cena || "").replace(/\s*meseč\S*/i, "").trim();
    app.innerHTML = '<main class="ekran ulaz2 bez-menija">' + demoTraka() +
      '<div class="ulaz-vrh ulaz-puna" style="background-image:url(slike/more/03.jpg)"><div class="okvir ulaz-red"><span class="logo">Upoznaj Sebe</span><button class="dugme obrub ulaz-prijava" type="button" id="idi-prijava">Prijavi se</button></div>' +
      '<div class="okvir ulaz-naslov"><h1>Uđi u<br><em>Prostor.</em></h1><p>' + esc((PODESAVANJA.naslovna && PODESAVANJA.naslovna.recenicaUlaz) || "Mesto na koje dolaziš kad hoćeš da razumeš odakle ti ono što danas osećaš.") + "</p></div>" + "</div>" +
      (poruka ? '<div class="okvir"><div class="poruka poruka-gore" role="status">' + poruka + "</div></div>" : "") +
      (o.skrivena ? "" : '<section class="kartica ulaz-cena" aria-label="Pristup Prostoru"><div class="red-cena"><span><span class="nadnaslov">Pristup Prostoru</span><span class="cena-broj">' + esc(cena) + '</span></span><span class="tiho">mesečno<br>otkažeš kad hoćeš</span></div>' +
        '<a class="dugme strela" href="' + (o.kupi ? "#/placanje/mesecna-soba" : "#/ponuda/mesecna-soba") + '">Otvori svoj pristup</a><a class="tihi-link" href="#/ponuda">Svi programi</a></section>') +
      '<section class="okvir ulaz-blok"><h2>Kako ulaziš</h2><div class="koraci">' +
      [["kart", "Platiš karticom", "Upišeš mejl i karticu, traje minut.", ""], ["mejl", "Otvoriš mejl", "Odmah ti stiže dugme za ulaz.", "bre"], ["vrata", "Unutra si", "Lozinka ne postoji, ulaziš samo mejlom.", ""]].map(korakHtml).join("") + "</div></section>" +
      '<section class="okvir ulaz-blok"><h2>Šta te čeka <em>unutra</em></h2><div class="plocice2">' +
      [["video", "Nov video", "svakog meseca", ""], ["tekst", "Tekstovi", "čitaš svojim tempom", "bre"], ["vezba", "Sve relaksacije", "dok si član", "bre"], ["dnevnik", "Dnevnik", "vidiš ga samo ti", ""]].map(function (x) {
        return '<div class="kartica"><span class="krug-dugme ' + x[3] + '">' + ikona(IKONA[x[0]]) + "</span><h3>" + x[1] + '</h3><p class="tiho">' + x[2] + "</p></div>";
      }).join("") + '</div><p class="tiho" style="margin-top:18px">Programe Koren anksioznosti i Povratak sebi kupuješ posebno, i bez pristupa Prostoru.</p></section>' +
      '<form id="forma" class="kartica ulaz-forma2" novalidate><h2>Već imaš <em>pristup?</em></h2><p class="tekst">Upiši mejl sa kojim si kupio. Poslaćemo ti kod za ulaz, lozinka ti ne treba.</p>' +
      '<label class="vidljivo-citacu" for="mejl">Tvoj mejl</label><input class="polje" id="mejl" type="email" autocomplete="email" inputmode="email" placeholder="ime@mejl.com" value="' + esc(upisanMejl || "") + '" required>' +
      '<button class="dugme strela" type="submit">Pošalji mi kod</button>' +
      '<p class="tiho" style="text-align:center">Kod važi sat vremena. Ako ne stigne za par minuta, pogledaj i u Promocije ili Spam.</p></form></main>';
    document.getElementById("idi-prijava").addEventListener("click", function () { var m = document.getElementById("mejl"); document.getElementById("forma").scrollIntoView({ block: "center", behavior: "smooth" }); m.focus({ preventScroll: true }); });
    document.getElementById("forma").addEventListener("submit", function (e) {
      e.preventDefault();
      var mejl = document.getElementById("mejl").value.trim();
      if (!/^\S+@\S+\.\S+$/.test(mejl)) { document.getElementById("mejl").focus(); return; }
      var dugme = e.target.querySelector("button"); dugme.disabled = true; dugme.textContent = "Šaljem...";
      baza.prijava(mejl).then(function (r) {
        if (r.demo) { location.hash = "#/"; prikazi(); return; }
        kodZapamti(mejl); ekranKod(mejl); window.scrollTo(0, 0);
      }).catch(function (err) {
        console.error(err); dugme.disabled = false; dugme.textContent = "Pošalji mi kod";
        ekranUlaz("Kod nije poslat. Proveri da li je mejl tačno upisan, pa probaj ponovo za minut.", mejl); window.scrollTo(0, 0);
      });
    });
  }

  function poslednji(napredak, pristup) {
    var lista = Object.keys(napredak).map(function (k) { return napredak[k]; })
      .filter(function (x) { return pristup.indexOf(x.program) >= 0; })
      .sort(function (a, b) { return (a.azurirano || "") < (b.azurirano || "") ? 1 : -1; });
    var r = lista[0];
    if (r) {
      var p = program(r.program); if (!p) return null;
      var i = p.moduli.findIndex(function (m) { return m.id === r.modul; });
      if (r.gotovo && i < otvoreno(p) - 1) return { p: p, m: p.moduli[i + 1], poz: 0 };
      return { p: p, m: p.moduli[i], poz: r.pozicija || 0 };
    }
    var prvi = S.programi.filter(function (p) { return pristup.indexOf(p.id) >= 0; })[0];
    return prvi && prvi.moduli.length ? { p: prvi, m: redosled(prvi)[0], poz: 0, novo: true } : null;
  }

  // TVOJ PUT: jedan jasan sledeći korak umesto police sa proizvodima (ideja iz aplikacije The Way).
  // Stanice se menjaju u PODESAVANJA.put; ako ih nema, važi ovaj redosled.
  var PUT_OSNOVNO = [
    { id: "test", naziv: "Test korena", kratko: "Nekoliko pitanja da vidiš odakle tvoj nemir počinje.", test: true },
    { id: "prostor", ponuda: "mesecna-soba", naziv: "Prostor", kratko: "Video meseca, tekstovi i sve relaksacije, za telo, san, novac i vidljivost." },
    { id: "koren", ponuda: "koren", naziv: "Koren anksioznosti", kratko: "Devet modula o tome kako je nemir nastao i zašto se vraća." },
    { id: "povratak", ponuda: "povratak", naziv: "Povratak sebi", kratko: "Osam meseci rada sa unutrašnjim detetom." }
  ];
  function karticaPuta(pristup, napredak) {
    var stanice = (PODESAVANJA.put && PODESAVANJA.put.length ? PODESAVANJA.put : PUT_OSNOVNO);
    if (!stanice.length) return "";
    var tekuca = -1;
    var st = stanice.map(function (x, i) {
      var kod = x.test ? null : (program(x.ponuda) ? x.ponuda : nadjiPonudu(x.ponuda) || x.ponuda);
      var ima = x.test ? !!LICNO.test : pristup.indexOf(kod) >= 0;
      var p = kod && program(kod), deo = "";
      if (ima && p && !clanstvo(p) && p.moduli.length) {
        var g = p.moduli.filter(function (m) { var y = napredak[p.id + "/" + m.id]; return y && y.gotovo; }).length;
        deo = g >= p.moduli.length ? "prošao si ceo program" : g + " od " + p.moduli.length + " modula";
      }
      var o = kod ? ponudaZa(kod) || {} : {};
      var link = x.test ? (pristup.indexOf(testKorena().program) >= 0 ? "#/test-korena" : (x.link || "https://upoznajsebe.com/upoznajsebe.com-test-korena/"))
        : ima ? (p ? "#/program/" + p.id : "#/biblioteka") : "#/ponuda/" + kod;
      if (!ima && tekuca < 0) tekuca = i;
      return { x: x, ima: ima, deo: deo, link: link, cena: o.cena || "", uskoro: !!o.uskoro };
    });
    var RED = 92, N = st.length, H = RED * N, sirina = 56;
    var xs = st.map(function (_, i) { return i % 2 ? 40 : 16; });
    var d = "M" + xs[0] + " " + (RED / 2);
    for (var i = 1; i < N; i++) { var y0 = RED * (i - 1) + RED / 2, y1 = RED * i + RED / 2; d += " C" + xs[i - 1] + " " + (y0 + RED / 2) + " " + xs[i] + " " + (y1 - RED / 2) + " " + xs[i] + " " + y1; }
    var dDo = tekuca < 0 ? d : null;
    if (tekuca > 0) { dDo = "M" + xs[0] + " " + (RED / 2); for (var j = 1; j <= tekuca; j++) { var a = RED * (j - 1) + RED / 2, b = RED * j + RED / 2; dDo += " C" + xs[j - 1] + " " + (a + RED / 2) + " " + xs[j] + " " + (b - RED / 2) + " " + xs[j] + " " + b; } }
    var svg = '<svg class="put-linija" width="' + sirina + '" height="' + H + '" viewBox="0 0 ' + sirina + " " + H + '" aria-hidden="true">' +
      '<path d="' + d + '" fill="none" stroke="var(--bd)" stroke-width="1.5" stroke-dasharray="2 5" stroke-linecap="round"/>' +
      (dDo ? '<path d="' + dDo + '" fill="none" stroke="var(--go)" stroke-width="1.5"/>' : "") +
      st.map(function (s, i) {
        var y = RED * i + RED / 2;
        if (i === tekuca) return '<circle cx="' + xs[i] + '" cy="' + y + '" r="14" fill="var(--pl)" opacity=".10"/><circle cx="' + xs[i] + '" cy="' + y + '" r="7" fill="var(--pl)"/>';
        if (s.ima) return '<circle cx="' + xs[i] + '" cy="' + y + '" r="6" fill="var(--go)"/>';
        return '<circle cx="' + xs[i] + '" cy="' + y + '" r="5" fill="var(--iv)" stroke="var(--bd)" stroke-width="1.5"/>';
      }).join("") + "</svg>";
    var redovi = st.map(function (s, i) {
      var oznaka = i === tekuca ? "Tvoj sledeći korak" : s.ima ? (s.deo || (s.x.test ? "urađeno" : "otvoreno")) : s.uskoro ? "uskoro" : "";
      return '<a class="put-stanica' + (i === tekuca ? " tekuca" : s.ima ? " prosao" : "") + '" style="height:' + RED + 'px" href="' + esc(s.link) + '"' + (/^https?:/.test(s.link) ? ' target="_blank" rel="noopener"' : "") + ">" +
        '<span class="put-ime">' + esc(s.x.naziv) + "</span>" +
        (i === tekuca ? '<span class="put-opis">' + esc(s.x.kratko) + "</span>" : "") +
        (oznaka ? '<span class="put-oznaka">' + esc(oznaka) + (i === tekuca && s.cena ? " · " + esc(s.cena) : "") + "</span>" : "") + "</a>";
    }).join("");
    return '<section class="kartica put" aria-label="Tvoj put"><div class="nadnaslov">Tvoj put</div>' +
      "<h2>" + (tekuca < 0 ? "Prošao si ceo put. <em>Hvala ti što si ostao.</em>" : tekuca === 0 ? "Počni <em>odavde.</em>" : "Ovde si <em>sada.</em>") + "</h2>" +
      '<div class="put-mapa">' + svg + '<div class="put-stanice">' + redovi + "</div></div>" +
      '<p class="tiho put-kutak">' + (pristup.indexOf("mesecna-soba") >= 0 ? "Prostor te prati celim putem, svakog meseca." : '<a href="#/ponuda/mesecna-soba">Prostor</a> te prati celim putem, svakog meseca.') + "</p></section>";
  }

  /* ---------- BAŠTA i DOZVOLE ----------
     Bašta: svaki put kad polaznik odsluša ili odgleda nešto do kraja, nikne jedan cvet.
     Ništa ne vene i ništa se ne gubi kad ga nema. Čuva se u licno.podaci.basta.
     Dozvole: rečenica na kraju modula; otključava se kad je modul završen. */
  var DOZVOLE_OSNOVNO = {
    "koren/01": "Smem da saznam odakle dolazi moj nemir.",
    "koren/09": "Kad se nemir vrati, ne počinjem od nule.",
    "povratak/01": "Smem da upoznam dete koje sam bio.",
    "povratak/02": "Smem da usporim i da i dalje budem dovoljan.",
    "povratak/03": "Ono što sam tada zaključio o sebi ne mora da bude istina danas.",
    "povratak/04": "Moje potrebe nisu previše.",
    "povratak/05": "Smem da tražim bliskost i da ostanem svoj.",
    "povratak/06": "Tu sam. Sada te čujem.",
    "povratak/07": "Smem da tugujem za onim što nisam dobio.",
    "povratak/08": "Smem da budem sebi roditelj kakav mi je bio potreban."
  };
  function tekstDozvole(p, m) {
    if (m.recenica) return m.recenica;
    if (DOZVOLE_OSNOVNO[p.id + "/" + m.id]) return DOZVOLE_OSNOVNO[p.id + "/" + m.id];
    if (p.id === testKorena().program) { var r = testKorena().koreni.filter(function (k) { return k.modul === m.id; })[0]; if (r && r.recenica) return r.recenica; }
    return "";
  }
  function sveDozvole(pristup, napredak) {
    var l = [];
    S.programi.filter(function (p) { return pristup.indexOf(p.id) >= 0; }).forEach(function (p) {
      p.moduli.forEach(function (m) {
        if (m.skriven) return;
        var t = tekstDozvole(p, m); if (!t) return;
        var x = napredak[p.id + "/" + m.id];
        l.push({ id: p.id + "/" + m.id, tekst: t, otvorena: !!(x && x.gotovo), gde: p.naziv + " · " + oznaka(p, m) });
      });
    });
    return l;
  }

  var POSADJENO = {};
  function posadi(kljuc) {
    var sad = Date.now();
    if (POSADJENO[kljuc] && sad - POSADJENO[kljuc] < 3e5) return; // isti snimak ne broji dvaput u 5 minuta
    POSADJENO[kljuc] = sad;
    var novaRuza = !(LICNO.basta || []).some(function (b) { return kljucRuze(b.k) === kljucRuze(kljuc); }); RUZE[kljucRuze(kljuc)] = 1;
    var l = (LICNO.basta || []).concat([{ k: kljuc, d: new Date().toISOString() }]).slice(-600);
    baza.sacuvajLicno({ basta: l, ruze: sveRuze() }).catch(function (e) { console.error("ruze", e); });
  }
  function pratiKraj() {
    if (!korisnik) return;
    var kljuc = location.hash.replace(/^#\/?/, "").split("?")[0] || "prostor", kr = kljucRuze(kljuc);
    app.querySelectorAll("audio,video").forEach(function (el) {
      if (el.dataset.basta) return; el.dataset.basta = "1";
      el.addEventListener("play", function () { muzikaStani(); talasiIdu(true); }); el.addEventListener("pause", function () { talasiIdu(false); muzikaVrati(); }); el.addEventListener("ended", function () { talasiIdu(false); muzikaVrati(); });
      el.addEventListener("timeupdate", function () { if (el.duration) ruzaNapredak(kr, el.currentTime / el.duration); });
      el.addEventListener("pause", sacuvajRuze);
      el.addEventListener("ended", function () { posadi(kljuc); });
    });
    app.querySelectorAll('iframe[src*="player.vimeo.com"]').forEach(function (f) {
      if (f.dataset.basta || !window.Vimeo) return; f.dataset.basta = "1";
      try {
        var v = new Vimeo.Player(f);
        v.on("play", function () { muzikaStani(); talasiIdu(true); }); v.on("pause", function () { sacuvajRuze(); talasiIdu(false); muzikaVrati(); }); v.on("ended", function () { talasiIdu(false); muzikaVrati(); });
        v.on("timeupdate", function (d) { ruzaNapredak(kr, d.percent || 0); });
        v.on("ended", function () { posadi(kljuc); });
      } catch (e) {}
    });
  }
  if (window.MutationObserver) new MutationObserver(pratiKraj).observe(app, { childList: true, subtree: true });
  // Ruže iza rečenica koje se otvaraju posle modula.
  var SLIKE_KARTICA = ["12", "05", "03", "09", "16", "19", "13", "01"].map(function (x) { return "slike/more/" + x + ".jpg"; });
  var RED_SLIKA = SLIKE_KARTICA;

  function seme(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }
  function mnozina(n, a, b, c) { var d = n % 10, s = n % 100; return d === 1 && s !== 11 ? a : d >= 2 && d <= 4 && (s < 12 || s > 14) ? b : c; }

  /* ---------- NOVI DIZAJN (decembar 2026): ruže, muzika, slike ----------
     Ruže: svaki video, snimak, modul i tekst ima svoju ružu koja se otvara prema napretku.
     Stanje (0 do 1) čuva se u licno.podaci.ruze. Ništa ne vene i ništa se ne gubi. */
  var MILICA = "slike/ruze/milica.jpg", TROUGAO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  var IDI_NA_VEZBU = false, RUZE = {}, RUZE_SNIMLJENO = 0;
  function rs(n) { return "slike/more/" + n + ".jpg"; }
  var STARE_SLIKE = { cvetovi: "01", more: "13", relaksacija: "05", mesecna: "03", biblioteka: "17", "cvetovi-u-plavom": "20", "sumrak-na-moru": "16", "plavo-cvece": "18", "svetla-u-sumrak": "05", "breskva-i-magla": "02", "sljiva-i-plavo": "14", "kartica-novac": "05", "kartica-vidljivost": "09", "kartica-povratak": "13" };
  // Stare slike platforme postaju ruže; slike koje je Milica sama otpremila ostaju.
  function novaSlika(src, id) {
    var m = String(src || "").match(/^slike\/([a-z-]+)\.jpg$/); if (src && (!m || !STARE_SLIKE[m[1]])) return src;
    id = String(id || "");
    var n = /^koren/.test(id) ? "01" : /^povratak/.test(id) ? "13" : id === "mesecna-soba" ? "03" : /-san(-|$)/.test(id) ? "16" : /tel(o|om)/.test(id) ? "18" : /nov(ac|c)/.test(id) ? "05" : /vidljiv/.test(id) ? "09" : m ? STARE_SLIKE[m[1]] : "17";
    return rs(n);
  }
  var POLOZAJ = {};
  function pozadina(src) { return "background-image:url('" + esc(src) + "');background-position:50% 50%"; }
  // Ime "Kutak" više ne postoji: pristup je Prostor. Važi i za tekstove sačuvane ranije u Uređivanju.
  function bezKutka(t) {
    return String(t == null ? "" : t).replace(/Kutak za čitanje/g, "Tekstovi").replace(/6 meseci pristupa Prostoru/g, "6 meseci pristupa Prostoru").replace(/6 meseci Kutka/g, "6 meseci pristupa Prostoru")
      .replace(/članov(e|i|a|ima) Kutka/g, "članov$1 Prostora").replace(/Kutak/g, "Prostor").replace(/Kutka/g, "Prostora").replace(/Kutkom/g, "Prostorom").replace(/Kutku/g, "Prostoru")
      .replace(/9,99\s?€/g, "19 €");
  }
  function osvezi(o) {
    if (typeof o === "string") return /^(https?:|fajl:|slike\/|#)/.test(o) ? o : bezKutka(o);
    if (Array.isArray(o)) return o.map(osvezi);
    if (o && typeof o === "object") { var n = {}; Object.keys(o).forEach(function (k) { n[k] = osvezi(o[k]); }); return n; }
    return o;
  }
  function osveziSadrzaj(s) {
    s = osvezi(s);
    (s.programi || []).forEach(function (p) { p.slika = novaSlika(p.slika, p.id); p.naslovnaTekst = false; if (p.id === "mesecna-soba" && p.naziv === "Prostor") p.naziv = "Pristup Prostoru"; });
    (s.biblioteka || []).forEach(function (b) { b.slika = novaSlika(b.slika, b.id); });
    return s;
  }
  function osveziPodesavanja(p) {
    p = osvezi(p || {});
    Object.keys(p.ponuda || {}).forEach(function (id) { var o = p.ponuda[id]; if (o && o.slika) o.slika = novaSlika(o.slika, id); if (o && id === "mesecna-soba" && o.naziv === "Prostor") o.naziv = "Pristup Prostoru"; if (o && id === "povratak" && /299/.test(String(o.cena || ""))) { o.cena = "40 € mesečno"; o.kupi = o.kupiRate || ""; o.kupiRate = ""; o.cenaRate = ""; } });
    return p;
  }
  var RUZE_KOREN = ["02", "04", "11", "05", "16", "15", "10", "06", "12"], RUZE_RED = ["02", "10", "18", "14", "04", "05", "15", "09", "11", "06", "17", "08", "20", "19", "07"];
  function ruzaSlika(kljuc) {
    var d = kljuc.split("/"), p = program(d[0]), i = p ? p.moduli.findIndex(function (m) { return m.id === d[1]; }) : -1;
    if (d[0] === "koren" && i >= 0) return rs(RUZE_KOREN[i % 9]);
    if (i >= 0) return rs(RUZE_RED[i % RUZE_RED.length]);
    return rs(RUZE_RED[Math.floor(seme(kljuc)() * RUZE_RED.length)]);
  }
  function slikaTeksta(t) { return t.slika ? novaSlika(t.slika, "tekst") : ruzaSlika("tekst/" + t.id); }
  function ruzaBroj(kljuc) {
    var d = kljuc.split("/"), p = program(d[0]), i = p ? p.moduli.findIndex(function (m) { return m.id === d[1]; }) : -1, R = [6, 1, 7, 8, 4, 3];
    if (p && clanstvo(p)) return R[(i + p.moduli.length * 5 - p.moduli.length + 1) % 6 === 0 ? 0 : Math.abs(i) % 6];
    return i >= 0 ? R[i % 6] : R[Math.floor(seme("r" + kljuc)() * 6)];
  }
  /* slike/ruze/ruza-N.webp je mreža 4 x 4: šesnaest stanja iste ruže, od magle do pune ruže. */
  function korakRuze(x) { return Math.max(0, Math.min(15, Math.round((x || 0) * 15))); }
  function kadar(n, k) { return "background-image:url(slike/ruze/ruza-" + n + ".webp);background-position:" + (k % 4 / 3 * 100) + "% " + (Math.floor(k / 4) / 3 * 100) + "%"; }
  function ruza(n, x, stil, id) {
    var k = korakRuze(x);
    return '<span class="ruza"' + (id ? ' id="' + id + '"' : "") + ' data-n="' + n + '" data-k="' + k + '"' + (stil ? ' style="' + stil + '"' : "") + ' role="img" aria-label="Ruža, otvorena ' + Math.round((x || 0) * 100) + ' odsto"><b class="on" style="' + kadar(n, k) + '"></b></span>';
  }
  function otvoriRuzu(el, x) {
    var k = korakRuze(x); if (!el || +el.dataset.k === k) return;
    // Veliki skok se prelazi polako, korak po korak.
    if (k - +el.dataset.k > 2) { clearTimeout(el._t); (function dalje() { var s = +el.dataset.k; if (s >= k || !el.isConnected) return; otvoriRuzu(el, (s + 1) / 15); el._t = setTimeout(dalje, 140); })(); return; }
    el.dataset.k = k; el.setAttribute("aria-label", "Ruža, otvorena " + Math.round(k / 15 * 100) + " odsto");
    var b = document.createElement("b"); b.style.cssText = kadar(el.dataset.n, k); el.appendChild(b); void b.offsetWidth; b.classList.add("on");
    setTimeout(function () { while (el.children.length > 1 && el.firstChild !== b) el.removeChild(el.firstChild); }, 900);
  }
  // Adresa strane (modul/koren/03, biblioteka/x, citanje/x) → ključ ruže (koren/03, bib/x, tekst/x)
  function kljucRuze(put) { return String(put).replace(/^modul\//, "").replace(/^biblioteka\//, "bib/").replace(/^citanje\//, "tekst/"); }
  function sveRuze() { var o = Object.assign({}, LICNO.ruze || {}); Object.keys(RUZE).forEach(function (k) { if (RUZE[k] > (o[k] || 0)) o[k] = Math.round(RUZE[k] * 100) / 100; }); return o; }
  function ruzaStanje(k) { return Math.max(RUZE[k] || 0, (LICNO.ruze || {})[k] || 0, (LICNO.basta || []).some(function (b) { return kljucRuze(b.k) === k; }) ? 1 : 0); }
  function stanjeRuze(k, napredak) { var x = napredak && napredak[k]; return x && x.gotovo ? 1 : Math.max(ruzaStanje(k), x && x.pozicija ? 0.25 : 0); }
  function sacuvajRuze() {
    var o = sveRuze(); if (JSON.stringify(o) === JSON.stringify(LICNO.ruze || {})) return;
    RUZE_SNIMLJENO = Date.now(); baza.sacuvajLicno({ ruze: o }).catch(function (e) { console.error("ruze", e); });
  }
  function ruzaNapredak(k, x) {
    x = Math.min(1, x); if (x > (RUZE[k] || 0)) RUZE[k] = x;
    otvoriRuzu(document.getElementById("ruza-ovde"), ruzaStanje(k));
    if (Date.now() - RUZE_SNIMLJENO > 30000) sacuvajRuze();
  }
  function porukaRuze() {
    var t = document.getElementById("cvet-poruka"); if (t) t.remove();
    t = document.createElement("a"); t.id = "cvet-poruka"; t.className = "cvet-poruka"; t.href = "#/dnevnik";
    t.innerHTML = ruza(6, 1) + "<span>Tvoja ruža se otvorila.<em>Pogledaj</em></span>";
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.classList.add("odlazi"); }, 7000);
    setTimeout(function () { if (t.parentNode) t.remove(); }, 8000);
  }
  function listaRuza(pristup, napredak) {
    var l = [];
    S.programi.filter(function (p) { return pristup.indexOf(p.id) >= 0; }).sort(function (a, b) { return clanstvo(b) - clanstvo(a); }).forEach(function (p) {
      redosled(p).forEach(function (m) { if (m.skriven || (!clanstvo(p) && zakljucan(p, m))) return; var k = p.id + "/" + m.id; l.push({ k: k, n: ruzaBroj(k), x: stanjeRuze(k, napredak), naziv: m.naziv, link: "#/modul/" + k }); });
    });
    S.biblioteka.forEach(function (b) { if (pristup.indexOf(b.program) < 0) return; var k = "bib/" + b.id; l.push({ k: k, n: ruzaBroj(k), x: ruzaStanje(k), naziv: b.naziv, link: "#/biblioteka/" + b.id }); });
    Object.keys(sveRuze()).filter(function (k) { return /^tekst\//.test(k); }).forEach(function (k) { l.push({ k: k, n: ruzaBroj(k), x: ruzaStanje(k), naziv: "Tekst koji čitaš", link: "#/citanje/" + k.slice(6) }); });
    return l;
  }
  /* Bašta: svako slušanje, završen modul i pročitan tekst je jedna nova ruža. Ruže se gomilaju i guraju jedna preko druge. */
  function slusanja() {
    var l = (LICNO.basta || []).map(function (b) { return kljucRuze(b.k); }), r = sveRuze();
    Object.keys(r).forEach(function (k) { if (r[k] >= 1 && l.indexOf(k) < 0) l.push(k); });
    return l;
  }
  var BOJE = [6, 1, 7, 8, 4, 3];
  // Široka bašta: ruže se razliju preko cele strane, ispod kartica, i guraju se jedna preko druge.
  function bastaRaspored(l, maks, visina) {
    var p = l.slice(-maks).reverse(), M = p.length, k = innerWidth >= 960 ? 0.62 : 1, w = Math.max(0.3, Math.min(0.55, 1.6 / Math.sqrt(M + 2))) * k, H = Math.max(1.45 * k, M * w * w / 4.2);
    // Kad je strana duža od bašte, bašta se rasteže do dna, a ruže rastu da i dalje budu zbijene.
    if (visina && visina > H) { w = Math.min(0.55 * k, Math.max(w, Math.sqrt(4.2 * visina / M))); H = visina; }
    return { H: H, ruze: p.map(function (k, i) {
      var r = seme(k + "/" + (M - 1 - i)), x = ((i * 0.6180339 + r() * 0.3) % 1) * 1.16 - 0.08, y = (i + 0.5) / M * (H - w * 0.4) / H + (r() - 0.5) * 0.06 / H, s = w * (0.7 + r() * 0.6);
      return '<i' + (i === 0 ? ' class="nova"' : "") + ' style="z-index:' + (M - i) + ";left:" + ((x - s / 2) * 100).toFixed(1) + "%;top:" + ((y - s / 2 / H) * 100).toFixed(1) + "%;width:" + (s * 100).toFixed(1) + "%;transform:rotate(" + Math.round((r() - 0.5) * 80) + "deg);" + kadar(BOJE[Math.floor(r() * 6)], 15) + '"></i>';
    }).join("") };
  }
  function bastaSiroka(l, maks) {
    var r = bastaRaspored(l, maks);
    return '<div class="basta-sloj"><span class="basta-mera" style="aspect-ratio:1/' + r.H.toFixed(3) + '"></span><div class="basta-polje siroka" role="img" aria-label="Tvoja bašta: ' + l.length + " " + mnozina(l.length, "ruža", "ruže", "ruža") + '">' + r.ruze + '</div><div class="basta-sadrzaj">';
  }
  function bastaRastegni(l) {
    var s = app.querySelector(".basta-sloj"); if (!s || !s.offsetWidth) return;
    s.querySelector(".basta-polje").innerHTML = bastaRaspored(l, 400, s.offsetHeight / s.offsetWidth).ruze;
  }
  function bastaHtml(l, maks, klasa) {
    var p = l.slice(-maks), M = p.length, vel = Math.max(14, Math.min(58, 250 / Math.sqrt(M + 2)));
    return '<div class="basta-polje ' + (klasa || "") + (M > 6 ? " gusta" : "") + '" role="img" aria-label="Tvoja bašta: ' + l.length + " " + mnozina(l.length, "ruža", "ruže", "ruža") + '">' + p.map(function (k, i) {
      // Ruže rastu iz sredine ka ivicama, kao žbun koji se širi.
      var r = seme(k + "/" + i), ug = i * 2.39996 + r() * 0.5, rd = 0.44 * Math.sqrt((i + 0.5) / M) * (0.9 + r() * 0.2), x = 0.5 + rd * Math.cos(ug), y = 0.5 + rd * Math.sin(ug), w = vel * (0.6 + r() * 0.85);
      if (M < 4) { x = [0.5, 0.25, 0.75][i]; y = [0.45, 0.6, 0.6][i]; }
      return '<i' + (i === M - 1 ? ' class="nova"' : "") + ' style="left:' + (x * 100 - w / 2).toFixed(1) + "%;top:" + (y * 100 - w / 2).toFixed(1) + "%;width:" + w.toFixed(1) + "%;transform:rotate(" + Math.round((r() - 0.5) * 80) + "deg);" + kadar(BOJE[Math.floor(r() * 6)], 15) + '"></i>';
    }).join("") + "</div>";
  }
  function brojOtvorenih(l) { var n = l.filter(function (x) { return x.x >= 1; }).length; return n ? "Otvorenih: " + n + " od " + l.length : "Prva se otvara uz prvi video"; }
  function pratiCitanje(k) {
    var kraj = document.getElementById("kraj-teksta"), pocetak = window.scrollY;
    function s() {
      if (!kraj.isConnected) { window.removeEventListener("scroll", s); return; }
      if (Math.abs(window.scrollY - pocetak) < 30) return;
      ruzaNapredak(k, (window.scrollY + window.innerHeight) / (kraj.getBoundingClientRect().top + window.scrollY + kraj.offsetHeight));
      if (ruzaStanje(k) >= 1) { sacuvajRuze(); posadi("citanje/" + k.slice(6)); window.removeEventListener("scroll", s); }
    }
    window.addEventListener("scroll", s, { passive: true });
  }
  window.addEventListener("pagehide", function () { if (korisnik) sacuvajRuze(); });
  window.addEventListener("hashchange", function () { if (korisnik) sacuvajRuze(); });

  function naslovKraj(t) { var r = String(t || "").trim(), i = r.lastIndexOf(" "); return i < 0 ? esc(r) : esc(r.slice(0, i)) + " <em>" + esc(r.slice(i + 1)) + "</em>"; }
  function naslovDva(t) { var r = String(t || "").trim().split(/\s+/); if (r.length < 2) return esc(r[0] || ""); var n = r[0].length > 7 || r.length < 4 ? 1 : Math.ceil(r.length / 2); return esc(r.slice(0, n).join(" ")) + "<br><em>" + esc(r.slice(n).join(" ")) + "</em>"; }
  function minutaCitanja(t) { return Math.max(1, Math.round(String(t || "").split(/\s+/).length / 170)); }
  function korakHtml(x) { return '<div class="korak"><span class="krug-dugme ' + x[3] + '">' + ikona(IKONA[x[0]]) + "</span><span><h3>" + x[1] + '</h3><span class="tiho">' + x[2] + "</span></span></div>"; }
  function redTeksta(t) { return '<a class="red" href="#/citanje/' + esc(t.id) + '"><span style="flex:1"><span class="naziv">' + esc(bezKutka(t.naslov)) + '</span><span class="pod">' + (ruzaStanje("tekst/" + t.id) >= 1 ? "Pročitano" : esc(datumTekst(t.datum))) + "</span></span>" + STRELICA + "</a>"; }

  /* Programi: sve na jednom mestu, uz svako odmah piše da li je otvoreno ili koliko košta. */
  var PRIKAZ_PROGRAMA = "sve";
  function ekranProgrami(pristup, napredak) {
    var l = vidljivePonude().filter(function (o) { return o.id !== "mesecna-soba"; }).map(function (o) { return { id: o.id, naziv: o.naziv, slika: o.slika, opis: o.podnaslov || "", cena: o.cena || "", rate: o.cenaRate || "", prog: !!program(o.id), ima: pristup.indexOf(o.id) >= 0 }; });
    // Ono što je kupljeno, a više nije u prodaji, i dalje stoji ovde.
    S.programi.forEach(function (p) { if (!clanstvo(p) && pristup.indexOf(p.id) >= 0 && !l.some(function (x) { return x.id === p.id; })) l.push({ id: p.id, naziv: p.naziv, slika: p.slika, opis: p.kratko, prog: true, ima: true }); });
    S.biblioteka.forEach(function (b) {
      var isti = l.filter(function (x) { return x.id === b.program && !x.prog; })[0], moj = pristup.indexOf(b.program) >= 0;
      if (isti) { isti.bib = isti.bib || b.id; return; }
      if (moj || JE_UREDNIK) l.push({ id: b.id, bib: b.id, naziv: b.naziv, slika: b.slika, opis: b.opis || "", prog: false, ima: moj, urednik: !moj });
    });
    l.sort(function (a, b) { return (b.prog - a.prog) || (b.ima - a.ima); });
    function crtaj() {
      var f = PRIKAZ_PROGRAMA, v = l.filter(function (x) { return f === "sve" || (f === "moje" ? x.ima : x.prog); });
      app.innerHTML = '<main class="ekran programi">' + demoTraka() + zaglavlje() + '<div class="okvir pozdrav"><h1>Programi i <em>relaksacije</em></h1><p class="tekst">Programe kupuješ posebno, i bez mesečnog pristupa. Relaksacije su deo Prostora i otvorene su ti dok si član. Uz svako odmah vidiš da li ti je otvoreno ili koliko košta.</p>' +
        '<div class="izbor-traka" role="group" aria-label="Prikaz">' + [["sve", "Sve"], ["moje", "Moje"], ["programi", "Programi"]].map(function (x) { return '<button data-prikaz="' + x[0] + '" aria-pressed="' + (x[0] === f) + '">' + x[1] + "</button>"; }).join("") + "</div></div>" +
        '<div class="okvir programi-lista">' + (v.length ? v.map(function (x) {
          var otv = x.ima || x.urednik, kuda = otv ? (x.prog ? "#/program/" + x.id : "#/biblioteka/" + (x.bib || x.id)) : "#/ponuda/" + x.id;
          return '<a class="kartica ' + (x.prog ? "prog-velika" : "prog-mala") + '" href="' + esc(kuda) + '"><span class="modul-slika" style="' + pozadina(x.slika) + '"></span><span class="prog-tekst"><h3>' + esc(x.naziv) + "</h3>" + (x.opis ? '<span class="tiho">' + esc(x.opis) + "</span>" : "") +
            (x.ima ? '<span class="oznaka-ok">' + ikona(IKONA.kvaka, 15) + "Otvoreno</span>" : x.urednik ? '<span class="oznaka-cena">Vidiš kao urednik</span>' : x.cena ? '<span class="oznaka-cena">' + esc(x.cena) + (x.rate ? " ili " + esc(x.rate) : "") + "</span>" : '<span class="oznaka-cena">Uskoro</span>') + "</span></a>";
        }).join("") : '<p class="tekst">Ovde će stajati ono što kupiš.</p>') + "</div>" + karticaPuta(pristup, napredak) + "</main>" + meni("prog");
      app.querySelectorAll("[data-prikaz]").forEach(function (b) { b.addEventListener("click", function () { PRIKAZ_PROGRAMA = b.dataset.prikaz; crtaj(); }); });
    }
    crtaj();
  }

  /* Muzika: talasi i tihi klavir, muzika.mp3 pored index.html (5 minuta, petlja bez šava).
     Svira stalno dok je polaznik ne isključi noticom gore desno. Utiša se samo dok ide video ili relaksacija,
     jer bi se preklapala sa glasom, i vrati se kad snimak stane ili kad se ode na drugu stranu.
     Pušta se preko Web Audio, jer obična petlja u pregledaču ostavi kratku pauzu na kraju. */
  var MUZIKA = { ima: false, radi: false, izbor: null, ctx: null, buf: null, izvor: null, glas: null, el: null, utisana: false };
  try { MUZIKA.izbor = localStorage.getItem("soba_muzika"); } catch (_) {}
  function muzikaProvera() {
    return fetch("muzika.mp3", { method: "HEAD" }).then(function (r) { MUZIKA.ima = r.ok && !/html/.test(r.headers.get("content-type") || ""); }).catch(function () {});
  }
  function muzikaDugme() { document.querySelectorAll("[data-muzika]").forEach(function (b) { var on = MUZIKA.radi && !MUZIKA.utisana; b.innerHTML = ikona(IKONA[on || MUZIKA.utisana ? "nota" : "tiho"], 20); b.setAttribute("aria-label", (MUZIKA.radi ? "Isključi" : "Uključi") + " muziku"); }); }
  function muzikaJacina(cilj, sek) {
    if (MUZIKA.glas) { var t = MUZIKA.ctx.currentTime, g = MUZIKA.glas.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(cilj, t + sek); }
    else if (MUZIKA.el) { var el = MUZIKA.el; clearInterval(MUZIKA.t); MUZIKA.t = setInterval(function () { var v = el.volume + (cilj > el.volume ? 0.02 : -0.04); if ((cilj > el.volume) ? v >= cilj : v <= cilj) { el.volume = cilj; clearInterval(MUZIKA.t); if (!cilj) el.pause(); } else el.volume = Math.max(0, Math.min(1, v)); }, 120); }
  }
  function muzikaPokreni() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (MUZIKA.izvor || MUZIKA.el) return Promise.resolve();
    if (!AC) { MUZIKA.el = new Audio("muzika.mp3"); MUZIKA.el.loop = true; MUZIKA.el.volume = 0; return MUZIKA.el.play(); }
    MUZIKA.ctx = MUZIKA.ctx || new AC(); var ctx = MUZIKA.ctx;
    var kreni = function (buf) { MUZIKA.buf = buf; var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(ctx.destination); s.start(); MUZIKA.izvor = s; MUZIKA.glas = g; };
    var gotov = ctx.state === "suspended" ? ctx.resume() : Promise.resolve();
    if (MUZIKA.buf) return gotov.then(function () { kreni(MUZIKA.buf); });
    return gotov.then(function () { return fetch("muzika.mp3"); }).then(function (r) { return r.arrayBuffer(); })
      .then(function (a) { return new Promise(function (ok, ne) { ctx.decodeAudioData(a, ok, ne); }); }).then(kreni);
  }
  function muzikaKreni() {
    if (!MUZIKA.ima) return;
    if (MUZIKA.radi && !MUZIKA.utisana) return;
    MUZIKA.radi = true; MUZIKA.utisana = false; muzikaDugme();
    muzikaPokreni().then(function () { if (MUZIKA.ctx && MUZIKA.ctx.state === "suspended") MUZIKA.ctx.resume(); if (MUZIKA.el && MUZIKA.el.paused) MUZIKA.el.play(); if (MUZIKA.radi && !MUZIKA.utisana) muzikaJacina(0.45, 4); }).catch(function () { MUZIKA.radi = false; muzikaDugme(); });
  }
  // Utišaj (video ili relaksacija), a ne gasi: posle se sama vraća.
  function muzikaStani() { if (!MUZIKA.radi || MUZIKA.utisana) return; MUZIKA.utisana = true; muzikaJacina(0, 1.5); muzikaDugme(); }
  function muzikaVrati() { if (MUZIKA.izbor === "da" && MUZIKA.radi && MUZIKA.utisana) { MUZIKA.utisana = false; muzikaJacina(0.45, 4); muzikaDugme(); } }
  function muzikaUgasi() { MUZIKA.radi = false; MUZIKA.utisana = false; muzikaJacina(0, 1.2); muzikaDugme(); }
  function muzikaIzbor(v) { MUZIKA.izbor = v; try { localStorage.setItem("soba_muzika", v); } catch (_) {} }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-muzika]");
    if (b) { if (MUZIKA.radi && !MUZIKA.utisana) { muzikaIzbor("ne"); muzikaUgasi(); } else { muzikaIzbor("da"); MUZIKA.utisana = false; MUZIKA.radi = false; muzikaKreni(); } }
  });
  // Pregledač dozvoljava zvuk tek posle prvog dodira.
  document.addEventListener("pointerdown", function prvi() { document.removeEventListener("pointerdown", prvi); if (korisnik && MUZIKA.izbor === "da") muzikaKreni(); });
  // Klik u video (YouTube, Drive) oduzima fokus stranici: muzika se tada utiša.
  window.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement && document.activeElement.tagName === "IFRAME") muzikaStani(); }, 0); });
  // Kad polaznik ode sa videa ili relaksacije, muzika se vraća.
  window.addEventListener("hashchange", function () { if (!/^#\/(modul|biblioteka)\//.test(location.hash)) muzikaVrati(); });
  document.addEventListener("visibilitychange", function () { if (!MUZIKA.ctx) return; if (document.hidden) MUZIKA.ctx.suspend(); else if (MUZIKA.radi) MUZIKA.ctx.resume(); });
  function ekranMuzika(dalje) {
    app.innerHTML = '<main class="korak-ekran muzika-ekran"><span class="logo">Upoznaj Sebe</span>' + '<div class="more-slika muz-more" style="background-image:url(slike/more/03.jpg)"></div>' + '<div class="okvir"><h1>' + pozdrav() + (prvoIme() ? ",<br><em>" + esc(prvoIme()) + "</em>" : "") + '</h1><p class="tekst">Kako želiš da uđeš?</p><button class="dugme nota" id="muz-da">Uz tihu muziku</button><button class="dugme obrub" id="muz-ne">U tišini</button><p class="tiho">Utiša se kad pustiš video i vrati se posle. Gasiš je noticom gore desno.</p></div></main>';
    document.getElementById("muz-da").addEventListener("click", function () { muzikaIzbor("da"); muzikaKreni(); dalje(); });
    document.getElementById("muz-ne").addEventListener("click", function () { muzikaIzbor("ne"); dalje(); });
  }


  /* ---------- Talasi koji se kreću (relaksacije i pauza pre modula) ----------
     Obala odozgo: pesak, voda i pena. Talas dolazi i odlazi jednom u deset sekundi, kao spor dah.
     TALASI_RITAM: 1 dok snimak ide, 0.3 kad stane. */
  var TALASI_RITAM = 0.6, TALASI_SLIKE = null;
  function talasiSlike() {
    if (TALASI_SLIKE) return TALASI_SLIKE;
    var u = function (s) { var m = new Image(); m.src = "slike/more/" + s; return m; };
    return (TALASI_SLIKE = { pesak: u("pesak.jpg"), voda: u("voda.jpg"), pena: u("pena.png") });
  }
  function talasi(platno, ciklus) {
    if (!platno) return;
    var S = talasiSlike(), g = platno.getContext("2d"), sekunde = 0, prosli = 0, ritam = TALASI_RITAM;
    var miran = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    ciklus = ciklus || 10;
    function velicina() { var r = platno.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1); platno.width = Math.max(10, Math.round(r.width * k)); platno.height = Math.max(10, Math.round(r.height * k)); }
    velicina(); window.addEventListener("resize", velicina);
    function obala(t, x, W, H) { return H * 0.44 + H * 0.105 * Math.sin(t) + H * 0.033 * Math.sin(x / W * 4.8 + t * 0.3) + H * 0.016 * Math.sin(x / W * 13.6 - t * 0.5); }
    function crtaj(s) {
      var W = platno.width, H = platno.height, t = s * 2 * Math.PI / ciklus, i, x, ys = [], tr = [], korak = Math.max(4, W / 130);
      if (!S.pesak.complete || !S.voda.complete || !S.pena.complete) return;
      g.drawImage(S.pesak, 0, 0, W, H);
      for (x = 0; x <= W + korak; x += korak) { ys.push(obala(t, x, W, H)); tr.push(Math.min(obala(t, x, W, H), obala(t - 0.9, x, W, H))); }
      // mokar pesak, gde je talas maločas bio
      g.save(); g.beginPath(); g.moveTo(0, H); tr.forEach(function (y, i) { g.lineTo(i * korak, y - H * 0.016); }); g.lineTo(W, H); g.closePath(); g.fillStyle = "rgba(170,140,118,.18)"; g.fill(); g.restore();
      // voda
      g.save(); g.beginPath(); g.moveTo(0, H); ys.forEach(function (y, i) { g.lineTo(i * korak, y); }); g.lineTo(W, H); g.closePath(); g.clip();
      var dy = Math.min.apply(null, ys);
      g.drawImage(S.voda, (s * W * 0.005) % (W * 0.05) - W * 0.05, dy - H * 0.14, W * 1.05, H);
      var pl = g.createLinearGradient(0, dy, 0, dy + H * 0.2); pl.addColorStop(0, "rgba(234,223,210,.55)"); pl.addColorStop(1, "rgba(234,223,210,0)"); g.fillStyle = pl; g.fillRect(0, dy, W, H * 0.2);
      for (i = 0; i < 2; i++) { g.globalAlpha = i ? 0.3 : 0.95; g.drawImage(S.pena, (s * W * 0.009 * (i + 1)) % (W * 0.25) - W * 0.25 + i * W * 0.11, dy - H * 0.012 + i * H * 0.058 + H * 0.021 * Math.sin(t - 1 - i), W * 1.25, H * 0.7); }
      g.globalAlpha = 1; g.restore();
      // ivica pene
      for (var L = 0; L < 3; L++) {
        g.beginPath(); ys.forEach(function (y, i) { var yy = y + L * H * 0.005 + H * 0.003 * Math.sin(i * 0.9 + s * 1.5); if (i) g.lineTo(i * korak, yy); else g.moveTo(0, yy); });
        g.strokeStyle = "rgba(255,253,249," + (0.85 - L * 0.27) + ")"; g.lineWidth = (6 - L * 1.6) * W / 780; g.stroke();
      }
      var sv = g.createLinearGradient(0, 0, 0, H); sv.addColorStop(0, "rgba(253,228,208,.35)"); sv.addColorStop(0.5, "rgba(253,228,208,0)"); g.fillStyle = sv; g.fillRect(0, 0, W, H);
    }
    function petlja(vreme) {
      if (!platno.isConnected) { window.removeEventListener("resize", velicina); return; }
      var dt = prosli ? Math.min(0.1, (vreme - prosli) / 1000) : 0; prosli = vreme;
      ritam += (TALASI_RITAM - ritam) * Math.min(1, dt * 0.8); // ritam se menja polako, bez trzaja
      sekunde += dt * ritam; crtaj(sekunde);
      if (!miran) requestAnimationFrame(petlja);
    }
    S.pesak.onload = S.voda.onload = S.pena.onload = function () { crtaj(sekunde); };
    requestAnimationFrame(petlja);
  }
  function talasiIdu(da) { TALASI_RITAM = da ? 1 : 0.3; }

  /* Rečenice i crteži žbuna žive u Dnevniku. */
  function dnevnikLicno(pristup, napredak) {
    var m = app.querySelector("main.dnevnik"); if (!m) return;
    var doz = sveDozvole(pristup, napredak), otv = doz.filter(function (d) { return d.otvorena; }), prvaZak = doz.findIndex(function (d) { return !d.otvorena; });
    var h = (doz.length ? '<section class="okvir dozvole"><h2>Rečenice koje je <em>trebalo da čuješ</em></h2>' +
      '<p class="tekst">Svaka se otvara kad završiš modul. Možeš da je sačuvaš kao sliku za telefon.</p><div class="dozvole-mreza">' + doz.map(function (d, i) {
        if (!d.otvorena && i !== prvaZak) return "";
        return d.otvorena ? '<button class="dozvola" data-dozvola="' + i + '" style="background-image:linear-gradient(rgba(120,84,70,.30),rgba(120,84,70,.62)),url(' + RED_SLIKA[i % RED_SLIKA.length] + ')"><span class="dozvola-tekst">„' + esc(d.tekst) + '“</span><span class="dozvola-gde">' + esc(d.gde) + "</span></button>"
          : '<div class="dozvola zakljucana"><span class="dozvola-tekst">Sledeća se otvara posle modula</span><span class="dozvola-gde">' + esc(d.gde) + "</span></div>";
      }).join("") + "</div>" + (otv.length ? '<p class="tiho" style="margin-top:14px">Otvoreno ' + otv.length + " od " + doz.length + ".</p>" : "") + "</section>" : "") + sekcijaMojZbun();
    m.insertAdjacentHTML("beforeend", h);
    m.querySelectorAll("[data-dozvola]").forEach(function (el) { el.addEventListener("click", function () { var i = +el.dataset.dozvola; otvoriDozvolu(doz[i], RED_SLIKA[i % RED_SLIKA.length]); }); });
    popuniMojZbun();
  }
  // Prozor sa rečenicom se zatvara kad se ode na drugu stranu ili pritisne Esc.
  window.addEventListener("hashchange", function () { document.querySelectorAll(".dozvola-prozor").forEach(function (e) { e.remove(); }); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") document.querySelectorAll(".dozvola-prozor").forEach(function (x) { x.remove(); }); });
  /* ---------- brisanje podataka (dno početne strane) ----------
     Polaznik prvo vidi šta se briše i šta gubi, pa tek onda šalje zahtev mejlom.
     Nalog i podatke briše Milica u Supabase-u. Link ka politici privatnosti pojavi se
     sam kad stranica privatnost.html postoji na sajtu. */
  function brisanjeHtml() {
    var mejl = String((korisnik && korisnik.email) || ""), adresa = C.MEJL_PODRSKE;
    var href = "mailto:" + adresa + "?subject=" + encodeURIComponent("Brisanje podataka") +
      "&body=" + encodeURIComponent("Zdravo,\n\nželim da se moj nalog i svi moji podaci u Prostoru Upoznaj Sebe obrišu.\n\nMejl naloga: " + mejl + "\n\nHvala.");
    return '<button class="tihi-link" id="brisanje" type="button" aria-expanded="false" aria-controls="brisanje-okvir" style="margin-top:10px">Obriši moje podatke</button>' +
      '<section class="okvir" id="brisanje-okvir" hidden style="margin:16px auto 0;max-width:560px"><div class="kartica" style="padding:26px 24px;display:flex;flex-direction:column;gap:14px">' +
      '<h2 style="font-size:30px">Brisanje <em>podataka</em></h2>' +
      '<p class="tekst">Brišu se tvoj nalog, dnevnik, crteži, odgovori i napredak. Posle toga više nemaš pristup programima i Prostoru, a obrisano ne može da se vrati.</p>' +
      '<p class="tekst">Pošalji nam zahtev. Podatke brišemo u roku od 30 dana i javljamo ti kad je gotovo.</p>' +
      '<a class="dugme" href="' + esc(href) + '">Pošalji zahtev</a>' +
      '<p class="tiho">Ako se mejl ne otvori, piši sa adrese ' + esc(mejl) + " na " + esc(adresa) + ', sa naslovom „Brisanje podataka“.</p>' +
      '<p class="tiho">Mesečnu pretplatu brisanje ne otkazuje samo. Napiši nam ako je imaš, pa ćemo ti pomoći da je otkažeš.</p>' +
      '<button class="tihi-link" id="brisanje-ne" type="button">Ipak ne</button></div></section>' +
      '<a class="tihi-link" id="privatnost-link" href="/privatnost.html" style="margin-top:10px;display:none">Politika privatnosti</a>';
  }
  function veziBrisanje() {
    var b = document.getElementById("brisanje"), o = document.getElementById("brisanje-okvir"), n = document.getElementById("brisanje-ne"), p = document.getElementById("privatnost-link");
    if (!b || !o) return;
    function otvori(da) { o.hidden = !da; b.setAttribute("aria-expanded", da ? "true" : "false"); if (da) o.scrollIntoView({ block: "center" }); else b.focus(); }
    b.addEventListener("click", function () { otvori(o.hidden); });
    n.addEventListener("click", function () { otvori(false); });
    if (p && window.fetch) fetch("/privatnost.html", { method: "HEAD" }).then(function (r) { if (r.ok) p.style.display = ""; }).catch(function () {});
  }

  function ekranBasta() { location.hash = "#/dnevnik"; }
  function otvoriDozvolu(d, slika) {
    var o = document.createElement("div"); o.className = "dozvola-prozor"; o.setAttribute("role", "dialog");
    o.innerHTML = '<div class="dozvola-velika" style="background-image:linear-gradient(rgba(120,84,70,.3),rgba(120,84,70,.62)),url(' + (slika || "slike/more/01.jpg") + ')"><p>„' + esc(d.tekst) + '“</p><span class="dozvola-gde">' + esc(d.gde) + "</span></div>" +
      '<button class="dugme" id="doz-sacuvaj">Sačuvaj kao sliku</button><button class="tihi-link" id="doz-zatvori" style="color:#fff">Zatvori</button>';
    document.body.appendChild(o);
    o.querySelector("#doz-zatvori").addEventListener("click", function () { o.remove(); });
    o.addEventListener("click", function (e) { if (e.target === o) o.remove(); });
    o.querySelector("#doz-sacuvaj").addEventListener("click", function () {
      var dg = this; dg.disabled = true; dg.textContent = "Pravim sliku...";
      slikaDozvole(d.tekst, slika).then(function (blob) {
        var fajl = new File([blob], "dozvola.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [fajl] })) return navigator.share({ files: [fajl] }).catch(function () {});
        var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "dozvola.png"; document.body.appendChild(a); a.click(); a.remove();
      }).catch(function (e) { console.error(e); }).then(function () { dg.disabled = false; dg.textContent = "Sačuvaj kao sliku"; });
    });
  }
  function slikaDozvole(tekst, slika) {
    var W = 1080, H = 1920, c = document.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d"), img = new Image();
    return Promise.all([
      document.fonts ? document.fonts.load('italic 400 96px "Instrument Serif"').catch(function () {}) : null,
      new Promise(function (ok) { img.onload = ok; img.onerror = ok; img.src = slika || "slike/more/01.jpg"; })
    ]).then(function () {
      x.fillStyle = "#CAA290"; x.fillRect(0, 0, W, H);
      if (img.naturalWidth) { var s = Math.max(W / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s; x.filter = "blur(2px) saturate(1.15)"; x.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih); x.filter = "none"; }
      x.fillStyle = "rgba(120,84,70,.48)"; x.fillRect(0, 0, W, H);
      x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
      var vel = 96; x.font = "italic 400 " + vel + 'px "Instrument Serif", Georgia, serif';
      var reci = ("„" + tekst + "“").split(" "), redovi = [], red = "";
      reci.forEach(function (r) { var t = red ? red + " " + r : r; if (x.measureText(t).width > 860 && red) { redovi.push(red); red = r; } else red = t; });
      redovi.push(red);
      var lh = vel * 1.22, y0 = H / 2 - (redovi.length - 1) * lh / 2;
      redovi.forEach(function (r, i) { x.fillText(r, W / 2, y0 + i * lh); });
      x.font = '400 26px "DM Sans", system-ui, sans-serif'; x.fillStyle = "rgba(255,255,255,.8)";
      if ("letterSpacing" in x) x.letterSpacing = "6px";
      x.fillText("UPOZNAJ SEBE", W / 2, H - 170);
      return new Promise(function (ok) { c.toBlob(ok, "image/png"); });
    });
  }

  function ekranSoba(pristup, napredak) {
    var dalje = poslednji(napredak, pristup), clan = program("mesecna-soba"), imaClan = clan && pristup.indexOf(clan.id) >= 0;
    var meseci = imaClan ? redosled(clan).filter(function (m) { return !m.skriven; }) : [], ovaj = meseci[0];
    // Program na kome je stao (mesec Prostora ima svoju veliku karticu gore).
    var prog = dalje && !clanstvo(dalje.p) ? dalje : null;
    if (!prog) { var pp = S.programi.filter(function (p) { return !clanstvo(p) && pristup.indexOf(p.id) >= 0 && p.moduli.length; })[0]; if (pp) { var nx = {}; // program koji je otvoren, a još nije počet ili je stariji od meseca u Prostoru
         Object.keys(napredak).forEach(function (k) { if (napredak[k].program === pp.id) nx[k] = napredak[k]; }); prog = poslednji(nx, [pp.id]); } }
    if (prog && !prog.m) prog = null;
    var mojaBib = S.biblioteka.filter(function (b) { return pristup.indexOf(b.program) >= 0 && !program(b.program); });
    var kl = ovaj ? clan.id + "/" + ovaj.id : prog ? prog.p.id + "/" + prog.m.id : mojaBib[0] ? "bib/" + mojaBib[0].id : null;
    var rx = kl ? Math.max(0.2, stanjeRuze(kl, napredak)) : 0.4;
    var h = '<main class="ekran soba">' + demoTraka() + zaglavlje() +
      '<div class="okvir pozdrav pocetni">' +
      '<p class="pozdrav-mali">' + pozdrav() + (prvoIme() ? ", " + esc(prvoIme()) : "") + "</p>" +
      "<h1>" + (ovaj ? "Ovog meseca<br><em>u Prostoru</em>" : "Drago mi je<br><em>što si tu</em>") + "</h1>" +
      (PODESAVANJA.naslovna && PODESAVANJA.naslovna.recenica ? '<p class="tekst">' + esc(PODESAVANJA.naslovna.recenica) + "</p>" : "") +
      (PODESAVANJA.naslovna && PODESAVANJA.naslovna.poruka ? '<div class="poruka-meseca">' + esc(PODESAVANJA.naslovna.poruka) + "</div>" : "") +
      '</div><div class="soba-mreza"><div class="soba-levo"><div id="poruka-milice"></div>' + karticaDobrodoslice();
    if (ovaj) {
      var gl = napredak[clan.id + "/" + ovaj.id] || {};
      h += '<a class="mesec-kartica" href="#/modul/' + clan.id + "/" + ovaj.id + '" style="background-image:linear-gradient(to bottom,rgba(176,134,114,0) 22%,rgba(172,130,111,.4) 48%,rgba(158,114,95,.88) 100%),url(' + esc(clan.slika) + ')">' +
        '<span class="mesec-vrh"><span class="oznaka-bela">' + (gl.gotovo ? "Pogledano" : gl.pozicija ? "Nastavi od " + vreme(gl.pozicija) : esc(ovaj.mesec || "Ovog meseca") + (ovaj.trajanje ? " · " + esc(ovaj.trajanje) : "")) + '</span><span class="pusti">' + TROUGAO + "</span></span>" +
        "<h2>" + naslovDva(ovaj.naziv) + "</h2></a>" +
        '<div class="okvir tri">' + [["#/citanje", "tekst", "Tekst", "bre"], ["#/modul/" + clan.id + "/" + ovaj.id, "vezba", "Vežba", ""], ["#/dnevnik", "dnevnik", "Dnevnik", "bre"]].map(function (x) {
          return '<a class="kartica" href="' + x[0] + '"' + (x[1] === "vezba" ? ' data-vezba="1"' : "") + '><span class="krug-dugme ' + x[3] + '">' + ikona(IKONA[x[1]]) + "</span>" + x[2] + "</a>";
        }).join("") + "</div>";
    }
    if (prog) {
      var svi = prog.p.moduli.length, got = prog.p.moduli.filter(function (m) { var x = napredak[prog.p.id + "/" + m.id]; return x && x.gotovo; }).length;
      h += '<a class="kartica program-red" href="#/modul/' + prog.p.id + "/" + prog.m.id + '" aria-label="Nastavi gde si stao"><span class="program-red-gore"><img src="' + esc(prog.p.slika) + '" alt=""><span><span class="nadnaslov">' + (got >= svi ? "Prošao si ceo program" : prog.novo || (!got && !prog.poz) ? "Tvoj program" : "Nastavi gde si stao") + "</span><h3>" + esc(prog.p.naziv) + '</h3><span class="tiho">' +
        esc(oznaka(prog.p, prog.m)) + " · " + esc(prog.m.naziv) + (prog.poz ? " · " + vreme(prog.poz) : "") + '</span></span></span><span class="napredak-traka" role="img" aria-label="Prošao si ' + got + " od " + svi + ' modula"><span style="width:' + Math.max(3, Math.round(got / svi * 100)) + '%"></span></span></a>';
    }
    if (mojaBib.length) h += '<section class="okvir prostorije" aria-label="Tvoji snimci"><h2>Tvoji <em>snimci</em></h2>' + mojaBib.map(function (b) {
      return '<a class="kartica snimak-red" href="#/biblioteka/' + esc(b.id) + '"><img src="' + esc(b.slika) + '" alt=""><span><h3>' + esc(b.naziv) + '</h3><span class="tiho">' + esc(b.opis || "Snimak") + '</span></span><span class="pusti mali">' + TROUGAO + "</span></a>";
    }).join("") + "</section>";
    if (!ovaj && !prog && !mojaBib.length) h += '<div class="okvir"><div class="poruka">Na ovom mejlu još nema ničeg otvorenog. Ako si kupio sa drugim mejlom, odjavi se i uđi sa njim. Ako ne uspeš, piši na <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + '</a>.</div><a class="dugme strela" style="margin-top:16px" href="#/ponuda">Pogledaj šta postoji</a></div>';
    if (imaClan) h += '<section class="okvir" aria-label="Za čitanje"><h2>Za čitanje</h2><div id="soba-tekstovi"><p class="tiho" style="padding-top:12px">Učitavam...</p></div></section>';
    h += '<div id="secanje"></div></div><div class="soba-desno">' + karticaStanja() + karticaTeme();
    var vidljivo = vidljivePonude().map(function (o) { return o.id; }), licni = personalniPredlozi(pristup);
    if (licni.length) h += karticePredloga(licni);
    else {
      var pr = vidljivePonude().filter(function (o) { return pristup.indexOf(o.id) < 0; })[0];
      if (pr && vidljivo.length) h += karticePredloga([{ o: pr }]);
    }
    h += '<a class="podvuceno okvir-levo" href="#/programi">Svi programi i relaksacije</a>';
    var kInfo = PRISTUP_INFO["mesecna-soba"] || {}, kOff = ponudaZa("mesecna-soba") || {};
    var kDana = kInfo.istice ? Math.ceil((new Date(kInfo.istice) - new Date()) / 864e5) : null;
    var imaProgram = S.programi.some(function (p) { return !clanstvo(p) && pristup.indexOf(p.id) >= 0; });
    if ((kDana != null && kDana <= 21 && imaClan) || (imaProgram && !imaClan)) {
      h += '<section class="kartica promocija" aria-label="Pristup Prostoru"><div class="promocija-tekst"><div class="nadnaslov">Pristup Prostoru</div>' +
        "<h3>" + (!imaClan ? "Mesečni video, tekstovi i relaksacije su ti zatvoreni." : "Tvoj pristup ističe za " + kDana + (kDana === 1 ? " dan." : " dana.")) + "</h3>" +
        '<p class="tekst">' + (!imaClan ? "Novi video i tekstovi i dalje stižu svakog meseca, a uz pristup su ti otvorene i sve relaksacije. Ono što si kupio ostaje tvoje i bez toga." : "Ako želiš da ti i dalje svakog meseca stižu novi video i tekstovi i da ti relaksacije ostanu otvorene, nastavi bez prekida. Ono što si kupio ostaje tvoje.") + "</p>" +
        (kOff.kupi ? '<a class="dugme obrub" href="' + esc(kOff.kupi) + '">Nastavi za ' + esc(kOff.cena || "19 € mesečno") + "</a>" : '<a class="dugme obrub" href="#/ponuda/mesecna-soba">Pogledaj pristup</a>') + "</div></section>";
    }
    h += '<div id="promocije"></div></div></div><button class="tihi-link" id="odjava" style="margin-top:34px">Odjavi se</button>' + brisanjeHtml() + "</main>" + meni("soba");
    app.innerHTML = h;
    baza.promocije().then(function (lista) {
      var d = danas();
      var moje = (lista || []).filter(function (x) { return x.aktivna && x.od <= d && x["do"] >= d && (x.ciljna === "svi" || pristup.indexOf(x.ciljna) < 0); });
      var el = document.getElementById("promocije"); if (!el || !moje.length) return;
      el.innerHTML = moje.slice(0, 2).map(kartaPromocije).join("");
    }).catch(function () {});
    if (imaClan) baza.tekstovi("kutak").then(function (l) {
      var el = document.getElementById("soba-tekstovi"); if (!el) return;
      el.innerHTML = l.length ? l.slice(0, 3).map(redTeksta).join("") : '<p class="tekst" style="padding-top:12px">Prvi tekstovi stižu uskoro.</p>';
    }).catch(function () { var el = document.getElementById("soba-tekstovi"); if (el) el.innerHTML = '<p class="tiho" style="padding-top:12px">Tekstovi trenutno nisu dostupni.</p>'; });
    poveziStanje();
    popuniPorukuMilice();
    var vz = app.querySelector("[data-vezba]"); if (vz) vz.addEventListener("click", function () { IDI_NA_VEZBU = true; });
    app.querySelectorAll("[data-tema]").forEach(function (b) {
      b.addEventListener("click", function () { baza.sacuvajLicno({ tema: b.dataset.tema }).catch(function (e) { console.error(e); }); ekranSoba(pristup, napredak); });
    });
    var dok = document.getElementById("dobrodoslica-ok");
    if (dok) dok.addEventListener("click", function () { baza.sacuvajLicno({ dobrodoslica: danas() }).catch(function (e) { console.error(e); }); var d = document.getElementById("dobrodoslica"); if (d) d.remove(); });
    baza.dnevnik().then(function (st) { var el = document.getElementById("secanje"); if (el) el.innerHTML = karticaSecanja(staraStranica(st)); }).catch(function () {});
    document.getElementById("odjava").addEventListener("click", function () { muzikaUgasi(); baza.odjava().then(prikazi); });
    veziBrisanje();
  }

  function kartaPromocije(x) {
    var spolja = /^https?:/.test(x.link || "");
    return '<section class="promocija" aria-label="Promocija">' + (x.slika ? '<img src="' + esc(x.slika) + '" alt="">' : "") +
      '<div class="promocija-tekst"><div class="nadnaslov">Iz Upoznaj Sebe</div><h3>' + esc(x.naslov) + "</h3>" +
      (x.tekst ? '<p class="tekst">' + esc(x.tekst) + "</p>" : "") +
      (x.link ? '<a class="dugme obrub" href="' + esc(x.link) + '"' + (spolja ? ' target="_blank" rel="noopener"' : "") + ">" + esc(x.dugme || "Pogledaj") + "</a>" : "") + "</div></section>";
  }

  function statusModula(p, m, napredak, trenutni) {
    var x = napredak[p.id + "/" + m.id];
    if (trenutni && trenutni.p.id === p.id && trenutni.m.id === m.id && !(x && x.gotovo)) return ["ovde", x && x.pozicija ? "Ovde si · " + vreme(x.pozicija) : "Ovde si"];
    if (x && x.gotovo) return ["", "Odgledano"];
    return ["", ""];
  }

  /* ---------- Kutak: mesečna prostorija ---------- */
  function skrati(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + "…" : t; }
  function ekranKutak(p, pristup, napredak) {
    var meseci = redosled(p).filter(function (m) { return !m.skriven; });
    var nacrti = JE_UREDNIK ? redosled(p).filter(function (m) { return m.skriven; }) : [];
    function kartica(m, i) {
      var g = napredak[p.id + "/" + m.id];
      return '<a class="modul-k' + (i ? "" : " veliki") + '" href="#/modul/' + p.id + "/" + m.id + '"><span class="modul-slika" style="' + pozadina(i ? ruzaSlika(p.id + "/" + m.id) : p.slika) + '"><span class="pusti mali">' + TROUGAO + '</span></span><span class="nadnaslov">' +
        (m.skriven ? "Nacrt, vidiš samo ti" : g && g.gotovo ? "Pogledano" : esc(m.mesec || "Ovog meseca") + (m.trajanje ? " · " + esc(m.trajanje) : "")) + "</span><h3>" + esc(m.naziv || "Bez naslova") + "</h3></a>";
    }
    app.innerHTML = '<main class="ekran program kutak">' + demoTraka() + zaglavlje('<a class="krug-dugme belo" href="#/" aria-label="Nazad">' + ikona(IKONA.nazad, 20) + "</a>") +
      '<div class="okvir pozdrav"><h1>' + (p.naslovKutka ? esc(p.naslovKutka) : "Svakog meseca, <em>malo bliže sebi</em>") + "</h1>" +
      '<p class="tekst">' + esc(p.uvodKutka || "Jedan video, tekstovi i vežba. Ideš svojim tempom, a ako jednog meseca nemaš vremena, sve te čeka kad se vratiš.") + "</p></div>" +
      '<div class="okvir moduli-mreza">' + (meseci.length ? meseci.map(kartica).join("") : '<p class="tekst">Prvi mesec stiže uskoro.</p>') + nacrti.map(function (m) { return kartica(m, 1); }).join("") + "</div>" +
      '<div class="okvir" style="margin-top:34px"><a class="podvuceno" href="#/citanje">Tekstovi za čitanje</a></div></main>' + meni("soba");
  }

  function ekranProgram(p, pristup, napredak) {
    if (pristup.indexOf(p.id) < 0) return ekranZatvoreno(p);
    if (clanstvo(p)) return ekranKutak(p, pristup, napredak);
    var nx = {}; Object.keys(napredak).forEach(function (k) { if (napredak[k].program === p.id) nx[k] = napredak[k]; });
    var tren = poslednji(nx, [p.id]), n = p.moduli.length, otv = otvoreno(p);
    var got = p.moduli.filter(function (m) { var x = napredak[p.id + "/" + m.id]; return x && x.gotovo; }).length;
    var h = '<main class="ekran program">' + demoTraka() + '<div class="vrh-slika" style="' + pozadina(p.slika) + '"><a class="krug-dugme belo" href="#/programi" aria-label="Nazad">' + ikona(IKONA.nazad, 20) + "</a></div>" +
      '<section class="kartica preko-slike"><h1>' + naslovKraj(p.naziv) + '</h1><p class="tekst">' + (otv >= n ? "Otvoreno ti je svih " + n + " modula. Idi redom, svojim tempom." : "Otvoreno ti je " + otv + " od " + n + " modula. Ostali se otvaraju sa ratama.") + "</p>" +
      '<span class="napredak-traka" role="img" aria-label="Prošao si ' + got + " od " + n + ' modula"><span style="width:' + Math.max(3, Math.round(got / Math.max(1, n) * 100)) + '%"></span></span>' +
      (tren && tren.m ? '<a class="dugme strela" href="#/modul/' + p.id + "/" + tren.m.id + '">' + (got >= n ? "Pogledaj ponovo" : got || tren.poz ? "Nastavi modul " + (p.moduli.indexOf(tren.m) + 1) : "Počni prvi modul") + "</a>" : "") + "</section>";
    if (p.uvod || link(p.uvodPdf)) h += '<section class="pismo kartica" aria-label="Pismo od Milice"><div class="glava"><img src="' + MILICA + '" alt="Milica Bilbija"><span><span class="nadnaslov">Pre početka</span><h3>Pismo od Milice</h3></span></div>' +
      (p.uvod ? '<p class="tekst">' + esc(p.uvod) + '</p><span class="potpis">Milica</span>' : "") +
      (link(p.uvodPdf) ? '<a class="dugme obrub" href="' + esc(link(p.uvodPdf)) + '" target="_blank" rel="noopener">Otvori pismo i uputstvo</a>' : "") + "</section>";
    h += karticaTesta(p, napredak) + '<section class="okvir blok" aria-label="Moduli"><h2>Moduli</h2><div class="moduli-mreza">' + p.moduli.map(function (m, i) {
      var st = statusModula(p, m, napredak, tren), zak = zakljucan(p, m), tv = tvojModul(p, m);
      var unutra = '<span class="modul-slika" style="' + pozadina(ruzaSlika(p.id + "/" + m.id)) + '"></span><span class="nadnaslov">' + (zak ? "Otvara se uz ratu" : st[1] || "Modul " + (i + 1)) + (tv ? ' <span class="tvoj">Tvoj modul</span>' : "") + "</span><h3>" + esc(m.naziv) + "</h3>";
      return zak ? '<div class="modul-k zakljucan' + (i ? "" : " veliki") + '">' + unutra + "</div>" : '<a class="modul-k' + (i ? "" : " veliki") + '" href="#/modul/' + p.id + "/" + m.id + '">' + unutra + "</a>";
    }).join("") + "</div></section>";
    if (p.citat) h += '<p class="okvir velika-recenica"><em>' + esc(p.citat) + "</em></p>";
    var uz = (p.uzProgram || []).filter(function (u) { return link(u.link); });
    if (uz.length) h += '<section class="okvir blok" aria-label="Uz program"><h2>Uz program</h2>' + uz.map(function (u) {
      var l = link(u.link), spolja = /^https?:/.test(l);
      return '<a class="red" href="' + esc(l) + '"' + (spolja ? ' target="_blank" rel="noopener"' : "") + '><span style="flex:1"><span class="naziv">' + esc(u.naziv) + '</span><span class="pod">' + esc(u.opis) + "</span></span>" + STRELICA + "</a>";
    }).join("") + "</section>";
    app.innerHTML = h + "</main>" + meni("prog");
  }

  /* ---------- upitnik pri prvom ulasku ---------- */
  function ekranUpitnik(dalje) {
    // Isti odgovori kao ranije (ime, dovodi, promena, tema, izvor), samo jedno pitanje po ekranu.
    var P = [
      { id: "ime", q: "Kako da ti se", e: "obraćam?", h: "Ime ili nadimak.", mesto: "Tvoje ime", t: "kratko" },
      { id: "dovodi", q: "Šta te dovodi", e: "u Prostor?", h: "Napiši kako ti dođe.", t: "dugo" },
      { id: "promena", q: "Šta bi voleo da bude", e: "drugačije?", h: "Zamisli sebe za nekoliko meseci.", t: "dugo" },
      { id: "tema", q: "Šta ti je sada", e: "najvažnije?", h: "Izaberi jedno.", o: iskustvo().teme.map(function (t) { return [t.id, t.naziv]; }) },
      { id: "izvor", q: "Kako si čuo", e: "za mene?", h: "Poslednje pitanje.", o: [["instagram", "Instagram"], ["preporuka", "Preporuka"], ["sajt", "Sajt"], ["drugo", "Drugo"]] }
    ], odg = citaj("soba_upitnik_nacrt", {}), i = 0, salje = false;
    function gotovo() {
      IME = odg.ime;
      baza.sacuvajLicno({ tema: odg.tema }).catch(function (er) { console.error(er); });
      baza.sacuvajUpitnik(odg).catch(function (e) {
        console.error("upitnik čuvanje", e);
        javi("Odgovori nisu sačuvani: " + ((e && (e.message || e.code)) || "greška"), true);
        return new Promise(function (r) { setTimeout(function () { r("greska"); }, 2500); });
      }).then(function (ishod) {
        if (ishod !== "greska") { try { localStorage.setItem("soba_upitnik_" + korisnik.id, "1"); localStorage.removeItem("soba_upitnik_nacrt"); } catch (_) {} }
        dalje();
      });
    }
    function crtaj() {
      var q = P[i], v = odg[q.id] || "";
      app.innerHTML = '<main class="korak-ekran">' + demoTraka() + '<div class="okvir korak-vrh">' + (i ? '<button class="krug-dugme belo" id="u-nazad" type="button" aria-label="Nazad">' + ikona(IKONA.nazad, 20) + "</button>" : '<span class="logo">Upoznaj Sebe</span>') + '<span class="tiho">' + (i + 1) + " od " + P.length + "</span></div>" +
        '<div class="okvir"><span class="napredak-traka"><span style="width:' + (i + 1) / P.length * 100 + '%"></span></span></div>' + '<div class="more-slika korak-more" style="background-image:url(slike/more/' + ["02", "04", "10", "11", "14"][i] + '.jpg)"></div>' +
        '<form class="okvir korak-forma" id="upitnik" novalidate><h1><label for="u-polje">' + q.q + "<br><em>" + q.e + '</em></label></h1><p class="tekst">' + q.h + " Odgovore čitam samo ja.</p>" +
        (q.o ? '<div role="radiogroup" aria-label="' + q.q + " " + q.e + '">' + q.o.map(function (o) { return '<label class="kartica izbor-red"><input type="radio" name="u-izbor" value="' + esc(o[0]) + '"' + (v === o[0] ? " checked" : "") + "><span>" + esc(o[1]) + "</span></label>"; }).join("") + "</div>"
          : '<div class="kartica korak-polje">' + (q.t === "kratko" ? '<input id="u-polje" type="text" autocomplete="given-name" maxlength="60" placeholder="' + q.mesto + '" value="' + esc(v) + '">' : '<textarea id="u-polje" rows="5" placeholder="Piši ovde">' + esc(v) + "</textarea>") + "</div>") +
        '<button class="dugme strela" type="submit">' + (i < P.length - 1 ? "Dalje" : "Uđi") + '</button></form><p id="javi" class="javi" role="status"></p></main>';
      window.scrollTo(0, 0);
      function uzmi() { var el = document.getElementById("u-polje"), c = app.querySelector('input[name="u-izbor"]:checked'); odg[q.id] = el ? el.value.trim() : c ? c.value : odg[q.id] || ""; pisi("soba_upitnik_nacrt", odg); }
      var nz = document.getElementById("u-nazad"); if (nz) nz.addEventListener("click", function () { uzmi(); i--; crtaj(); });
      var f = document.getElementById("upitnik"); f.addEventListener("input", uzmi);
      f.addEventListener("submit", function (e) {
        e.preventDefault(); if (salje) return; uzmi();
        if (!odg[q.id]) { javi("Odgovori pre nego što nastaviš.", true); var el = document.getElementById("u-polje"); if (el) el.focus(); return; }
        if (i < P.length - 1) { i++; crtaj(); return; }
        salje = true; f.querySelector("button[type=submit]").disabled = true; gotovo();
      });
    }
    crtaj();
  }
  var UPITNIK_STANJE = null; // null → "provera" → "prikazan" → "gotovo"
  function trebaUpitnik() {
    if (JE_UREDNIK || !korisnik) return Promise.resolve(false);
    try { if (localStorage.getItem("soba_upitnik_" + korisnik.id)) return Promise.resolve(false); } catch (_) {}
    return baza.upitnikPopunjen().then(function (da) {
      if (da) { try { localStorage.setItem("soba_upitnik_" + korisnik.id, "1"); } catch (_) {} }
      return !da;
    }).catch(function (e) { console.error("upitnik provera", e); return true; }); // ako provera ne uspe, ipak pitaj
  }

  /* ---------- RUŽIN ŽBUN: crtež pri prvom ulasku i svaka tri meseca ----------
     Tok: saglasnost → crtanje (3 minuta od prvog poteza, pa se zatvara) → pitanja u ime žbuna → završna kartica.
     Bez ovoga se ne ulazi u Prostor; "Uradiću sutra" može samo jednom. */
  var ZBUN_SKUPI = ["koren", "povratak"]; // samo ovi polaznici dobijaju Miličinu ličnu poruku o crtežu
  var ZBUN_MINUTA = 3, ZBUN_PONOVO_DANA = 90;
  var ZBUN_PITANJA = [
    ["ime", "Kako se zoveš?"],
    ["gde", "Gde živiš? Kako izgleda mesto oko tebe?"],
    ["godine", "Koliko imaš godina?"],
    ["sakim", "Sa kim živiš? Ima li nekog pored tebe?"],
    ["hrana", "Kako se hraniš? Ko se brine o tebi?"],
    ["koren", "Kakav je tvoj koren?"],
    ["bodlje", "Imaš li bodlje? Ako imaš, zašto?"],
    ["dodao", "Šta bi sebi dodao?"],
    ["oduzeo", "Šta bi sebi oduzeo?"]
  ];
  var ZBUN_STANJE = null;
  function trebaZbun() {
    if (JE_UREDNIK || !korisnik || LICNO.zbun) return false;
    return LICNO.zbunOdlozeno !== danas();
  }
  function ekranZbunUvod(dalje, ponovo) {
    var mozeSutra = !ponovo && !LICNO.zbunOdlozeno;
    app.innerHTML = '<main class="ekran bez-menija zbun-tok">' + demoTraka() + zaglavlje() +
      '<div class="okvir" style="max-width:620px;padding-top:36px;display:flex;flex-direction:column;gap:20px">' +
      '<div class="nadnaslov">' + (ponovo ? "Tvoj žbun danas" : "Još jedan korak") + "</div><h1>Nacrtaj svoj <em>ružin žbun.</em></h1>" +
      '<p class="tekst">Zamisli da si ružin žbun. Ne lep žbun, ne pravilan, nego onaj koji ti se prvi pojavi. Nacrtaj ga onako kako ga vidiš, sa svim što ima i što nema.</p>' +
      '<p class="tekst">Imaćeš ' + ZBUN_MINUTA + ' minuta od prve linije. Kad vreme istekne, crtanje se zatvara, i to je deo vežbe. Posle crteža odgovaraš na nekoliko pitanja, kao da si ti taj žbun.</p>' +
      '<fieldset class="zbun-izbor"><legend class="oznaka">Ko vidi tvoj crtež</legend>' +
      '<label><input type="radio" name="zbun-deli" value="deli" checked><span><strong>Crtam i delim sa Milicom.</strong> Milica vidi crtež i odgovore. Ako si u Korenu anksioznosti ili Povratku sebi, posle nekoliko meseci ti lično piše šta primećuje.</span></label>' +
      '<label><input type="radio" name="zbun-deli" value="sebi"><span><strong>Crtam samo za sebe.</strong> Crtež i odgovori ostaju samo tvoji. Kasnije možeš da promeniš odluku.</span></label>' +
      (ponovo ? "" : '<label><input type="radio" name="zbun-deli" value="bez"><span><strong>Ne želim da crtam.</strong> Ulaziš u Prostor samo sa osnovnim podacima iz upitnika.</span></label>') +
      "</fieldset>" +
      '<button class="dugme" id="zbun-pocni">' + (ponovo ? "Počni" : "Nastavi") + "</button>" +
      (mozeSutra ? '<button class="tihi-link" id="zbun-sutra">Uradiću ovo sutra</button><p class="tiho" style="text-align:center;margin-top:-12px">Ovo možeš da odložiš samo jednom.</p>' : "") +
      (ponovo ? '<a class="tihi-link" href="#/dnevnik">Ne sada</a>' : "") + "</div></main>";
    window.scrollTo(0, 0);
    document.getElementById("zbun-pocni").addEventListener("click", function () {
      var izbor = (document.querySelector('input[name="zbun-deli"]:checked') || {}).value || "deli";
      if (izbor === "bez") {
        this.disabled = true;
        baza.sacuvajLicno({ zbun: { izbor: "bez", datum: danas() } }).catch(function (e) { console.error(e); }).then(dalje);
        return;
      }
      ekranZbunCrtanje(izbor === "deli", dalje, ponovo);
    });
    var su = document.getElementById("zbun-sutra");
    if (su) su.addEventListener("click", function () { su.disabled = true; baza.sacuvajLicno({ zbunOdlozeno: danas() }).catch(function (e) { console.error(e); }).then(dalje); });
  }

  function ekranZbunCrtanje(deli, dalje, ponovo) {
    var BOJE_OLOVKE = ["#2B2522", "#6B4A32", "#3F5A3A", "#7E9A63", "#B23A48", "#E7A1B0", "#F2C94C", "#7B5EA7", "#5B7FB5", "#FFFFFF"];
    app.innerHTML = '<main class="ekran bez-menija zbun-crtanje">' +
      '<div class="zbun-vreme" aria-hidden="true"><span id="zbun-traka"></span></div>' +
      '<div class="okvir zbun-glava"><p class="tiho" id="zbun-info">Vreme počinje kad povučeš prvu liniju.</p></div>' +
      '<div class="zbun-papir"><canvas id="zbun-c" aria-label="Polje za crtanje"></canvas><div class="zbun-kraj" id="zbun-kraj" hidden><p>Vreme je isteklo.</p><span>Tvoj žbun je sačuvan takav kakav je.</span></div></div>' +
      '<div class="okvir zbun-alati">' +
      '<div class="zbun-boje">' + BOJE_OLOVKE.map(function (b, i) { return '<button class="zbun-boja' + (i === 0 ? " izabrana" : "") + '" data-boja="' + b + '" style="background:' + b + '" aria-label="' + (b === "#FFFFFF" ? "Gumica" : "Boja") + '">' + (b === "#FFFFFF" ? "⌫" : "") + "</button>"; }).join("") + "</div>" +
      '<div class="zbun-red"><div class="zbun-debljine">' + [3, 7, 14].map(function (d, i) { return '<button class="zbun-deb' + (i === 1 ? " izabrana" : "") + '" data-deb="' + d + '" aria-label="Debljina ' + d + '"><i style="width:' + (d + 4) + "px;height:" + (d + 4) + 'px"></i></button>'; }).join("") + "</div>" +
      '<button class="malo-dugme" id="zbun-nazad">Vrati poslednje</button></div>' +
      '<button class="dugme" id="zbun-gotovo" disabled>Završio sam</button></div></main>';
    window.scrollTo(0, 0);
    var c = document.getElementById("zbun-c"), x = c.getContext("2d"), W = 900, H = 1200;
    c.width = W; c.height = H; x.fillStyle = "#FFFDF9"; x.fillRect(0, 0, W, H); x.lineCap = "round"; x.lineJoin = "round";
    var boja = BOJE_OLOVKE[0], deb = 7, crta = false, posl = null, pocetak = 0, zavrseno = false, istorija = [], tajmer = null;
    function tacka(e) { var r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
    function zavrsi() {
      if (zavrseno) return; zavrseno = true; crta = false; clearInterval(tajmer);
      document.getElementById("zbun-traka").style.width = "100%";
      document.getElementById("zbun-gotovo").disabled = false; document.getElementById("zbun-gotovo").textContent = "Dalje";
      if (pocetak && Date.now() - pocetak >= ZBUN_MINUTA * 6e4) document.getElementById("zbun-kraj").hidden = false;
      document.querySelector(".zbun-alati").classList.add("zakljucano");
    }
    c.addEventListener("pointerdown", function (e) {
      if (zavrseno) return; e.preventDefault(); c.setPointerCapture(e.pointerId);
      if (!pocetak) {
        pocetak = Date.now(); document.getElementById("zbun-gotovo").disabled = false;
        document.getElementById("zbun-info").textContent = "Crtaj slobodno. Nema pogrešnog žbuna.";
        tajmer = setInterval(function () {
          var t = (Date.now() - pocetak) / (ZBUN_MINUTA * 6e4);
          document.getElementById("zbun-traka").style.width = Math.min(100, t * 100) + "%";
          if (t >= 1) zavrsi();
        }, 250);
      }
      if (istorija.length > 25) istorija.shift();
      istorija.push(x.getImageData(0, 0, W, H));
      crta = true; posl = tacka(e);
      x.beginPath(); x.fillStyle = boja; x.arc(posl.x, posl.y, (boja === "#FFFFFF" ? deb * 2.5 : deb) / 2, 0, 7); x.fill();
    });
    c.addEventListener("pointermove", function (e) {
      if (!crta || zavrseno) return; e.preventDefault();
      var t = tacka(e), sir = boja === "#FFFFFF" ? deb * 2.5 : deb;
      x.strokeStyle = boja; x.lineWidth = sir * (e.pressure && e.pointerType === "pen" ? 0.5 + e.pressure : 1);
      x.beginPath(); x.moveTo(posl.x, posl.y); x.quadraticCurveTo(posl.x, posl.y, (posl.x + t.x) / 2, (posl.y + t.y) / 2); x.lineTo(t.x, t.y); x.stroke();
      posl = t;
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) { c.addEventListener(ev, function () { crta = false; }); });
    app.querySelectorAll("[data-boja]").forEach(function (b) { b.addEventListener("click", function () { if (zavrseno) return; boja = b.dataset.boja; app.querySelectorAll("[data-boja]").forEach(function (y) { y.classList.toggle("izabrana", y === b); }); }); });
    app.querySelectorAll("[data-deb]").forEach(function (b) { b.addEventListener("click", function () { if (zavrseno) return; deb = +b.dataset.deb; app.querySelectorAll("[data-deb]").forEach(function (y) { y.classList.toggle("izabrana", y === b); }); }); });
    document.getElementById("zbun-nazad").addEventListener("click", function () { if (!zavrseno && istorija.length) x.putImageData(istorija.pop(), 0, 0); });
    document.getElementById("zbun-gotovo").addEventListener("click", function () {
      if (!zavrseno) zavrsi();
      var trajanje = Math.round((Date.now() - pocetak) / 1000);
      var m = document.createElement("canvas"); m.width = 600; m.height = 800; m.getContext("2d").drawImage(c, 0, 0, 600, 800);
      var slika = m.toDataURL("image/webp", 0.82); if (slika.indexOf("image/webp") < 0) slika = m.toDataURL("image/jpeg", 0.85);
      ekranZbunPitanja(slika, Math.min(trajanje, ZBUN_MINUTA * 60), deli, dalje, ponovo);
    });
  }

  function ekranZbunPitanja(slika, trajanje, deli, dalje, ponovo) {
    app.innerHTML = '<main class="ekran bez-menija zbun-tok">' + demoTraka() + zaglavlje() +
      '<div class="okvir" style="max-width:620px;padding-top:30px;display:flex;flex-direction:column;gap:20px">' +
      '<img class="zbun-mali" src="' + slika + '" alt="Tvoj crtež ružinog žbuna">' +
      '<div class="nadnaslov">Sada si ti taj žbun</div><h1>Odgovori <em>kao on.</em></h1>' +
      '<p class="tekst">Ne razmišljaj predugo. Piši ono što ti prvo dođe, u prvom licu: "Ja sam...", "Živim...".</p>' +
      '<form id="zbun-forma" class="forma-ured">' + ZBUN_PITANJA.map(function (q) { return polje("zp-" + q[0], q[1], "", "dugo"); }).join("") +
      '<button class="dugme" type="submit">Sačuvaj</button></form></div></main>';
    window.scrollTo(0, 0);
    app.querySelectorAll("#zbun-forma textarea").forEach(function (t) { t.rows = 2; });
    document.getElementById("zbun-forma").addEventListener("submit", function (e) {
      e.preventDefault();
      var odg = {}; ZBUN_PITANJA.forEach(function (q) { odg[q[0]] = document.getElementById("zp-" + q[0]).value.trim(); });
      if (ZBUN_PITANJA.filter(function (q) { return odg[q[0]]; }).length < 5) { javi("Odgovori bar na pet pitanja, može i jednom rečju.", true); return; }
      var dugme = this.querySelector("button"); dugme.disabled = true; dugme.textContent = "Čuvam...";
      baza.sacuvajCrtez({ slika: slika, odgovori: odg, deli: deli, trajanje: trajanje }).then(function () {
        return baza.sacuvajLicno({ zbun: { izbor: deli ? "deli" : "sebi", datum: (LICNO.zbun && LICNO.zbun.datum) || danas(), poslednji: danas() } });
      }).then(function () { ekranZbunKraj(slika, dalje); }).catch(function (er) {
        console.error(er); dugme.disabled = false; dugme.textContent = "Sačuvaj";
        javi("Crtež nije sačuvan. Proveri internet i probaj ponovo.", true);
      });
    });
  }

  function ekranZbunKraj(slika, dalje) {
    app.innerHTML = '<main class="pauza zbun-kartica"><div style="display:flex;flex-direction:column;gap:18px;align-items:center;max-width:460px">' +
      '<img class="zbun-mali" src="' + slika + '" alt="">' +
      '<div class="nadnaslov">Tvoj žbun</div><h2>Ovaj žbun si <em>ti, danas.</em></h2>' +
      '<p class="tekst">Ono što si nacrtao i napisao često govori nešto o tome kako se trenutno osećaš u svom životu. Možda te neka mesta, ljudi ili situacije podsećaju na ono što si video: na koren, na bodlje, na to ko dolazi da te zalije. To je u redu.</p>' +
      '<p class="tekst">Ne moraš sada ništa da razumeš ni da menjaš. Kako budeš radio, pratićemo zajedno kako se tvoj žbun menja. Za tri meseca ćeš moći da ga nacrtaš ponovo.</p>' +
      '<p class="tiho">Ako je ovo probudilo nešto teško, piši mi na <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + "</a>.</p>" +
      '<span class="potpis">Milica</span></div><div style="width:100%;max-width:460px"><button class="dugme" id="zbun-udji">Uđi u Prostor</button></div></main>';
    window.scrollTo(0, 0);
    document.getElementById("zbun-udji").addEventListener("click", dalje);
  }

  function danaOd(datum) { return datum ? Math.floor((Date.now() - new Date(datum).getTime()) / 864e5) : null; }
  function sekcijaMojZbun() { return '<section class="okvir moj-zbun" id="moj-zbun"><div class="nadnaslov">Moj žbun kroz vreme</div><p class="tiho">Učitavam...</p></section>'; }
  function popuniMojZbun() {
    var el = document.getElementById("moj-zbun"); if (!el) return;
    baza.zbunCrtezi().then(function (l) {
      var posl = l[0], d = posl ? danaOd(posl.datum) : null, moze = !posl || d >= ZBUN_PONOVO_DANA;
      var sled = posl ? new Date(new Date(posl.datum).getTime() + ZBUN_PONOVO_DANA * 864e5) : null;
      el.innerHTML = '<div class="nadnaslov">Moj žbun kroz vreme</div><h2>Kako se <em>menjaš.</em></h2>' +
        (l.length ? '<div class="zbun-niz">' + l.map(function (z, i) {
          return '<figure class="zbun-crtez"><img src="' + z.slika + '" alt="Crtež od ' + esc(datumTekst(z.datum)) + '"><figcaption>' + esc(datumTekst(z.datum)) + (i === l.length - 1 && l.length > 1 ? " · prvi" : "") + "</figcaption>" +
            '<details><summary>Šta je žbun rekao</summary>' + ZBUN_PITANJA.filter(function (q) { return z.odgovori && z.odgovori[q[0]]; }).map(function (q) { return '<p class="tiho"><strong>' + esc(q[1]) + "</strong><br>" + esc(z.odgovori[q[0]]) + "</p>"; }).join("") + "</details>" +
            '<label class="zbun-deli"><input type="checkbox" data-deli="' + esc(z.id) + '"' + (z.deli ? " checked" : "") + "> Milica može da vidi ovaj crtež</label></figure>";
        }).join("") + "</div>" : '<p class="tekst">Još nemaš crtež.</p>') +
        (moze ? '<a class="dugme obrub" href="#/zbun/novi" style="align-self:flex-start">' + (l.length ? "Nacrtaj svoj žbun ponovo" : "Nacrtaj svoj žbun") + "</a>"
          : '<p class="tiho">Sledeći crtež možeš da nacrtaš od ' + esc(datumTekst(sled)).replace(/\.$/, "") + ". Tri meseca je dovoljno da se vidi promena.</p>");
      el.querySelectorAll("[data-deli]").forEach(function (cb) {
        cb.addEventListener("change", function () { baza.deljenjeCrteza(isNaN(+cb.dataset.deli) ? cb.dataset.deli : +cb.dataset.deli, cb.checked).catch(function (e) { console.error(e); cb.checked = !cb.checked; }); });
      });
    }).catch(function (e) { console.error(e); el.innerHTML = '<div class="nadnaslov">Moj žbun kroz vreme</div><p class="tiho">Crteži trenutno nisu dostupni.</p>'; });
  }
  // Na početnoj strani: Miličina poruka (dok je ne pročita) i podsetnik posle tri meseca.
  function popuniPorukuMilice() {
    var el = document.getElementById("poruka-milice"); if (!el) return;
    baza.mojePoruke().then(function (l) {
      var p = (l || []).filter(function (x) { return !x.procitano; })[0];
      var h = "";
      if (p) h += '<section class="kartica poruka-milice"><img src="' + MILICA + '" alt=""><div><div class="nadnaslov">Milica ti piše</div>' +
        '<p class="posle-tekst" style="text-align:left">' + esc(p.tekst).replace(/\n/g, "<br>") + '</p><span class="potpis">Milica</span>' +
        '<button class="malo-dugme" id="poruka-procitana">Pročitao sam</button></div></section>';
      var z = LICNO.zbun, d = z && z.poslednji ? danaOd(z.poslednji) : null;
      if (z && z.izbor !== "bez" && d != null && d >= ZBUN_PONOVO_DANA) h += '<a class="kartica predlog" href="#/zbun/novi"><img src="slike/more/18.jpg" alt=""><span><span class="nadnaslov" style="font-size:10px">Prošla su tri meseca</span><span style="display:block;font-family:var(--serif);font-style:italic;font-size:20px;color:var(--ink)">Nacrtaj svoj žbun ponovo</span></span></a>';
      el.innerHTML = h;
      var b = document.getElementById("poruka-procitana");
      if (b) b.addEventListener("click", function () { baza.procitanaPoruka(p.id).catch(function (e) { console.error(e); }); el.querySelector(".poruka-milice").remove(); });
    }).catch(function (e) { console.error("poruke", e); });
  }

  /* ---------- Tekstovi: javni Blog i Kutak za čitanje ---------- */
  // Prazan red = novi pasus, "## " = podnaslov, "- " = stavka, **reč** = podebljano.
  function tekstUHtml(t) {
    return String(t || "").replace(/\r/g, "").split(/\n\s*\n/).map(function (blok) {
      blok = blok.trim(); if (!blok) return "";
      var linije = blok.split("\n");
      var fmt = function (s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"); };
      if (/^##\s/.test(blok) && linije.length === 1) return "<h2>" + fmt(blok.replace(/^##\s*/, "")) + "</h2>";
      if (linije.every(function (l) { return /^\s*-\s/.test(l); })) return "<ul>" + linije.map(function (l) { return "<li>" + fmt(l.replace(/^\s*-\s*/, "")) + "</li>"; }).join("") + "</ul>";
      return "<p>" + linije.map(fmt).join("<br>") + "</p>";
    }).join("");
  }
  function datumTekst(d) { try { return new Date(d).toLocaleDateString("sr-Latn-RS", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return ""; } }
  function vrhJavni() {
    if (korisnik) return zaglavlje('<a class="malo-dugme" href="#/">Prostor</a>');
    return '<header class="zaglavlje"><a class="logo" href="https://upoznajsebe.com/">Upoznaj Sebe</a><a class="malo-dugme" href="#/">Uđi u Prostor</a></header>';
  }
  function listaTekstova(lista, osnova, prazno) {
    if (!lista.length) return '<p class="tekst okvir" style="padding-top:12px">' + prazno + "</p>";
    return '<section class="okvir tekstovi-lista">' + lista.map(function (t) {
      return '<a class="tekst-kartica" href="#/' + osnova + "/" + esc(t.id) + '"><span class="modul-slika" style="' + pozadina(slikaTeksta(t)) + '"></span><h2>' + esc(bezKutka(t.naslov)) + "</h2>" +
        (t.sazetak ? '<p class="tekst">' + esc(bezKutka(t.sazetak)) + "</p>" : "") + '<span class="tiho">' + esc(datumTekst(t.datum)) + "</span></a>";
    }).join("") + "</section>";
  }
  function clanak(t, nazad, natpis) {
    return '<div class="vrh-slika" style="' + pozadina(slikaTeksta(t)) + '"><a class="krug-dugme belo" href="' + nazad + '" aria-label="Nazad: ' + natpis + '">' + ikona(IKONA.nazad, 20) + "</a></div>" +
      '<article class="okvir clanak"><span class="nadnaslov">' + esc(datumTekst(t.datum)) + " · " + minutaCitanja(t.telo) + " min čitanja</span><h1>" + naslovKraj(bezKutka(t.naslov)) + "</h1>" +
      (t.sazetak ? '<p class="clanak-uvod">' + esc(bezKutka(t.sazetak)) + "</p>" : "") + '<div class="clanak-telo">' + tekstUHtml(bezKutka(t.telo)) + "</div></article>";
  }
  function ekranBlog(id) {
    var kraj = korisnik ? meni("tekst") : "";
    var poziv = '<section class="okvir blog-poziv"><div class="nadnaslov">Prostor Upoznaj Sebe</div><h3>Pridruži nam se u Prostoru</h3>' +
      '<p class="tekst">Svakog meseca novi video, tekstovi i vežba, uz sve relaksacije, za ' + esc((ponudaZa("mesecna-soba") || {}).cena || "19 € mesečno") + '.</p><a class="dugme" href="#/ponuda/mesecna-soba">Saznaj više</a></section>';
    app.innerHTML = '<main class="ekran ponuda' + (korisnik ? "" : " bez-menija") + '">' + demoTraka() + vrhJavni() + '<p class="tiho okvir" style="padding-top:40px">Učitavam...</p></main>' + kraj;
    if (id) return baza.tekst(id).then(function (t) {
      if (!t) { location.hash = "#/blog"; return; }
      app.innerHTML = '<main class="ekran ponuda' + (korisnik ? "" : " bez-menija") + '">' + demoTraka() + vrhJavni() + clanak(t, "#/blog", "Svi tekstovi") + poziv + "</main>" + kraj;
    }).catch(greska);
    baza.tekstovi("blog").then(function (l) {
      app.innerHTML = '<main class="ekran ponuda' + (korisnik ? "" : " bez-menija") + '">' + demoTraka() + vrhJavni() +
        '<div class="okvir pozdrav"><div class="nadnaslov">Blog</div><h1>Tekstovi za <em>čitanje</em></h1><p class="tekst">O obrascima iz detinjstva, odnosima i tome kako da razumeš sebe.</p></div>' +
        listaTekstova(l, "blog", "Prvi tekstovi stižu uskoro.") + poziv + "</main>" + kraj;
    }).catch(greska);
  }
  function ekranCitanje(pristup, id) {
    var ima = pristup.indexOf("mesecna-soba") >= 0 || JE_UREDNIK;
    var vrh = '<main class="ekran citanje">' + demoTraka();
    if (!ima) {
      app.innerHTML = vrh + zaglavlje() + '<div class="okvir pozdrav"><h1>Tekstovi uz <em>pristup Prostoru</em></h1>' +
        '<p class="tekst">Ovde svakog meseca stižu tekstovi za pomoć i samopomoć. Otvaraju se uz mesečni pristup. Ono što si već kupio ostaje tvoje i bez njega.</p><a class="dugme strela" href="#/ponuda/mesecna-soba">Pogledaj pristup</a><a class="tihi-link" href="#/blog">Javni tekstovi na blogu</a></div></main>' + meni("tekst");
      return;
    }
    if (id) return baza.tekst(id).then(function (t) {
      if (!t) { location.hash = "#/citanje"; return; }
      var k = "tekst/" + t.id;
      app.innerHTML = vrh + clanak(t, "#/citanje", "Tekstovi") + '<div id="kraj-teksta"></div></main>' + meni("tekst");
      pratiCitanje(k);
    }).catch(greska);
    baza.tekstovi("kutak").then(function (l) {
      app.innerHTML = vrh + zaglavlje() + '<div class="okvir pozdrav"><h1>Za večeri kad želiš da <em>razumeš</em></h1>' +
        '<p class="tekst">Čitaj polako, i vrati se onom koji ti zatreba.</p></div>' +
        listaTekstova(l, "citanje", "Prvi tekstovi stižu uskoro.") + '<div class="okvir" style="margin-top:34px"><a class="podvuceno" href="#/blog">Javni tekstovi na blogu</a></div></main>' + meni("tekst");
    }).catch(greska);
  }

  /* ---------- ponuda: javne prodajne stranice ---------- */
  var OSNOVNI_REDOSLED = ["mesecna-soba", "koren", "povratak"];
  // Redosled i nove ponude čuvaju se u podešavanjima, pa ih vidi i posetilac koji nije prijavljen.
  function redosledPonude() {
    var l = (PODESAVANJA.redosledPonude || []).slice();
    OSNOVNI_REDOSLED.forEach(function (id) { if (l.indexOf(id) < 0) l.push(id); });
    Object.keys(PODESAVANJA.ponuda || {}).forEach(function (id) { if (l.indexOf(id) < 0) l.push(id); });
    return l.filter(function (id) { return !jeRelaksacija(id); });
  }
  function vidljivePonude() { return redosledPonude().map(function (id) { return ponudaZa(id); }).filter(function (o) { return o && !o.skrivena; }); }
  // Glavna cena je u dinarima, evro važi za kupce van Srbije (Polar prikazuje valutu prema zemlji kupca).
  // Menja se u Uređivanju; ako je dinarska cena prazna, prikazuje se samo evro.
  var DINARI = { koren: { cena: "26.900 RSD", rate: "4 × 7.050\u00a0RSD" }, povratak: { cena: "4.700 RSD mesečno", rate: "" }, "mesecna-soba": { cena: "2.250 RSD mesečno", rate: "" } };
  function ponudaZa(id, sirovo) {
    // Relaksacije se više ne prodaju posebno: njihova stranica vodi na pristup Prostoru.
    if (jeRelaksacija(id)) return ponudaZa("mesecna-soba", sirovo);
    var izmene = (PODESAVANJA.ponuda || {})[id] || {};
    var osnovno = (OSNOVNI.ponuda || {})[id] || ((PODESAVANJA.ponuda || {})[id] ? {} : null);
    if (!osnovno) return null;
    var o = {}; Object.keys(osnovno).forEach(function (k) { o[k] = osnovno[k]; });
    Object.keys(izmene).forEach(function (k) { if (izmene[k] !== "" && izmene[k] != null) o[k] = izmene[k]; });
    if (izmene.kupi !== undefined) o.kupi = izmene.kupi;
    if (izmene.kupiRate !== undefined) o.kupiRate = izmene.kupiRate;
    if (izmene.uplataRsd !== undefined) o.uplataRsd = izmene.uplataRsd;
    var p = program(id), b = S.biblioteka.filter(function (x) { return x.program === id; })[0];
    o.id = id; o.naziv = izmene.naziv || (p ? p.naziv : b ? b.naziv : id); o.slika = izmene.slika || (p ? p.slika : b ? b.slika : "slike/more/01.jpg");
    o.skrivena = !!izmene.skrivena;
    o.pretplata = /mese/i.test(o.cena || "");
    var din = DINARI[id] || {};
    o.cenaDin = izmene.cenaDin !== undefined ? izmene.cenaDin : din.cena || "";
    o.rateDin = izmene.rateDin !== undefined ? izmene.rateDin : din.rate || "";
    if (!sirovo && o.cenaDin) {
      o.cenaVan = (o.cena || "") + (o.cenaRate && o.rateDin ? " ili " + o.cenaRate : "");
      o.cena = o.cenaDin; o.cenaRate = o.rateDin;
    }
    return o;
  }
  function vrhPonude() {
    if (korisnik) return zaglavlje();
    return '<header class="zaglavlje"><a class="logo" href="#/ponuda">Upoznaj Sebe</a><a class="malo-dugme" href="#/">Uđi u Prostor</a></header>';
  }
  function ekranPonuda(pristup) {
    var stavke = vidljivePonude();
    var h = '<main class="ekran ponuda' + (korisnik ? "" : " bez-menija") + '">' + demoTraka() + vrhPonude() +
      '<div class="okvir pozdrav"><div class="nadnaslov">Prostor Upoznaj Sebe</div><h1>Pridruži <em>se.</em></h1>' +
      '<p class="tekst">Pristup Prostoru donosi video meseca, tekstove i sve relaksacije. Programe kupuješ posebno, i bez mesečnog pristupa. ' + (stavke.some(imaUplatnicu) ? "Plaćaš karticom ili uplatnicom" : "Plaćaš karticom") + ', a ulaziš preko mejla, bez lozinke.</p></div>' +
      '<section class="okvir ponuda-lista">' + stavke.map(function (o) {
        var imam = pristup.indexOf(o.id) >= 0;
        return '<a class="ponuda-kartica" href="#/ponuda/' + esc(o.id) + '"><img src="' + esc(o.slika) + '" alt=""><span class="ponuda-tekst">' +
          '<span class="ime">' + esc(o.naziv) + '</span><span class="tekst" style="font-size:15px">' + esc(o.podnaslov || "") + "</span>" +
          '<span class="cena">' + (imam ? "Već je tvoj" : esc(o.cena || "") + (o.cenaRate ? " ili " + esc(o.cenaRate) : "")) + "</span></span>" + STRELICA + "</a>";
      }).join("") + "</section>" +
      (korisnik ? "" : '<p class="tiho okvir" style="text-align:center;padding-top:28px">Već imaš program? <a href="#/">Uđi u Prostor</a></p>') +
      "</main>" + (korisnik ? meni("prog") : "");
    app.innerHTML = h;
  }
  function ekranPonudaJedna(o, pristup) {
    var imam = pristup.indexOf(o.id) >= 0;
    var otvori = program(o.id) ? "#/program/" + o.id : "#/biblioteka/" + o.id;
    var dobijas = String(o.dobijas || "").split(/\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var dugme = imam ? '<a class="dugme" href="' + otvori + '">Otvori, već je tvoj</a>'
      : prodajeSe(o) ? '<a class="dugme" href="#/placanje/' + esc(o.id) + '">Kupi</a>'
      : '<span class="dugme obrub" aria-disabled="true" style="opacity:.6;cursor:default">Uskoro</span>';
    app.innerHTML = '<main class="ekran ponuda' + (korisnik ? "" : " bez-menija") + '">' + demoTraka() + vrhPonude() +
      '<div class="ponuda-slika"><img src="' + esc(o.slika) + '" alt=""></div>' +
      '<div class="okvir pozdrav"><a class="malo-dugme" href="#/ponuda">← Svi programi</a><h1>' + esc(o.naziv) + "</h1>" +
      (o.podnaslov ? '<p class="tekst" style="font-family:var(--serif);font-style:italic;font-size:22px;color:var(--pl)">' + esc(o.podnaslov) + "</p>" : "") + "</div>" +
      '<div class="dve-kolone okvir"><div class="glavno kolona">' +
      (poljePonude(o, "uvod", "") ? '<section class="ponuda-uvod"><div class="nadnaslov">Reč od Milice</div><div class="video">' + videoOkvir(poljePonude(o, "uvod", ""), "Reč od Milice") + "</div></section>" : "") +
      (o.zaKoga ? '<section><div class="nadnaslov">Za koga je</div><p class="tekst">' + esc(o.zaKoga) + "</p></section>" : "") +
      (o.opis ? '<section><div class="nadnaslov">Kako izgleda</div><p class="tekst">' + esc(o.opis) + "</p></section>" : "") +
      (dobijas.length ? '<section><div class="nadnaslov">Šta dobijaš</div><ul class="ponuda-dobijas">' + dobijas.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></section>" : "") +
      htmlUtisaka(utisciPonude(o)) + htmlPitanja(poljePonude(o, "pitanja", osnovnaPitanja(o))) +
      '</div><aside class="strana kolona"><section class="ponuda-kupi">' +
      '<span class="cena-velika">' + esc(o.cena || "") + "</span>" + (o.cenaRate ? '<span class="tiho">ili ' + esc(o.cenaRate) + "</span>" : "") +
      (o.cenaVan ? '<span class="tiho">Van Srbije: ' + esc(o.cenaVan) + "</span>" : "") +
      (o.nacin ? '<p class="tiho">' + esc(o.nacin) + "</p>" : "") + dugme +
      (imam ? "" : '<ol class="ponuda-koraci"><li>' + (imaUplatnicu(o) ? "Biraš: karticom, ili uplatnicom iz Srbije." : "Plaćaš karticom preko sigurne stranice za plaćanje.") +
        "</li><li>" + (imaUplatnicu(o) ? "Karticom se pristup otvara odmah, a uplatnicom kad uplata legne." : "Za minut ti stiže mejl „Tvoj Prostor je otvoren“.") + "</li><li>Ulaziš preko mejla. Lozinka ti ne treba.</li></ol>" +
        (o.pretplata ? '<p class="tiho">Pretplatu otkazuješ kad želiš.</p>' : "")) +
      '<p class="tiho">Pitanja: <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + "</a></p></section></aside></div></main>" + (korisnik ? meni("prog") : "");
  }
  /* ---------- plaćanje: izbor između kartice (Polar) i uplatnice ----------
     #/placanje/<ponuda>        izbor načina plaćanja
     #/uplatnica/<ponuda>       ime i mejl
     #/uplatnica/<ponuda>/<br>  podaci za uplatu i QR kod
     Uplatnica se vidi tek kad su u Uređivanju upisani račun i iznos u dinarima. */
  function uplatnicaPod() { return PODESAVANJA.uplatnica || {}; }
  // "165-5574-12" ili 18 cifara u zapis od 18 cifara; prazno ako kontrolni broj nije ispravan.
  function racun18(t) {
    t = String(t || "").replace(/\s/g, "");
    var d = t.split("-"), c = "";
    if (d.length === 3 && /^\d{3}$/.test(d[0]) && /^\d{1,13}$/.test(d[1]) && /^\d{2}$/.test(d[2])) c = d[0] + d[1].padStart(13, "0") + d[2];
    else if (/^\d{18}$/.test(t)) c = t;
    if (!c) return "";
    var o = 0; for (var i = 0; i < c.length; i++) o = (o * 10 + +c[i]) % 97;
    return o === 1 ? c : "";
  }
  function racunIspis(c) { return c.slice(0, 3) + "-" + c.slice(3, 16) + "-" + c.slice(16); }
  function iznosRsd(t) {
    t = String(t || "").replace(/[^\d.,]/g, "");
    t = t.indexOf(",") >= 0 ? t.replace(/\./g, "").replace(",", ".") : t.replace(/\.(?=\d{3}(\D|$))/g, "");
    var n = Math.round(parseFloat(t) * 100) / 100; return n > 0 ? n : 0;
  }
  function rsdIspis(n) { var s = n.toFixed(2).split("."); return s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + s[1] + " RSD"; }
  function prodajeSe(o) { return !!(o.kupi || o.kupiRate); }
  function imaUplatnicu(o) { var u = uplatnicaPod(); return prodajeSe(o) && !!u.primalac && !!racun18(u.racun) && iznosRsd(o.uplataRsd) > 0; }
  function rokPristupa() { return uplatnicaPod().rok || "Pristup ti otvaram najkasnije jedan radni dan pošto uplata legne."; }
  function okvirPlacanja(o, nazad, naslov, uvod, telo) {
    app.innerHTML = '<main class="ekran ponuda placanje' + (korisnik ? "" : " bez-menija") + '">' + demoTraka() + vrhPonude() +
      '<div class="okvir pozdrav"><a class="malo-dugme" href="' + esc(nazad) + '">← Nazad</a><h1>' + naslov + "</h1>" + uvod + "</div>" +
      '<div class="okvir placanje-telo">' + telo + '<p class="tiho placanje-pitanja">Pitanja: <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + "</a></p></div></main>" + (korisnik ? meni("prog") : "");
  }
  function ekranPlacanje(o, pristup) {
    if (!prodajeSe(o) || pristup.indexOf(o.id) >= 0) { location.hash = "#/ponuda/" + o.id; return; }
    var upl = imaUplatnicu(o);
    var kartica = '<section class="kartica nacin"><h2>Karticom</h2><p class="tekst">Pristup dobijaš odmah. Za sve zemlje.</p>' +
      (o.kupi ? '<a class="dugme" href="' + esc(o.kupi) + '">Plati karticom · ' + esc(o.cena || "") + "</a>" : "") +
      (o.kupiRate ? '<a class="dugme' + (o.kupi ? " obrub" : "") + '" href="' + esc(o.kupiRate) + '">Karticom na rate · ' + esc(o.cenaRate || "") + "</a>" : "") +
      '<p class="tiho">Plaćanje ide preko Polara, međunarodne platforme za naplatu. Broj tvoje kartice ja ne vidim i ne čuvam.' + (o.pretplata ? " Otkazuješ kad želiš." : "") + (o.cenaVan ? " Van Srbije plaćaš u evrima: " + esc(o.cenaVan) + "." : "") + "</p>" +
      '<details class="vodic"><summary>Stranica je na engleskom. Šta gde upisuješ?</summary><dl>' +
      "<dt>Email</dt><dd>Tvoj mejl. Na njega stiže ulaz u Prostor.</dd>" +
      "<dt>Cardholder name</dt><dd>Ime i prezime kao na kartici.</dd>" +
      "<dt>Billing address</dt><dd>Prvo izaberi svoju državu, pa popuni ostalo što te pita.</dd>" +
      "<dt>Podaci sa kartice</dt><dd>Broj kartice, datum isteka i tri cifre sa poleđine.</dd></dl>" +
      '<p class="tiho">Na kraju klikneš na dugme na dnu stranice.</p></details></section>';
    var uplatnica = upl ? '<section class="kartica nacin"><h2>Uplatnicom ili QR kodom</h2><p class="tekst">Iz aplikacije svoje banke, u banci ili u pošti. Za uplate iz Srbije.</p>' +
      '<p class="nacin-iznos">' + esc(rsdIspis(iznosRsd(o.uplataRsd))) + (o.uplataOpis ? '<span class="tiho">' + esc(o.uplataOpis) + "</span>" : "") + "</p>" +
      '<a class="dugme obrub" href="#/uplatnica/' + esc(o.id) + '">Prikaži podatke za uplatu</a>' +
      '<p class="tiho">' + esc(rokPristupa()) + "</p></section>" : "";
    okvirPlacanja(o, "#/ponuda/" + o.id, upl ? "Kako želiš da <em>platiš?</em>" : "Još samo <em>plaćanje.</em>",
      '<p class="tekst">' + esc(o.naziv) + " · " + esc(o.cena || o.cenaRate || "") + (o.kupi && o.cenaRate ? " ili " + esc(o.cenaRate) : "") + "</p>", kartica + uplatnica);
  }
  var BREVO_OBRAZAC = /^https:\/\/[a-z0-9]+\.sibforms\.com\/serve\/[\w=-]+$/i;
  var UPLATA_KLJUC = "soba_uplatnica";
  function uplataCitaj() { try { return JSON.parse(sessionStorage.getItem(UPLATA_KLJUC)) || {}; } catch (_) { return {}; } }
  function noviPoziv() {
    var d = new Date(), dva = function (n) { return String(n).padStart(2, "0"); };
    return String(d.getFullYear()).slice(2) + dva(d.getMonth() + 1) + dva(d.getDate()) + String(Math.floor(1000 + Math.random() * 9000));
  }
  function ekranUplatnicaForma(o, pristup) {
    if (!imaUplatnicu(o) || pristup.indexOf(o.id) >= 0) { location.hash = "#/placanje/" + o.id; return; }
    var pre = uplataCitaj();
    okvirPlacanja(o, "#/placanje/" + o.id, "Na koji mejl da ti <em>otvorim pristup?</em>",
      '<p class="tekst">' + esc(o.naziv) + " · " + esc(rsdIspis(iznosRsd(o.uplataRsd))) + "</p>",
      '<form class="kartica nacin" id="uplata-forma" novalidate>' +
      '<div class="polje-ured"><label for="u-ime">Ime i prezime</label><input id="u-ime" type="text" autocomplete="name" value="' + esc(pre.ime || "") + '"></div>' +
      '<div class="polje-ured"><label for="u-mejl">Mejl</label><input id="u-mejl" type="email" inputmode="email" autocomplete="email" value="' + esc(pre.mejl || (korisnik && korisnik.email) || "") + '"></div>' +
      '<p class="javi greska" id="u-greska" role="alert"></p>' +
      '<button class="dugme" type="submit">Prikaži podatke za uplatu</button>' +
      '<p class="tiho">Ime i mejl koristim samo da prepoznam uplatu, pošaljem ti račun i otvorim pristup.</p></form>');
    document.getElementById("uplata-forma").addEventListener("submit", function (e) {
      e.preventDefault();
      var ime = vr("u-ime"), mejl = vr("u-mejl"), g = document.getElementById("u-greska");
      if (ime.length < 3) { g.textContent = "Upiši ime i prezime."; document.getElementById("u-ime").focus(); return; }
      if (!/^\S+@\S+\.\S+$/.test(mejl)) { g.textContent = "Proveri mejl, na njega ti stiže pristup."; document.getElementById("u-mejl").focus(); return; }
      var dug = e.target.querySelector("button"); dug.disabled = true; dug.textContent = "Pripremam podatke...";
      var poziv = noviPoziv(), z = { ponuda: o.id, poziv: poziv, ime: ime, mejl: mejl };
      var gotovo = function () { try { sessionStorage.setItem(UPLATA_KLJUC, JSON.stringify(z)); } catch (_) {} location.hash = "#/uplatnica/" + o.id + "/" + poziv; };
      // Brevo obrazac (isti put kao Mapa korena): kontakt ulazi u listu, a automatizacija šalje mejlove.
      var kuda = uplatnicaPod().brevo;
      if (DEMO || !BREVO_OBRAZAC.test(kuda || "")) return gotovo();
      var telo = new URLSearchParams();
      telo.append("EMAIL", mejl); telo.append("UPL_IME", ime); telo.append("UPL_PROGRAM", o.naziv);
      telo.append("UPL_IZNOS", rsdIspis(iznosRsd(o.uplataRsd))); telo.append("UPL_POZIV", poziv);
      telo.append("email_address_check", ""); telo.append("locale", "en");
      fetch(kuda, { method: "POST", mode: "no-cors", body: telo }).catch(function (err) { console.error(err); }).then(gotovo);
    });
  }
  function ucitajQr() {
    if (window.qrcode) return Promise.resolve();
    return new Promise(function (ok, ne) { var s = document.createElement("script"); s.src = "qrcode.js?v=1"; s.onload = ok; s.onerror = ne; document.head.appendChild(s); });
  }
  function ekranUplatnicaPodaci(o, pristup, poziv) {
    if (!/^\d{10}$/.test(poziv) || !imaUplatnicu(o)) { location.hash = "#/uplatnica/" + o.id; return; }
    var u = uplatnicaPod(), racun = racun18(u.racun), iznos = iznosRsd(o.uplataRsd), svrha = String(o.naziv).slice(0, 35), sifra = /^2\d\d$/.test(u.sifra || "") ? u.sifra : "221";
    var z = uplataCitaj(); if (z.poziv !== poziv) z = {};
    var red = function (ime, vrednost, kopija) {
      return '<div class="u-red"><div><span class="tiho">' + ime + "</span><strong>" + esc(vrednost) + "</strong></div>" +
        (kopija ? '<button type="button" class="malo-dugme" data-kopiraj="' + esc(kopija) + '" aria-label="Kopiraj: ' + ime.toLowerCase() + '">Kopiraj</button>' : "") + "</div>";
    };
    var pismo = [o.naziv, "", "Primalac: " + u.primalac, "Račun: " + racunIspis(racun), "Iznos: " + rsdIspis(iznos), "Svrha uplate: " + svrha, "Poziv na broj: " + poziv, "Šifra plaćanja: " + sifra].join("\n");
    okvirPlacanja(o, "#/placanje/" + o.id, "Podaci za <em>uplatu</em>",
      '<p class="tekst">' + esc(o.naziv) + (o.uplataOpis ? " · " + esc(o.uplataOpis) : "") + "</p>",
      '<section class="kartica nacin"><div class="qr-mesto" id="qr"></div>' +
      '<p class="tekst">Skeniraj kod u aplikaciji svoje banke. Ako si na telefonu, sačuvaj sliku koda i otvori je u aplikaciji, ili prepiši podatke ispod.</p>' +
      '<a class="dugme" id="qr-sacuvaj" hidden>Sačuvaj QR kod</a></section>' +
      '<section class="kartica nacin u-podaci">' + red("Primalac", u.primalac, u.primalac) + red("Broj računa", racunIspis(racun), racunIspis(racun)) +
      red("Iznos", rsdIspis(iznos), iznos.toFixed(2).replace(".", ",")) + red("Poziv na broj", poziv, poziv) + red("Svrha uplate", svrha, svrha) + red("Šifra plaćanja", sifra, "") +
      '<p class="tiho">Obavezno upiši poziv na broj. Po njemu znam da je uplata tvoja.</p>' +
      '<a class="podvuceno" href="mailto:' + encodeURIComponent(z.mejl || "") + "?subject=" + encodeURIComponent("Podaci za uplatu: " + o.naziv) + "&body=" + encodeURIComponent(pismo) + '">Pošalji sebi ove podatke na mejl</a></section>' +
      '<section class="nacin-dalje"><h2>Šta se dešava posle</h2><ol class="ponuda-koraci"><li>Uplata legne na račun.</li><li>' + esc(rokPristupa()) + "</li><li>Račun" + (z.mejl ? " ti stiže na " + esc(z.mejl) : " ti stiže na mejl") + ", a u Prostor ulaziš sa tim istim mejlom. Lozinka ti ne treba.</li></ol>" +
      ('<p class="tiho">Posle uplate mi pošalji potvrdu na <a href="mailto:' + esc(C.MEJL_PODRSKE) + "?subject=" + encodeURIComponent("Uplata " + poziv + " - " + o.naziv) + '">' + esc(C.MEJL_PODRSKE) + "</a>, da brže otvorim pristup.</p>") + "</section>");
    app.querySelectorAll("[data-kopiraj]").forEach(function (b) {
      b.addEventListener("click", function () {
        var ok = function () { b.textContent = "Kopirano"; setTimeout(function () { b.textContent = "Kopiraj"; }, 1800); };
        if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.kopiraj).then(ok).catch(function () { b.textContent = "Nije uspelo"; });
        else b.textContent = "Nije uspelo";
      });
    });
    ucitajQr().then(function () {
      var mesto = document.getElementById("qr"); if (!mesto) return;
      qrcode.stringToBytes = function (s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); };
      var q = qrcode(0, "M");
      q.addData(["K:PR", "V:01", "C:1", "R:" + racun, "N:" + String(u.primalac).slice(0, 70), "I:RSD" + iznos.toFixed(2).replace(".", ","), "SF:" + sifra, "S:" + svrha, "RO:00" + poziv].join("|"));
      q.make();
      var n = q.getModuleCount(), k = 10, rub = 4, p = document.createElement("canvas"), c = p.getContext("2d");
      p.width = p.height = (n + rub * 2) * k; c.fillStyle = "#fff"; c.fillRect(0, 0, p.width, p.height); c.fillStyle = "#000";
      for (var r = 0; r < n; r++) for (var s = 0; s < n; s++) if (q.isDark(r, s)) c.fillRect((s + rub) * k, (r + rub) * k, k, k);
      var url = p.toDataURL("image/png"), d = document.getElementById("qr-sacuvaj");
      mesto.innerHTML = '<img src="' + url + '" alt="QR kod za uplatu"><span class="tiho">NBS IPS QR</span>';
      d.href = url; d.download = "uplata-" + poziv + ".png"; d.hidden = false;
    }).catch(function () { var m = document.getElementById("qr"); if (m) m.innerHTML = '<p class="tiho">QR kod se nije učitao. Upiši podatke ispod.</p>'; });
  }
  function ekranHvala() {
    app.innerHTML = '<main class="ekran bez-menija">' + demoTraka() + vrhPonude() +
      '<div class="okvir" style="padding-top:56px;display:flex;flex-direction:column;gap:18px;max-width:560px">' +
      '<div class="nadnaslov">Uplata je prošla</div><h1>Hvala ti. <em>Tvoj Prostor se otvara.</em></h1>' +
      '<p class="tekst">Za minut ti na mejl stiže poruka „Tvoj Prostor je otvoren“. Klikni na dugme u njoj i ulaziš pravo unutra, lozinka ti ne treba.</p>' +
      '<p class="tiho">Ako mejl ne stigne za pet minuta, pogledaj u Promocije ili Spam. Ako ga ni tamo nema, piši na <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + "</a>.</p>" +
      (korisnik ? '<a class="dugme" href="#/">Idi u Prostor</a>' : "") + "</div></main>" + (korisnik ? meni("prog") : "");
  }

  function ekranZatvoreno(p) {
    app.innerHTML = '<main class="ekran">' + zaglavlje() + '<div class="okvir" style="padding-top:44px;display:flex;flex-direction:column;gap:18px">' +
      '<div class="nadnaslov">' + esc(p ? p.naziv : "Program") + "</div><h1>Ovo još <em>nije otvoreno</em></h1>" +
      '<p class="tekst">' + (clanstvo(p) ? "Ovo se otvara uz mesečni pristup Prostoru. Svakog meseca stiže novi video i tekstovi koje čitaš svojim tempom." : "Program nije otvoren na mejlu sa kojim si ušao.") +
      ' Ako si ga kupio sa drugim mejlom, odjavi se i uđi sa njim. Ako ne uspe, piši na <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + '</a>.</p>' +
      '<a class="dugme" href="#/ponuda/' + esc(p ? p.id : "") + '">Pogledaj program</a></div></main>' + meni("soba");
  }

  var pauzaPrikazana = {};
  function ekranModul(p, m, pristup, napredak) {
    if (pristup.indexOf(p.id) < 0) return ekranZatvoreno(p);
    if (zakljucan(p, m)) { location.hash = "#/program/" + p.id; return; }
    var kljuc = p.id + "/" + m.id, naVezbu = IDI_NA_VEZBU; IDI_NA_VEZBU = false;
    if (!pauzaPrikazana[kljuc] && !naVezbu) {
      app.innerHTML = '<main class="pauza"><div class="krug-okvir talasi-krug" aria-hidden="true"><canvas class="talasi-platno" id="dah-talasi"></canvas></div>' +
        '<div style="display:flex;flex-direction:column;gap:14px;align-items:center"><div class="nadnaslov">' + esc(oznaka(p, m)) + "</div>" +
        '<h1 style="font-size:44px">Pre nego što <em>počneš</em></h1><p class="tekst">Tri spora udaha. Udahni dok talas dolazi,<br>izdahni dok se povlači.<br>Spusti ramena. Ovde nema žurbe.</p></div>' +
        '<div style="width:100%;display:flex;flex-direction:column;gap:6px"><button class="dugme strela" id="spreman">Spreman sam</button><button class="tihi-link" id="preskoci">Preskoči</button></div></main>';
      var dalje = function () { pauzaPrikazana[kljuc] = true; ekranModul(p, m, pristup, napredak); window.scrollTo(0, 0); };
      document.getElementById("spreman").addEventListener("click", dalje);
      document.getElementById("preskoci").addEventListener("click", dalje);
      TALASI_RITAM = 1; talasi(document.getElementById("dah-talasi"));
      document.getElementById("spreman").focus();
      return;
    }
    var x = napredak[kljuc] || {}, clan = clanstvo(p);
    var i = p.moduli.indexOf(m), sledeci = p.moduli[i + 1];
    var sveska = (p.uzProgram || []).filter(function (u) { return /sveska|dnevnik/i.test(u.naziv) && link(u.link); })[0];
    var mapa = link(p.mapa), tv = tvojModul(p, m);
    var h = '<main class="ekran modul">' + demoTraka() + '<div class="okvir modul-vrh"><a class="krug-dugme belo" href="' + (clan ? "#/" : "#/program/" + p.id) + '" aria-label="Nazad">' + ikona(IKONA.nazad, 20) + '</a><span class="nadnaslov">' + esc(clan ? (m.mesec || "Ovog meseca") : p.naziv) + '</span><span class="krug-prazan"></span></div>' +
      '<div class="dve-kolone okvir"><div class="glavno kolona"><section aria-label="Video"><div class="video">' +
      (m.vimeo ? videoOkvir(m.vimeo, m.naziv, "vimeo") : '<span class="modul-slika" style="' + pozadina(ruzaSlika(kljuc)) + '"></span><div class="prazno">Video uskoro</div>') + "</div>" +
      '<p class="tiho" id="vreme" style="margin-top:10px">' + (x.gotovo ? "Odgledano" : x.pozicija ? "Nastavljaš od " + vreme(x.pozicija) : m.trajanje ? "Trajanje " + esc(m.trajanje) : "") + "</p></section>" +
      '<div class="modul-naslov">' + (clan ? "" : '<span class="nadnaslov">Modul ' + (i + 1) + " od " + p.moduli.length + "</span>") + "<h1>" + (clan ? naslovDva(m.naziv).replace("<br>", " ") : naslovKraj(m.naziv)) + "</h1>" + (m.podnaslov ? '<p class="tekst">' + esc(m.podnaslov) + "</p>" : "") + "</div>";
    if (tv) h += '<section class="tvoj-modul" aria-label="Tvoj modul"><div class="nadnaslov">Tvoj modul · ' + esc(tv.naziv) + '</div><p class="tekst">Ovaj modul je za tebe najvažniji. Zastani duže i ne žuri sa zadatkom.</p><ul class="lista-saveta">' +
      (tv.saveti || []).map(function (y) { return "<li>" + esc(y) + "</li>"; }).join("") + "</ul></section>";
    if (m.fantazija) h += '<section style="display:flex;flex-direction:column;gap:12px" aria-label="Vođena fantazija"><h2>Vođena <em>fantazija</em></h2><div class="video">' +
      videoOkvir(m.fantazija, "Vođena fantazija") + '</div><p class="tiho">Sedi ili lezi udobno. Slušaj kad imaš mir i niko te ne prekida.</p></section>';
    if (m.pismo) h += '<section class="pismo kartica" aria-label="Reč od Milice"><div class="glava"><img src="' + MILICA + '" alt="Milica Bilbija"><span><span class="nadnaslov">' + (clan ? esc(m.mesec || "Ovog meseca") : "Pre videa") + "</span><h3>Reč od Milice</h3></span></div>" + esc(m.pismo).split(/\n\s*\n/).map(function (t) { return '<p class="tekst">' + t.replace(/\n/g, "<br>") + "</p>"; }).join("") + '<span class="potpis">Milica</span></section>';
    h += '</div><aside class="strana kolona">';
    var sv = link(m.sveska) ? [link(m.sveska), "Radna sveska"] : sveska ? [link(sveska.link), sveska.naziv] : null;
    if (m.zadatak || m.pitanje) h += '<section class="zadatak" id="zadatak" aria-label="' + (clan ? "Vežba" : "Zadatak") + '"><div class="nadnaslov">' + (clan ? "Vežba ovog meseca" : "Zadatak za ovu nedelju") + "</div>" + (m.zadatak ? '<p class="tekst">' + esc(m.zadatak).replace(/\n/g, "<br>") + "</p>" : "") +
      (m.pitanje ? '<p class="zadatak-pitanje"><em>' + esc(m.pitanje) + "</em></p>" : "") + '<span class="zadatak-linkovi"><a class="podvuceno" href="#/dnevnik" id="u-dnevnik">Zapiši u dnevnik</a>' +
      (sv ? '<a class="podvuceno" href="' + esc(sv[0]) + '" target="_blank" rel="noopener">' + esc(sv[1]) + "</a>" : "") + (mapa ? '<a class="podvuceno" href="' + esc(mapa) + '" target="_blank" rel="noopener">Mapa pojmova</a>' : "") + "</span></section>";
    else if (sv || mapa) h += '<section class="zadatak-linkovi">' + (sv ? '<a class="podvuceno" href="' + esc(sv[0]) + '" target="_blank" rel="noopener">' + esc(sv[1]) + "</a>" : "") + (mapa ? '<a class="podvuceno" href="' + esc(mapa) + '" target="_blank" rel="noopener">Mapa pojmova</a>' : "") + "</section>";
    if (m.trebalo || m.recenica) h += '<section class="trebalo" aria-label="Šta ti je tada trebalo">' + (m.trebalo ? '<div class="nadnaslov">Šta ti je tada trebalo</div><p class="tekst">' + esc(m.trebalo) + "</p>" : "") + (m.recenica ? '<p class="recenica"><em>' + esc(m.recenica) + "</em></p>" : "") + "</section>";
    h += '<section class="modul-kraj">' +
      (x.gotovo ? '<p class="nadnaslov" style="justify-content:center">' + (clan ? "Pogledano" : "Modul je završen") + "</p>" + (sledeci && !clan && !zakljucan(p, sledeci) ? '<a class="dugme strela" href="#/modul/' + p.id + "/" + sledeci.id + '">Sledeći modul</a>' : "")
        : '<button class="dugme kvaka" id="gotovo">' + (clan ? "Pogledao sam" : "Završio sam modul") + "</button>") +
      '<a class="tihi-link" href="#/">Dosta za danas</a></section></aside></div></main>' + meni(clan ? "soba" : "prog");
    app.innerHTML = h;
    if (naVezbu) { var zd = document.getElementById("zadatak"); if (zd) zd.scrollIntoView({ block: "start" }); }
    var dg = document.getElementById("gotovo");
    if (dg) dg.addEventListener("click", function () {
      dg.disabled = true;
      RUZE[kljuc] = 1; sacuvajRuze(); posadi("modul/" + kljuc);
      baza.sacuvajNapredak(p.id, m.id, { gotovo: true }).then(function () { return new Promise(function (r) { setTimeout(r, 400); }); })
        .then(function () { if (m.posle || m.posleZvuk) porukaPosle(p, m); else location.hash = clan ? "#/" : "#/program/" + p.id; })
        .catch(function (e) { console.error(e); dg.disabled = false; });
    });
    var ud = document.getElementById("u-dnevnik");
    if (ud && m.pitanje) ud.addEventListener("click", function () { try { sessionStorage.setItem("soba_pitanje", m.pitanje); } catch (_) {} });
    var okvir = document.getElementById("vimeo");
    if (okvir && window.Vimeo) {
      var plejer = new Vimeo.Player(okvir), posl = 0;
      if (x.pozicija && !x.gotovo) plejer.setCurrentTime(x.pozicija).catch(function () {});
      plejer.on("timeupdate", function (d) {
        if (d.seconds - posl > 15 || d.seconds < posl) { posl = d.seconds; baza.sacuvajNapredak(p.id, m.id, { pozicija: Math.floor(d.seconds) }); }
      });
      plejer.on("pause", function (d) { baza.sacuvajNapredak(p.id, m.id, { pozicija: Math.floor(d.seconds) }); });
      plejer.on("ended", function () { baza.sacuvajNapredak(p.id, m.id, { gotovo: true, pozicija: 0 }); });
    }
  }

  function ekranDnevnik(stranice, otvorenaId) {
    var otvorena = stranice.filter(function (s) { return s.id === otvorenaId; })[0];
    var danasnja = stranice.filter(function (s) { return s.datum === danas(); })[0];
    var tr = otvorena || danasnja || { id: null, datum: danas(), tekst: "" };
    var ranije = stranice.filter(function (s) { return s.id !== tr.id && (s.tekst || "").trim(); });
    var pitanje = ""; try { pitanje = tr.datum === danas() ? sessionStorage.getItem("soba_pitanje") || "" : ""; } catch (_) {}
    var h = '<main class="ekran dnevnik">' + demoTraka() + zaglavlje() + '<div class="okvir pozdrav">' +
      '<div class="nadnaslov">Samo tvoj</div><h1 style="font-size:52px">Moj <em>dnevnik</em></h1>' +
      '<p class="tekst">Ovde nema zadataka ni pitanja. Piši šta god želiš da zabeležiš o sebi.</p></div>' +
      '<div class="dve-kolone"><section class="stranica" aria-label="Stranica dnevnika"><span class="datum">' + lepDatum(tr.datum) + "</span>" +
      (pitanje ? '<p class="dnevnik-pitanje">' + esc(pitanje) + "</p>" : "") + '<label for="stranica" class="vidljivo-citacu">Tvoja stranica</label><textarea id="stranica" placeholder="Počni gde god želiš...">' + esc(tr.tekst) + "</textarea>" +
      '<div style="display:flex;justify-content:space-between;align-items:center"><span class="tiho" id="stanje" role="status">' + (tr.tekst ? "Sačuvano" : "Čuva se samo od sebe") + "</span>" +
      (otvorena && otvorena.datum !== danas() ? '<a class="malo-dugme" style="color:var(--pl)" href="#/dnevnik">Današnja stranica</a>' : "") + "</div></section>";
    h += '<aside class="strana">' + karticaSecanja(staraStranica(stranice), true);
    if (ranije.length) h += '<section class="okvir blok" aria-label="Ranije stranice"><div class="nadnaslov">Ranije stranice</div>' +
      ranije.map(function (s) { return '<button class="unos" data-id="' + esc(s.id) + '"><span class="d">' + lepDatum(s.datum) + '</span><span class="t">' + esc(s.tekst) + "</span></button>"; }).join("") + "</section>";
    h += "</aside></div></main>" + meni("dnevnik");
    app.innerHTML = h;
    var polje = document.getElementById("stranica"), stanje = document.getElementById("stanje"), tajmer = null, cuvanje = Promise.resolve();
    polje.addEventListener("input", function () {
      stanje.textContent = "Pišeš...";
      clearTimeout(tajmer);
      tajmer = setTimeout(function () {
        tr.tekst = polje.value;
        cuvanje = cuvanje.then(function () { return baza.sacuvajStranicu(tr); }).then(function (s) { tr.id = s.id; stanje.textContent = "Sačuvano"; try { sessionStorage.removeItem("soba_pitanje"); } catch (_) {} })
          .catch(function (e) { console.error(e); stanje.textContent = "Nije sačuvano. Proveri internet."; });
      }, 900);
    });
    app.querySelectorAll(".unos").forEach(function (b) { b.addEventListener("click", function () { location.hash = "#/dnevnik/" + b.dataset.id; }); });
  }

  function ekranBiblioteka(pristup, otvoriId) {
    // Urednik vidi sve snimke (i one koje još niko nije kupio), da može da ih proveri.
    var b = S.biblioteka.filter(function (x) { return x.id === otvoriId && (JE_UREDNIK || pristup.indexOf(x.program) >= 0); })[0];
    if (!b) { location.hash = "#/programi"; return; }
    TALASI_RITAM = 0.3;
    app.innerHTML = '<main class="ekran biblioteka">' + demoTraka() + '<div class="vrh-talasi"><canvas class="talasi-platno" id="rel-talasi" aria-hidden="true"></canvas><a class="krug-dugme belo" href="#/programi" aria-label="Nazad">' + ikona(IKONA.nazad, 20) + "</a></div>" +
      '<section class="kartica preko-slike"><h1>' + naslovKraj(b.naziv) + "</h1>" + (b.opis ? '<p class="tekst">' + esc(b.opis) + "</p>" : "") + '<div class="video">' +
      (b.vimeo ? videoOkvir(b.vimeo, b.naziv) : '<div class="prazno">Snimak uskoro</div>') + '</div><p class="tiho">Slušaj sa slušalicama, u tišini, kad te niko ne prekida. Talasi idu dok snimak ide.</p>' +
      (link(b.pdf) ? '<a class="dugme obrub" href="' + esc(link(b.pdf)) + '" target="_blank" rel="noopener">Otvori uputstvo (PDF)</a>' : "") + (JE_UREDNIK && pristup.indexOf(b.program) < 0 ? '<p class="tiho">Vidiš kao urednik.</p>' : "") + "</section></main>" + meni("prog");
    talasi(document.getElementById("rel-talasi"));
    // YouTube i Drive ne javljaju kad snimak krene: talasi tada idu stalno, mirnim ritmom.
    var mozeDaJavi = b.vimeo && (jeFajl(b.vimeo) || !(driveId(b.vimeo) || youtubeId(b.vimeo)));
    if (!mozeDaJavi) TALASI_RITAM = 0.7;
  }

  /* ---------- Uređivanje (samo urednici) ---------- */
  var RIM = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"];
  var SLIKE = [["slike/more/01.jpg", "01 · Obala, pesak i žalfija"], ["slike/more/02.jpg", "02 · Obala odozgo, zalivčić"], ["slike/more/03.jpg", "03 · Zalazak nad morem"], ["slike/more/04.jpg", "04 · Obala sa strane"], ["slike/more/05.jpg", "05 · Zalazak u terakoti"], ["slike/more/06.jpg", "06 · Pena preko peska"], ["slike/more/07.jpg", "07 · Obala, uska pena"], ["slike/more/08.jpg", "08 · Pesak i talas pri dnu"], ["slike/more/09.jpg", "09 · Svetao horizont"], ["slike/more/10.jpg", "10 · Obala u uglu"], ["slike/more/11.jpg", "11 · Duboka voda i pena"], ["slike/more/12.jpg", "12 · Zalazak, topla svetlost"], ["slike/more/13.jpg", "13 · Horizont u taupe tonu"], ["slike/more/14.jpg", "14 · Obala, mnogo pene"], ["slike/more/15.jpg", "15 · Obala sa desne strane"], ["slike/more/16.jpg", "16 · Bledo jutro nad morem"], ["slike/more/17.jpg", "17 · Pesak i talas u uglu"], ["slike/more/18.jpg", "18 · Pesak gore, voda u uglu"], ["slike/more/19.jpg", "19 · Horizont u žalfiji"], ["slike/more/20.jpg", "20 · Široka pena"], ["slike/ruze/milica.jpg", "Milica"]];
  function nazivPrograma(id) { var p = PROGRAMI_SVI().filter(function (x) { return x.id === id; })[0]; return p ? p.naziv : id; }
  function polje(id, oznaka, vrednost, vrsta, pomoc) {
    var v = esc(vrednost == null ? "" : vrednost);
    var unos = vrsta === "dugo" ? '<textarea id="' + id + '" rows="4">' + v + "</textarea>"
      : '<input id="' + id + '" type="' + (vrsta || "text") + '" value="' + v + '">';
    return '<div class="polje-ured"><label for="' + id + '">' + oznaka + "</label>" + unos + (pomoc ? '<span class="tiho">' + pomoc + "</span>" : "") + "</div>";
  }
  function izbor(id, oznaka, opcije, izabrano) {
    return '<div class="polje-ured"><label for="' + id + '">' + oznaka + '</label><select id="' + id + '">' +
      opcije.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === izabrano ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></div>";
  }
  function vr(id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; }
  function poljeFajl(id, oznaka, vrednost, folder, prihvata, pomoc) {
    var info = jeFajl(vrednost) ? "Fajl je u Prostoru: " + imeFajla(vrednost) : (pomoc || "");
    return '<div class="polje-ured"><label for="' + id + '">' + oznaka + '</label><div class="fajl-red"><input id="' + id + '" type="text" value="' + esc(vrednost || "") + '">' +
      '<label class="dugme obrub fajl-dugme">Otpremi fajl<input type="file" accept="' + prihvata + '" data-za="' + id + '" data-folder="' + esc(folder) + '" hidden></label></div>' +
      '<span class="tiho" id="' + id + '-stanje">' + esc(info) + "</span></div>";
  }
  function povezOtpremanje(mesto) {
    mesto.querySelectorAll("input[type=file][data-za]").forEach(function (inp) {
      inp.addEventListener("change", function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        var st = document.getElementById(inp.dataset.za + "-stanje");
        inp.value = "";
        if (f.size > 50 * 1024 * 1024) { st.textContent = "Fajl je veći od 50 MB. Smanji ga ili video postavi na YouTube ili Vimeo."; return; }
        st.textContent = "Otpremam " + f.name + "... ne zatvaraj stranicu.";
        baza.otpremiFajl(f, inp.dataset.folder).then(function (pt) {
          document.getElementById(inp.dataset.za).value = "fajl:" + pt;
          st.textContent = "Otpremljeno: " + f.name + ". Sad klikni Sačuvaj.";
        }).catch(function (e) { console.error(e); st.textContent = "Nije otpremljeno: " + (e.message || e); });
      });
    });
  }
  function javi(tekst, greska) { var el = document.getElementById("javi"); if (el) { el.textContent = tekst; el.className = "javi" + (greska ? " greska" : ""); } }

  function ekranUredjivanje(tab) {
    var tabovi = [["pregled", "Pregled"], ["polaznici", "Polaznici"], ["kutak", "Mesec u Prostoru"], ["sadrzaj", "Programi"], ["biblioteka", "Biblioteka"], ["tekstovi", "Tekstovi"], ["naslovna", "Naslovna"], ["iskustvo", "Iskustvo"], ["zbunovi", "Žbunovi"], ["utisci", "Utisci"], ["ponuda", "Ponuda"], ["promocija", "Promocija"], ["kuponi", "Kuponi"]];
    app.innerHTML = '<main class="ekran ured">' + demoTraka() + zaglavlje() +
      '<div class="okvir pozdrav"><div class="nadnaslov">Samo za tebe</div><h1>Ure<em>đivanje</em></h1></div>' +
      '<nav class="ured-tabovi okvir" aria-label="Delovi uređivanja">' + tabovi.map(function (t) {
        return '<a href="#/uredjivanje/' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : "") + ">" + t[1] + "</a>"; }).join("") + "</nav>" +
      '<div class="okvir" id="ured-sadrzaj"><p class="tiho">Učitavam...</p></div><p id="javi" class="javi" role="status"></p></main>' + meni("ured");
    var mesto = document.getElementById("ured-sadrzaj");
    var f = { pregled: uredPregled, polaznici: uredPolaznici, kutak: uredKutak, sadrzaj: uredSadrzaj, biblioteka: uredBiblioteka, tekstovi: uredTekstovi, naslovna: uredNaslovna, iskustvo: uredIskustvo, zbunovi: uredZbunovi, utisci: uredUtisci, ponuda: uredPonuda, promocija: uredPromocija, kuponi: uredKuponi }[tab] || uredPregled;
    Promise.resolve(f(mesto)).catch(function (e) { console.error(e); mesto.innerHTML = '<div class="poruka">Nije učitano. Osveži stranicu.</div>'; });
  }

  function uredPregled(mesto) {
    return baza.pregled().then(function (redovi) {
      var aktivni = redovi.filter(function (x) { return x.aktivan; });
      var poProgramu = PROGRAMI_SVI().map(function (p) { return [p.naziv, aktivni.filter(function (x) { return x.program === p.id; }).length]; });
      var daleko = aktivni.filter(function (x) { return x.udaljava_se; });
      var ljudi = {}; aktivni.forEach(function (x) { ljudi[x.email] = 1; });
      mesto.innerHTML = '<div class="ured-brojevi"><div class="broj-kartica"><span class="tiho">Aktivni polaznici</span><strong>' + Object.keys(ljudi).length + "</strong></div>" +
        poProgramu.map(function (p) { return '<div class="broj-kartica"><span class="tiho">' + esc(p[0]) + "</span><strong>" + p[1] + "</strong></div>"; }).join("") + "</div>" +
        (daleko.length ? '<section class="ured-blok tiho-zlato"><div class="nadnaslov">Nisu ušli 14 dana</div><p class="tekst">Ako želiš, napiši im lično.</p>' +
          daleko.map(function (x) { return '<div class="ured-red"><span>' + esc(x.email) + '</span><span class="tiho">' + esc(nazivPrograma(x.program)) + "</span></div>"; }).join("") + "</section>" : "") +
        '<section class="ured-blok"><div class="nadnaslov">Svi polaznici</div>' + (redovi.length ? redovi.map(function (x) {
          return '<div class="ured-red"><span><strong>' + esc(x.email) + '</strong><br><span class="tiho">' + esc(nazivPrograma(x.program)) + (x.aktivan ? "" : " · zatvoren") + "</span></span>" +
            '<span class="tiho" style="text-align:right">' + (x.poslednja_aktivnost ? "Poslednji put " + lepDatum(String(x.poslednja_aktivnost).slice(0, 10)) : "Još nije ušao") +
            "<br>Odgledano modula: " + (x.odgledano_modula || 0) + "</span></div>";
        }).join("") : '<p class="tekst">Još nema polaznika.</p>') + "</section>" + '<div id="odgovori"></div>';
      baza.sviUpitnici().then(function (u) {
        var popunjeni = u.filter(function (x) { return x.odgovori && !x.odgovori.preskocio; });
        if (!popunjeni.length) return;
        var izvori = { instagram: "Instagram", preporuka: "Preporuka", sajt: "Sajt", drugo: "Drugo" };
        document.getElementById("odgovori").innerHTML = '<section class="ured-blok"><div class="nadnaslov">Odgovori pri prvom ulasku</div>' +
          popunjeni.map(function (x) {
            var o = x.odgovori;
            return '<div class="ured-red kolona-red"><span><strong>' + esc(o.ime || x.email) + '</strong> <span class="tiho">' + esc(x.email) + " · " + esc(izvori[o.izvor] || "") + " · " + lepDatum(String(x.napravljeno).slice(0, 10)).toLowerCase() + "</span></span>" +
              (o.dovodi ? '<span class="tekst" style="font-size:15px"><em>Šta ga dovodi:</em> ' + esc(o.dovodi) + "</span>" : "") +
              (o.promena ? '<span class="tekst" style="font-size:15px"><em>Šta želi da se promeni:</em> ' + esc(o.promena) + "</span>" : "") + "</div>";
          }).join("") + "</section>";
      }).catch(function (e) { console.error(e); });
    });
  }

  function mesecnaKontrola(x) {
    var p = program(x.program);
    if (!p || !p.mesecno || !x.aktivan) return "";
    var ukupno = p.moduli.length, n = x.uplate == null ? ukupno : Math.min(x.uplate, ukupno);
    var dugme = function (v, t, opis) { return '<button class="malo-dugme" style="border:1px solid var(--bd);min-width:36px;height:32px;padding:0;justify-content:center;font-size:16px;color:var(--pl)" data-uplate="' + v + '" data-mejl="' + esc(x.email) + '" data-prog="' + esc(x.program) + '" aria-label="' + opis + '">' + t + "</button>"; };
    return '<span class="tiho" style="display:inline-flex;align-items:center;gap:8px">Moduli ' + n + "/" + ukupno +
      (n > 1 ? dugme(n - 1, "−", "Zatvori jedan modul") : "") + (n < ukupno ? dugme(n + 1, "+", "Otvori sledeći modul") : "") +
      (x.izvor === "polar" ? " · otvara se sa uplatom" : "") + "</span>";
  }
  function uredPolaznici(mesto) {
    return baza.sviPristupi().then(function (sve) {
      var poMejlu = {}; sve.forEach(function (x) { (poMejlu[x.email] = poMejlu[x.email] || []).push(x); });
      mesto.innerHTML = '<section class="ured-blok forma-ured"><div class="nadnaslov">Otvori pristup</div>' +
        polje("novi-mejl", "Mejl polaznika", "", "email", "Isti mejl kojim je platio. Polaznik ulazi preko linka na taj mejl.") +
        '<fieldset class="polje-ured"><legend>Programi</legend>' + PROGRAMI_SVI().map(function (p) {
          return '<label class="cek"><input type="checkbox" name="prog" value="' + esc(p.id) + '"> ' + esc(p.naziv) + "</label>"; }).join("") + "</fieldset>" +
        polje("novi-uplate", "Koliko modula mu je otvoreno (prazno = svi)", "", "number", "Za one koji plaćaju na rate van Polara. Uz Koren i Povratak sebi automatski ide 6 meseci pristupa Prostoru i pristup na 3 godine.") +
        '<button class="dugme" id="dodaj">Otvori pristup</button></section>' +
        '<section class="ured-blok"><div class="nadnaslov">Polaznici i programi</div>' + (Object.keys(poMejlu).length ? Object.keys(poMejlu).map(function (m) {
          return '<div class="ured-red kolona-red"><strong>' + esc(m) + '</strong><div class="cipovi">' + poMejlu[m].map(function (x) {
            return '<button class="cip' + (x.aktivan ? " uklj" : "") + '" data-mejl="' + esc(x.email) + '" data-prog="' + esc(x.program) + '" data-akt="' + (x.aktivan ? 1 : 0) + '" aria-pressed="' + (x.aktivan ? "true" : "false") + '">' +
              esc(nazivPrograma(x.program)) + " · " + (x.aktivan ? "otvoreno" : "zatvoreno") + "</button>" + mesecnaKontrola(x); }).join("") + "</div></div>";
        }).join("") : '<p class="tekst">Još nema polaznika.</p>') + '<p class="tiho">Klik na program otvara ili zatvara pristup.</p></section>';
      document.getElementById("dodaj").addEventListener("click", function () {
        var mejl = vr("novi-mejl"); var progs = Array.prototype.map.call(document.querySelectorAll('input[name="prog"]:checked'), function (c) { return c.value; });
        if (!/^\S+@\S+\.\S+$/.test(mejl)) return javi("Upiši ispravan mejl.", true);
        if (!progs.length) return javi("Izaberi bar jedan program.", true);
        var upRaw = parseInt(vr("novi-uplate"), 10);
        var up = upRaw > 0 ? Math.min(upRaw, 99) : null;
        baza.dodajPristup(mejl, progs, up).then(function () { javi("Pristup je otvoren za " + mejl + "."); uredPolaznici(mesto); }).catch(function (e) { console.error(e); javi("Nije sačuvano.", true); });
      });
      mesto.querySelectorAll("[data-uplate]").forEach(function (b) {
        b.addEventListener("click", function () {
          var n = Math.max(1, parseInt(b.dataset.uplate, 10));
          baza.postaviUplate(b.dataset.mejl, b.dataset.prog, n).then(function () { javi("Otvoreno modula: " + n + "."); uredPolaznici(mesto); })
            .catch(function (e) { console.error(e); javi("Nije sačuvano.", true); });
        });
      });
      mesto.querySelectorAll(".cip").forEach(function (b) {
        b.addEventListener("click", function () {
          var novo = b.dataset.akt !== "1";
          baza.promeniPristup(b.dataset.mejl, b.dataset.prog, novo).then(function () { javi(novo ? "Pristup otvoren." : "Pristup zatvoren."); uredPolaznici(mesto); })
            .catch(function (e) { console.error(e); javi("Nije sačuvano.", true); });
        });
      });
    });
  }

  var izabraniProgram = null;
  function uredSadrzaj(mesto) {
    var kopija = JSON.parse(JSON.stringify(S));
    var p = kopija.programi.filter(function (x) { return x.id === izabraniProgram && !clanstvo(x); })[0] || kopija.programi.filter(function (x) { return !clanstvo(x); })[0];
    izabraniProgram = p.id;
    var sveska = (p.uzProgram || []).filter(function (u) { return /sveska|dnevnik/i.test(u.naziv); })[0];
    var polja = clanstvo(p) ? [["mesec", "Mesec", "text", "npr. Decembar 2026"], ["naziv", "Naslov meseca"], ["podnaslov", "Podnaslov"], ["vimeo", "Video (Vimeo ili YouTube)", "text", "Nalepi link sa Vimea ili YouTube-a (Unlisted)"], ["trajanje", "Trajanje", "text", "npr. 20 min"],
      ["pismo", "Tekst za ovaj mesec", "dugo", "Tekst za pomoć i istraživanje sebe. Prazan red pravi novi pasus."], ["zadatak", "Vežba za ovaj mesec", "dugo"]] : [["naziv", "Naziv modula"], ["podnaslov", "Podnaslov"], ["vimeo", "Video (Vimeo ili YouTube)", "text", "Nalepi link sa Vimea ili YouTube-a (Unlisted)"], ["trajanje", "Trajanje", "text", "npr. 24 min"],
      ["fantazija", "Vođena fantazija (Vimeo ili YouTube link)", "text", "Prazno = ovaj modul nema fantaziju"], ["sveska", "Radna sveska za ovaj modul (link do PDF-a)", "url"],
      ["pismo", "Tvoje pismo pre videa", "dugo"], ["zadatak", "Zadatak za ovu nedelju", "dugo"], ["trebalo", "Šta ti je tada trebalo", "dugo"], ["recenica", "Rečenica na kraju (postaje dozvola u bašti polaznika)", "text"],
      ["pitanje", "Pitanje za dnevnik (polaznik ga vidi uz modul i na vrhu dnevnika)", "dugo"], ["posle", "Tvoja poruka posle modula (vidi je kad klikne Odgledao sam)", "dugo"], ["posleZvuk", "Audio poruka posle modula"]];
    mesto.innerHTML = '<div class="cipovi" style="margin-bottom:24px">' + kopija.programi.filter(function (x) { return !clanstvo(x); }).map(function (x) {
        return '<button class="cip' + (x.id === p.id ? " uklj" : "") + '" data-izaberi="' + esc(x.id) + '">' + esc(x.naziv) + "</button>"; }).join("") + "</div>" +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Program</div>' +
      polje("p-naziv", "Naziv programa", p.naziv) + polje("p-kratko", "Kratak opis", p.kratko, "text", "Piše ispod naziva u Prostoru, npr. 9 modula") +
      polje("p-citat", "Citat u prostoriji", p.citat, "dugo") + polje("p-uvod", "Pismo pre početka (prva stvar koju polaznik vidi u programu)", p.uvod, "dugo") +
      poljeFajl("p-uvodpdf", "Pismo kao PDF (nije obavezno)", p.uvodPdf, p.id, "application/pdf", "Otpremi PDF ili nalepi link.") + polje("p-prodaja", "Link prodajne stranice (za one koji nemaju program)", p.prodaja, "url") + poljeFajl("p-sveska", "PDF za ceo program (Dnevnik korena ili radna sveska)", sveska ? sveska.link : "", p.id, "application/pdf", "Otpremi PDF ili nalepi link.") + "</section>" +
      '<section class="ured-blok"><div class="nadnaslov">' + (clanstvo(p) ? "Meseci" : "Moduli") + '</div>' + p.moduli.map(function (m, i) {
        return '<details class="modul-ured"' + (i === 0 ? "" : "") + "><summary><span class=\"broj\">" + esc(clanstvo(p) ? "" : m.rim) + "</span> " + esc((clanstvo(p) && m.mesec ? m.mesec + " · " : "") + m.naziv) + (m.vimeo ? "" : ' <span class="tiho">· bez videa</span>') + "</summary>" +
          '<div class="forma-ured">' + polja.map(function (pl) {
            if (pl[0] === "fantazija") return poljeFajl("m" + i + "-fantazija", "Vođena fantazija", m.fantazija, p.id, "audio/*", "Otpremi mp3 ili m4a, ili nalepi YouTube, Vimeo ili Drive link. Prazno = ovaj modul nema fantaziju.");
            if (pl[0] === "posleZvuk") return poljeFajl("m" + i + "-posleZvuk", "Audio poruka posle modula (nije obavezno)", m.posleZvuk, p.id, "audio/*", "Otpremi kratak audio od 20 do 60 sekundi ili nalepi link.");
            if (pl[0] === "sveska") return poljeFajl("m" + i + "-sveska", "Radna sveska za ovaj modul (PDF)", m.sveska, p.id, "application/pdf", "Otpremi PDF ili nalepi link.");
            return polje("m" + i + "-" + pl[0], pl[1], m[pl[0]], pl[2], pl[3]); }).join("") +
          '<button class="tihi-link ukloni" data-i="' + i + '">' + (clanstvo(p) ? "Ukloni ovaj mesec" : "Ukloni ovaj modul") + '</button></div></details>';
      }).join("") + '<button class="dugme obrub" id="novi-modul" style="margin-top:20px">' + (clanstvo(p) ? "Dodaj novi mesec" : "Dodaj modul") + '</button></section>' +
      '<div class="ured-sacuvaj"><button class="dugme" id="sacuvaj-sadrzaj">Sačuvaj sadržaj</button></div>';
    function procitaj() {
      p.naziv = vr("p-naziv") || p.naziv; p.kratko = vr("p-kratko"); p.citat = vr("p-citat"); p.uvod = vr("p-uvod"); p.uvodPdf = vr("p-uvodpdf"); p.prodaja = vr("p-prodaja");
      var link = vr("p-sveska");
      if (sveska) sveska.link = link;
      else if (link) { p.uzProgram = p.uzProgram || []; p.uzProgram.unshift({ naziv: p.id === "koren" ? "Dnevnik korena" : "Radna sveska", opis: "PDF", link: link }); }
      p.moduli.forEach(function (m, i) { polja.forEach(function (pl) { var el = document.getElementById("m" + i + "-" + pl[0]); if (el) m[pl[0]] = el.value.trim(); }); });
    }
    povezOtpremanje(mesto);
    mesto.querySelectorAll("[data-izaberi]").forEach(function (b) { b.addEventListener("click", function () { izabraniProgram = b.dataset.izaberi; uredSadrzaj(mesto); }); });
    document.getElementById("novi-modul").addEventListener("click", function () {
      procitaj(); var n = p.moduli.length;
      p.moduli.push({ id: String(n + 1).padStart(2, "0"), rim: RIM[n] || String(n + 1), mesec: "", naziv: clanstvo(p) ? "Novi mesec" : "Novi modul", podnaslov: "", vimeo: "", trajanje: "", pismo: "", zadatak: "", trebalo: "", recenica: "" });
      S = kopija; uredSadrzaj(mesto); javi((clanstvo(p) ? "Mesec je dodat." : "Modul je dodat.") + " Popuni ga i klikni Sačuvaj sadržaj.");
    });
    mesto.querySelectorAll(".ukloni").forEach(function (b) {
      b.addEventListener("click", function () {
        if (b.dataset.potvrda !== "1") { b.dataset.potvrda = "1"; b.textContent = "Klikni još jednom da ukloniš modul"; return; }
        procitaj(); p.moduli.splice(+b.dataset.i, 1);
        p.moduli.forEach(function (m, i) { m.rim = RIM[i] || String(i + 1); });
        S = kopija; uredSadrzaj(mesto); javi("Modul je uklonjen. Klikni Sačuvaj sadržaj da ostane tako.");
      });
    });
    document.getElementById("sacuvaj-sadrzaj").addEventListener("click", function () {
      procitaj();
      baza.sacuvajSadrzaj(kopija).then(function () { S = kopija; window.SOBA_SADRZAJ = S; javi("Sačuvano. Polaznici odmah vide promene."); })
        .catch(function (e) { console.error(e); javi("Nije sačuvano. Proveri internet i probaj ponovo.", true); });
    });
  }

  var izabraniTekst = null;
  function uredTekstovi(mesto) {
    baza.sviTekstovi().then(function (lista) {
      var t = lista.filter(function (x) { return x.id === izabraniTekst; })[0] ||
        { id: null, naslov: "", sazetak: "", telo: "", slika: "", vidljivost: "kutak", objavljeno: false, datum: new Date().toISOString() };
      mesto.innerHTML = '<p class="tiho" style="margin-bottom:20px">Blog čita svako, i bez prijave. Tekstove u Prostoru vide samo članovi.</p>' +
        '<div class="cipovi" style="margin-bottom:24px"><button class="cip' + (t.id ? "" : " uklj") + '" data-tekst="">+ Novi tekst</button>' + lista.map(function (x) {
          return '<button class="cip' + (x.id === t.id ? " uklj" : "") + '" data-tekst="' + esc(x.id) + '">' + esc(x.naslov || "Bez naslova") +
            ' <span class="tiho">· ' + (x.vidljivost === "blog" ? "Blog" : "Prostor") + (x.objavljeno ? "" : " · nacrt") + "</span></button>";
        }).join("") + "</div>" +
        '<section class="ured-blok forma-ured"><div class="nadnaslov">' + (t.id ? "Uredi tekst" : "Novi tekst") + "</div>" +
        polje("t-naslov", "Naslov", t.naslov) + polje("t-sazetak", "Kratak opis (vidi se u listi)", t.sazetak, "dugo") +
        izbor("t-gde", "Gde se objavljuje", [["kutak", "Tekstovi u Prostoru · samo članovi"], ["blog", "Blog · javno, čita svako"]], t.vidljivost) +
        izbor("t-slika", "Slika (nije obavezno)", [["", "Bez slike"]].concat(SLIKE), t.slika || "") +
        polje("t-telo", "Tekst", t.telo, "dugo", "Prazan red = novi pasus. ## na početku reda = podnaslov. - na početku reda = stavka. **reč** = podebljano.") +
        polje("t-datum", "Datum", String(t.datum || "").slice(0, 10), "date") +
        '<label class="potvrda-red"><input type="checkbox" id="t-objavljeno"' + (t.objavljeno ? " checked" : "") + "> Objavljeno (bez kvačice tekst je nacrt i vidiš ga samo ti)</label>" +
        '<div style="display:flex;gap:12px;flex-wrap:wrap"><button class="dugme" id="t-sacuvaj">Sačuvaj tekst</button>' +
        (t.id ? '<a class="dugme obrub" href="#/' + (t.vidljivost === "blog" ? "blog" : "citanje") + "/" + esc(t.id) + '" target="_blank" rel="noopener">Pogledaj</a><button class="tihi-link" id="t-obrisi">Obriši tekst</button>' : "") + "</div></section>";
      var polj = document.getElementById("t-telo"); if (polj) polj.rows = 18;
      mesto.querySelectorAll("[data-tekst]").forEach(function (b) { b.addEventListener("click", function () { izabraniTekst = b.dataset.tekst || null; uredTekstovi(mesto); }); });
      document.getElementById("t-sacuvaj").addEventListener("click", function () {
        var n = { id: t.id, naslov: vr("t-naslov"), sazetak: vr("t-sazetak"), telo: document.getElementById("t-telo").value, slika: vr("t-slika"), vidljivost: vr("t-gde"),
          objavljeno: document.getElementById("t-objavljeno").checked, datum: vr("t-datum") ? new Date(vr("t-datum") + "T12:00:00").toISOString() : new Date().toISOString() };
        if (!n.naslov) return javi("Upiši naslov.", true);
        baza.sacuvajTekst(n).then(function (s) { izabraniTekst = s.id; javi(n.objavljeno ? "Tekst je sačuvan i objavljen." : "Nacrt je sačuvan."); uredTekstovi(mesto); })
          .catch(function (e) { console.error(e); javi("Nije sačuvano: " + (e.message || e), true); });
      });
      var ob = document.getElementById("t-obrisi");
      if (ob) ob.addEventListener("click", function () {
        if (ob.dataset.potvrda !== "1") { ob.dataset.potvrda = "1"; ob.textContent = "Klikni još jednom da obrišeš"; return; }
        baza.obrisiTekst(t.id).then(function () { izabraniTekst = null; javi("Tekst je obrisan."); uredTekstovi(mesto); })
          .catch(function (e) { console.error(e); javi("Nije obrisano.", true); });
      });
    }).catch(function (e) { console.error(e); mesto.innerHTML = '<p class="tekst">Tekstovi nisu učitani. Da li je pokrenut tekstovi.sql u Supabase-u?</p>'; });
  }

  var VEZANO_ZA_KUPOVINU = ["relaksacija-novac"];
  function uredBiblioteka(mesto, radna) {
    var kopija = radna || JSON.parse(JSON.stringify(S));
    kopija.biblioteka = kopija.biblioteka || [];
    var opcijeP = PROGRAMI_SVI().map(function (x) { return [x.id, x.naziv]; });
    mesto.innerHTML = '<p class="tiho" style="margin-bottom:24px">Relaksacije i snimci u Biblioteci. Relaksaciju (snimak koji je sam svoj program) vide svi članovi Prostora i oni koji su je ranije kupili. Snimak vezan za program vide samo polaznici tog programa. Fajl do 50 MB (mp3, m4a ili PDF).</p>' +
      '<section class="ured-blok">' + kopija.biblioteka.map(function (b, i) {
        var vezano = VEZANO_ZA_KUPOVINU.indexOf(b.id) >= 0 || b.program === b.id;
        return '<details class="modul-ured"' + (kopija.biblioteka.length === 1 ? " open" : "") + '><summary>' + esc(b.naziv) + ' <span class="tiho">· ' + esc(nazivPrograma(b.program)) + (b.vimeo ? "" : " · bez snimka") + "</span></summary>" +
          '<div class="forma-ured">' + polje("b" + i + "-naziv", "Naziv", b.naziv) + polje("b" + i + "-opis", "Kratak opis", b.opis, "text", "Npr. Vođena fantazija · 18 min") +
          (vezano ? '<p class="tiho">Ovaj snimak dobija ko kupi ' + esc(nazivPrograma(b.program)) + '.</p>'
            : izbor("b" + i + "-program", "Ko ga vidi", opcijeP, b.program)) +
          poljeFajl("b" + i + "-snimak", "Snimak", b.vimeo, b.program, "audio/*,video/mp4", "Otpremi mp3 ili m4a, ili nalepi YouTube, Vimeo ili Drive link.") +
          poljeFajl("b" + i + "-pdf", "PDF uputstvo (nije obavezno)", b.pdf, b.program, "application/pdf", "") +
          izbor("b" + i + "-slika", "Slika", SLIKE, b.slika) +
          (vezano ? "" : '<button class="tihi-link ukloni" data-i="' + i + '">Ukloni ovaj snimak</button>') + "</div></details>";
      }).join("") + '<button class="dugme obrub" id="nova-stavka" style="margin-top:20px">Dodaj snimak</button></section>' +
      '<div class="ured-sacuvaj"><button class="dugme" id="sacuvaj-bib">Sačuvaj biblioteku</button></div>';
    povezOtpremanje(mesto);
    kopija.biblioteka.forEach(function (b, i) {
      var sel = document.getElementById("b" + i + "-program");
      if (sel) sel.addEventListener("change", function () {
        mesto.querySelectorAll('input[data-za="b' + i + '-snimak"], input[data-za="b' + i + '-pdf"]').forEach(function (x) { x.dataset.folder = sel.value; });
      });
    });
    function procitaj() {
      kopija.biblioteka.forEach(function (b, i) {
        b.naziv = vr("b" + i + "-naziv") || b.naziv; b.opis = vr("b" + i + "-opis");
        if (document.getElementById("b" + i + "-program")) b.program = vr("b" + i + "-program");
        b.vimeo = vr("b" + i + "-snimak"); b.pdf = vr("b" + i + "-pdf"); b.slika = vr("b" + i + "-slika") || b.slika;
      });
    }
    document.getElementById("nova-stavka").addEventListener("click", function () {
      procitaj();
      kopija.biblioteka.push({ id: "snimak-" + Date.now(), program: "koren", naziv: "Novi snimak", opis: "", vimeo: "", pdf: "", slika: "slike/more/17.jpg" });
      uredBiblioteka(mesto, kopija); javi("Snimak je dodat. Popuni ga i klikni Sačuvaj biblioteku.");
    });
    mesto.querySelectorAll(".ukloni").forEach(function (b) {
      b.addEventListener("click", function () {
        if (b.dataset.potvrda !== "1") { b.dataset.potvrda = "1"; b.textContent = "Klikni još jednom da ukloniš snimak"; return; }
        procitaj(); kopija.biblioteka.splice(+b.dataset.i, 1);
        uredBiblioteka(mesto, kopija); javi("Snimak je uklonjen. Klikni Sačuvaj biblioteku da ostane tako.");
      });
    });
    document.getElementById("sacuvaj-bib").addEventListener("click", function () {
      procitaj();
      var los = kopija.biblioteka.filter(function (b) {
        return [b.vimeo, b.pdf].some(function (v) { return jeFajl(v) && putanja(v).split("/")[0] !== b.program; });
      })[0];
      if (los) return javi("Fajl za „" + los.naziv + "“ je otpremljen za drugi program. Otpremi ga ponovo, pa sačuvaj.", true);
      baza.sacuvajSadrzaj(kopija).then(function () { S = kopija; window.SOBA_SADRZAJ = S; javi("Biblioteka je sačuvana. Polaznici odmah vide promene."); uredBiblioteka(mesto); })
        .catch(function (e) { console.error(e); javi("Nije sačuvano. Proveri internet i probaj ponovo.", true); });
    });
  }

  var MESECI_IME = ["Januar", "Februar", "Mart", "April", "Maj", "Jun", "Jul", "Avgust", "Septembar", "Oktobar", "Novembar", "Decembar"];
  function sledeciMesec(m) {
    var x = String(m || "").trim().split(/\s+/), i = MESECI_IME.indexOf(x[0]), g = parseInt(x[1], 10);
    if (i < 0 || !g) { var d = new Date(); return MESECI_IME[d.getMonth()] + " " + d.getFullYear(); }
    return i === 11 ? "Januar " + (g + 1) : MESECI_IME[i + 1] + " " + g;
  }
  function uredKutak(mesto, radna) {
    var kopija = radna || JSON.parse(JSON.stringify(S));
    var p = kopija.programi.filter(clanstvo)[0];
    if (!p) { mesto.innerHTML = '<p class="tekst">Nije pronađeno.</p>'; return; }
    var red = p.moduli.map(function (m, i) { return i; }).reverse(); // najnoviji gore
    mesto.innerHTML = '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:24px"><a class="dugme obrub" href="#/program/' + p.id + '" target="_blank" rel="noopener">Pogledaj kao član</a>' +
      '<a class="dugme obrub" href="#/uredjivanje/tekstovi">Tekstovi u Prostoru</a></div>' +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Vrh strane</div>' +
      polje("k-naslov", "Naslov", p.naslovKutka || "", "text", "Prazno = „Svakog meseca, malo bliže sebi.“") +
      polje("k-uvod", "Rečenica ispod naslova", p.uvodKutka || "", "dugo", "Prazno = „Jedan video, tekstovi i vežba. Ideš svojim tempom...“") +
      izbor("k-slika", "Slika na vrhu i na kartici meseca", SLIKE, p.slika) + "</section>" +
      '<section class="ured-blok"><div class="nadnaslov">Meseci</div><p class="tiho" style="margin:6px 0 14px">Najnoviji mesec je gore i njega članovi vide prvog. Mesec sa kvačicom „Nacrt“ vidiš samo ti, pa sledeći mesec možeš da pripremiš unapred.</p>' +
      red.map(function (i, k) {
        var m = p.moduli[i];
        return '<details class="modul-ured"' + (k === 0 ? " open" : "") + "><summary>" + esc(m.mesec || "Bez meseca") + " · " + esc(m.naziv || "") +
          (m.skriven ? ' <span class="tiho">· nacrt</span>' : "") + (m.vimeo ? "" : ' <span class="tiho">· bez videa</span>') + "</summary>" +
          '<div class="forma-ured">' +
          '<div class="dva-polja">' + polje("km" + i + "-mesec", "Mesec", m.mesec, "text", "Npr. Januar 2027") + polje("km" + i + "-trajanje", "Trajanje videa", m.trajanje, "text", "Npr. 12 min") + "</div>" +
          polje("km" + i + "-naziv", "Naslov meseca", m.naziv) + polje("km" + i + "-podnaslov", "Podnaslov", m.podnaslov) +
          polje("km" + i + "-vimeo", "Video (YouTube ili Vimeo link)", m.vimeo, "text", "YouTube: postavi kao Unlisted i nalepi link") +
          polje("km" + i + "-pismo", "Pismo meseca", m.pismo, "dugo", "Prazan red pravi novi pasus.") +
          polje("km" + i + "-zadatak", "Vežba meseca", m.zadatak, "dugo") +
          '<label class="potvrda-red"><input type="checkbox" id="km' + i + '-skriven"' + (m.skriven ? " checked" : "") + "> Nacrt (članovi još ne vide ovaj mesec)</label>" +
          '<button class="tihi-link ukloni" data-i="' + i + '">Ukloni ovaj mesec</button></div></details>';
      }).join("") +
      '<button class="dugme obrub" id="k-novi" style="margin-top:20px">+ Dodaj sledeći mesec</button></section>' +
      '<div class="ured-sacuvaj"><button class="dugme" id="k-sacuvaj">Sačuvaj</button></div>';
    mesto.querySelectorAll("textarea[id$='-pismo']").forEach(function (t) { t.rows = 12; });
    function procitaj() {
      p.naslovKutka = vr("k-naslov"); p.uvodKutka = vr("k-uvod"); p.slika = vr("k-slika") || p.slika;
      p.moduli.forEach(function (m, i) {
        ["mesec", "trajanje", "naziv", "podnaslov", "vimeo", "zadatak"].forEach(function (f) { var el = document.getElementById("km" + i + "-" + f); if (el) m[f] = el.value.trim(); });
        var pi = document.getElementById("km" + i + "-pismo"); if (pi) m.pismo = pi.value.trim();
        var sk = document.getElementById("km" + i + "-skriven"); if (sk) m.skriven = sk.checked;
      });
    }
    document.getElementById("k-novi").addEventListener("click", function () {
      procitaj();
      var posl = p.moduli[p.moduli.length - 1], n = p.moduli.length;
      p.moduli.push({ id: String(n + 1).padStart(2, "0"), rim: RIM[n] || String(n + 1), mesec: sledeciMesec(posl && posl.mesec), naziv: "", podnaslov: "", vimeo: "", trajanje: "", pismo: "", zadatak: "", trebalo: "", recenica: "", skriven: true });
      uredKutak(mesto, kopija); javi("Novi mesec je dodat kao nacrt. Popuni ga, skini kvačicu Nacrt kad bude spreman i klikni Sačuvaj.");
    });
    mesto.querySelectorAll(".ukloni").forEach(function (b) {
      b.addEventListener("click", function () {
        if (b.dataset.potvrda !== "1") { b.dataset.potvrda = "1"; b.textContent = "Klikni još jednom da ukloniš mesec"; return; }
        procitaj(); p.moduli.splice(+b.dataset.i, 1);
        p.moduli.forEach(function (m, i) { m.rim = RIM[i] || String(i + 1); });
        uredKutak(mesto, kopija); javi("Mesec je uklonjen. Klikni Sačuvaj da ostane tako.");
      });
    });
    document.getElementById("k-sacuvaj").addEventListener("click", function () {
      procitaj();
      baza.sacuvajSadrzaj(kopija).then(function () { S = kopija; window.SOBA_SADRZAJ = S; javi("Sačuvano. Članovi odmah vide promene."); uredKutak(mesto); })
        .catch(function (e) { console.error(e); javi("Nije sačuvano. Proveri internet i probaj ponovo.", true); });
    });
  }

  var izabranaPonuda = "koren";
  function uredPonuda(mesto) {
    var o = ponudaZa(izabranaPonuda, true) || ponudaZa("koren", true);
    var jeProg = !!program(o.id) && !clanstvo(program(o.id));
    mesto.innerHTML = '<div class="cipovi" style="margin-bottom:24px">' + redosledPonude().map(function (id) {
        var x = ponudaZa(id); if (!x) return "";
        return '<button class="cip' + (id === o.id ? " uklj" : "") + '" data-ponuda="' + esc(id) + '">' + esc(x.naziv) + (x.skrivena ? " (skriveno)" : "") + "</button>"; }).join("") +
      '<button class="cip" id="nova-ponuda">+ Nova ponuda</button></div>' +
      '<section class="ured-blok forma-ured" id="nova-forma" hidden><div class="nadnaslov">Nova ponuda</div>' +
      polje("np-naziv", "Naziv", "", "text", "Npr. Vođena fantazija: Granice") +
      izbor("np-vrsta", "Šta prodaješ", [["snimak", "Relaksacija ili vođena fantazija · otvorena svim članovima Prostora"], ["program", "Program sa modulima · 3 godine pristupa i 6 meseci pristupa Prostoru"]], "snimak") +
      izbor("np-slika", "Slika", SLIKE, "slike/more/17.jpg") +
      '<button class="dugme" id="np-napravi">Napravi ponudu</button></section>' +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Prodajna stranica: ' + esc(o.naziv) + "</div>" +
      '<p class="tiho">Ovo vidi svako, i ko nije kupio. <a href="#/ponuda/' + esc(o.id) + '" target="_blank" rel="noopener">Pogledaj stranicu</a></p>' +
      '<div class="polaris-kod"><strong>Kod ponude: ' + esc(o.id) + '</strong><br>U Polar-u, kod proizvoda, u Metadata dodaj <b>program</b> = <b>' + esc(o.id) + '</b>.' +
      (jeProg ? ' Za plaćanje na rate dodaj i <b>rate</b> = broj rata (npr. 4).' : "") + " Bez toga kupac ne dobija pristup.</div>" +
      polje("po-naziv", "Naziv na stranici", o.naziv) +
      izbor("po-slika", "Slika", SLIKE, o.slika) +
      '<label class="potvrda-red"><input type="checkbox" id="po-skrivena"' + (o.skrivena ? " checked" : "") + "> Sakrij sa stranice Pridruži se (stranica i dalje radi preko direktnog linka)</label>" +
      polje("po-kupi", "Link za kupovinu u celosti (Polar checkout link)", o.kupi, "url", "Polar → Products → Checkout Links. Dok su oba linka prazna, na dugmetu piše „Uskoro“.") +
      polje("po-cenadin", "Cena u celosti, dinari", o.cenaDin, "text", "Glavna cena na sajtu, npr. 26.900 RSD. Mora da bude ista kao dinarska cena u Polaru.") +
      polje("po-cena", "Cena u celosti, evri (za kupce van Srbije)", o.cena, "text", "Npr. 229 € ili 19 € mesečno") +
      polje("po-kupirate", "Link za kupovinu na rate (nije obavezno)", o.kupiRate, "url") +
      polje("po-ratedin", "Cena na rate, dinari (nije obavezno)", o.rateDin, "text", "Npr. 4 × 7.050 RSD") +
      polje("po-cenarate", "Cena na rate, evri (nije obavezno)", o.cenaRate, "text", "Npr. 4 × 60 €") +
      polje("po-uplatarsd", "Iznos uplatnicom u dinarima (nije obavezno)", o.uplataRsd, "text", "Npr. 26.900. Dok je prazno, uplatnica se ne nudi za ovu ponudu.") +
      polje("po-uplataopis", "Šta ta uplata pokriva", o.uplataOpis, "text", "Npr. ceo program odjednom, ili prva 3 modula.") +
      polje("po-nacin", "Kako se plaća", o.nacin, "text") +
      polje("po-podnaslov", "Podnaslov", o.podnaslov) +
      polje("po-zakoga", "Za koga je", o.zaKoga, "dugo") +
      polje("po-opis", "Kako izgleda", o.opis, "dugo") +
      polje("po-dobijas", "Šta dobijaš (svaki red jedna stavka)", o.dobijas, "dugo") +
      poljeFajl("po-uvod", "Tvoj uvod: video ili audio o ovom proizvodu", poljePonude(o, "uvod", ""), "ponuda", "audio/*", "Nalepi YouTube (Unlisted) ili Vimeo link za video. Audio (mp3, m4a) otpremi ovde. Stoji na vrhu stranice pod naslovom Reč od Milice.") +
      polje("po-utisci", "Utisci (svaki utisak odvojen praznim redom; poslednji red počinje crticom, npr. - Polaznica radionice)", utisciPonude(o), "dugo") +
      polje("po-pitanja", "Česta pitanja (pitanje u prvom redu, odgovor ispod, pa prazan red)", poljePonude(o, "pitanja", osnovnaPitanja(o)), "dugo") +
      '<button class="dugme" id="po-sacuvaj">Sačuvaj stranicu</button></section>' +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Uplatnica: podaci za uplatu</div>' +
      '<p class="tiho">Isti za sve ponude. Vidi ih svako ko izabere uplatnicu.</p>' +
      polje("up-primalac", "Primalac", uplatnicaPod().primalac, "text", "Naziv radnje tačno kao u banci.") +
      polje("up-racun", "Broj dinarskog računa", uplatnicaPod().racun, "text", "Sa crticama ili svih 18 cifara.") +
      polje("up-rok", "Kada otvaraš pristup", uplatnicaPod().rok || rokPristupa()) +
      polje("up-sifra", "Šifra plaćanja", uplatnicaPod().sifra || "221", "text", "Proveri sa knjigovođom.") +
      polje("up-brevo", "Adresa Brevo obrasca za uplatnicu", uplatnicaPod().brevo, "url", "Počinje sa https:// i sadrži sibforms.com/serve/. Preko nje kupac ulazi u Brevo listu. Dok je prazno, niko ne ulazi u Brevo.") +
      '<button class="dugme obrub" id="up-sacuvaj">Sačuvaj podatke za uplatu</button></section>';
    povezOtpremanje(mesto);
    mesto.querySelectorAll("[data-ponuda]").forEach(function (b) {
      b.addEventListener("click", function () { izabranaPonuda = b.dataset.ponuda; uredPonuda(mesto); });
    });
    document.getElementById("nova-ponuda").addEventListener("click", function () { document.getElementById("nova-forma").hidden = false; document.getElementById("np-naziv").focus(); });
    document.getElementById("np-napravi").addEventListener("click", function () {
      var naziv = vr("np-naziv"), vrsta = vr("np-vrsta"), slika = vr("np-slika");
      if (!naziv) return javi("Upiši naziv nove ponude.", true);
      var kod = naziv.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36) || "ponuda";
      var zauzeto = function (k) { return redosledPonude().indexOf(k) >= 0 || !!program(k) || S.biblioteka.some(function (b) { return b.id === k; }); };
      var baza0 = kod, n = 2; while (zauzeto(kod)) kod = baza0 + "-" + n++;
      var kopija = JSON.parse(JSON.stringify(S));
      if (vrsta === "program") kopija.programi.push({ id: kod, mesecno: true, naziv: naziv, kratko: "", slika: slika, naslovnaTekst: false, citat: "", uzProgram: [],
        moduli: [{ id: "01", rim: "I", naziv: "Prvi modul", podnaslov: "", vimeo: "", trajanje: "", pismo: "", zadatak: "", trebalo: "", recenica: "" }] });
      else kopija.biblioteka.push({ id: kod, program: kod, naziv: naziv, opis: "Vođena fantazija", vimeo: "", pdf: "", slika: slika });
      var sve = JSON.parse(JSON.stringify(PODESAVANJA.ponuda || {}));
      sve[kod] = { vrsta: vrsta, naziv: naziv, slika: slika, skrivena: true, kupi: "", kupiRate: "", cena: "", cenaRate: "",
        nacin: vrsta === "program" ? "Plaćaš odjednom ili na rate." : "Jednokratno. Slušaš kad god ti treba.", podnaslov: "", zaKoga: "", opis: "", dobijas: "" };
      var red = redosledPonude(); red.push(kod);
      baza.sacuvajSadrzaj(kopija)
        .then(function () { S = kopija; window.SOBA_SADRZAJ = S; return baza.sacuvajPodesavanje("ponuda", sve); })
        .then(function () { PODESAVANJA.ponuda = sve; return baza.sacuvajPodesavanje("redosledPonude", red); })
        .then(function () {
          PODESAVANJA.redosledPonude = red; izabranaPonuda = kod; uredPonuda(mesto);
          javi("Ponuda je napravljena i za sada je skrivena. Popuni stranicu, " + (vrsta === "program" ? "dodaj module u Sadržaju" : "otpremi snimak u Biblioteci") + ", nalepi Polar linkove i skini kvačicu Sakrij.");
        }).catch(function (e) { console.error(e); javi("Nije napravljeno. Proveri internet i probaj ponovo.", true); });
    });
    document.getElementById("up-sacuvaj").addEventListener("click", function () {
      var u = { primalac: vr("up-primalac"), racun: vr("up-racun"), rok: vr("up-rok"), sifra: vr("up-sifra"), brevo: vr("up-brevo") };
      if (u.racun && !racun18(u.racun)) return javi("Broj računa nije ispravan. Proveri cifre.", true);
      if (u.sifra && !/^2\d\d$/.test(u.sifra)) return javi("Šifra plaćanja ima tri cifre i počinje sa 2.", true);
      if (u.brevo && !BREVO_OBRAZAC.test(u.brevo)) return javi("Adresa Brevo obrasca nije ispravna. Treba da sadrži sibforms.com/serve/", true);
      baza.sacuvajPodesavanje("uplatnica", u).then(function () { PODESAVANJA.uplatnica = u; javi("Podaci za uplatu su sačuvani."); })
        .catch(function (e) { console.error(e); javi("Nije sačuvano.", true); });
    });
    document.getElementById("po-sacuvaj").addEventListener("click", function () {
      var sve = JSON.parse(JSON.stringify(PODESAVANJA.ponuda || {}));
      var ranije = sve[o.id] || {};
      sve[o.id] = { vrsta: ranije.vrsta, naziv: vr("po-naziv"), slika: vr("po-slika"), skrivena: document.getElementById("po-skrivena").checked, kupi: vr("po-kupi"), cena: vr("po-cena"), kupiRate: vr("po-kupirate"), cenaRate: vr("po-cenarate"), cenaDin: vr("po-cenadin"), rateDin: vr("po-ratedin"), uplataRsd: vr("po-uplatarsd"), uplataOpis: vr("po-uplataopis"), nacin: vr("po-nacin"), podnaslov: vr("po-podnaslov"), zaKoga: vr("po-zakoga"), opis: vr("po-opis"), dobijas: document.getElementById("po-dobijas").value.trim(),
        uvod: vr("po-uvod"), utisci: document.getElementById("po-utisci").value.trim(), utisciV: 1, pitanja: document.getElementById("po-pitanja").value.trim() };
      if (sve[o.id].uplataRsd && !iznosRsd(sve[o.id].uplataRsd)) return javi("Iznos u dinarima upiši kao broj, npr. 26.900", true);
      if ([sve[o.id].kupi, sve[o.id].kupiRate].some(function (l) { return l && !/^https:\/\//.test(l); })) return javi("Link za kupovinu mora da počinje sa https://", true);
      baza.sacuvajPodesavanje("ponuda", sve).then(function () { PODESAVANJA.ponuda = sve; javi("Stranica je sačuvana."); })
        .catch(function (e) { console.error(e); javi("Nije sačuvano.", true); });
    });
  }

  /* ---------- Uređivanje: Iskustvo (dobrodošlica, teme, Kako si danas, test korena) ---------- */
  function opcijePonuda() {
    return [["", "Ništa ne predlaži"]].concat(redosledPonude().map(function (id) { var o = ponudaZa(id); return [id, o ? o.naziv : id]; }));
  }
  // Žbunovi: crteži polaznika skupih programa koji su pristali da Milica vidi crtež.
  function uredZbunovi(mesto) {
    mesto.innerHTML = '<section class="ured-blok"><div class="nadnaslov">Žbunovi</div><p class="tiho">Ovde vidiš crteže polaznika Korena anksioznosti i Povratka sebi koji su pristali da ih vidiš. Tvoja poruka se polazniku pojavljuje na vrhu početne strane dok je ne pročita.</p><div id="zbunovi-lista"><p class="tiho">Učitavam...</p></div></section>';
    Promise.all([baza.sviCrtezi(), baza.sviPristupi().catch(function () { return []; }), baza.porukeUrednika().catch(function () { return []; })]).then(function (r) {
      var crtezi = r[0] || [], pristupi = r[1] || [], poruke = r[2] || [];
      var skupi = {}; pristupi.forEach(function (x) { if (x.aktivan !== false && ZBUN_SKUPI.indexOf(x.program) >= 0) (skupi[String(x.email || "").toLowerCase()] = skupi[String(x.email || "").toLowerCase()] || []).push(nazivPrograma(x.program)); });
      var po = {}; crtezi.forEach(function (z) { var k = z.user_id || z.email; (po[k] = po[k] || { user_id: z.user_id, email: z.email, l: [] }).l.push(z); });
      var ljudi = Object.keys(po).map(function (k) { return po[k]; }).filter(function (o) { return DEMO || skupi[String(o.email || "").toLowerCase()]; });
      ljudi.forEach(function (o) { o.l.sort(function (a, b) { return a.datum < b.datum ? -1 : 1; }); o.prvi = o.l[0].datum; o.poruke = poruke.filter(function (p) { return p.user_id === o.user_id; }); });
      ljudi.sort(function (a, b) { return a.prvi < b.prvi ? -1 : 1; });
      var el = document.getElementById("zbunovi-lista");
      if (!ljudi.length) { el.innerHTML = '<p class="tiho">Još nema podeljenih crteža.</p>'; return; }
      el.innerHTML = ljudi.map(function (o, i) {
        var meseci = Math.floor(danaOd(o.prvi) / 30), poslP = o.poruke[0];
        var oznaka = meseci >= 3 && (!poslP || danaOd(poslP.datum) > 80) ? '<span class="zbun-vreme-za">Vreme je za tvoju poruku</span>' : "";
        return '<details class="modul-ured zbun-osoba"' + (i === 0 ? " open" : "") + '><summary>' + esc(o.email || "Polaznik") + ' <span class="tiho">· ' + ((skupi[String(o.email || "").toLowerCase()] || []).length ? esc(skupi[String(o.email || "").toLowerCase()].join(", ")) + " · " : "") + "prvi crtež pre " + (meseci ? meseci + (meseci === 1 ? " mesec" : meseci < 5 ? " meseca" : " meseci") : danaOd(o.prvi) + " dana") + "</span>" + oznaka + "</summary>" +
          '<div class="zbun-niz">' + o.l.map(function (z) {
            return '<figure class="zbun-crtez"><img src="' + z.slika + '" alt=""><figcaption>' + esc(datumTekst(z.datum)) + (z.trajanje ? " · " + Math.round(z.trajanje / 6) / 10 + " min" : "") + "</figcaption>" +
              ZBUN_PITANJA.filter(function (q) { return z.odgovori && z.odgovori[q[0]]; }).map(function (q) { return '<p class="tiho"><strong>' + esc(q[1]) + "</strong><br>" + esc(z.odgovori[q[0]]) + "</p>"; }).join("") + "</figure>";
          }).join("") + "</div>" +
          (o.poruke.length ? '<div class="zbun-poruke"><p class="oznaka">Tvoje poruke</p>' + o.poruke.map(function (p) { return '<p class="tiho">' + esc(datumTekst(p.datum)) + (p.procitano ? " · pročitao" : " · još nije pročitao") + "<br>" + esc(p.tekst) + "</p>"; }).join("") + "</div>" : "") +
          '<div class="forma-ured" style="margin-top:14px">' + polje("zp-poruka-" + i, "Tvoja poruka (pojaviće mu se na početnoj strani)", "", "dugo") +
          '<button class="dugme" data-posalji="' + i + '" style="align-self:flex-start;width:auto;padding:16px 28px">Pošalji poruku</button></div></details>';
      }).join("");
      el.querySelectorAll("[data-posalji]").forEach(function (b) {
        b.addEventListener("click", function () {
          var i = +b.dataset.posalji, o = ljudi[i], t = document.getElementById("zp-poruka-" + i).value.trim();
          if (!t) { javi("Napiši poruku pre slanja.", true); return; }
          b.disabled = true; b.textContent = "Šaljem...";
          baza.posaljiPoruku(o.user_id, t).then(function () { javi("Poruka je poslata. Polaznik će je videti na početnoj strani."); uredZbunovi(mesto); })
            .catch(function (e) { console.error(e); b.disabled = false; b.textContent = "Pošalji poruku"; javi("Poruka nije poslata: " + ((e && e.message) || "greška"), true); });
        });
      });
    }).catch(function (e) { console.error(e); document.getElementById("zbunovi-lista").innerHTML = '<p class="tiho">Crteži nisu učitani. Proveri da li si pokrenula zbun.sql u Supabase-u.</p>'; });
  }

  // Utisci sa forme utisci.html (testeri i kupci): zbir na vrhu, pa svaki odgovor posebno.
  var UTISCI_PITANJA = [["ime", "Ime"], ["kupovina", "Kupovina"], ["sta_je_zbunilo", "Šta je zbunilo"], ["kartica", "Kasa tražila karticu"], ["ulaz", "Ušao preko mejla"], ["ulaz_problem", "Problem pri ulasku"],
    ["vecere", "Koliko večeri"], ["osetio_u_telu", "Šta je osetio u telu"], ["san", "Pomogla da zaspi (1-5)"], ["sta_bi_promenio", "Šta bi promenio"], ["cena", "Koliko bi platio"], ["dozvola", "Sme da se objavi"]];
  function uredUtisci(mesto) {
    mesto.innerHTML = '<section class="ured-blok"><div class="nadnaslov">Utisci</div><p class="tiho">Odgovori sa forme <a href="utisci.html" target="_blank">utisci.html</a>. Formu može da popuni svako ko ima link, a odgovore vidiš samo ti.</p><div id="utisci-lista"><p class="tiho">Učitavam...</p></div></section>';
    baza.sviUtisci().then(function (l) {
      var el = document.getElementById("utisci-lista");
      if (!l.length) { el.innerHTML = '<p class="tiho" style="margin-top:12px">Još nema utisaka.</p>'; return; }
      function broj(k) { var m = {}; l.forEach(function (u) { var v = (u.odgovori || {})[k]; if (v) m[v] = (m[v] || 0) + 1; }); return Object.keys(m).map(function (v) { return esc(v) + " <strong>" + m[v] + "</strong>"; }).join(" · ") || "-"; }
      var sanovi = l.map(function (u) { return +((u.odgovori || {}).san) || 0; }).filter(Boolean);
      var prosek = sanovi.length ? (sanovi.reduce(function (a, b) { return a + b; }, 0) / sanovi.length).toFixed(1).replace(".", ",") : "-";
      el.innerHTML = '<div class="utisci-zbir"><p><span class="oznaka">Odgovora</span><br><strong style="font-size:26px;font-family:var(--serif)">' + l.length + '</strong></p>' +
        '<p><span class="oznaka">Pomogla da zaspi, prosek</span><br><strong style="font-size:26px;font-family:var(--serif)">' + prosek + ' / 5</strong></p></div>' +
        '<p class="tiho"><strong>Kupovina:</strong> ' + broj("kupovina") + '</p><p class="tiho"><strong>Kasa tražila karticu:</strong> ' + broj("kartica") + '</p>' +
        '<p class="tiho"><strong>Koliko bi platili:</strong> ' + broj("cena") + '</p><p class="tiho"><strong>Dozvola za objavu:</strong> ' + broj("dozvola") + "</p>" +
        l.map(function (u) {
          var o = u.odgovori || {};
          return '<details class="modul-ured"><summary>' + esc(o.ime || "Bez imena") + ' <span class="tiho">· ' + esc(datumTekst(u.datum)) + (o.san ? " · san " + esc(o.san) + "/5" : "") + (o.dozvola === "Da" ? " · sme da se objavi" : "") + "</span></summary>" +
            UTISCI_PITANJA.filter(function (q) { return o[q[0]]; }).map(function (q) { return '<p class="tiho" style="margin-top:8px"><strong>' + q[1] + "</strong><br>" + esc(o[q[0]]).replace(/\n/g, "<br>") + "</p>"; }).join("") +
            (o.dozvola && o.dozvola !== "Ne" ? blokObjave(u, o) : '<p class="tiho" style="margin-top:12px">Ovaj utisak se ne objavljuje, osoba nije dala dozvolu.</p>') +
            '<button class="malo-dugme" data-obrisi="' + esc(String(u.id)) + '" style="margin-top:14px">Obriši ovaj odgovor</button></details>';
        }).join("");
      el.querySelectorAll("[data-objavi]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.dataset.objavi, tekst = document.getElementById("ob-tekst-" + id).value.trim().replace(/^[„"]|[”“"]$/g, ""), potpis = document.getElementById("ob-potpis-" + id).value.trim();
          var naPonudi = document.getElementById("ob-ponuda-" + id).checked, naSajtu = document.getElementById("ob-sajt-" + id).checked, ponudaId = vr("ob-gde-" + id);
          if (!tekst) { javi("Upiši tekst utiska.", true); return; }
          if (!naPonudi && !naSajtu) { javi("Štikliraj gde da se utisak vidi.", true); return; }
          b.disabled = true; b.textContent = "Objavljujem...";
          objaviUtisak(id, tekst, potpis, naPonudi ? ponudaId : null, naSajtu).then(function () { javi("Utisak je objavljen."); uredUtisci(mesto); })
            .catch(function (e) { console.error(e); b.disabled = false; b.textContent = "Objavi"; javi("Utisak nije objavljen: " + ((e && e.message) || "greška"), true); });
        });
      });
      el.querySelectorAll("[data-obrisi]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (!b.dataset.siguran) { b.dataset.siguran = "1"; b.textContent = "Sigurno? Klikni ponovo za brisanje"; return; }
          b.disabled = true;
          var id = b.dataset.obrisi, korak = objavljeno(id) ? skiniUtisak(id) : Promise.resolve();
          korak.then(function () { return baza.obrisiUtisak(isNaN(+id) ? id : +id); }).then(function () { javi("Odgovor je obrisan."); uredUtisci(mesto); })
            .catch(function (e) { console.error(e); b.disabled = false; javi("Odgovor nije obrisan: " + ((e && e.message) || "greška"), true); });
        });
      });
      el.querySelectorAll("[data-skini]").forEach(function (b) {
        b.addEventListener("click", function () { skiniUtisak(b.dataset.skini).then(function () { javi("Utisak je skinut."); uredUtisci(mesto); }).catch(function (e) { javi("Nije uspelo: " + ((e && e.message) || "greška"), true); }); });
      });
    }).catch(function (e) { console.error(e); document.getElementById("utisci-lista").innerHTML = '<p class="tiho">Utisci nisu učitani. Proveri da li si pokrenula utisci.sql u Supabase-u.</p>'; });
  }

  // Objavljivanje utisaka: na stranicu ponude u Prostoru (polje Utisci te ponude) i/ili na sajt (podešavanje utisciSajt).
  function objavljeno(id) {
    var o = (PODESAVANJA.objavljeniUtisci || {})[id];
    return o || null;
  }
  function blokObjave(u, o) {
    var id = String(u.id), ob = objavljeno(id);
    if (ob) return '<div class="objava-blok"><p class="tiho"><strong>Objavljeno</strong>' + (ob.ponuda ? " · na stranici: " + esc((ponudaZa(ob.ponuda) || {}).naziv || ob.ponuda) : "") + (ob.sajt ? " · na sajtu" : "") + '</p><blockquote>„' + esc(ob.tekst) + '“</blockquote><p class="tiho">' + esc(ob.potpis) + '</p><button class="malo-dugme" data-skini="' + esc(id) + '">Skini sa sajta i platforme</button></div>';
    var ponude = Object.keys(Object.assign({}, OSNOVNI.ponuda || {}, PODESAVANJA.ponuda || {})).map(function (k) { var p = ponudaZa(k); return p ? [k, p.naziv || k] : null; }).filter(Boolean);
    var gde = u.proizvod && ponude.some(function (x) { return x[0] === u.proizvod; }) ? u.proizvod : (ponude[0] || [""])[0];
    var predlog = o.osetio_u_telu || "";
    return '<div class="objava-blok forma-ured"><div class="nadnaslov" style="margin:0">Objavi kao utisak</div>' +
      (o.dozvola !== "Da" ? '<p class="tiho">Osoba je tražila da joj prvo pokažeš tekst pre objave.</p>' : "") +
      polje("ob-tekst-" + id, "Tekst utiska (možeš da ga skratiš ili spojiš odgovore)", predlog, "dugo") +
      izbor("ob-potpis-" + id, "Potpis", [["Polaznik", "Polaznik"], ["Polaznica", "Polaznica"], ["Polaznik Prostora", "Polaznik Prostora"], ["Polaznica Prostora", "Polaznica Prostora"]], "Polaznica") +
      '<label class="cek"><input type="checkbox" id="ob-ponuda-' + esc(id) + '" checked> Na stranici ponude u Prostoru</label>' +
      izbor("ob-gde-" + id, "Koja ponuda", ponude, gde) +
      '<label class="cek"><input type="checkbox" id="ob-sajt-' + esc(id) + '"> Na sajtu upoznajsebe.com, u delu Utisci</label>' +
      '<button class="dugme" data-objavi="' + esc(id) + '" style="align-self:flex-start;width:auto;padding:16px 28px">Objavi</button></div>';
  }
  function objaviUtisak(id, tekst, potpis, ponudaId, naSajtu) {
    var blok = "„" + tekst + "“\n- " + potpis;
    var sve = JSON.parse(JSON.stringify(PODESAVANJA.ponuda || {})), obj = JSON.parse(JSON.stringify(PODESAVANJA.objavljeniUtisci || {})), sajt = (PODESAVANJA.utisciSajt || []).slice();
    var koraci = Promise.resolve();
    if (ponudaId) {
      var o = ponudaZa(ponudaId) || { id: ponudaId }, staro = utisciPonude(o);
      sve[ponudaId] = sve[ponudaId] || {}; sve[ponudaId].utisci = blok + (staro ? "\n\n" + staro : ""); sve[ponudaId].utisciV = 1;
      koraci = koraci.then(function () { return baza.sacuvajPodesavanje("ponuda", sve); }).then(function () { PODESAVANJA.ponuda = sve; });
    }
    if (naSajtu) {
      sajt.unshift({ id: id, tekst: tekst, potpis: potpis });
      koraci = koraci.then(function () { return baza.sacuvajPodesavanje("utisciSajt", sajt); }).then(function () { PODESAVANJA.utisciSajt = sajt; });
    }
    obj[id] = { tekst: tekst, potpis: potpis, ponuda: ponudaId, sajt: !!naSajtu, blok: blok };
    return koraci.then(function () { return baza.sacuvajPodesavanje("objavljeniUtisci", obj); }).then(function () { PODESAVANJA.objavljeniUtisci = obj; });
  }
  function skiniUtisak(id) {
    var obj = JSON.parse(JSON.stringify(PODESAVANJA.objavljeniUtisci || {})), ob = obj[id]; if (!ob) return Promise.resolve();
    var koraci = Promise.resolve();
    if (ob.ponuda) {
      var sve = JSON.parse(JSON.stringify(PODESAVANJA.ponuda || {})), o = ponudaZa(ob.ponuda) || { id: ob.ponuda };
      var ostalo = blokovi(poljePonude(o, "utisci", "")).filter(function (b) { return b !== ob.blok; }).join("\n\n");
      sve[ob.ponuda] = sve[ob.ponuda] || {}; sve[ob.ponuda].utisci = ostalo;
      koraci = koraci.then(function () { return baza.sacuvajPodesavanje("ponuda", sve); }).then(function () { PODESAVANJA.ponuda = sve; });
    }
    if (ob.sajt) {
      var sajt = (PODESAVANJA.utisciSajt || []).filter(function (x) { return String(x.id) !== String(id); });
      koraci = koraci.then(function () { return baza.sacuvajPodesavanje("utisciSajt", sajt); }).then(function () { PODESAVANJA.utisciSajt = sajt; });
    }
    delete obj[id];
    return koraci.then(function () { return baza.sacuvajPodesavanje("objavljeniUtisci", obj); }).then(function () { PODESAVANJA.objavljeniUtisci = obj; });
  }

  function uredIskustvo(mesto) {
    var I = JSON.parse(JSON.stringify(iskustvo())), T = JSON.parse(JSON.stringify(testKorena()));
    var prog = S.programi.filter(function (x) { return x.id === T.program; })[0];
    var modOpc = prog ? prog.moduli.map(function (m) { return [m.id, "Modul " + brojM(m) + " · " + m.naziv]; }) : [];
    var ponOpc = opcijePonuda();
    // Predlog koji ima samo deo naziva (npr. "vidljiv") prevedi u pravi kod, da se vidi u izboru.
    function kod(x) { return nadjiPonudu(x) || ""; }
    mesto.innerHTML =
      '<section class="ured-blok" id="iskustvo-pregled"><div class="nadnaslov">Šta tvoje polaznike najviše muči</div><p class="tiho">Učitavam...</p></section>' +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Dobrodošlica</div><p class="tiho">Vidi je svaki polaznik na naslovnoj dok ne klikne „Hvala, idem dalje“. Ispred naslova sam dopiše njegovo ime.</p>' +
      polje("i-dob-naslov", "Naslov", I.dobrodoslica.naslov) +
      polje("i-dob-tekst", "Tekst", I.dobrodoslica.tekst, "dugo") +
      poljeFajl("i-dob-video", "Video ili audio dobrodošlice", I.dobrodoslica.video, "iskustvo", "audio/*", "Nalepi YouTube (Unlisted) ili Vimeo link za video. Audio (mp3, m4a) možeš da otpremiš ovde. Video ne otpremaj ovde, jer brzo troši besplatni prenos.") + "</section>" +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Šta ti je sada najvažnije? (teme)</div><p class="tiho">Polaznik bira jednu temu u upitniku ili na naslovnoj. Prema njoj mu na naslovnoj predlažeš ono što još nema.</p>' +
      I.teme.map(function (t, i) {
        return '<details class="modul-ured"><summary>' + esc(t.naziv) + '</summary><div class="forma-ured">' +
          polje("i-tema" + i + "-naziv", "Naziv teme", t.naziv) + izbor("i-tema" + i + "-ponuda", "Šta da mu predložim", ponOpc, kod(t.ponuda)) +
          polje("i-tema" + i + "-recenica", "Rečenica uz predlog", t.recenica, "dugo") + "</div></details>";
      }).join("") + "</section>" +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Kako si danas?</div><p class="tiho">Četiri odgovora na naslovnoj. Posle izbora polaznik vidi tvoj tekst i dugme. Link može biti npr. #/biblioteka, #/citanje, #/dnevnik ili #/program/koren.</p>' +
      I.stanja.map(function (s, i) {
        return '<details class="modul-ured"><summary>' + esc(s.naziv) + '</summary><div class="forma-ured">' +
          polje("i-st" + i + "-naziv", "Odgovor", s.naziv) + polje("i-st" + i + "-tekst", "Šta mu kažeš", s.tekst, "dugo") +
          polje("i-st" + i + "-dugme", "Natpis na dugmetu", s.dugme) + polje("i-st" + i + "-link", "Kuda vodi dugme", s.link) + "</div></details>";
      }).join("") + "</section>" +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Test korena</div><p class="tiho">Test je u programu ' + esc(prog ? prog.naziv : T.program) + '. Svaki koren ima tri rečenice u testu, modul na koji vodi i predlog za kupovinu ako polaznik to još nema. Svaki savet i svaka rečenica testa idu u poseban red.</p>' +
      T.koreni.map(function (r, i) {
        return '<details class="modul-ured"><summary>' + esc(r.naziv) + (prog ? ' <span class="tiho">· Modul ' + esc((prog.moduli.filter(function (m) { return m.id === r.modul; })[0] || {}).rim || "?") + "</span>" : "") + '</summary><div class="forma-ured">' +
          polje("i-k" + i + "-naziv", "Naziv korena", r.naziv) + izbor("i-k" + i + "-modul", "Vodi na modul", modOpc, r.modul) +
          polje("i-k" + i + "-opis", "Opis u rezultatu", r.opis, "dugo") + polje("i-k" + i + "-recenica", "Rečenica", r.recenica) +
          polje("i-k" + i + "-saveti", "Na šta da obrati pažnju (svaki savet u novom redu)", (r.saveti || []).join("\n"), "dugo") +
          polje("i-k" + i + "-tvrdnje", "Rečenice u testu (tačno tri, svaka u novom redu)", (r.tvrdnje || []).join("\n"), "dugo") +
          izbor("i-k" + i + "-preporuka", "Predlog uz ovaj koren", ponOpc, kod(r.preporuka)) + "</div></details>";
      }).join("") + "</section>" +
      '<div class="ured-sacuvaj"><button class="dugme" id="sacuvaj-iskustvo">Sačuvaj iskustvo</button></div>';
    povezOtpremanje(mesto);
    baza.pregledLicno().then(function (redovi) {
      var el = document.getElementById("iskustvo-pregled"); if (!el) return;
      function grupa(vrsta, naslov, ime) {
        var g = redovi.filter(function (x) { return x.vrsta === vrsta && x.vrednost; }).sort(function (a, b) { return b.broj - a.broj; });
        if (!g.length) return "";
        var uk = g.reduce(function (s, x) { return s + Number(x.broj); }, 0);
        return '<div style="margin-top:14px"><p class="tiho" style="margin-bottom:6px">' + naslov + " (" + uk + ")</p>" + g.map(function (x) {
          return '<div class="koren-traka"><span class="ime">' + esc(ime(x.vrednost)) + '</span><span class="pct">' + x.broj + '</span><div class="traka"><div class="sada" style="width:' + Math.round(x.broj / uk * 100) + '%"></div></div></div>';
        }).join("") + "</div>";
      }
      var h = grupa("tema", "Šta im je najvažnije", function (v) { var t = I.teme.filter(function (x) { return x.id === v; })[0]; return t ? t.naziv : v; }) +
        grupa("koren", "Najglasniji koren u testu", function (v) { var r = T.koreni.filter(function (x) { return x.id === v; })[0]; return r ? r.naziv : v; }) +
        grupa("stanje", "Kako su bili poslednjih 30 dana", function (v) { var s = I.stanja.filter(function (x) { return x.id === v; })[0]; return s ? s.naziv : v; });
      el.innerHTML = '<div class="nadnaslov">Šta tvoje polaznike najviše muči</div><p class="tiho">Samo brojevi, bez imena. Pojedinačne odgovore iz testa i dnevnika ne vidi niko osim polaznika.</p>' +
        (h || '<p class="tiho" style="margin-top:10px">Još nema odgovora.</p>');
    }).catch(function (e) {
      console.error(e); var el = document.getElementById("iskustvo-pregled");
      if (el) el.innerHTML = '<div class="nadnaslov">Šta tvoje polaznike najviše muči</div><p class="tiho">Pregled još ne radi. Pokreni licno.sql u Supabase-u.</p>';
    });
    document.getElementById("sacuvaj-iskustvo").addEventListener("click", function () {
      var linije = function (id) { return document.getElementById(id).value.split(/\n/).map(function (x) { return x.trim(); }).filter(Boolean); };
      var novo = {
        dobrodoslica: { naslov: vr("i-dob-naslov"), tekst: document.getElementById("i-dob-tekst").value.trim(), video: vr("i-dob-video") },
        teme: I.teme.map(function (t, i) { return { id: t.id, naziv: vr("i-tema" + i + "-naziv") || t.naziv, ponuda: vr("i-tema" + i + "-ponuda"), recenica: vr("i-tema" + i + "-recenica") }; }),
        stanja: I.stanja.map(function (s, i) { return { id: s.id, naziv: vr("i-st" + i + "-naziv") || s.naziv, tekst: vr("i-st" + i + "-tekst"), dugme: vr("i-st" + i + "-dugme"), link: vr("i-st" + i + "-link") }; })
      };
      var test = { program: T.program, koreni: T.koreni.map(function (r, i) {
        return { id: r.id, naziv: vr("i-k" + i + "-naziv") || r.naziv, modul: vr("i-k" + i + "-modul"), opis: vr("i-k" + i + "-opis"), recenica: vr("i-k" + i + "-recenica"),
          saveti: linije("i-k" + i + "-saveti"), tvrdnje: linije("i-k" + i + "-tvrdnje").slice(0, 3), preporuka: vr("i-k" + i + "-preporuka") };
      }) };
      var los = test.koreni.filter(function (r) { return r.tvrdnje.length !== 3; })[0];
      if (los) return javi("Koren „" + los.naziv + "“ mora da ima tačno tri rečenice u testu.", true);
      baza.sacuvajPodesavanje("iskustvo", novo).then(function () { PODESAVANJA.iskustvo = novo; return baza.sacuvajPodesavanje("testKorena", test); })
        .then(function () { PODESAVANJA.testKorena = test; javi("Sačuvano. Polaznici odmah vide promene."); })
        .catch(function (e) { console.error(e); javi("Nije sačuvano. Proveri internet i probaj ponovo.", true); });
    });
  }

  function uredNaslovna(mesto) {
    var n = PODESAVANJA.naslovna || {};
    mesto.innerHTML = '<section class="ured-blok forma-ured"><div class="nadnaslov">Početna Prostora</div>' +
      polje("n-recenica", "Rečenica ispod pozdrava", n.recenica || "Ne moraš danas sve. Dovoljan je jedan deo.") +
      polje("n-poruka", "Poruka meseca", n.poruka || "", "dugo", "Vide je svi polaznici ispod pozdrava. Ostavi prazno kad ne treba.") +
      '<button class="dugme" id="sacuvaj-naslovnu">Sačuvaj naslovnu</button></section>' +
      '';
    document.getElementById("sacuvaj-naslovnu").addEventListener("click", function () {
      var v = { recenica: vr("n-recenica"), poruka: vr("n-poruka") };
      baza.sacuvajPodesavanje("naslovna", v).then(function () { PODESAVANJA.naslovna = v; javi("Naslovna je sačuvana."); })
        .catch(function (e) { console.error(e); javi("Nije sačuvano.", true); });
    });
  }

  function uredPromocija(mesto) {
    return baza.promocije().then(function (lista) {
      var d = danas();
      var ciljne = [["svi", "Svi polaznici"]].concat(PROGRAMI_SVI().map(function (p) { return [p.id, "Samo oni koji nemaju: " + p.naziv]; }));
      var sutra14 = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
      mesto.innerHTML = '<section class="ured-blok forma-ured"><div class="nadnaslov">Nova promocija</div>' +
        polje("pr-naslov", "Naslov", "") + polje("pr-tekst", "Tekst", "", "dugo") +
        polje("pr-dugme", "Tekst na dugmetu", "Pogledaj") + polje("pr-link", "Link", "https://upoznajsebe.com/", "url", "Gde vodi dugme, npr. stranica programa ili plaćanje") +
        izbor("pr-slika", "Fotografija", SLIKE, "slike/more/20.jpg") +
        '<div class="dva-polja">' + polje("pr-od", "Od", d, "date") + polje("pr-do", "Do", sutra14, "date") + "</div>" +
        izbor("pr-ciljna", "Ko je vidi", ciljne, "svi") +
        '<button class="dugme" id="sacuvaj-promociju">Objavi promociju</button></section>' +
        '<section class="ured-blok"><div class="nadnaslov">Promocije</div>' + (lista.length ? lista.map(function (x) {
          var stanje = !x.aktivna ? "Ugašena" : x["do"] < d ? "Istekla" : x.od > d ? "Počinje " + lepDatum(x.od) : "Traje do " + lepDatum(x["do"]);
          return '<div class="ured-red kolona-red"><strong>' + esc(x.naslov) + '</strong><span class="tiho">' + stanje + " · " + esc((ciljne.filter(function (c) { return c[0] === x.ciljna; })[0] || ["", x.ciljna])[1]) + "</span>" +
            '<div class="cipovi">' + (x.aktivna ? '<button class="cip" data-ugasi="' + esc(x.id) + '">Ugasi</button>' : '<button class="cip" data-upali="' + esc(x.id) + '">Uključi ponovo</button>') +
            '<button class="cip" data-obrisi="' + esc(x.id) + '">Obriši</button></div></div>';
        }).join("") : '<p class="tekst">Još nema promocija.</p>') + "</section>";
      document.getElementById("sacuvaj-promociju").addEventListener("click", function () {
        var p = { naslov: vr("pr-naslov"), tekst: vr("pr-tekst"), dugme: vr("pr-dugme") || "Pogledaj", link: vr("pr-link"), slika: vr("pr-slika"), od: vr("pr-od"), "do": vr("pr-do"), ciljna: vr("pr-ciljna"), aktivna: true };
        if (!p.naslov) return javi("Upiši naslov promocije.", true);
        if (p["do"] < p.od) return javi("Datum završetka je pre početka.", true);
        baza.sacuvajPromociju(p).then(function () { javi("Promocija je objavljena."); uredPromocija(mesto); }).catch(function (e) { console.error(e); javi("Nije sačuvano.", true); });
      });
      function nadji(id) { return lista.filter(function (x) { return String(x.id) === id; })[0]; }
      mesto.querySelectorAll("[data-ugasi],[data-upali]").forEach(function (b) {
        b.addEventListener("click", function () {
          var x = nadji(b.dataset.ugasi || b.dataset.upali); x.aktivna = !!b.dataset.upali;
          baza.sacuvajPromociju(x).then(function () { javi(x.aktivna ? "Promocija je uključena." : "Promocija je ugašena."); uredPromocija(mesto); });
        });
      });
      mesto.querySelectorAll("[data-obrisi]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (b.dataset.potvrda !== "1") { b.dataset.potvrda = "1"; b.textContent = "Sigurno obriši"; return; }
          baza.obrisiPromociju(b.dataset.obrisi).then(function () { javi("Promocija je obrisana."); uredPromocija(mesto); });
        });
      });
    });
  }

  function kuponiPoziv(telo) {
    if (DEMO) {
      var k = citaj("soba_kuponi", [{ id: "d1", naziv: "Proba", kod: "PROBA", procenat: 100, trajanje: "once", istice: null, max: 1, iskorisceno: 1, programi: ["relaksacija-novac"] }]);
      if (telo.akcija === "napravi") { k.unshift({ id: "d" + Date.now(), naziv: telo.naziv || telo.kod, kod: telo.kod.toUpperCase(), procenat: +telo.procenat, trajanje: telo.trajanje, meseci: telo.meseci, istice: telo.istice || null, max: telo.max || null, iskorisceno: 0, programi: telo.programi }); pisi("soba_kuponi", k); }
      if (telo.akcija === "obrisi") { pisi("soba_kuponi", k.filter(function (x) { return x.id !== telo.id; })); }
      return Promise.resolve({ kuponi: citaj("soba_kuponi", k), ok: true });
    }
    return sb.functions.invoke("polar-kuponi", { body: telo }).then(function (r) {
      if (r.error) {
        var ctx = r.error.context;
        return (ctx && ctx.json ? ctx.json() : Promise.reject(r.error)).then(function (j) { throw new Error((j && j.greska) || "Greška"); });
      }
      if (r.data && r.data.greska) throw new Error(r.data.greska);
      return r.data;
    });
  }
  function opisTrajanja(k) {
    if (k.trajanje === "forever") return "na svaku uplatu";
    if (k.trajanje === "repeating") return (k.meseci || "?") + " mes.";
    return "jednom";
  }
  function uredKuponi(mesto) {
    mesto.innerHTML = '<section class="ured-blok forma-ured"><div class="nadnaslov">Novi kupon</div>' +
      polje("k-kod", "Kod koji kupac upisuje", "", "text", "Samo slova i brojevi, bez razmaka. Npr. DECEMBAR20") +
      polje("k-naziv", "Naziv za tebe (kupac ga ne vidi)", "", "text", "Npr. Decembarska akcija za Koren") +
      polje("k-procenat", "Popust u %", "20", "number") +
      izbor("k-trajanje", "Za pretplate (Povratak sebi, pristup Prostoru) popust važi", [["once", "samo prvu uplatu"], ["repeating", "nekoliko meseci"], ["forever", "na svaku uplatu"]], "once") +
      polje("k-meseci", "Koliko meseci (samo ako si izabrala nekoliko meseci)", "2", "number") +
      '<fieldset class="polje-ured"><legend>Za koje programe</legend>' + PROGRAMI_SVI().map(function (p) {
        return '<label class="cek"><input type="checkbox" name="k-prog" value="' + esc(p.id) + '"> ' + esc(p.naziv) + "</label>"; }).join("") +
      '<span class="tiho">Ništa štiklirano = važi za sve programe.</span></fieldset>' +
      polje("k-istice", "Važi do (nije obavezno)", "", "date") +
      polje("k-max", "Najviše korišćenja (nije obavezno)", "", "number", "Npr. 10 za prvih deset kupaca") +
      '<button class="dugme" id="k-napravi">Napravi kupon</button></section>' +
      '<section class="ured-blok"><div class="nadnaslov">Tvoji kuponi</div><div id="k-lista"><p class="tiho">Učitavam iz Polar-a…</p></div></section>';
    function lista() {
      kuponiPoziv({ akcija: "lista" }).then(function (r) {
        var k = r.kuponi || [];
        document.getElementById("k-lista").innerHTML = k.length ? k.map(function (x) {
          var istekao = x.istice && new Date(x.istice) < new Date();
          var potrosen = x.max && x.iskorisceno >= x.max;
          return '<div class="ured-red kolona-red"><div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap">' +
            '<strong style="letter-spacing:.12em;color:var(--pl)">' + esc(x.kod || "(bez koda)") + "</strong>" +
            '<span class="tiho">' + (istekao ? "istekao" : potrosen ? "potrošen" : "aktivan") + "</span></div>" +
            '<span class="tekst" style="font-size:14px">' + esc(x.naziv || "") + " · " + (x.procenat != null ? x.procenat + "%" : (x.iznos / 100) + " " + (x.valuta || "")) + " · " + opisTrajanja(x) +
            " · iskorišćen " + (x.iskorisceno || 0) + (x.max ? "/" + x.max : "") + "×" + (x.istice ? " · do " + lepDatum(String(x.istice).slice(0, 10)).toLowerCase() : "") +
            (x.programi && x.programi.length ? " · " + x.programi.map(nazivPrograma).join(", ") : " · svi programi") + "</span>" +
            '<button class="malo-dugme" data-obrisi-kupon="' + esc(x.id) + '" style="align-self:flex-start">Obriši</button></div>';
        }).join("") : '<p class="tekst">Još nema kupona.</p>';
        document.querySelectorAll("[data-obrisi-kupon]").forEach(function (b) {
          b.addEventListener("click", function () {
            if (b.dataset.potvrda !== "1") { b.dataset.potvrda = "1"; b.textContent = "Sigurno? Klikni još jednom"; return; }
            kuponiPoziv({ akcija: "obrisi", id: b.dataset.obrisiKupon }).then(function () { javi("Kupon je obrisan."); lista(); })
              .catch(function (e) { javi(e.message || "Nije obrisano.", true); });
          });
        });
      }).catch(function (e) {
        document.getElementById("k-lista").innerHTML = '<p class="tekst">' + esc(e.message || "Polar trenutno ne odgovara.") + "</p>";
      });
    }
    document.getElementById("k-napravi").addEventListener("click", function () {
      var b = this;
      var telo = { akcija: "napravi", kod: vr("k-kod"), naziv: vr("k-naziv"), procenat: vr("k-procenat"), trajanje: vr("k-trajanje"), meseci: vr("k-meseci"),
        programi: Array.prototype.map.call(document.querySelectorAll('input[name="k-prog"]:checked'), function (c) { return c.value; }),
        istice: vr("k-istice"), max: vr("k-max") };
      if (!/^[A-Za-z0-9]{3,}$/.test(telo.kod)) return javi("Kod: bar 3 slova ili broja, bez razmaka.", true);
      if (!(+telo.procenat >= 1 && +telo.procenat <= 100)) return javi("Popust mora biti između 1 i 100%.", true);
      b.disabled = true;
      kuponiPoziv(telo).then(function () { javi("Kupon " + telo.kod.toUpperCase() + " je napravljen."); document.getElementById("k-kod").value = ""; lista(); })
        .catch(function (e) { javi(e.message || "Kupon nije napravljen.", true); })
        .then(function () { b.disabled = false; });
    });
    lista();
  }

  /* ---------- usmeravanje ---------- */
  function prikazi() {
    var put = location.hash.replace(/^#\/?/, "").split("?")[0].split("/").filter(Boolean);
    if (put[0] === "blog") {
      window.scrollTo(0, 0);
      if (korisnik && !SADRZAJ_UCITAN) return pripremi().then(prikazi);
      return ekranBlog(put[1]);
    }
    if (["ponuda", "hvala", "placanje", "uplatnica"].indexOf(put[0]) >= 0) {
      window.scrollTo(0, 0);
      if (put[0] === "hvala") return ekranHvala();
      var nastavi = function (pristup) {
        var o = put[1] && ponudaZa(put[1]);
        if (o && put[0] === "placanje") return ekranPlacanje(o, pristup);
        if (o && put[0] === "uplatnica") return put[2] ? ekranUplatnicaPodaci(o, pristup, put[2]) : ekranUplatnicaForma(o, pristup);
        return o ? ekranPonudaJedna(o, pristup) : ekranPonuda(pristup);
      };
      if (!korisnik) return nastavi([]);
      if (!SADRZAJ_UCITAN) return pripremi().then(prikazi);
      return baza.pristup().then(function (r) { nastavi(prosiri(r)); }).catch(function () { nastavi([]); });
    }
    if (!korisnik) { SADRZAJ_UCITAN = false; JE_UREDNIK = false; var ck = kodCeka(); return ck ? ekranKod(ck.mejl) : ekranUlaz(); }
    if (!SADRZAJ_UCITAN) return pripremi().then(prikazi);
    // Upitnik: dok se proverava ili dok je na ekranu, ništa drugo ne sme da ga prekrije
    // (posle ulaska preko linka Supabase pozove prikazi više puta zaredom).
    if (UPITNIK_STANJE === "provera" || UPITNIK_STANJE === "prikazan") return;
    if (UPITNIK_STANJE === null) {
      UPITNIK_STANJE = "provera";
      return trebaUpitnik().then(function (treba) {
        if (!treba) { UPITNIK_STANJE = "gotovo"; return prikazi(); }
        UPITNIK_STANJE = "prikazan";
        ekranUpitnik(function () { UPITNIK_STANJE = "gotovo"; prikazi(); });
      });
    }
    if (ZBUN_STANJE === "prikazan") return;
    if (ZBUN_STANJE === null && trebaZbun()) {
      ZBUN_STANJE = "prikazan";
      return ekranZbunUvod(function () { ZBUN_STANJE = "gotovo"; location.hash = "#/"; prikazi(); });
    }
    if (MUZIKA.ima && MUZIKA.izbor === null && !JE_UREDNIK && !/^#\/(uredjivanje|zbun)/.test(location.hash)) return ekranMuzika(prikazi);
    var delovi = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    window.scrollTo(0, 0);
    if (delovi[0] === "zbun" && delovi[1] === "novi") {
      var z0 = LICNO.zbun, d0 = z0 && z0.poslednji ? danaOd(z0.poslednji) : null;
      if (d0 == null || d0 >= ZBUN_PONOVO_DANA || JE_UREDNIK) { ZBUN_STANJE = "prikazan"; return ekranZbunUvod(function () { ZBUN_STANJE = "gotovo"; location.hash = "#/dnevnik"; prikazi(); }, true); }
      location.hash = "#/dnevnik"; return;
    }
    if (delovi[0] === "uredjivanje") return JE_UREDNIK ? ekranUredjivanje(delovi[1] || "pregled") : (location.hash = "#/");
    if (delovi[0] === "dnevnik") return Promise.all([baza.dnevnik(), baza.pristup(), baza.napredak()]).then(function (r) { ekranDnevnik(r[0], delovi[1]); dnevnikLicno(prosiri(r[1]), r[2]); }).catch(greska);
    Promise.all([baza.pristup(), baza.napredak()]).then(function (r) {
      var pristup = prosiri(r[0]), napredak = r[1];
      if (delovi[0] === "program") { var p = program(delovi[1]); return p ? ekranProgram(p, pristup, napredak) : ekranSoba(pristup, napredak); }
      if (delovi[0] === "modul") {
        var pp = program(delovi[1]); var m = pp && pp.moduli.filter(function (x) { return x.id === delovi[2]; })[0];
        return m ? ekranModul(pp, m, pristup, napredak) : ekranSoba(pristup, napredak);
      }
      if (delovi[0] === "test-korena") return delovi[1] === "rezultat" ? ekranRezultatKorena(pristup) : ekranTestKorena(pristup);
      if (delovi[0] === "programi" || (delovi[0] === "biblioteka" && !delovi[1])) return ekranProgrami(pristup, napredak);
      if (delovi[0] === "biblioteka") return ekranBiblioteka(pristup, delovi[1]);
      if (delovi[0] === "basta") return ekranBasta(pristup, napredak);
      if (delovi[0] === "citanje") return ekranCitanje(pristup, delovi[1]);
      ekranSoba(pristup, napredak);
    }).catch(greska);
  }

  function pripremi() {
    return baza.podesavanja().then(function (p) { PODESAVANJA = osveziPodesavanja(p); }).catch(function () {})
      .then(function () {
        if (!korisnik || SADRZAJ_UCITAN) return;
        return Promise.all([baza.jeUrednik(), baza.ucitajSadrzaj()]).then(function (r) {
          JE_UREDNIK = r[0]; if (r[1] && r[1].programi) { S = dopuni(osveziSadrzaj(r[1])); window.SOBA_SADRZAJ = S; }
          SADRZAJ_UCITAN = true;
        }).catch(function (e) { console.error(e); SADRZAJ_UCITAN = true; }).then(ucitajLicno);
      });
  }

  window.addEventListener("hashchange", prikazi);
  // Prvo proveri da li muzika postoji, da bi izbor muzike mogao da se pojavi već na prvom ekranu.
  Promise.all([baza.init(), muzikaProvera()]).then(function (r) { return r[0]; }).then(pripremi).then(prikazi).catch(greska);
})();
