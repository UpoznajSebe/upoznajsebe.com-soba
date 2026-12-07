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
    return s;
  }
  // Ko ima Povratak sebi, ima i Kutak.
  var PRISTUP_INFO = {};
  // Kutak uz Koren i Povratak sebi stiže kao poseban red u bazi (6 meseci), pa ovde nema dodatnih pravila.
  function prosiri(pristup) { return (pristup || []).slice(); }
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
  function oznaka(p, m) { return clanstvo(p) ? (m.mesec || "Ovog meseca") : "Modul " + m.rim; }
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
  function pozdrav() { var h = new Date().getHours(); return h < 11 ? "jutro" : h < 18 ? "dan" : "veče"; }
  function vreme(s) { s = Math.floor(s || 0); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  var IKONA = {
    soba: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    dnevnik: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
    bib: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>',
    ured: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
  };
  function ikona(d, v) { return '<svg width="' + (v || 21) + '" height="' + (v || 21) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true">' + d + "</svg>"; }
  var STRELICA = '<svg class="strelica" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  /* ---------- baza ---------- */
  var baza = {
    init: function () {
      if (DEMO) { var m = citaj("soba_demo_mejl", null); korisnik = m ? { email: m } : null; return Promise.resolve(); }
      sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KLJUC);
      sb.auth.onAuthStateChange(function (_e, sesija) {
        var bio = !!korisnik; korisnik = sesija ? sesija.user : null;
        if (bio !== !!korisnik) prikazi();
      });
      return sb.auth.getSession().then(function (r) { korisnik = r.data.session ? r.data.session.user : null; });
    },
    prijava: function (mejl) {
      if (DEMO) { pisi("soba_demo_mejl", mejl); korisnik = { email: mejl }; return Promise.resolve({ demo: true }); }
      return sb.auth.signInWithOtp({ email: mejl, options: { emailRedirectTo: location.href.split("#")[0], shouldCreateUser: true } })
        .then(function (r) { if (r.error) throw r.error; return {}; });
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
        // 6 meseci Kutka na poklon; ako Kutak već postoji, ne diramo ga.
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
      { id: "teze", naziv: "Ne znam tačno, samo mi je teško", ponuda: "mesecna-soba", recenica: "Kutak ti svakog meseca donosi jedan video, tekst i vežbu, bez pritiska." }
    ],
    stanja: [
      { id: "napet", naziv: "Napeto mi je", tekst: "Pre bilo čega, spusti ramena i izdahni duže nego što udišeš, tri puta. Telo koje je napeto ne treba savet, treba da uspori.", dugme: "Otvori relaksaciju", link: "#/biblioteka" },
      { id: "umoran", naziv: "Umoran sam", tekst: "Danas ne moraš ništa da gledaš do kraja. Pročitaj jedan kratak tekst ili zapiši jednu rečenicu u dnevnik. I to se računa.", dugme: "Kutak za čitanje", link: "#/citanje" },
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
      opis: "Najjače se javlja deo tebe iz vremena prvog „ne”. Kad si se kao malo dete ljutio ili protivio, to je koštalo: ćutanjem, uvredom ili povlačenjem. Zaključio si da je bezbednije da pristaneš, pa danas kažeš „da” kad misliš „ne”, a ljutnja ostaje u telu.",
      saveti: ["Dok gledaš, primeti gde u telu osetiš ljutnju: vilica, stomak, glava.", "Seti se šta se kod vas dešavalo posle svađe. Ko je ćutao i koliko dugo.", "Zadatak sa jednim malim „ne” je za tebe najvažniji u celom programu."],
      recenica: "Mogu da se ne slažem, i da me i dalje vole.",
      tvrdnje: ["Kažem „da” kad mislim „ne”.", "Kad je neko nezadovoljan mnome, ne mogu da se smirim dok se to ne popravi.", "Ljutnju progutam, pa me zaboli glava ili stomak."] },
    { id: "snag", naziv: "Koren sopstvene snage", modul: "05", preporuka: "mesecna-soba",
      opis: "Najjače se javlja deo tebe iz vremena kad je mašta bila najjača. Strah tada nije imao kome da se preda, pa je mašta naučila da unapred gradi najgore, da bi dete bilo spremno. Danas za deset minuta kašnjenja odigraš ceo katastrofični film.",
      saveti: ["Primeti da li si se u detinjstvu osećao krivim za stvari koje nisu bile tvoje.", "Obrati pažnju na deo o tome šta su odrasli radili sa tvojim strahovima.", "U zadatku ne preskači dobar ishod. Upravo njega tvoja mašta ne ume da napiše."],
      recenica: "Hajde da pogledamo zajedno.",
      tvrdnje: ["Kad neko kasni ili se ne javlja, u glavi već vidim najgori ishod.", "Pitanja „šta ako” se vrte i kad znam da je sve u redu.", "Kad nešto krene loše, prvo pomislim da sam ja kriv."] },
    { id: "gres", naziv: "Koren greške", modul: "06", preporuka: "relaksacija-za-rad-na-vidljivosti",
      opis: "Najjače se javlja deo tebe iz školskih godina. Pažnja i toplina su tada najčešće stizale uz uspeh, a greška je donosila stid. Zaključio si da vrediš koliko postigneš. Zato posle uspeha osećaš olakšanje umesto radosti, a odmor ti je sumnjiv.",
      saveti: ["Zapiši doslovno reči koje čuješ u glavi posle greške i seti se čije su.", "Primeti šta se u tebi dešava dok gledaš scenu sa četvorkom iz matematike.", "Popodne bez ičeg korisnog biće ti teže nego što misliš. To je znak da je zadatak pogodio pravo mesto."],
      recenica: "Vredan sam i kad ništa ne uradim.",
      tvrdnje: ["Posle uspeha osećam olakšanje, a ne radost.", "Posle greške mi je glas u glavi strog, stroži od bilo koga oko mene.", "Kad se odmaram, osećam da nešto propuštam."] },
    { id: "prip", naziv: "Koren pripadanja", modul: "07", preporuka: "relaksacija-novac",
      opis: "Najjače se javlja deo tebe iz tinejdžerskih godina. Kući je tada trebala tvoja snaga, pa si brinuo o drugima umesto da odrastaš. Odlazak od kuće nosi krivicu, a briga o drugima postala je način da pripadaš.",
      saveti: ["Dok gledaš, napravi spisak svega što si u tim godinama radio, a nije bio tvoj posao.", "Primeti krivicu koja se javi kad zamisliš da kažeš porodici „ne mogu”.", "Pismo tinejdžeru sa fotografije piši polako, u više navrata ako treba."],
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
    if (!x) return null; if (ponudaZa(x)) return x;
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
      '<p class="tiho">Pre ' + daniOd(s.datum) + " dana si zapisao:</p><blockquote>„" + esc(skrati(s.tekst, 220)) + '”</blockquote>' +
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
    return '<section class="dobrodoslica" id="dobrodoslica" aria-label="Dobrodošlica"><div class="glava"><img src="slike/milica.jpg" alt="Milica Bilbija"><span><span class="nadnaslov" style="font-size:10px">Dobrodošlica</span>' +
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
      (m ? '<p class="tiho" style="letter-spacing:.2em;text-transform:uppercase;font-size:11px;color:var(--go)">Modul ' + esc(m.rim) + " · " + esc(m.naziv) + "</p>" : "") +
      '<p class="tekst">' + esc(lead.opis) + "</p>" + (lead.recenica ? '<p class="recenica-velika">„' + esc(lead.recenica) + "”</p>" : "") + "</div>";
    if (max <= 2) h += '<div class="okvir"><p class="poruka-meseca">Nijedan koren se kod tebe trenutno ne javlja jako. Gledaj module redom i u dnevnik upisuj trenutke kad telo ipak odreaguje. Često se koren pokaže tek kad scena iz modula pogodi pravo mesto.</p></div>';
    else if (izj.length > 1) h += '<div class="okvir"><p class="poruka-meseca">Kod tebe su podjednako glasni: ' + izj.map(function (x) { return x.r.naziv; }).join(" i ") + ". To se često dešava, jer se periodi odrastanja nastavljaju jedan na drugi. Kreni od ranijeg, jer kasniji koren obično raste iz njega.</p></div>";
    h += '<section class="okvir blok"><div class="nadnaslov">Na šta da obratiš pažnju dok gledaš</div><ul class="lista-saveta">' +
      (lead.saveti || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      (m ? '<p class="tiho">Gledaj sve module redom, od prvog. Na Modulu ' + esc(m.rim) + " zastani duže, pogledaj ga dva puta i ne žuri sa zadatkom. U programu je označen kao tvoj modul.</p>" : "") + "</section>";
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
      '<p class="tekst">Kratak test od tri minuta pokazuje na koji modul da zastaneš duže. Rezultat vidiš samo ti.</p><a class="dugme" href="#/test-korena">Uradi test</a></section>';
    var r = korenPo(t.vodeci), m = r && p.moduli.filter(function (x) { return x.id === r.modul; })[0];
    if (sve && (LICNO.testovi || []).length < 2) return '<section class="okvir test-poziv"><div class="nadnaslov">Prošao si ceo program</div><h3>Uradi test još jednom</h3>' +
      '<p class="tekst">Uporedi sa prvim rezultatom, koren po koren. Promena se često vidi tek kad se stavi jedno pored drugog.</p><a class="dugme" href="#/test-korena">Ponovi test</a></section>';
    return '<a class="okvir test-poziv mali" href="#/test-korena/rezultat"><span class="nadnaslov">Tvoj koren</span><span class="ime">' + esc(r ? r.naziv : "") + (m ? " · Modul " + esc(m.rim) : "") + "</span>" +
      (r && r.recenica ? '<span class="tiho" style="font-family:var(--serif);font-style:italic;font-size:18px;color:var(--pl)">„' + esc(r.recenica) + "”</span>" : "") + "</a>";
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
      '<img src="slike/milica.jpg" alt="Milica Bilbija" class="posle-foto"><div class="nadnaslov">Posle modula ' + esc(m.rim) + "</div>" +
      (m.posle ? '<p class="posle-tekst">' + esc(m.posle) + "</p>" : "") +
      (m.posleZvuk ? '<div class="video" style="width:100%">' + videoOkvir(m.posleZvuk, "Poruka od Milice") + "</div>" : "") +
      '<span class="potpis">Milica</span></div><div style="width:100%;display:flex;flex-direction:column;gap:6px">' +
      '<a class="dugme" href="#/program/' + p.id + '">Nazad na program</a><a class="tihi-link" href="#/dnevnik">Zapiši šta osećaš u dnevnik</a></div></main>';
    window.scrollTo(0, 0);
  }

  /* ---------- prodajne stranice: uvod, utisci, česta pitanja ---------- */
  var UTISCI_OSNOVNI = [
    "„Skoro vantelesno iskustvo, jako emotivno, ali i pozitivno. Nakon radionice sam se osećala otvorenije i bliže samoj sebi. Mogla sam razumeti bolje i sebe sada, a i moje roditelje u prošlosti.”\n- Polaznica radionice",
    "„Nisam znala da dete doživi ogroman strah u periodu simbioze kada je samo. Ja nisam nikada bila sama, ali Milica je osvestila da je osoba od poverenja ona koja čuva taj mir kod deteta. A onda sam shvatila da sam zaista bila sama, iako nisam.”\n- Polaznica radionice",
    "„Činjenica da su 4 sata prošla ekstra brzo govori sve. Sve je kako treba: interaktivno je, zanimljivo, edukativno.”\n- Polaznik radionice",
    "„Pogodilo me je gotovo sve što su moji saučesnici podelili o sebi. Bilo je jako lepo, intimno i bezbedno.”\n- Polaznica radionice",
    "„Konačno sam osvestio neke stvari i sve što sam mislio je realno.”\n- Polaznik radionice",
    "„Njen pristup je odličan i vidi se da radi profesionalno i iskustveno.”\n- Polaznik radionice"
  ].join("\n\n");
  var PITANJA_OSNOVNA = {
    koren: [
      "Šta ako mi bude teško dok gledam?\nSvaki modul počinje kratkom pauzom za disanje i možeš da staneš kad god želiš. Program je edukativan i ne zamenjuje rad sa stručnjakom. Ako ti je sada veoma teško, potraži podršku uživo.",
      "Kojim tempom idem?\nSvojim. Devet modula, svaki ima video, zadatak za nedelju i stranu u dnevniku. Pristup imaš 3 godine, pa možeš da se vraćaš koliko god puta želiš.",
      "Kako funkcionišu rate?\nPlaćaš 4 rate po 60 €, jednom mesečno. Sa svakom ratom otvara se novi deo programa. Rate se naplaćuju same.",
      "Šta dobijam uz program?\n6 meseci Kutka na poklon: svakog meseca novi video, tekstovi i vežba. Na početku te čeka i kratak test koji pokazuje na koji modul da zastaneš duže."
    ].join("\n\n"),
    "mesecna-soba": [
      "Mogu li da otkažem?\nMožeš, kad god želiš. Otkazuješ preko linka u mejlu koji dobiješ posle uplate, ili mi pišeš i ja to uradim. Pristup ti ostaje do kraja plaćenog meseca.",
      "Šta ako jednog meseca nemam vremena?\nNe propuštaš ništa. Raniji meseci ostaju u Kutku dok si član, pa nastavljaš kad se vratiš.",
      "Da li je ovo terapija?\nNije. Kutak je edukativan i namenjen samostalnom radu. Pomaže ti da razumeš svoju priču, ali ne zamenjuje rad sa stručnjakom uživo."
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
    var stavke = [["#/", "soba", "Prostor"], ["#/dnevnik", "dnevnik", "Moj dnevnik"], ["#/biblioteka", "bib", "Biblioteka"]];
    if (JE_UREDNIK) stavke.push(["#/uredjivanje", "ured", "Uređivanje"]);
    return '<nav class="meni" aria-label="Glavni meni"><div class="u"><a class="logo meni-logo" href="#/">Upoznaj Sebe</a>' + stavke.map(function (s) {
      return '<a href="' + s[0] + '"' + (s[1] === aktivno ? ' aria-current="page"' : "") + ">" + ikona(IKONA[s[1]]) + s[2] + "</a>";
    }).join("") + "</div></nav>";
  }
  function zaglavlje(desno) {
    return '<header class="zaglavlje"><a class="logo" href="#/">Upoznaj Sebe</a>' + (desno || "") + "</header>";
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

  /* ---------- ekrani ---------- */
  function ekranUlaz(poruka) {
    app.innerHTML = '<main class="ekran ulaz" style="padding-bottom:40px">' + demoTraka() +
      '<div class="ulaz-slika"><img src="' + esc((PODESAVANJA.naslovna && PODESAVANJA.naslovna.slikaUlaz) || "slike/cvetovi.jpg") + '" alt=""><div class="sloj"></div>' +
      '<div class="vrh"><span class="logo" style="color:#fff">Upoznaj Sebe</span></div>' +
      '<div class="dno"><span class="ozn">Tvoj prostor</span><h1>Upoznaj<em>sebe.</em></h1></div></div>' +
      '<form id="forma" class="okvir ulaz-forma" novalidate>' +
      (poruka ? '<div class="poruka" role="status">' + poruka + "</div>" :
        '<p class="tekst" style="text-align:center">Upiši mejl sa kojim si kupio program. Poslaćemo ti link za ulaz, lozinka ti ne treba.</p>') +
      '<div style="display:flex;flex-direction:column;gap:8px"><label class="oznaka" for="mejl">Tvoj mejl</label>' +
      '<input class="polje" id="mejl" type="email" autocomplete="email" inputmode="email" placeholder="ime@mejl.com" required></div>' +
      '<button class="dugme" type="submit">Pošalji mi link</button>' +
      '<p class="tiho" style="text-align:center">Link važi sat vremena. Ako ne stigne za par minuta, pogledaj i u Promocije ili Spam.</p>' +
      '<div class="ulaz-ili"><span>Prvi put si ovde?</span></div><a class="dugme obrub" href="#/ponuda">Pridruži se</a></form></main>';
    document.getElementById("forma").addEventListener("submit", function (e) {
      e.preventDefault();
      var mejl = document.getElementById("mejl").value.trim();
      if (!/^\S+@\S+\.\S+$/.test(mejl)) { document.getElementById("mejl").focus(); return; }
      var dugme = e.target.querySelector("button"); dugme.disabled = true; dugme.textContent = "Šaljem...";
      baza.prijava(mejl).then(function (r) {
        if (r.demo) { location.hash = "#/"; prikazi(); return; }
        ekranUlaz("Poslali smo ti link na <strong>" + esc(mejl) + "</strong>. Otvori mejl na ovom uređaju i klikni na link. Ova stranica može da ostane otvorena.");
      }).catch(function (err) {
        console.error(err); dugme.disabled = false; dugme.textContent = "Pošalji mi link";
        ekranUlaz("Link nije poslat. Proveri da li je mejl tačno upisan, pa probaj ponovo.");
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
    { id: "telo", ponuda: "relaksacija-za-rad-sa-telom", naziv: "Telo", kratko: "Relaksacija za telo koje dežura i kad je sve u redu." },
    { id: "koren", ponuda: "koren", naziv: "Koren anksioznosti", kratko: "Devet modula o tome kako je nemir nastao i zašto se vraća." },
    { id: "novac", ponuda: "relaksacija-novac", naziv: "Novac i primanje", kratko: "Šta ti je o novcu rečeno dok si bio mali." },
    { id: "vidljivost", ponuda: "relaksacija-za-rad-na-vidljivosti", naziv: "Vidljivost", kratko: "Za trenutke kad treba da se javiš, a telo kaže stani." },
    { id: "povratak", ponuda: "povratak", naziv: "Povratak sebi", kratko: "Godinu dana rada sa unutrašnjim detetom." }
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
      '<p class="tiho put-kutak">' + (pristup.indexOf("mesecna-soba") >= 0 ? "Kutak te prati celim putem, svakog meseca." : '<a href="#/ponuda/mesecna-soba">Kutak</a> te prati celim putem, svakog meseca.') + "</p></section>";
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
    "povratak/08": "Smem da budem sebi roditelj kakav mi je trebao."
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
    var l = (LICNO.basta || []).concat([{ k: kljuc, d: new Date().toISOString() }]).slice(-600);
    baza.sacuvajLicno({ basta: l }).catch(function (e) { console.error("basta", e); });
    crtajBastu();
    var t = document.getElementById("cvet-poruka"); if (t) t.remove();
    t = document.createElement("a"); t.id = "cvet-poruka"; t.className = "cvet-poruka"; t.href = "#/basta";
    var poruka = PORUKA_RASTA[stanjeZbuna(l.length).poslednji] || "Tvoj žbun je porastao.";
    t.innerHTML = '<img src="slike/zbun/ruza-01.webp" alt=""><span>' + poruka + "<em>Pogledaj</em></span>";
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.classList.add("odlazi"); }, 7000);
    setTimeout(function () { if (t.parentNode) t.remove(); }, 8000);
  }
  function pratiKraj() {
    if (!korisnik) return;
    var kljuc = location.hash.replace(/^#\/?/, "").split("?")[0] || "prostor";
    app.querySelectorAll("audio,video").forEach(function (el) {
      if (el.dataset.basta) return; el.dataset.basta = "1";
      el.addEventListener("ended", function () { posadi(kljuc); });
    });
    app.querySelectorAll('iframe[src*="player.vimeo.com"]').forEach(function (f) {
      if (f.dataset.basta || !window.Vimeo) return; f.dataset.basta = "1";
      try { new Vimeo.Player(f).on("ended", function () { posadi(kljuc); }); } catch (e) {}
    });
  }
  if (window.MutationObserver) new MutationObserver(pratiKraj).observe(app, { childList: true, subtree: true });
  /* Slike na karticama: svaka kartica dobija drugu sliku iz Prostora (samo slike u bojama platforme),
     i pri svakom ulasku redosled je drugačiji. Ne menjaju se Miličina fotografija, slike sa natpisom, žbun i cveće. */
  var SLIKE_KARTICA = ["cvetovi", "plavo-cvece", "cvetovi-u-plavom", "breskva-i-magla", "sljiva-i-plavo", "sumrak-na-moru", "svetla-u-sumrak", "mesecna", "biblioteka"].map(function (x) { return "slike/" + x + ".jpg"; });
  var RED_SLIKA = (function () { var l = SLIKE_KARTICA.slice(), r = seme("slike" + Date.now()); for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; } return l; })();



  function seme(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }
  function mnozina(n, a, b, c) { var d = n % 10, s = n % 100; return d === 1 && s !== 11 ? a : d >= 2 && d <= 4 && (s < 12 || s > 14) ? b : c; }

  // Prave fotografije cvetova (slike/cvece/cvet-01.webp ... ), isečene, sa senkom. Svaki kljuc uvek daje isti cvet.
  var FOTO_CVECE = 15;
  // Prirodna veličina svake vrste (1 = krupan cvet): ljiljan, hibiskus, hortenzija, anemona, kosmos,
  // božur, kukurek, cvet trešnje, hibiskus, dren, orhideja, perunika, dalija, ranunkula, tulipan; zatim 8 ruža.
  var VELICINA_CVETA = [1.0, 1.0, 1.05, 0.62, 0.58, 1.08, 0.6, 0.42, 0.98, 0.68, 0.72, 0.85, 0.92, 0.58, 0.6];
  function cvet(kljuc) {
    var r = seme(kljuc), n = 1 + Math.floor(r() * (FOTO_CVECE + 8)), src, v;
    if (n > FOTO_CVECE) { src = "slike/zbun/ruza-0" + (n - FOTO_CVECE) + ".webp"; v = 0.8; }
    else { src = "slike/cvece/cvet-" + (n < 10 ? "0" : "") + n + ".webp"; v = VELICINA_CVETA[n - 1]; }
    v *= 0.92 + r() * 0.16;
    return '<img src="' + src + '" alt="" loading="lazy" decoding="async" style="transform:rotate(' + (r() * 70 - 35).toFixed(0) + "deg) scale(" + v.toFixed(2) + ')">';
  }

  /* RUŽIN ŽBUN preko celog Prostora. Jedna ilustracija je podeljena na delove (stabla, listovi, ruže, koren).
     Svako slušanje do kraja razvije nešto: granu, listove, cvet ili koren. Redosled je za svakog polaznika
     drugačiji (zavisi od njegovog mejla), ali je za njega uvek isti, pa mu se žbun ne menja preko noći. */
  var ZBUN_META = {"R":29,"N":246,"g":[0,0.87,0.8,0.924,0.898,0.719,0.823,0.677,0.776,0.711,0.551,0.652,0.537,0.657,0.406,0.48,0.249,0.345,0.214,0.203,0.033,0.2,0.088,0.194,0.17,0.124,0.101,0.072,0.014,0.02,0.956,0.914,0.961,0.967,0.959,0.983,0.981,0.901,0.978,0.98,0.934,0.951,0.941,0.935,0.937,0.958,0.925,0.948,0.914,0.887,0.881,0.88,0.894,0.958,0.864,0.845,0.876,0.913,0.938,0.876,0.893,0.863,0.893,0.952,0.873,0.865,0.849,0.845,0.854,0.838,0.933,0.854,0.844,0.82,0.861,0.897,0.845,0.832,0.832,0.849,0.835,0.826,0.903,0.814,0.78,0.799,0.811,0.874,0.803,0.796,0.802,0.74,0.789,0.75,0.74,0.769,0.744,0.735,0.723,0.717,0.716,0.732,0.698,0.669,0.698,0.693,0.698,0.695,0.681,0.657,0.696,0.683,0.656,0.666,0.687,0.647,0.654,0.664,0.649,0.658,0.662,0.665,0.642,0.635,0.645,0.646,0.643,0.628,0.623,0.637,0.639,0.653,0.599,0.62,0.609,0.584,0.625,0.591,0.587,0.55,0.559,0.56,0.535,0.564,0.545,0.565,0.51,0.53,0.536,0.493,0.54,0.499,0.461,0.459,0.499,0.466,0.424,0.437,0.45,0.393,0.424,0.419,0.403,0.428,0.352,0.351,0.384,0.355,0.344,0.339,0.36,0.369,0.37,0.309,0.347,0.322,0.337,0.332,0.312,0.326,0.31,0.317,0.309,0.292,0.26,0.267,0.252,0.301,0.244,0.269,0.245,0.208,0.241,0.254,0.203,0.205,0.243,0.267,0.238,0.223,0.226,0.224,0.226,0.182,0.176,0.193,0.222,0.212,0.207,0.145,0.193,0.174,0.156,0.134,0.156,0.118,0.084,0.143,0.12,0.094,0.124,0.087,0.154,0.077,0.071,0.083,0.108,0.11,0.063,0.067,0.133,0.116,0.111,0.104,0.073,0.055,0.049,0.061,0.058,0.079,0.039,0.065,0.099,0.086,0.079,0.096,0.11,0,0,0,0,0,0,0,0,0]};
  var ZBUN_SLIKE = null;
  function ucitajZbun() {
    if (ZBUN_SLIKE) return ZBUN_SLIKE;
    function slika(src) { return new Promise(function (ok, ne) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = ne; i.src = src; }); }
    ZBUN_SLIKE = Promise.all([slika("slike/zbun/zbun-pun.webp"), slika("slike/zbun/zbun-zid.webp"), slika("slike/zbun/zbun-mapa.png")]).then(function (r) {
      var W = r[0].naturalWidth, H = r[0].naturalHeight, c = document.createElement("canvas"); c.width = W; c.height = H;
      var x = c.getContext("2d", { willReadFrequently: true });
      function px(im) { x.clearRect(0, 0, W, H); x.drawImage(im, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; }
      return { W: W, H: H, pun: px(r[0]), zid: px(r[1]), mapa: px(r[2]) };
    });
    ZBUN_SLIKE.catch(function () { ZBUN_SLIKE = null; });
    return ZBUN_SLIKE;
  }
  var PORUKA_RASTA = { grana: "Tvom žbunu je izrasla nova grana.", list: "Na tvom žbunu su izrasli novi listovi.", cvet: "Na tvom žbunu je procvetala ruža.", koren: "Koren tvog žbuna je porastao." };
  function stanjeZbuna(n) {
    var M = ZBUN_META, r = seme("zbun:" + ((korisnik && (korisnik.email || korisnik.id)) || "gost")), f = 0.06, rf = 0.08, vid = new Uint8Array(256), poslednji = null;
    function kand(od, doo, prag) { var l = []; for (var e = od; e <= doo; e++) if (!vid[e] && M.g[e] < prag) l.push(e); return l; }
    for (var k = 0; k < n; k++) {
      var p = r(), tip = p < 0.3 ? "grana" : p < 0.62 ? "list" : p < 0.84 ? "cvet" : "koren", redom = [tip, "grana", "list", "koren", "cvet"], uradjeno = null;
      for (var q = 0; q < redom.length && !uradjeno; q++) {
        var t = redom[q];
        if (t === "grana" && f < 1) { f = Math.min(1, f + 0.07); uradjeno = t; }
        else if (t === "koren" && rf < 1) { rf = Math.min(1, rf + 0.1); uradjeno = t; }
        else if (t === "list") { var l = kand(M.R + 1, M.N, f); if (l.length) { var koliko = 3 + Math.floor(r() * 4); while (koliko-- && l.length) vid[l.splice(Math.floor(r() * l.length), 1)[0]] = 1; uradjeno = t; } }
        else if (t === "cvet") { var c = kand(1, M.R, f - 0.04); if (c.length) { vid[c[Math.floor(r() * c.length)]] = 1; uradjeno = t; } }
      }
      poslednji = uradjeno;
    }
    return { f: f, rf: rf, vid: vid, poslednji: poslednji };
  }
  function crtajZbunNa(platno, n) {
    return ucitajZbun().then(function (Z) {
      var st = stanjeZbuna(n);
      if (platno.width !== Z.W) { platno.width = Z.W; platno.height = Z.H; }
      var x = platno.getContext("2d"), out = x.createImageData(Z.W, Z.H), o = out.data, P = Z.pun, Zi = Z.zid, M = Z.mapa;
      for (var i = 0; i < o.length; i += 4) {
        var t = Math.round(M[i] / 40), d = M[i + 2] / 255, v;
        if (t === 0) v = false; else if (t === 4) v = d < st.rf; else if (t === 1) v = d < st.f; else v = st.vid[M[i + 1]] === 1;
        var s = v ? P : Zi; o[i] = s[i]; o[i + 1] = s[i + 1]; o[i + 2] = s[i + 2]; o[i + 3] = 255;
      }
      x.putImageData(out, 0, 0);
      return st;
    });
  }
  function cvetSVG(i, kljuc) { return cvet(kljuc + i, true); }

  // Pozadina celog Prostora: žbun uz ivice, sredina ostaje mirna za tekst.
  function crtajBastu() {
    var sloj = document.getElementById("zbun-pozadina");
    if (!korisnik) { if (sloj) sloj.remove(); return; }
    if (!sloj) {
      sloj = document.createElement("div"); sloj.id = "zbun-pozadina"; sloj.setAttribute("aria-hidden", "true");
      sloj.innerHTML = '<canvas></canvas><div class="zbun-strana levo"></div><div class="zbun-strana desno"></div><div class="zbun-veo"></div>';
      document.body.insertBefore(sloj, document.body.firstChild);
    }
    var b = LICNO.basta || [], vid = LICNO.bastaVidjeno || 0;
    if (sloj.dataset.broj === String(b.length)) return;
    var bilo = sloj.dataset.broj; sloj.dataset.broj = String(b.length);
    var c = sloj.querySelector("canvas");
    crtajZbunNa(c, b.length).then(function () {
      if (window.matchMedia && window.matchMedia("(min-width:960px)").matches) {
        var url = c.toDataURL("image/webp", 0.9);
        sloj.querySelectorAll(".zbun-strana").forEach(function (d) { d.style.backgroundImage = "url(" + url + ")"; });
      }
      if (bilo != null) { c.classList.remove("raste"); void c.offsetWidth; c.classList.add("raste"); } }).catch(function (e) { console.error("zbun", e); });
    if (b.length > vid) setTimeout(function () { baza.sacuvajLicno({ bastaVidjeno: b.length }).catch(function () {}); }, 4000);
  }
  function karticaBaste() {
    var b = LICNO.basta || [];
    return '<a class="kartica basta-mini" href="#/basta" aria-label="Tvoja bašta"><span class="basta-mini-slika"><canvas id="basta-mini-platno" aria-hidden="true"></canvas></span>' +
      '<span class="basta-mini-tekst"><span class="nadnaslov">Tvoja bašta</span><span class="basta-broj">' +
      (b.length ? "Tvoj ružin žbun" : "Čeka prvu klicu") + "</span>" +
      '<span class="tiho">' + (b.length ? "Razvio se " + b.length + " " + mnozina(b.length, "put", "puta", "puta") + ". Raste svaki put kad nešto odslušaš do kraja." : "Kad prvi put odslušaš nešto do kraja, tvoj žbun nikne.") + "</span></span></a>";
  }


  function ekranBasta(pristup, napredak) {
    var b = LICNO.basta || [], vidjeno = LICNO.bastaVidjeno || 0, doz = sveDozvole(pristup, napredak);
    var otv = doz.filter(function (d) { return d.otvorena; });
    var h = '<main class="ekran basta">' + demoTraka() + zaglavlje() +
      '<div class="okvir pozdrav"><div class="nadnaslov">Tvoja bašta</div><h1>' + (b.length ? "Tvoj <em>ružin žbun.</em>" : "Ovde će <em>rasti.</em>") + "</h1>" +
      '<p class="tekst">Svaki put kad odslušaš relaksaciju ili odgledaš video do kraja, tvoj žbun se razvije: nekad izraste grana, nekad listovi, nekad procveta ruža, a nekad koren pusti dublje. Tvoj žbun raste samo tvojim redom i ne liči ni na jedan drugi. Ništa ne vene i ništa ne propada kad te nema.</p></div>' +
      '<div class="zbun-velik"><canvas id="zbun-platno" role="img" aria-label="Tvoj ružin žbun"></canvas></div>' + 
      sekcijaMojZbun() + '<section class="okvir dozvole"><div class="nadnaslov">Tvoje dozvole</div><h2>Rečenice koje si <em>trebao da čuješ.</em></h2>' +
      '<p class="tekst">Svaka se otvara kad završiš modul. Možeš da je sačuvaš kao sliku za telefon.</p>' +
      (doz.length ? '<div class="dozvole-mreza">' + doz.map(function (d, i) {
        return d.otvorena ? '<button class="dozvola" data-dozvola="' + i + '" style="background-image:linear-gradient(rgba(40,24,44,.38),rgba(40,24,44,.62)),url(' + RED_SLIKA[i % RED_SLIKA.length] + ')"><span class="dozvola-tekst">„' + esc(d.tekst) + '”</span><span class="dozvola-gde">' + esc(d.gde) + "</span></button>"
          : '<div class="dozvola zakljucana"><span class="dozvola-tekst">Otključava se</span><span class="dozvola-gde">' + esc(d.gde) + "</span></div>";
      }).join("") + "</div>" : '<p class="tiho">Dozvole dolaze uz module iz tvojih programa.</p>') +
      (otv.length ? '<p class="tiho" style="margin-top:14px">Otvoreno ' + otv.length + " od " + doz.length + ".</p>" : "") + "</section></main>" + meni("soba");
    app.innerHTML = h;
    app.querySelectorAll("[data-dozvola]").forEach(function (el) {
      el.addEventListener("click", function () { var i = +el.dataset.dozvola; otvoriDozvolu(doz[i], RED_SLIKA[i % RED_SLIKA.length]); });
    });
    var zp = document.getElementById("zbun-platno"); if (zp) crtajZbunNa(zp, b.length).catch(function (e) { console.error(e); });
    popuniMojZbun();
  }
  function otvoriDozvolu(d, slika) {
    var o = document.createElement("div"); o.className = "dozvola-prozor"; o.setAttribute("role", "dialog");
    o.innerHTML = '<div class="dozvola-velika" style="background-image:linear-gradient(rgba(40,24,44,.35),rgba(40,24,44,.6)),url(' + (slika || "slike/plavo-cvece.jpg") + ')"><span class="nadnaslov" style="color:#E8DCC8">Dozvola</span><p>„' + esc(d.tekst) + '”</p><span class="dozvola-gde">' + esc(d.gde) + "</span></div>" +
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
      document.fonts ? document.fonts.load('italic 300 84px "Cormorant Garamond"').catch(function () {}) : null,
      new Promise(function (ok) { img.onload = ok; img.onerror = ok; img.src = slika || "slike/plavo-cvece.jpg"; })
    ]).then(function () {
      x.fillStyle = "#3D2440"; x.fillRect(0, 0, W, H);
      if (img.naturalWidth) { var s = Math.max(W / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s; x.filter = "blur(2px) saturate(1.15)"; x.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih); x.filter = "none"; }
      x.fillStyle = "rgba(30,18,34,.38)"; x.fillRect(0, 0, W, H);
      x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
      var vel = 84; x.font = "italic 300 " + vel + 'px "Cormorant Garamond", Georgia, serif';
      var reci = ("„" + tekst + "”").split(" "), redovi = [], red = "";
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
    var dalje = poslednji(napredak, pristup);
    var moji = S.programi.filter(function (p) { return pristup.indexOf(p.id) >= 0; });
    var ostali = S.programi.filter(function (p) { return pristup.indexOf(p.id) < 0; });
    var nemaBib = S.biblioteka.filter(function (b) { return pristup.indexOf(b.program) < 0 && !program(b.program); });
    var h = '<main class="ekran soba">' + demoTraka() + zaglavlje('<button class="malo-dugme" id="odjava">Odjava</button>') +
      '<div class="okvir pozdrav">' +
      '<div class="nadnaslov">' + DANI[new Date().getDay()] + "</div>" +
      (prvoIme() ? "<h1>Dobro " + pozdrav() + ", <em>" + esc(prvoIme()) + ".</em></h1>" : "<h1>Dobro <em>" + pozdrav() + ".</em></h1>") +
      '<p class="tekst">' + esc((PODESAVANJA.naslovna && PODESAVANJA.naslovna.recenica) || "Ne moraš danas sve. Dovoljan je jedan deo.") + "</p>" +
      (PODESAVANJA.naslovna && PODESAVANJA.naslovna.poruka ? '<div class="poruka-meseca">' + esc(PODESAVANJA.naslovna.poruka) + "</div>" : "") +
      '</div><div class="soba-mreza"><div class="soba-levo"><div id="poruka-milice"></div>' + karticaDobrodoslice();
    if (dalje) {
      var gotovoDeo = dalje.m && dalje.poz ? '<p class="tiho">Stao si na ' + vreme(dalje.poz) + "</p>" : "";
      if (!clanstvo(dalje.p) && dalje.p.moduli.length) {
        var gotovih = dalje.p.moduli.filter(function (m) { var x = napredak[dalje.p.id + "/" + m.id]; return x && x.gotovo; }).length;
        gotovoDeo += '<div class="napredak-traka" aria-label="Prošao si ' + gotovih + " od " + dalje.p.moduli.length + ' modula"><div style="width:' + Math.round(gotovih / dalje.p.moduli.length * 100) + '%"></div></div><p class="tiho">' + esc(dalje.p.naziv) + " · " + gotovih + " od " + dalje.p.moduli.length + " modula</p>";
      }
      h += '<section class="kartica nastavi" aria-label="Nastavi gde si stao">' + naslovna(dalje.p, 190, 34, "velika") +
        '<div style="padding:24px;display:flex;flex-direction:column;gap:12px">' +
        '<div class="nadnaslov">' + (dalje.novo ? "Kreni odavde" : "Nastavi gde si stao") + "</div>" +
        "<h2>" + esc(oznaka(dalje.p, dalje.m)) + " · <em>" + esc(dalje.m.naziv) + "</em></h2>" + gotovoDeo +
        '<a class="dugme" style="margin-top:8px" href="#/modul/' + dalje.p.id + "/" + dalje.m.id + '">' + (dalje.novo ? "Počni" : "Nastavi") + "</a></div></section>";
    }
    h += karticaBaste() + karticaPuta(pristup, napredak);
    h += '<div id="secanje"></div></div><div class="soba-desno">' + karticaStanja() + karticaTeme();
    // Samostalno kupljeni snimci (npr. Relaksacija) žive u Biblioteci, ali ih kupac vidi i ovde.
    var mojaBib = S.biblioteka.filter(function (b) { return pristup.indexOf(b.program) >= 0 && !program(b.program); });
    if (moji.length || mojaBib.length) {
      h += '<section class="okvir prostorije" aria-label="Tvoje prostorije"><div class="nadnaslov">Tvoje prostorije</div>' +
        mojaBib.map(function (b) {
          return '<a class="prostorija" href="#/biblioteka/' + esc(b.id) + '"><img src="' + b.slika + '" alt=""><span style="flex:1;display:flex;flex-direction:column;gap:4px"><span class="ime">' +
            esc(b.naziv) + '</span><span class="tiho">' + esc(b.opis || "Snimak") + ' · u Biblioteci</span></span>' + STRELICA + "</a>";
        }).join("") +
        moji.map(function (p) {
          var g = p.moduli.filter(function (m) { var x = napredak[p.id + "/" + m.id]; return x && x.gotovo; }).length;
          return '<a class="prostorija" href="#/program/' + p.id + '"><img src="' + p.slika + '" alt=""><span style="flex:1;display:flex;flex-direction:column;gap:4px"><span class="ime">' +
            esc(p.naziv) + '</span><span class="tiho">' + esc(p.kratko) + (g ? " · prošao si " + g : "") + "</span></span>" + STRELICA + "</a>";
        }).join("") + "</section>";
    } else {
      h += '<div class="okvir prostorije"><div class="poruka">Na ovom mejlu još nema otvorenih programa. Ako si kupio program sa drugim mejlom, odjavi se i uđi sa njim. Ako ne uspeš, piši na <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + "</a>.</div></div>";
    }
    var vidljivo = vidljivePonude().map(function (o) { return o.id; });
    var predlozi = ostali.map(function (p) { return { id: p.id, naziv: p.naziv, slika: p.slika, link: "#/ponuda/" + p.id }; })
      .concat(nemaBib.map(function (b) { return { id: b.program, naziv: b.naziv, slika: b.slika, link: "#/ponuda/" + b.program }; }))
      .filter(function (x) { return vidljivo.indexOf(x.id) >= 0; });
    var licni = personalniPredlozi(pristup);
    if (licni.length) h += karticePredloga(licni) + '<a class="malo-dugme" href="#/ponuda" style="align-self:flex-start">Svi programi →</a>';
    else if (predlozi.length) {
      var pr = predlozi[0];
      h += '<a class="malo-dugme" href="#/ponuda" style="align-self:flex-start">Svi programi →</a>';
      h += '<a class="predlog" href="' + esc(pr.link || "https://upoznajsebe.com/") + '"' + (pr.link ? "" : ' target="_blank" rel="noopener"') + '>' +
        '<img src="' + pr.slika + '" alt="" style="width:56px;height:56px;object-fit:cover;flex:none"><span><span class="nadnaslov" style="font-size:10px">Još iz Upoznaj Sebe</span>' +
        '<span style="display:block;font-family:var(--serif);font-style:italic;font-size:20px;color:var(--ink)">' + esc(pr.naziv) + "</span></span></a>";
    }
    var kInfo = PRISTUP_INFO["mesecna-soba"] || {}, kOff = ponudaZa("mesecna-soba") || {};
    var kDana = kInfo.istice ? Math.ceil((new Date(kInfo.istice) - new Date()) / 864e5) : null;
    var imaProgram = S.programi.some(function (p) { return !clanstvo(p) && pristup.indexOf(p.id) >= 0; });
    if ((kDana != null && kDana <= 21 && pristup.indexOf("mesecna-soba") >= 0) || (imaProgram && pristup.indexOf("mesecna-soba") < 0)) {
      var istekao = pristup.indexOf("mesecna-soba") < 0;
      h += '<section class="promocija" aria-label="Kutak"><img src="slike/mesecna.jpg" alt=""><div class="promocija-tekst"><div class="nadnaslov">Kutak</div>' +
        "<h3>" + (istekao ? "Tvoj Kutak je zatvoren." : "Tvoj Kutak ističe za " + kDana + (kDana === 1 ? " dan." : " dana.")) + "</h3>" +
        '<p class="tekst">' + (istekao ? "Novi video i tekstovi i dalje stižu svakog meseca. Možeš da se vratiš kad god poželiš." : "Ako želiš da ti i dalje svakog meseca stiže novi video i tekstovi, nastavi bez prekida.") + "</p>" +
        (kOff.kupi ? '<a class="dugme obrub" href="' + esc(kOff.kupi) + '">Nastavi za ' + esc(kOff.cena || "19 € mesečno") + "</a>" : '<a class="dugme obrub" href="#/ponuda/mesecna-soba">Pogledaj Kutak</a>') + "</div></section>";
    }
    h += '<div id="promocije"></div></div></div></main>' + meni("soba");
    app.innerHTML = h;
    baza.promocije().then(function (lista) {
      var d = danas();
      var moje = (lista || []).filter(function (x) { return x.aktivna && x.od <= d && x["do"] >= d && (x.ciljna === "svi" || pristup.indexOf(x.ciljna) < 0); });
      var el = document.getElementById("promocije"); if (!el || !moje.length) return;
      el.innerHTML = moje.slice(0, 2).map(kartaPromocije).join("");
    }).catch(function () {});
    poveziStanje();
    popuniPorukuMilice();
    var bm = document.getElementById("basta-mini-platno"); if (bm) crtajZbunNa(bm, (LICNO.basta || []).length).catch(function (e) { console.error(e); });
    app.querySelectorAll("[data-tema]").forEach(function (b) {
      b.addEventListener("click", function () { baza.sacuvajLicno({ tema: b.dataset.tema }).catch(function (e) { console.error(e); }); ekranSoba(pristup, napredak); });
    });
    var dok = document.getElementById("dobrodoslica-ok");
    if (dok) dok.addEventListener("click", function () { baza.sacuvajLicno({ dobrodoslica: danas() }).catch(function (e) { console.error(e); }); var d = document.getElementById("dobrodoslica"); if (d) d.remove(); });
    baza.dnevnik().then(function (st) { var el = document.getElementById("secanje"); if (el) el.innerHTML = karticaSecanja(staraStranica(st)); }).catch(function () {});
    document.getElementById("odjava").addEventListener("click", function () { baza.odjava().then(prikazi); });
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
    var ovaj = meseci[0], raniji = meseci.slice(1);
    var h = '<main class="ekran program kutak">' + demoTraka() + '<div class="program-vrh" style="position:relative">' + naslovna(p, 240, 42, "zaglavna") +
      '<a href="#/" class="malo-dugme" style="position:absolute;top:16px;left:16px;background:rgba(250,248,244,.92);color:var(--pl);padding:0 16px">← Prostor</a></div>' +
      '<div class="okvir pozdrav"><div class="nadnaslov">Kutak</div><h1>' + (p.naslovKutka ? esc(p.naslovKutka) : "Svakog meseca, <em>malo bliže sebi.</em>") + "</h1>" +
      '<p class="tekst">' + esc(p.uvodKutka || "Jedan video, tekstovi i vežba. Ideš svojim tempom, a ako jednog meseca nemaš vremena, sve te čeka kad se vratiš.") + "</p></div>";
    h += '<div class="dve-kolone"><div class="glavno">';
    if (ovaj) {
      var gledao = napredak[p.id + "/" + ovaj.id] && napredak[p.id + "/" + ovaj.id].gotovo;
      h += '<a class="kutak-mesec okvir" href="#/modul/' + p.id + "/" + ovaj.id + '">' +
        '<div class="kutak-mesec-slika"><img src="' + esc(p.slika) + '" alt=""><span class="kutak-play"><svg width="18" height="18" viewBox="0 0 24 24" fill="#3D2440" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span></div>' +
        '<div class="kutak-mesec-tekst"><span class="nadnaslov">' + esc(ovaj.mesec || "Ovog meseca") + (ovaj.trajanje ? " · " + esc(ovaj.trajanje) : "") + (ovaj.skriven ? " · nacrt, vidiš samo ti" : "") + "</span>" +
        '<span class="ime">' + esc(ovaj.naziv) + "</span>" + (ovaj.podnaslov ? '<span class="tekst" style="font-size:15px">' + esc(ovaj.podnaslov) + "</span>" : "") +
        '<span class="malo-dugme" style="align-self:flex-start">' + (gledao ? "Pogledaj ponovo" : "Pogledaj video") + " →</span></div></a>";
      if (ovaj.pismo) h += '<section class="pismo okvir" aria-label="Tekst meseca"><div class="glava"><img src="slike/milica.jpg" alt="Milica Bilbija"><span><span class="nadnaslov" style="font-size:10px">' + esc(ovaj.mesec || "Ovog meseca") + '</span>' +
        '<span style="display:block;font-family:var(--serif);font-size:19px;color:var(--ink)">Pismo od Milice</span></span></div>' +
        '<p class="tekst">' + esc(skrati(ovaj.pismo, 320)) + '</p><a class="malo-dugme" href="#/modul/' + p.id + "/" + ovaj.id + '">Pročitaj ceo tekst →</a></section>';
      if (ovaj.zadatak) h += '<section class="okvir blok kutak-vezba" aria-label="Vežba meseca"><div class="nadnaslov">Vežba ovog meseca</div><p class="tekst">' + esc(skrati(ovaj.zadatak, 260)) + "</p>" +
        '<div style="display:flex;gap:10px;flex-wrap:wrap"><a class="dugme obrub" href="#/dnevnik">Otvori Moj dnevnik</a><a class="malo-dugme" href="#/modul/' + p.id + "/" + ovaj.id + '" style="align-self:center">Cela vežba →</a></div></section>';
    } else {
      h += '<div class="okvir"><p class="tekst">Prvi mesec stiže uskoro.</p></div>';
    }
    h += '<section class="okvir blok" aria-label="Kutak za čitanje"><div class="nadnaslov">Kutak za čitanje</div><div id="kutak-tekstovi"><p class="tiho" style="padding-top:12px">Učitavam...</p></div></section>';
    if (nacrti.length) h += '<section class="okvir blok" aria-label="Nacrti"><div class="nadnaslov">Nacrti · vidiš samo ti</div><div style="padding-top:8px">' + nacrti.map(function (m) {
        return '<a class="red" href="#/modul/' + p.id + "/" + m.id + '"><span class="broj">' + esc((m.mesec || "").split(" ")[0].slice(0, 3)) + '</span><span style="flex:1"><span class="naziv">' + esc(m.naziv || "Bez naslova") + '</span><span class="pod">Članovi ga vide kad skineš kvačicu Nacrt</span></span>' + STRELICA + "</a>";
      }).join("") + "</div></section>";
    if (raniji.length) h += '<section class="okvir blok" aria-label="Raniji meseci"><div class="nadnaslov">Raniji meseci</div><div style="padding-top:8px">' + raniji.map(function (m) {
        return '<a class="red" href="#/modul/' + p.id + "/" + m.id + '"><span class="broj">' + esc((m.mesec || "").split(" ")[0].slice(0, 3)) + '</span><span style="flex:1"><span class="naziv">' + esc(m.naziv) + "</span>" +
          (m.podnaslov ? '<span class="pod">' + esc(m.podnaslov) + "</span>" : "") + "</span>" + STRELICA + "</a>";
      }).join("") + "</div></section>";
    h += '</div><aside class="strana">' +
      '<section class="okvir blok kutak-kako" aria-label="Kako da koristiš Kutak"><div class="nadnaslov">Kako da koristiš Kutak</div><ol>' +
      "<li><strong>Prve nedelje</strong> pogledaj video, kad imaš vremena samo za sebe.</li>" +
      "<li><strong>Posle toga</strong> čitaj tekstove, jedan po jedan.</li>" +
      "<li><strong>Ceo mesec</strong> radi vežbu i piši u Moj dnevnik.</li></ol></section>";
    var k = ponudaZa("koren");
    if (k && !k.skrivena && pristup.indexOf("koren") < 0) h += '<a class="predlog" href="#/ponuda/koren"><img src="' + esc(k.slika) + '" alt="" style="width:56px;height:56px;object-fit:cover;flex:none"><span><span class="nadnaslov" style="font-size:10px">Kad poželiš dublje</span>' +
      '<span style="display:block;font-family:var(--serif);font-style:italic;font-size:20px;color:var(--ink)">' + esc(k.naziv) + "</span></span></a>";
    h += "</aside></div></main>" + meni("soba");
    app.innerHTML = h;
    baza.tekstovi("kutak").then(function (l) {
      var el = document.getElementById("kutak-tekstovi"); if (!el) return;
      el.innerHTML = l.length ? l.slice(0, 3).map(function (t) {
        return '<a class="red" href="#/citanje/' + esc(t.id) + '"><span style="flex:1"><span class="naziv" style="font-size:21px">' + esc(t.naslov) + '</span><span class="pod">' + esc(t.sazetak || datumTekst(t.datum)) + "</span></span>" + STRELICA + "</a>";
      }).join("") + (l.length > 3 ? '<a class="malo-dugme" href="#/citanje" style="margin-top:12px;display:inline-block">Svi tekstovi →</a>' : "")
        : '<p class="tekst" style="padding-top:12px">Prvi tekstovi stižu uskoro.</p>';
    }).catch(function () { var el = document.getElementById("kutak-tekstovi"); if (el) el.innerHTML = '<p class="tiho" style="padding-top:12px">Tekstovi trenutno nisu dostupni.</p>'; });
  }

  function ekranProgram(p, pristup, napredak) {
    if (pristup.indexOf(p.id) < 0) return ekranZatvoreno(p);
    if (clanstvo(p)) return ekranKutak(p, pristup, napredak);
    var tren = poslednji(napredak, pristup);
    var h = '<main class="ekran program">' + demoTraka() + '<div class="program-vrh" style="position:relative">' + naslovna(p, 260, 42, "zaglavna") +
      '<a href="#/" class="malo-dugme" style="position:absolute;top:16px;left:16px;background:rgba(250,248,244,.92);color:var(--pl);padding:0 16px">← Prostor</a></div>';
    var citat = "";
    if (p.citat) citat = '<div class="okvir citat">' +
      '<p style="font-family:var(--serif);font-style:italic;font-weight:300;font-size:25px;line-height:1.4;color:var(--ink)">„' + esc(p.citat) + '”</p><span class="tiho" style="letter-spacing:.24em;text-transform:uppercase;font-size:10.5px">Milica Bilbija</span></div>';
    else citat = '<div class="okvir citat"><h1>' + esc(p.naziv) + "</h1></div>";
    var uvod = "";
    if (p.uvod || link(p.uvodPdf)) uvod = '<section class="pismo okvir" aria-label="Pismo od Milice"><div class="glava"><img src="slike/milica.jpg" alt="Milica Bilbija"><span><span class="nadnaslov" style="font-size:10px">Pre početka</span>' +
      '<span style="display:block;font-family:var(--serif);font-size:19px;color:var(--ink)">Pismo od Milice</span></span></div>' +
      (p.uvod ? '<p class="tekst">' + esc(p.uvod) + '</p><span class="potpis">Milica</span>' : "") +
      (link(p.uvodPdf) ? '<a class="dugme obrub" href="' + esc(link(p.uvodPdf)) + '" target="_blank" rel="noopener">Otvori pismo i uputstvo</a>' : "") + "</section>";
    h += '<div class="dve-kolone"><div class="glavno">' + citat + uvod + karticaTesta(p, napredak) + '<section class="okvir blok" aria-label="Moduli"><div class="nadnaslov">' + (clanstvo(p) ? "Po mesecima" : "Moduli") + '</div><div style="padding-top:8px">' +
      redosled(p).map(function (m) {
        var st = statusModula(p, m, napredak, tren);
        if (zakljucan(p, m)) {
          return '<div class="red zakljucan"><span class="broj">' + esc(m.rim) + '</span><span style="flex:1"><span class="naziv">' + esc(m.naziv) + '</span><span class="status">' +
            "Otvara se sa sledećom ratom" + "</span></span></div>";
        }
        return '<a class="red ' + st[0] + '" href="#/modul/' + p.id + "/" + m.id + '"><span class="broj">' + esc(clanstvo(p) ? (m.mesec || "").split(" ")[0].slice(0, 3) : m.rim) + '</span><span style="flex:1"><span class="naziv">' + esc(m.naziv) + "</span>" +
          (m.podnaslov ? '<span class="pod">' + esc(m.podnaslov) + "</span>" : "") + (st[1] ? '<span class="status">' + st[1] + "</span>" : "") + (tvojModul(p, m) ? '<span class="tvoj">Tvoj modul</span>' : "") + "</span></a>";
      }).join("") + "</div></section>";
    var uz = (p.uzProgram || []).filter(function (u) { return link(u.link); });
    h += '</div><aside class="strana">';
    if (uz.length) h += '<section class="okvir blok" style="display:flex;flex-direction:column;gap:14px" aria-label="Uz program"><div class="nadnaslov">Uz program</div><div class="mreza3">' +
      uz.map(function (u) { var l = link(u.link); var spolja = /^https?:/.test(l);
        return '<a class="plocica" href="' + esc(l) + '"' + (spolja ? ' target="_blank" rel="noopener"' : "") + ">" + esc(u.naziv) + "<small>" + esc(u.opis) + "</small></a>"; }).join("") + "</div></section>";
    h += "</aside></div></main>" + meni("soba");
    app.innerHTML = h;
  }

  /* ---------- upitnik pri prvom ulasku ---------- */
  function ekranUpitnik(dalje) {
    app.innerHTML = '<main class="ekran bez-menija">' + demoTraka() + zaglavlje() +
      '<div class="okvir" style="max-width:620px;padding-top:40px;display:flex;flex-direction:column;gap:22px">' +
      '<div class="nadnaslov">Dobro došao</div><h1>Pre nego što <em>uđeš.</em></h1>' +
      '<p class="tekst">Pet kratkih pitanja, pre prvog ulaska. Odgovore čitam samo ja, i pomažu mi da Prostor i program pratim tako da odgovaraju baš tebi.</p>' +
      '<form id="upitnik" class="forma-ured" style="display:flex;flex-direction:column;gap:18px">' +
      polje("u-ime", "Kako da ti se obraćam?", "") +
      polje("u-dovodi", "Šta te dovodi u Prostor?", "", "dugo") +
      polje("u-promena", "Šta bi voleo da bude drugačije za tebe za nekoliko meseci?", "", "dugo") +
      izbor("u-tema", "Šta ti je sada najvažnije?", iskustvo().teme.map(function (t) { return [t.id, t.naziv]; }), (iskustvo().teme[0] || {}).id) +
      izbor("u-izvor", "Kako si čuo za mene?", [["instagram", "Instagram"], ["preporuka", "Preporuka"], ["sajt", "Sajt"], ["drugo", "Drugo"]], "instagram") +
      '<button class="dugme" type="submit">Sačuvaj i uđi</button></form></div></main>';
    function gotovo(odg) {
      baza.sacuvajUpitnik(odg).catch(function (e) {
        console.error("upitnik čuvanje", e);
        javi("Odgovori nisu sačuvani: " + ((e && (e.message || e.code)) || "greška"), true);
        return new Promise(function (r) { setTimeout(function () { r("greska"); }, 2500); });
      }).then(function (ishod) {
        if (ishod !== "greska") { try { localStorage.setItem("soba_upitnik_" + korisnik.id, "1"); } catch (_) {} }
        dalje();
      });
    }
    document.getElementById("upitnik").addEventListener("submit", function (e) {
      e.preventDefault();
      var odg = { ime: vr("u-ime"), dovodi: document.getElementById("u-dovodi").value.trim(), promena: document.getElementById("u-promena").value.trim(), izvor: vr("u-izvor"), tema: vr("u-tema") };
      var prazno = [["u-ime", odg.ime], ["u-dovodi", odg.dovodi], ["u-promena", odg.promena]].filter(function (x) { return !x[1]; });
      if (prazno.length) { javi("Molim te, odgovori na sva pitanja.", true); document.getElementById(prazno[0][0]).focus(); return; }
      this.querySelector("button[type=submit]").disabled = true;
      IME = odg.ime;
      baza.sacuvajLicno({ tema: odg.tema }).catch(function (er) { console.error(er); });
      gotovo(odg);
    });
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
      (ponovo ? '<a class="tihi-link" href="#/basta">Ne sada</a>' : "") + "</div></main>";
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
      if (p) h += '<section class="kartica poruka-milice"><img src="slike/milica.jpg" alt=""><div><div class="nadnaslov">Milica ti piše</div>' +
        '<p class="posle-tekst" style="text-align:left">' + esc(p.tekst).replace(/\n/g, "<br>") + '</p><span class="potpis">Milica</span>' +
        '<button class="malo-dugme" id="poruka-procitana">Pročitao sam</button></div></section>';
      var z = LICNO.zbun, d = z && z.poslednji ? danaOd(z.poslednji) : null;
      if (z && z.izbor !== "bez" && d != null && d >= ZBUN_PONOVO_DANA) h += '<a class="kartica predlog" href="#/zbun/novi"><img src="slike/zbun/ruza-04.webp" alt="" style="width:56px;height:56px;object-fit:contain;flex:none"><span><span class="nadnaslov" style="font-size:10px">Prošla su tri meseca</span><span style="display:block;font-family:var(--serif);font-style:italic;font-size:20px;color:var(--ink)">Nacrtaj svoj žbun ponovo</span></span></a>';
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
      return '<a class="tekst-kartica" href="#/' + osnova + "/" + esc(t.id) + '">' + (t.slika ? '<img src="' + esc(t.slika) + '" alt="">' : "") +
        '<span class="tekst-kartica-tekst"><span class="tiho">' + esc(datumTekst(t.datum)) + '</span><span class="ime">' + esc(t.naslov) + '</span><span class="tekst" style="font-size:15px">' + esc(t.sazetak || "") + "</span></span></a>";
    }).join("") + "</section>";
  }
  function clanak(t, nazad, natpis) {
    return '<article class="okvir clanak">' + '<a class="malo-dugme" href="' + nazad + '">← ' + natpis + "</a>" +
      (t.slika ? '<img class="clanak-slika" src="' + esc(t.slika) + '" alt="">' : "") +
      '<span class="tiho">' + esc(datumTekst(t.datum)) + "</span><h1>" + esc(t.naslov) + "</h1>" +
      (t.sazetak ? '<p class="clanak-uvod">' + esc(t.sazetak) + "</p>" : "") + '<div class="clanak-telo">' + tekstUHtml(t.telo) + "</div></article>";
  }
  function ekranBlog(id) {
    var kraj = korisnik ? meni("soba") : "";
    var poziv = '<section class="okvir blog-poziv"><div class="nadnaslov">Prostor Upoznaj Sebe</div><h3>Pridruži nam se u Prostoru</h3>' +
      '<p class="tekst">Svakog meseca novi video, tekstovi i vežba, za 19 € mesečno.</p><a class="dugme" href="#/ponuda/mesecna-soba">Saznaj više</a></section>';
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
    var vrh = '<main class="ekran citanje">' + demoTraka() + zaglavlje();
    if (!ima) {
      app.innerHTML = vrh + '<div class="okvir pozdrav"><div class="nadnaslov">Kutak za čitanje</div><h1>Tekstovi za <em>članove Kutka</em></h1>' +
        '<p class="tekst">Ovde su tekstovi za pomoć i samopomoć koje pišem samo za članove Kutka.</p><a class="dugme" href="#/ponuda/mesecna-soba">Pridruži se Kutku</a></div></main>' + meni("bib");
      return;
    }
    if (id) return baza.tekst(id).then(function (t) {
      if (!t) { location.hash = "#/citanje"; return; }
      app.innerHTML = vrh + clanak(t, "#/citanje", "Kutak za čitanje") + "</main>" + meni("bib");
    }).catch(greska);
    baza.tekstovi("kutak").then(function (l) {
      app.innerHTML = vrh + '<div class="okvir pozdrav"><div class="nadnaslov">Kutak za čitanje</div><h1>Za večeri kad želiš da <em>razumeš</em></h1>' +
        '<p class="tekst">Tekstovi samo za članove Kutka. Čitaj polako, i vrati se onom koji ti zatreba.</p></div>' +
        listaTekstova(l, "citanje", "Prvi tekstovi stižu uskoro.") + "</main>" + meni("bib");
    }).catch(greska);
  }

  /* ---------- ponuda: javne prodajne stranice ---------- */
  var OSNOVNI_REDOSLED = ["mesecna-soba", "koren", "povratak", "relaksacija-novac"];
  // Redosled i nove ponude čuvaju se u podešavanjima, pa ih vidi i posetilac koji nije prijavljen.
  function redosledPonude() {
    var l = (PODESAVANJA.redosledPonude || []).slice();
    OSNOVNI_REDOSLED.forEach(function (id) { if (l.indexOf(id) < 0) l.push(id); });
    Object.keys(PODESAVANJA.ponuda || {}).forEach(function (id) { if (l.indexOf(id) < 0) l.push(id); });
    return l;
  }
  function vidljivePonude() { return redosledPonude().map(ponudaZa).filter(function (o) { return o && !o.skrivena; }); }
  function ponudaZa(id) {
    var izmene = (PODESAVANJA.ponuda || {})[id] || {};
    var osnovno = (OSNOVNI.ponuda || {})[id] || ((PODESAVANJA.ponuda || {})[id] ? {} : null);
    if (!osnovno) return null;
    var o = {}; Object.keys(osnovno).forEach(function (k) { o[k] = osnovno[k]; });
    Object.keys(izmene).forEach(function (k) { if (izmene[k] !== "" && izmene[k] != null) o[k] = izmene[k]; });
    if (izmene.kupi !== undefined) o.kupi = izmene.kupi;
    if (izmene.kupiRate !== undefined) o.kupiRate = izmene.kupiRate;
    var p = program(id), b = S.biblioteka.filter(function (x) { return x.program === id; })[0];
    o.id = id; o.naziv = izmene.naziv || (p ? p.naziv : b ? b.naziv : id); o.slika = izmene.slika || (p ? p.slika : b ? b.slika : "slike/cvetovi.jpg");
    o.skrivena = !!izmene.skrivena;
    o.pretplata = /mese/i.test(o.cena || "");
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
      '<p class="tekst">U Prostor ulaziš na jedan od ovih načina. Sve što dobiješ živi na jednom mestu: video, materijali i tvoj dnevnik. Plaćaš karticom, a ulaziš preko linka na mejl, bez lozinke.</p></div>' +
      '<section class="okvir ponuda-lista">' + stavke.map(function (o) {
        var imam = pristup.indexOf(o.id) >= 0;
        return '<a class="ponuda-kartica" href="#/ponuda/' + esc(o.id) + '"><img src="' + esc(o.slika) + '" alt=""><span class="ponuda-tekst">' +
          '<span class="ime">' + esc(o.naziv) + '</span><span class="tekst" style="font-size:15px">' + esc(o.podnaslov || "") + "</span>" +
          '<span class="cena">' + (imam ? "Već je tvoj" : esc(o.cena || "") + (o.cenaRate ? " ili " + esc(o.cenaRate) : "")) + "</span></span>" + STRELICA + "</a>";
      }).join("") + "</section>" +
      (korisnik ? "" : '<p class="tiho okvir" style="text-align:center;padding-top:28px">Već imaš program? <a href="#/">Uđi u Prostor</a></p>') +
      "</main>" + (korisnik ? meni("soba") : "");
    app.innerHTML = h;
  }
  function ekranPonudaJedna(o, pristup) {
    var imam = pristup.indexOf(o.id) >= 0;
    var otvori = program(o.id) ? "#/program/" + o.id : "#/biblioteka/" + o.id;
    var dobijas = String(o.dobijas || "").split(/\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var dugme = imam ? '<a class="dugme" href="' + otvori + '">Otvori, već je tvoj</a>'
      : (o.kupi ? '<a class="dugme" href="' + esc(o.kupi) + '">' + (o.kupiRate ? "Plati odjednom · " : "Kupi · ") + esc(o.cena || "") + "</a>" : "") +
        (o.kupiRate ? '<a class="dugme obrub" href="' + esc(o.kupiRate) + '">Na rate · ' + esc(o.cenaRate || "") + "</a>" : "") +
        (!o.kupi && !o.kupiRate ? '<span class="dugme obrub" aria-disabled="true" style="opacity:.6;cursor:default">Uskoro</span>' : "");
    app.innerHTML = '<main class="ekran ponuda' + (korisnik ? "" : " bez-menija") + '">' + demoTraka() + vrhPonude() +
      '<div class="ponuda-slika"><img src="' + esc(o.slika) + '" alt=""></div>' +
      '<div class="okvir pozdrav"><a class="malo-dugme" href="#/ponuda">← Svi programi</a><h1>' + esc(o.naziv) + "</h1>" +
      (o.podnaslov ? '<p class="tekst" style="font-family:var(--serif);font-style:italic;font-size:22px;color:var(--pl)">' + esc(o.podnaslov) + "</p>" : "") + "</div>" +
      '<div class="dve-kolone okvir"><div class="glavno kolona">' +
      (poljePonude(o, "uvod", "") ? '<section class="ponuda-uvod"><div class="nadnaslov">Reč od Milice</div><div class="video">' + videoOkvir(poljePonude(o, "uvod", ""), "Reč od Milice") + "</div></section>" : "") +
      (o.zaKoga ? '<section><div class="nadnaslov">Za koga je</div><p class="tekst">' + esc(o.zaKoga) + "</p></section>" : "") +
      (o.opis ? '<section><div class="nadnaslov">Kako izgleda</div><p class="tekst">' + esc(o.opis) + "</p></section>" : "") +
      (dobijas.length ? '<section><div class="nadnaslov">Šta dobijaš</div><ul class="ponuda-dobijas">' + dobijas.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></section>" : "") +
      htmlUtisaka(poljePonude(o, "utisci", UTISCI_OSNOVNI)) + htmlPitanja(poljePonude(o, "pitanja", osnovnaPitanja(o))) +
      '</div><aside class="strana kolona"><section class="ponuda-kupi">' +
      '<span class="cena-velika">' + esc(o.cena || "") + "</span>" + (o.cenaRate ? '<span class="tiho">ili ' + esc(o.cenaRate) + "</span>" : "") +
      (o.nacin ? '<p class="tiho">' + esc(o.nacin) + "</p>" : "") + dugme +
      (imam ? "" : '<ol class="ponuda-koraci"><li>Plaćaš karticom preko sigurne stranice za plaćanje.</li><li>Za minut ti stiže mejl „Tvoj Prostor je otvoren”.</li><li>Klikneš na dugme u mejlu i ulaziš. Lozinka ti ne treba.</li></ol>' +
        '<p class="tiho">Imaš kod za popust? Upisuješ ga na stranici za plaćanje.' + (o.pretplata ? " Pretplatu otkazuješ kad želiš." : "") + "</p>") +
      '<p class="tiho">Pitanja: <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + "</a></p></section></aside></div></main>" + (korisnik ? meni("soba") : "");
  }
  function ekranHvala() {
    app.innerHTML = '<main class="ekran bez-menija">' + demoTraka() + vrhPonude() +
      '<div class="okvir" style="padding-top:56px;display:flex;flex-direction:column;gap:18px;max-width:560px">' +
      '<div class="nadnaslov">Uplata je prošla</div><h1>Hvala ti. <em>Tvoj Prostor se otvara.</em></h1>' +
      '<p class="tekst">Za minut ti na mejl stiže poruka „Tvoj Prostor je otvoren”. Klikni na dugme u njoj i ulaziš pravo unutra, lozinka ti ne treba.</p>' +
      '<p class="tiho">Ako mejl ne stigne za pet minuta, pogledaj u Promocije ili Spam. Ako ga ni tamo nema, piši na <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + "</a>.</p>" +
      (korisnik ? '<a class="dugme" href="#/">Idi u Prostor</a>' : "") + "</div></main>" + (korisnik ? meni("soba") : "");
  }

  function ekranZatvoreno(p) {
    app.innerHTML = '<main class="ekran">' + zaglavlje() + '<div class="okvir" style="padding-top:44px;display:flex;flex-direction:column;gap:18px">' +
      '<div class="nadnaslov">' + esc(p ? p.naziv : "Program") + "</div><h1>Ova prostorija <em>još nije tvoja.</em></h1>" +
      '<p class="tekst">' + (clanstvo(p) ? "Kutak se otvara uz članarinu. Svakog meseca ovde stiže novi video i tekstovi koje čitaš svojim tempom." : "Program nije otvoren na mejlu sa kojim si ušao.") +
      ' Ako si ga kupio sa drugim mejlom, odjavi se i uđi sa njim. Ako ne uspe, piši na <a href="mailto:' + esc(C.MEJL_PODRSKE) + '">' + esc(C.MEJL_PODRSKE) + '</a>.</p>' +
      '<a class="dugme" href="#/ponuda/' + esc(p ? p.id : "") + '">Pogledaj program</a></div></main>' + meni("soba");
  }

  var pauzaPrikazana = {};
  function ekranModul(p, m, pristup, napredak) {
    if (pristup.indexOf(p.id) < 0) return ekranZatvoreno(p);
    if (zakljucan(p, m)) { location.hash = "#/program/" + p.id; return; }
    var kljuc = p.id + "/" + m.id;
    if (!pauzaPrikazana[kljuc]) {
      app.innerHTML = '<main class="pauza"><div class="krug-okvir" aria-hidden="true"><div class="krug"></div></div>' +
        '<div style="display:flex;flex-direction:column;gap:14px;align-items:center"><div class="nadnaslov">' + esc(oznaka(p, m)) + "</div>" +
        '<h1 style="font-size:42px">Pre nego što <em>počneš</em></h1><p class="tekst">Tri spora udaha, prati krug.<br>Spusti ramena. Ovde nema žurbe.</p></div>' +
        '<div style="width:100%;display:flex;flex-direction:column;gap:6px"><button class="dugme" id="spreman">Spreman sam</button><button class="tihi-link" id="preskoci">Preskoči</button></div></main>';
      var dalje = function () { pauzaPrikazana[kljuc] = true; ekranModul(p, m, pristup, napredak); window.scrollTo(0, 0); };
      document.getElementById("spreman").addEventListener("click", dalje);
      document.getElementById("preskoci").addEventListener("click", dalje);
      document.getElementById("spreman").focus();
      return;
    }
    var x = napredak[kljuc] || {};
    var i = p.moduli.indexOf(m), sledeci = p.moduli[i + 1];
    var sveska = (p.uzProgram || []).filter(function (u) { return /sveska|dnevnik/i.test(u.naziv) && link(u.link); })[0];
    var mapa = link(p.mapa);
    var h = '<main class="ekran modul">' + demoTraka() + '<div class="okvir modul-glava">' +
      '<a class="malo-dugme" href="#/program/' + p.id + '">← ' + esc(p.naziv) + "</a>" +
      '<div style="display:flex;flex-direction:column;gap:12px"><div class="nadnaslov">' + esc(oznaka(p, m)) + "</div><h1>" + esc(m.naziv) + "</h1>" +
      (m.podnaslov ? '<p class="tekst">' + esc(m.podnaslov) + "</p>" : "") + "</div></div>" +
      '<div class="dve-kolone okvir"><div class="glavno kolona">';
    h += '<section style="display:flex;flex-direction:column;gap:10px" aria-label="Video"><div class="video">' +
      (m.vimeo ? videoOkvir(m.vimeo, m.naziv, "vimeo")
        : '<img src="' + p.slika + '" alt=""><div class="prazno">Video uskoro</div>') + "</div>" +
      '<span class="tiho" id="vreme">' + (x.gotovo ? "Odgledano" : x.pozicija ? "Nastavljaš od " + vreme(x.pozicija) : m.trajanje ? "Trajanje " + esc(m.trajanje) : "") + "</span></section>";
    if (m.fantazija) h += '<section style="display:flex;flex-direction:column;gap:10px" aria-label="Vođena fantazija"><div class="nadnaslov">Vođena fantazija</div><div class="video">' +
      videoOkvir(m.fantazija, "Vođena fantazija") + "</div>" +
      '<span class="tiho">Sedi ili lezi udobno. Slušaj kad imaš mir i niko te ne prekida.</span></section>';
    if (m.pismo) h += '<section class="pismo" aria-label="Reč od Milice"><div class="glava"><img src="slike/milica.jpg" alt="Milica Bilbija"><span><span class="nadnaslov" style="font-size:10px">Pre videa</span>' +
      '<span style="display:block;font-family:var(--serif);font-size:19px;color:var(--ink)">Reč od Milice</span></span></div><p class="tekst">' + esc(m.pismo) + '</p><span class="potpis">Milica</span></section>';
    h += '</div><aside class="strana kolona">';
    var uz = "";
    if (link(m.sveska)) uz += '<a class="red" href="' + esc(link(m.sveska)) + '" target="_blank" rel="noopener"><span style="flex:1"><span class="naziv" style="font-size:20px">Radna sveska</span><span class="pod">PDF · za ovaj modul</span></span>' + STRELICA + "</a>";
    else if (sveska) uz += '<a class="red" href="' + esc(link(sveska.link)) + '" target="_blank" rel="noopener"><span style="flex:1"><span class="naziv" style="font-size:20px">' + esc(sveska.naziv) + '</span><span class="pod">PDF · strana modula ' + esc(m.id) + "</span></span>" + STRELICA + "</a>";
    if (mapa) uz += '<a class="red" href="' + esc(mapa) + '" target="_blank" rel="noopener"><span style="flex:1"><span class="naziv" style="font-size:20px">Mapa pojmova</span><span class="pod">Kad naiđeš na reč koju ne razumeš</span></span>' + STRELICA + "</a>";
    if (m.zadatak) uz += '<div class="red" style="display:block"><span class="naziv" style="font-size:20px">' + (clanstvo(p) ? "Za ovaj mesec" : "Zadatak za ovu nedelju") + '</span><span class="pod" style="font-size:14px;color:var(--tx);margin-top:6px">' + esc(m.zadatak) + "</span></div>";
    var tv = tvojModul(p, m);
    if (tv) h += '<section class="tvoj-modul" aria-label="Tvoj modul"><div class="nadnaslov">Tvoj modul · ' + esc(tv.naziv) + '</div><p class="tiho">Ovaj modul je za tebe najvažniji. Zastani duže i ne žuri sa zadatkom.</p><ul class="lista-saveta">' +
      (tv.saveti || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></section>";
    if (m.pitanje) h += '<section class="pitanje-dnevnik" aria-label="Pitanje za dnevnik"><div class="nadnaslov">Pitanje za dnevnik</div><p class="posle-tekst" style="font-size:21px;text-align:left">' + esc(m.pitanje) + '</p><a class="dugme obrub" href="#/dnevnik" id="u-dnevnik">Zapiši u dnevnik</a></section>';
    if (uz) h += '<section aria-label="Uz modul"><div class="nadnaslov">' + (clanstvo(p) ? "Uz ovaj mesec" : "Uz modul") + '</div>' + uz + "</section>";
    if (m.trebalo || m.recenica) h += '<section class="trebalo" aria-label="Šta ti je tada trebalo"><div class="nadnaslov">Šta ti je tada trebalo</div>' +
      (m.trebalo ? '<p class="tekst">' + esc(m.trebalo) + "</p>" : "") + (m.recenica ? '<p class="recenica">„' + esc(m.recenica) + '”</p>' : "") + "</section>";
    h += '<div style="display:flex;flex-direction:column;gap:6px">' +
      (x.gotovo ? (sledeci && !clanstvo(p) && !zakljucan(p, sledeci) ? '<a class="dugme" href="#/modul/' + p.id + "/" + sledeci.id + '">Sledeći modul</a>' : "")
        : '<button class="dugme" id="gotovo">' + (clanstvo(p) ? "Pogledao sam ovaj mesec" : "Odgledao sam ovaj modul") + '</button>') +
      '<a class="tihi-link" href="#/">Završio sam za danas</a></div></aside></div></main>' + meni("soba");
    app.innerHTML = h;
    var dg = document.getElementById("gotovo");
    if (dg) dg.addEventListener("click", function () {
      dg.disabled = true;
      baza.sacuvajNapredak(p.id, m.id, { gotovo: true }).then(function () { if (m.posle || m.posleZvuk) porukaPosle(p, m); else location.hash = "#/program/" + p.id; });
    });
    var ud = document.getElementById("u-dnevnik");
    if (ud) ud.addEventListener("click", function () { try { sessionStorage.setItem("soba_pitanje", m.pitanje); } catch (_) {} });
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
    var stavke = S.biblioteka.filter(function (b) { return JE_UREDNIK || pristup.indexOf(b.program) >= 0; });
    var otvorena = stavke.filter(function (b) { return b.id === otvoriId; })[0];
    var h = '<main class="ekran biblioteka">' + demoTraka() + '<div class="bib-slika"><img src="' + (otvorena ? otvorena.slika : "slike/biblioteka.jpg") + '" alt=""></div>' +
      '<div class="okvir pozdrav"><div class="nadnaslov">Biblioteka</div>' +
      '<h1 style="font-size:42px">Za večeri kad ti <em>treba mir</em></h1><p class="tekst">Slušaj sa slušalicama, u tišini.</p></div>';
    if (otvorena) h += '<section class="okvir blok otvoreno" style="display:flex;flex-direction:column;gap:10px"><div class="video">' +
      (otvorena.vimeo ? videoOkvir(otvorena.vimeo, otvorena.naziv)
        : '<img src="' + otvorena.slika + '" alt=""><div class="prazno">Snimak uskoro</div>') + '</div><span class="tiho">' + esc(otvorena.naziv) + "</span>" +
      (link(otvorena.pdf) ? '<a class="dugme obrub" style="align-self:flex-start" href="' + esc(link(otvorena.pdf)) + '" target="_blank" rel="noopener">Otvori uputstvo (PDF)</a>' : "") + "</section>";
    h += '<div class="dve-kolone"><section class="okvir blok glavno" aria-label="Relaksacije"><div class="nadnaslov">Relaksacije</div>' +
      (stavke.length ? stavke.map(function (b) {
        return '<a class="red" href="#/biblioteka/' + b.id + '"><span style="width:46px;height:46px;border-radius:50%;border:1px solid var(--pl);display:flex;align-items:center;justify-content:center;flex:none"><svg width="13" height="13" viewBox="0 0 24 24" fill="#3D2440" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span>' +
          '<span style="flex:1"><span class="naziv" style="font-size:22px">' + esc(b.naziv) + '</span><span class="pod">' + esc(b.opis) + (JE_UREDNIK && pristup.indexOf(b.program) < 0 ? " · vidiš kao urednik" : "") + "</span></span></a>";
      }).join("") : '<p class="tekst" style="padding-top:12px">Ovde će biti relaksacije iz tvojih programa.</p>') + "</section>";
    var mape = S.programi.filter(function (p) { return pristup.indexOf(p.id) >= 0 && link(p.mapa); });
    h += '<aside class="strana">';
    h += '<section class="okvir blok" aria-label="Kutak za čitanje"><div class="nadnaslov">Kutak za čitanje</div><a class="red" href="#/citanje"><span style="flex:1"><span class="naziv" style="font-size:22px">Tekstovi za članove</span><span class="pod">Pomoć i samopomoć</span></span>' + STRELICA + "</a>" +
      '<a class="red" href="#/blog"><span style="flex:1"><span class="naziv" style="font-size:22px">Blog</span><span class="pod">Javni tekstovi</span></span>' + STRELICA + "</a></section>";
    if (mape.length) h += '<section class="okvir blok" aria-label="Za čitanje"><div class="nadnaslov">Za čitanje</div>' +
      mape.map(function (p) { return '<a class="red" href="' + esc(link(p.mapa)) + '" target="_blank" rel="noopener"><span style="flex:1"><span class="naziv" style="font-size:22px">Mapa pojmova</span><span class="pod">' + esc(p.naziv) + "</span></span>" + STRELICA + "</a>"; }).join("") + "</section>";
    h += "</aside></div></main>" + meni("bib");
    app.innerHTML = h;
  }

  /* ---------- Uređivanje (samo urednici) ---------- */
  var RIM = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"];
  var SLIKE = [["slike/cvetovi.jpg", "Cvetovi (Koren)"], ["slike/more.jpg", "More (Povratak sebi)"], ["slike/relaksacija.jpg", "Relaksacija"], ["slike/mesecna.jpg", "Svetlo i senka (Kutak)"], ["slike/biblioteka.jpg", "Večernje svetlo (Biblioteka)"], ["slike/cvetovi-u-plavom.jpg", "Cvetovi u plavom"], ["slike/sumrak-na-moru.jpg", "Sumrak na moru"], ["slike/plavo-cvece.jpg", "Plavo cveće"], ["slike/svetla-u-sumrak.jpg", "Svetla u sumrak"], ["slike/breskva-i-magla.jpg", "Breskva i magla"], ["slike/sljiva-i-plavo.jpg", "Šljiva i plavo"], ["slike/kartica-novac.jpg", "Kartica: Relaksacija za rad sa novcem"], ["slike/kartica-vidljivost.jpg", "Kartica: Relaksacija za rad na vidljivosti"], ["slike/kartica-povratak.jpg", "Kartica: Povratak sebi"], ["slike/milica.jpg", "Milica"]];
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
    var tabovi = [["pregled", "Pregled"], ["polaznici", "Polaznici"], ["kutak", "Kutak"], ["sadrzaj", "Programi"], ["biblioteka", "Biblioteka"], ["tekstovi", "Tekstovi"], ["naslovna", "Naslovna"], ["iskustvo", "Iskustvo"], ["zbunovi", "Žbunovi"], ["utisci", "Utisci"], ["ponuda", "Ponuda"], ["promocija", "Promocija"], ["kuponi", "Kuponi"]];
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
        polje("novi-uplate", "Koliko modula mu je otvoreno (prazno = svi)", "", "number", "Za one koji plaćaju na rate van Polar-a. Uz Koren i Povratak sebi automatski ide 6 meseci Kutka i pristup na 3 godine.") +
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
      mesto.innerHTML = '<p class="tiho" style="margin-bottom:20px">Blog čita svako, i bez prijave. Kutak za čitanje vide samo članovi Kutka.</p>' +
        '<div class="cipovi" style="margin-bottom:24px"><button class="cip' + (t.id ? "" : " uklj") + '" data-tekst="">+ Novi tekst</button>' + lista.map(function (x) {
          return '<button class="cip' + (x.id === t.id ? " uklj" : "") + '" data-tekst="' + esc(x.id) + '">' + esc(x.naslov || "Bez naslova") +
            ' <span class="tiho">· ' + (x.vidljivost === "blog" ? "Blog" : "Kutak") + (x.objavljeno ? "" : " · nacrt") + "</span></button>";
        }).join("") + "</div>" +
        '<section class="ured-blok forma-ured"><div class="nadnaslov">' + (t.id ? "Uredi tekst" : "Novi tekst") + "</div>" +
        polje("t-naslov", "Naslov", t.naslov) + polje("t-sazetak", "Kratak opis (vidi se u listi)", t.sazetak, "dugo") +
        izbor("t-gde", "Gde se objavljuje", [["kutak", "Kutak za čitanje · samo članovi"], ["blog", "Blog · javno, čita svako"]], t.vidljivost) +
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
    mesto.innerHTML = '<p class="tiho" style="margin-bottom:24px">Relaksacije i snimci u Biblioteci. Snimak vidi samo onaj ko ima izabrani program ili ga je kupio. Fajl do 50 MB (mp3, m4a ili PDF).</p>' +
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
      kopija.biblioteka.push({ id: "snimak-" + Date.now(), program: "koren", naziv: "Novi snimak", opis: "", vimeo: "", pdf: "", slika: "slike/relaksacija.jpg" });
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
      if (los) return javi("Fajl za „" + los.naziv + "” je otpremljen za drugi program. Otpremi ga ponovo, pa sačuvaj.", true);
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
    if (!p) { mesto.innerHTML = '<p class="tekst">Kutak nije pronađen.</p>'; return; }
    var red = p.moduli.map(function (m, i) { return i; }).reverse(); // najnoviji gore
    mesto.innerHTML = '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:24px"><a class="dugme obrub" href="#/program/' + p.id + '" target="_blank" rel="noopener">Pogledaj Kutak kao član</a>' +
      '<a class="dugme obrub" href="#/uredjivanje/tekstovi">Tekstovi za Kutak</a></div>' +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Vrh Kutka</div>' +
      polje("k-naslov", "Naslov", p.naslovKutka || "", "text", "Prazno = „Svakog meseca, malo bliže sebi.”") +
      polje("k-uvod", "Rečenica ispod naslova", p.uvodKutka || "", "dugo", "Prazno = „Jedan video, tekstovi i vežba. Ideš svojim tempom...”") +
      izbor("k-slika", "Slika na vrhu i na kartici meseca", SLIKE, p.slika) + "</section>" +
      '<section class="ured-blok"><div class="nadnaslov">Meseci</div><p class="tiho" style="margin:6px 0 14px">Najnoviji mesec je gore i njega članovi vide prvog. Mesec sa kvačicom „Nacrt” vidiš samo ti, pa sledeći mesec možeš da pripremiš unapred.</p>' +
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
      '<div class="ured-sacuvaj"><button class="dugme" id="k-sacuvaj">Sačuvaj Kutak</button></div>';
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
      uredKutak(mesto, kopija); javi("Novi mesec je dodat kao nacrt. Popuni ga, skini kvačicu Nacrt kad bude spreman i klikni Sačuvaj Kutak.");
    });
    mesto.querySelectorAll(".ukloni").forEach(function (b) {
      b.addEventListener("click", function () {
        if (b.dataset.potvrda !== "1") { b.dataset.potvrda = "1"; b.textContent = "Klikni još jednom da ukloniš mesec"; return; }
        procitaj(); p.moduli.splice(+b.dataset.i, 1);
        p.moduli.forEach(function (m, i) { m.rim = RIM[i] || String(i + 1); });
        uredKutak(mesto, kopija); javi("Mesec je uklonjen. Klikni Sačuvaj Kutak da ostane tako.");
      });
    });
    document.getElementById("k-sacuvaj").addEventListener("click", function () {
      procitaj();
      baza.sacuvajSadrzaj(kopija).then(function () { S = kopija; window.SOBA_SADRZAJ = S; javi("Kutak je sačuvan. Članovi odmah vide promene."); uredKutak(mesto); })
        .catch(function (e) { console.error(e); javi("Nije sačuvano. Proveri internet i probaj ponovo.", true); });
    });
  }

  var izabranaPonuda = "koren";
  function uredPonuda(mesto) {
    var o = ponudaZa(izabranaPonuda) || ponudaZa("koren");
    var jeProg = !!program(o.id) && !clanstvo(program(o.id));
    mesto.innerHTML = '<div class="cipovi" style="margin-bottom:24px">' + redosledPonude().map(function (id) {
        var x = ponudaZa(id); if (!x) return "";
        return '<button class="cip' + (id === o.id ? " uklj" : "") + '" data-ponuda="' + esc(id) + '">' + esc(x.naziv) + (x.skrivena ? " (skriveno)" : "") + "</button>"; }).join("") +
      '<button class="cip" id="nova-ponuda">+ Nova ponuda</button></div>' +
      '<section class="ured-blok forma-ured" id="nova-forma" hidden><div class="nadnaslov">Nova ponuda</div>' +
      polje("np-naziv", "Naziv", "", "text", "Npr. Vođena fantazija: Granice") +
      izbor("np-vrsta", "Šta prodaješ", [["snimak", "Snimak (vođena fantazija, relaksacija) · stiže u Biblioteku"], ["program", "Program sa modulima · 3 godine pristupa i 6 meseci Kutka na poklon"]], "snimak") +
      izbor("np-slika", "Slika", SLIKE, "slike/relaksacija.jpg") +
      '<button class="dugme" id="np-napravi">Napravi ponudu</button></section>' +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Prodajna stranica: ' + esc(o.naziv) + "</div>" +
      '<p class="tiho">Ovo vidi svako, i ko nije kupio. <a href="#/ponuda/' + esc(o.id) + '" target="_blank" rel="noopener">Pogledaj stranicu</a></p>' +
      '<div class="polaris-kod"><strong>Kod ponude: ' + esc(o.id) + '</strong><br>U Polar-u, kod proizvoda, u Metadata dodaj <b>program</b> = <b>' + esc(o.id) + '</b>.' +
      (jeProg ? ' Za plaćanje na rate dodaj i <b>rate</b> = broj rata (npr. 4).' : "") + " Bez toga kupac ne dobija pristup.</div>" +
      polje("po-naziv", "Naziv na stranici", o.naziv) +
      izbor("po-slika", "Slika", SLIKE, o.slika) +
      '<label class="potvrda-red"><input type="checkbox" id="po-skrivena"' + (o.skrivena ? " checked" : "") + "> Sakrij sa stranice Pridruži se (stranica i dalje radi preko direktnog linka)</label>" +
      polje("po-kupi", "Link za kupovinu u celosti (Polar checkout link)", o.kupi, "url", "Polar → Products → Checkout Links. Dok su oba linka prazna, na dugmetu piše „Uskoro”.") +
      polje("po-cena", "Cena u celosti", o.cena, "text", "Npr. 229 € ili 19 € mesečno") +
      polje("po-kupirate", "Link za kupovinu na rate (nije obavezno)", o.kupiRate, "url") +
      polje("po-cenarate", "Cena na rate (nije obavezno)", o.cenaRate, "text", "Npr. 4 × 60 €") +
      polje("po-nacin", "Kako se plaća", o.nacin, "text") +
      polje("po-podnaslov", "Podnaslov", o.podnaslov) +
      polje("po-zakoga", "Za koga je", o.zaKoga, "dugo") +
      polje("po-opis", "Kako izgleda", o.opis, "dugo") +
      polje("po-dobijas", "Šta dobijaš (svaki red jedna stavka)", o.dobijas, "dugo") +
      poljeFajl("po-uvod", "Tvoj uvod: video ili audio o ovom proizvodu", poljePonude(o, "uvod", ""), "ponuda", "audio/*", "Nalepi YouTube (Unlisted) ili Vimeo link za video. Audio (mp3, m4a) otpremi ovde. Stoji na vrhu stranice pod naslovom Reč od Milice.") +
      polje("po-utisci", "Utisci (svaki utisak odvojen praznim redom; poslednji red počinje crticom, npr. - Polaznica radionice)", poljePonude(o, "utisci", UTISCI_OSNOVNI), "dugo") +
      polje("po-pitanja", "Česta pitanja (pitanje u prvom redu, odgovor ispod, pa prazan red)", poljePonude(o, "pitanja", osnovnaPitanja(o)), "dugo") +
      '<button class="dugme" id="po-sacuvaj">Sačuvaj stranicu</button></section>';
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
    document.getElementById("po-sacuvaj").addEventListener("click", function () {
      var sve = JSON.parse(JSON.stringify(PODESAVANJA.ponuda || {}));
      var ranije = sve[o.id] || {};
      sve[o.id] = { vrsta: ranije.vrsta, naziv: vr("po-naziv"), slika: vr("po-slika"), skrivena: document.getElementById("po-skrivena").checked, kupi: vr("po-kupi"), cena: vr("po-cena"), kupiRate: vr("po-kupirate"), cenaRate: vr("po-cenarate"), nacin: vr("po-nacin"), podnaslov: vr("po-podnaslov"), zaKoga: vr("po-zakoga"), opis: vr("po-opis"), dobijas: document.getElementById("po-dobijas").value.trim(),
        uvod: vr("po-uvod"), utisci: document.getElementById("po-utisci").value.trim(), pitanja: document.getElementById("po-pitanja").value.trim() };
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
          var id = b.dataset.objavi, tekst = document.getElementById("ob-tekst-" + id).value.trim().replace(/^[„"]|[”"]$/g, ""), potpis = document.getElementById("ob-potpis-" + id).value.trim();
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
    if (ob) return '<div class="objava-blok"><p class="tiho"><strong>Objavljeno</strong>' + (ob.ponuda ? " · na stranici: " + esc((ponudaZa(ob.ponuda) || {}).naziv || ob.ponuda) : "") + (ob.sajt ? " · na sajtu" : "") + '</p><blockquote>„' + esc(ob.tekst) + '”</blockquote><p class="tiho">' + esc(ob.potpis) + '</p><button class="malo-dugme" data-skini="' + esc(id) + '">Skini sa sajta i platforme</button></div>';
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
    var blok = "„" + tekst + "”\n- " + potpis;
    var sve = JSON.parse(JSON.stringify(PODESAVANJA.ponuda || {})), obj = JSON.parse(JSON.stringify(PODESAVANJA.objavljeniUtisci || {})), sajt = (PODESAVANJA.utisciSajt || []).slice();
    var koraci = Promise.resolve();
    if (ponudaId) {
      var o = ponudaZa(ponudaId) || { id: ponudaId }, staro = poljePonude(o, "utisci", UTISCI_OSNOVNI);
      sve[ponudaId] = sve[ponudaId] || {}; sve[ponudaId].utisci = blok + (staro ? "\n\n" + staro : "");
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
    var modOpc = prog ? prog.moduli.map(function (m) { return [m.id, "Modul " + m.rim + " · " + m.naziv]; }) : [];
    var ponOpc = opcijePonuda();
    // Predlog koji ima samo deo naziva (npr. "vidljiv") prevedi u pravi kod, da se vidi u izboru.
    function kod(x) { return nadjiPonudu(x) || ""; }
    mesto.innerHTML =
      '<section class="ured-blok" id="iskustvo-pregled"><div class="nadnaslov">Šta tvoje polaznike najviše muči</div><p class="tiho">Učitavam...</p></section>' +
      '<section class="ured-blok forma-ured"><div class="nadnaslov">Dobrodošlica</div><p class="tiho">Vidi je svaki polaznik na naslovnoj dok ne klikne „Hvala, idem dalje”. Ispred naslova sam dopiše njegovo ime.</p>' +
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
      if (los) return javi("Koren „" + los.naziv + "” mora da ima tačno tri rečenice u testu.", true);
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
      izbor("n-slika", "Fotografija na ulazu", SLIKE, n.slikaUlaz || "slike/cvetovi.jpg") +
      '<button class="dugme" id="sacuvaj-naslovnu">Sačuvaj naslovnu</button></section>' +
      '';
    document.getElementById("sacuvaj-naslovnu").addEventListener("click", function () {
      var v = { recenica: vr("n-recenica"), poruka: vr("n-poruka"), slikaUlaz: vr("n-slika") };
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
        izbor("pr-slika", "Fotografija", SLIKE, "slike/more.jpg") +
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
      izbor("k-trajanje", "Za pretplate (Povratak sebi, Kutak) popust važi", [["once", "samo prvu uplatu"], ["repeating", "nekoliko meseci"], ["forever", "na svaku uplatu"]], "once") +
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
    if (put[0] === "ponuda" || put[0] === "hvala") {
      window.scrollTo(0, 0);
      if (put[0] === "hvala") return ekranHvala();
      var nastavi = function (pristup) {
        var o = put[1] && ponudaZa(put[1]);
        return o ? ekranPonudaJedna(o, pristup) : ekranPonuda(pristup);
      };
      if (!korisnik) return nastavi([]);
      if (!SADRZAJ_UCITAN) return pripremi().then(prikazi);
      return baza.pristup().then(function (r) { nastavi(prosiri(r)); }).catch(function () { nastavi([]); });
    }
    if (!korisnik) { SADRZAJ_UCITAN = false; JE_UREDNIK = false; crtajBastu(); return ekranUlaz(); }
    if (!SADRZAJ_UCITAN) return pripremi().then(prikazi);
    crtajBastu();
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
    var delovi = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    window.scrollTo(0, 0);
    if (delovi[0] === "zbun" && delovi[1] === "novi") {
      var z0 = LICNO.zbun, d0 = z0 && z0.poslednji ? danaOd(z0.poslednji) : null;
      if (d0 == null || d0 >= ZBUN_PONOVO_DANA || JE_UREDNIK) { ZBUN_STANJE = "prikazan"; return ekranZbunUvod(function () { ZBUN_STANJE = "gotovo"; location.hash = "#/basta"; prikazi(); }, true); }
      location.hash = "#/basta"; return;
    }
    if (delovi[0] === "uredjivanje") return JE_UREDNIK ? ekranUredjivanje(delovi[1] || "pregled") : (location.hash = "#/");
    if (delovi[0] === "dnevnik") return baza.dnevnik().then(function (s) { ekranDnevnik(s, delovi[1]); }).catch(greska);
    Promise.all([baza.pristup(), baza.napredak()]).then(function (r) {
      var pristup = prosiri(r[0]), napredak = r[1];
      if (delovi[0] === "program") { var p = program(delovi[1]); return p ? ekranProgram(p, pristup, napredak) : ekranSoba(pristup, napredak); }
      if (delovi[0] === "modul") {
        var pp = program(delovi[1]); var m = pp && pp.moduli.filter(function (x) { return x.id === delovi[2]; })[0];
        return m ? ekranModul(pp, m, pristup, napredak) : ekranSoba(pristup, napredak);
      }
      if (delovi[0] === "test-korena") return delovi[1] === "rezultat" ? ekranRezultatKorena(pristup) : ekranTestKorena(pristup);
      if (delovi[0] === "biblioteka") return ekranBiblioteka(pristup, delovi[1]);
      if (delovi[0] === "basta") return ekranBasta(pristup, napredak);
      if (delovi[0] === "citanje") return ekranCitanje(pristup, delovi[1]);
      ekranSoba(pristup, napredak);
    }).catch(greska);
  }

  function pripremi() {
    return baza.podesavanja().then(function (p) { PODESAVANJA = p || {}; }).catch(function () {})
      .then(function () {
        if (!korisnik || SADRZAJ_UCITAN) return;
        return Promise.all([baza.jeUrednik(), baza.ucitajSadrzaj()]).then(function (r) {
          JE_UREDNIK = r[0]; if (r[1] && r[1].programi) { S = dopuni(r[1]); window.SOBA_SADRZAJ = S; }
          SADRZAJ_UCITAN = true;
        }).catch(function (e) { console.error(e); SADRZAJ_UCITAN = true; }).then(ucitajLicno);
      });
  }

  window.addEventListener("hashchange", prikazi);
  baza.init().then(pripremi).then(prikazi).catch(greska);
})();
