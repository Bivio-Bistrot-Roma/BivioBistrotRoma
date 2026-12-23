/* Tema Capodanno del menu: comportamento (lo stile è in capodanno.css). Stesso schema di natale.js: caricato solo con il
 * tema acceso, prima di script.js, e prepara window.BIVIO_TEMA (gatto con il papillon, avvia → razzo e mezzanotte).
 * In più disegna da sé, mentre la pagina si carica: i fuochi d'artificio sul sipario, i nastri nell'intestazione,
 * il perlage nell'onda.
 * Tutto è solo decorativo (aria-hidden), tranne gli auguri di mezzanotte che vengono anche letti. Con il movimento
 * ridotto i nastri restano fermi; niente perlage, razzo e fuochi.
 * Solo debug: ?razzo=1 fa partire sempre il razzo, ?mezzanotte=1 fa scattare gli auguri dopo due secondi. */
(function () {
  "use strict";

  var NS_SVG = "http://www.w3.org/2000/svg";
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var ORO = "#B8893B", LUCE = "#F2C14E", BORDEAUX = "#731223", CREMA = "#FEE2B3";

  function parametro(nome) {
    var m = new RegExp("[?&]" + nome + "=([a-z0-9]+)").exec(location.search);
    return m ? m[1] : "";
  }

  function svg(tag, attrs) {
    var node = document.createElementNS(NS_SVG, tag);
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  function elemento(tag, classe) {
    var node = document.createElement(tag);
    node.className = classe;
    return node;
  }

  function togli(node) { if (node.parentNode) node.parentNode.removeChild(node); }

  // ---------------------------------------------------------------- Un fuoco d'artificio
  // Disegno a tratto: raggi che corrono dal centro verso fuori (un trattino che scorre lungo ogni raggio, in CSS) con le
  // punte che ricadono un poco, una corona interna più corta e una scintilla in cima a ogni raggio lungo.
  /** Il fuoco come <svg>, largo 2 × raggio px. `colori` in giro sui raggi; `ritardo` e `durata` in secondi. */
  function fuoco(raggio, colori, ritardo, durata) {
    var disegno = svg("svg", { class: "fuoco", viewBox: "-52 -52 104 104", width: raggio * 2, height: raggio * 2, focusable: "false", "aria-hidden": "true" });
    disegno.style.setProperty("--fr", (ritardo || 0) + "s");
    disegno.style.setProperty("--fd", (durata || 1.3) + "s");
    var raggi = 16, giro = Math.random() * Math.PI;
    for (var i = 0; i < raggi; i++) {
      var a = giro + i / raggi * Math.PI * 2;
      var lungo = 41 + Math.random() * 7;
      var x = Math.cos(a) * lungo, y = Math.sin(a) * lungo;
      var colore = colori[i % colori.length];
      disegno.appendChild(svg("path", {
        class: "fuoco__raggio", pathLength: 1, stroke: colore,
        d: "M" + (Math.cos(a) * 7).toFixed(1) + " " + (Math.sin(a) * 7).toFixed(1) +
          "Q" + (x * .65).toFixed(1) + " " + (y * .65 - 2).toFixed(1) + " " + x.toFixed(1) + " " + (y + 4).toFixed(1)
      }));
      disegno.appendChild(svg("circle", { class: "fuoco__punta", cx: x.toFixed(1), cy: (y + 4).toFixed(1), r: 1.5, fill: colore }));
      var b = a + Math.PI / raggi;
      disegno.appendChild(svg("path", {
        class: "fuoco__raggio fuoco__raggio--corto", pathLength: 1, stroke: colori[(i + 1) % colori.length],
        d: "M" + (Math.cos(b) * 5).toFixed(1) + " " + (Math.sin(b) * 5).toFixed(1) + "L" + (Math.cos(b) * 25).toFixed(1) + " " + (Math.sin(b) * 25 + 1.5).toFixed(1)
      }));
    }
    return disegno;
  }

  /** Mette un fuoco nel punto (x, y) di `dove`, e lo toglie quando è finito. */
  function accendi(dove, x, y, raggio, colori, ritardo) {
    var f = fuoco(raggio, colori, ritardo, 1.5);
    f.style.left = x + "px";
    f.style.top = y + "px";
    dove.appendChild(f);
    window.setTimeout(function () { togli(f); }, ((ritardo || 0) + 1.8) * 1000);
  }

  // ---------------------------------------------------------------- Sipario: i fuochi attorno al logo
  // Vanno messi dentro il velo appena il velo entra nella pagina, prima del primo disegno, così partono insieme al
  // resto del sipario: per questo si osserva la pagina mentre il browser la legge.
  // [sinistra, alto] in % dello schermo, raggio in px, ritardo in secondi
  var FUOCHI_SIPARIO = [
    [20, 27, 74, .1], [80, 21, 88, .32], [46, 12, 62, .58], [12, 66, 58, .22], [88, 62, 64, .05]
  ];

  function vestiSipario(sipario) {
    if (reducedMotion.matches || document.documentElement.classList.contains("senza-intro")) return;
    FUOCHI_SIPARIO.forEach(function (p, i) {
      var f = fuoco(p[2], i % 2 ? [BORDEAUX, ORO] : [ORO, "#D9A441", BORDEAUX], p[3], 1.25);
      f.style.left = p[0] + "%";
      f.style.top = p[1] + "%";
      sipario.appendChild(f);
    });
  }

  (function aspettaSipario() {
    var c = document.querySelector(".sipario");
    if (c) { vestiSipario(c); return; }
    if (!("MutationObserver" in window)) return;
    var occhio = new MutationObserver(function () {
      var s = document.querySelector(".sipario");
      if (!s) return;
      occhio.disconnect();
      vestiSipario(s);
    });
    occhio.observe(document.documentElement, { childList: true, subtree: true });
  })();

  // ---------------------------------------------------------------- Intestazione: i nastri
  // Da ciascun angolo in alto pendono due nastri di carta arricciati, nello spazio libero tra il bordo e il logo. Un
  // nastro è una fascia che gira a elica attorno a un asse (una curva di Bézier): il davanti chiaro, il rovescio più
  // scuro, sottile ai lati e larga in mezzo come la carta vera.
  // Ogni voce: asse [x0,y0, x1,y1, x2,y2, x3,y3], spire, ampiezza, larghezza della carta, [davanti, dietro], secondi del
  // dondolio.
  var NASTRI = [
    { asse: [7, -14, 12, 40, 2, 90, 11, 150], spire: 6, ampiezza: 6.5, carta: 8, colori: ["#E3B04B", "#A87A2C"], secondi: 5.6 },
    { asse: [-6, 48, 22, 44, 27, 70, 25, 128], spire: 4, ampiezza: 6, carta: 7, colori: ["#8E1B30", "#4F0916"], secondi: 4.6 }
  ];

  function nastro(n) {
    var a = n.asse, passi = Math.round(n.spire * 24), davanti = "", dietro = "";
    function bezier(s, k) {
      var r = 1 - s;
      return r * r * r * a[k] + 3 * r * r * s * a[k + 2] + 3 * r * s * s * a[k + 4] + s * s * s * a[k + 6];
    }
    function punto(i) {
      var s = i / passi, giro = i / 24 * Math.PI * 2;
      // Chi parte dal lato esce teso e si arriccia strada facendo; verso il fondo le spire si stringono un poco
      var ampiezza = n.ampiezza * (a[0] < 0 ? Math.min(1, s * 2.2) : 1) * (1 - s * .25);
      return [bezier(s, 0) - Math.cos(giro) * ampiezza, bezier(s, 1) + Math.sin(giro) * ampiezza * .3, n.carta * (1 - s * .3)];
    }
    // Mezza spira alla volta: la prima metà di ogni giro passa davanti, la seconda dietro
    for (var i = 0; i < passi; i += 12) {
      var sopra = [], sotto = [];
      for (var j = i; j <= Math.min(i + 12, passi); j++) {
        var p = punto(j);
        sopra.push(p[0].toFixed(1) + " " + (p[1] - p[2] / 2).toFixed(1));
        sotto.unshift(p[0].toFixed(1) + " " + (p[1] + p[2] / 2).toFixed(1));
      }
      var fascia = "M" + sopra.concat(sotto).join("L") + "Z";
      if (i / 12 % 2) dietro += fascia; else davanti += fascia;
    }
    var g = svg("g", { class: "nastro" });
    g.style.transformOrigin = a[0] + "px " + a[1] + "px";
    g.style.animationDuration = n.secondi + "s";
    g.appendChild(svg("path", { fill: n.colori[1], stroke: n.colori[1], d: dietro }));
    g.appendChild(svg("path", { fill: n.colori[0], stroke: n.colori[0], d: davanti }));
    return g;
  }

  function avviaNastri() {
    var header = document.querySelector(".site-header");
    if (!header || header.querySelector(".nastri")) return;
    ["sinistra", "destra"].forEach(function (lato) {
      var disegno = svg("svg", { class: "nastri nastri--" + lato, viewBox: "0 0 48 170", width: 48, height: 170, focusable: "false", "aria-hidden": "true" });
      NASTRI.forEach(function (n) { disegno.appendChild(nastro(n)); });
      header.insertBefore(disegno, header.firstChild); // sotto le pillole e sotto il logo
    });
  }

  // ---------------------------------------------------------------- Il perlage
  // Oltre alle dieci bollicine di sempre (dorate, in capodanno.css) sei bollicine piccole e veloci, due per colonna:
  // poche apposta, in alto ci sono già i nastri.
  function avviaPerlage() {
    var onda = document.querySelector(".onda");
    if (!onda || reducedMotion.matches || onda.querySelector(".onda__bolla--perla")) return;
    var svgOnda = onda.querySelector("svg");
    [16, 49, 81].forEach(function (centro) {
      for (var i = 0; i < 2; i++) {
        var b = elemento("span", "onda__bolla onda__bolla--perla");
        b.style.left = (centro + (Math.random() - .5) * 7).toFixed(1) + "%";
        b.style.setProperty("--d", (2 + Math.random() * 2.5).toFixed(1) + "px");
        var t = 2.6 + Math.random() * 2.2;
        b.style.setProperty("--t", t.toFixed(2) + "s");
        b.style.setProperty("--r", (-Math.random() * t).toFixed(2) + "s");
        onda.insertBefore(b, svgOnda); // l'onda è disegnata dopo e le copre finché non ne escono
      }
    });
  }

  function vestiPagina() { avviaNastri(); avviaPerlage(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", vestiPagina);
  else vestiPagina();

  // ---------------------------------------------------------------- Aspettare il momento buono
  /** Chiama fn quando la pagina si vede e non c'è nessun pop-up aperto (subito, se è già così). */
  function quandoLibera(fn) {
    function riprova() { window.setTimeout(function () { quandoLibera(fn); }, 800); }
    if (document.hidden) {
      document.addEventListener("visibilitychange", function torna() {
        if (document.hidden) return;
        document.removeEventListener("visibilitychange", torna);
        riprova();
      });
      return;
    }
    var aperto = document.querySelector("dialog[open]");
    if (aperto) {
      aperto.addEventListener("close", function chiuso() {
        aperto.removeEventListener("close", chiuso);
        riprova();
      });
      return;
    }
    fn();
  }

  // ---------------------------------------------------------------- Il razzo
  // Come la cometa di Natale: qualche secondo dopo l'apertura, al massimo una volta per sessione e una volta su
  // 1/RAZZO_PROBABILITA, un razzo sale dal fondo dello schermo e scoppia in alto. Toccato, scoppia subito e più grande.
  var RAZZO_PROBABILITA = 0.5;
  var RAZZO_CHIAVE = "bivio-razzo";

  function parteRazzo() {
    var w = window.innerWidth, h = window.innerHeight;
    var razzo = elemento("div", "razzo");
    razzo.setAttribute("aria-hidden", "true");
    razzo.style.left = Math.round(w * (.25 + Math.random() * .5)) + "px";
    razzo.style.setProperty("--sale-razzo", Math.round(-h * (.68 + Math.random() * .12)) + "px");
    razzo.appendChild(elemento("span", "razzo__scia"));
    var testa = elemento("span", "razzo__testa");
    razzo.appendChild(testa);
    var fatto = false;
    function scoppia(toccato) {
      if (fatto) return;
      fatto = true;
      var box = testa.getBoundingClientRect();
      var x = box.left + box.width / 2, y = box.top + box.height / 2;
      togli(razzo);
      var cielo = elemento("div", "cielo");
      cielo.setAttribute("aria-hidden", "true");
      document.body.appendChild(cielo);
      accendi(cielo, x, y, toccato ? 150 : 90, [ORO, BORDEAUX, LUCE], 0);
      if (toccato) {
        accendi(cielo, x - 85, y + 45, 70, [BORDEAUX, ORO], .25);
        accendi(cielo, x + 85, y + 20, 78, [LUCE, ORO], .4);
      }
      window.setTimeout(function () { togli(cielo); }, 2600);
    }
    razzo.addEventListener("animationend", function (e) { if (e.animationName === "razzo-sale") scoppia(false); });
    testa.addEventListener("pointerdown", function (e) { e.preventDefault(); scoppia(true); });
    window.setTimeout(function () { scoppia(false); }, 3200); // riserva, se animationend non arriva
    document.body.appendChild(razzo);
  }

  function avviaRazzo() {
    if (reducedMotion.matches || parametro("mezzanotte") === "1") return;
    var sempre = parametro("razzo") === "1";
    if (!sempre) {
      try {
        if (sessionStorage.getItem(RAZZO_CHIAVE)) return;
        sessionStorage.setItem(RAZZO_CHIAVE, "1");
      } catch (e) { /* storage bloccato: vale il solo tiro di dado */ }
      if (Math.random() > RAZZO_PROBABILITA) return;
    }
    window.setTimeout(function () { quandoLibera(parteRazzo); }, sempre ? 1500 : 6000 + Math.random() * 12000);
  }

  // ---------------------------------------------------------------- Mezzanotte
  // Chi ha il menu aperto allo scoccare del 1° gennaio (ora di Roma) vede scendere la notte, i fuochi e «Buon 2027 da Bivio Bistrot»;
  // chi lo apre, o lo riprende in mano, nei primi MEZZANOTTE_MINUTI li vede allora. Una volta per sessione; un tocco (o
  // Esc) chiude subito.
  var MEZZANOTTE_MINUTI = 15;
  var MEZZANOTTE_CHIAVE = "bivio-mezzanotte";
  var MEZZANOTTE_DURA = 7000; // l'ultimo fuoco parte a 5,2 s e dura 1,5: se la cambi, rivedi gli istanti in auguri()
  var mezzanotteVista = false;

  /** Data e ora di Roma: { anno, mese, giorno, secondi } (secondi dalla mezzanotte); ripiego: ora del telefono. */
  function adessoRoma() {
    var d = new Date();
    try {
      var p = {};
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Rome", year: "numeric", month: "numeric", day: "numeric",
        hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23"
      }).formatToParts(d).forEach(function (x) { p[x.type] = parseInt(x.value, 10); });
      if (p.year && !isNaN(p.hour)) return { anno: p.year, mese: p.month, giorno: p.day, secondi: p.hour * 3600 + p.minute * 60 + p.second };
    } catch (e) { /* Intl/timeZone non supportati */ }
    return { anno: d.getFullYear(), mese: d.getMonth() + 1, giorno: d.getDate(), secondi: d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() };
  }

  function auguri(anno) {
    var inglese = document.documentElement.lang === "en";
    var notte = elemento("div", "mezzanotte");
    var cielo = elemento("div", "mezzanotte__cielo");
    cielo.setAttribute("aria-hidden", "true");
    var testo = elemento("p", "mezzanotte__testo");
    testo.setAttribute("role", "status");
    notte.appendChild(cielo);
    notte.appendChild(testo);
    document.body.appendChild(notte);
    var grande = elemento("span", "mezzanotte__anno");
    grande.textContent = (inglese ? "Happy " : "Buon ") + anno;
    var piccolo = elemento("span", "mezzanotte__firma");
    piccolo.textContent = inglese ? "from Bivio Bistrot" : "da Bivio Bistrot";
    testo.appendChild(grande);
    testo.appendChild(piccolo);

    if (!reducedMotion.matches) {
      var w = window.innerWidth, h = window.innerHeight, base = Math.min(w, h, 620);
      // [x, y] in frazioni dello schermo, raggio in frazioni del lato corto, istante in secondi
      [
        [.26, .22, .30, .4], [.76, .17, .34, .9], [.5, .30, .42, 1.4], [.16, .70, .26, 1.9], [.84, .74, .30, 2.2],
        [.34, .14, .28, 2.7], [.70, .28, .38, 3.1], [.5, .80, .34, 3.6], [.20, .30, .36, 4.0], [.80, .20, .32, 4.4],
        [.5, .18, .48, 4.9], [.24, .76, .30, 5.0], [.78, .78, .30, 5.2]
      ].forEach(function (p, i) {
        accendi(cielo, p[0] * w, p[1] * h, p[2] * base, [[LUCE, CREMA], [LUCE, "#E0566B"], [CREMA, ORO]][i % 3], p[3]);
      });
    }

    var chiuso = false;
    function chiudi() {
      if (chiuso) return;
      chiuso = true;
      document.removeEventListener("keydown", tasto);
      notte.classList.add("mezzanotte--via");
      window.setTimeout(function () { togli(notte); }, 700);
    }
    function tasto(e) { if (e.key === "Escape") chiudi(); }
    notte.addEventListener("click", chiudi);
    document.addEventListener("keydown", tasto);
    window.setTimeout(chiudi, MEZZANOTTE_DURA);
  }

  var mezzanotteTimer = 0;
  function controllaMezzanotte() {
    if (mezzanotteVista) return;
    var r = adessoRoma();
    if (r.mese === 1 && r.giorno === 1 && r.secondi < MEZZANOTTE_MINUTI * 60) {
      mezzanotteVista = true;
      try {
        if (sessionStorage.getItem(MEZZANOTTE_CHIAVE) === String(r.anno)) return;
        sessionStorage.setItem(MEZZANOTTE_CHIAVE, String(r.anno));
      } catch (e) { /* storage bloccato: vale solo per questa pagina */ }
      quandoLibera(function () { auguri(r.anno); });
      return;
    }
    window.clearTimeout(mezzanotteTimer);
    mezzanotteTimer = window.setTimeout(controllaMezzanotte, (86400 - r.secondi) * 1000 + 200);
  }

  function avviaMezzanotte() {
    if (parametro("mezzanotte") === "1") {
      var r = adessoRoma();
      window.setTimeout(function () { quandoLibera(function () { auguri(r.mese === 12 ? r.anno + 1 : r.anno); }); }, 2000);
      return;
    }
    controllaMezzanotte();
    // Con lo schermo spento i timer si fermano: al ritorno si ricontrolla
    document.addEventListener("visibilitychange", function () { if (!document.hidden) controllaMezzanotte(); });
  }

  // ---------------------------------------------------------------- Per script.js
  window.BIVIO_TEMA = {
    // Il gatto del footer: mantelli di sempre, con un papillon dorato sotto il mento (stile in capodanno.css)
    gatto: {
      verso: function (lingua) { return lingua === "en" ? "Happy meow year!" : "Buon anno!"; },
      disegnaSopra: function (corpo, svgFn) {
        var papillon = svgFn("g", { class: "gatto__papillon" });
        papillon.appendChild(svgFn("path", { d: "M35.6 17L30.9 14.1Q30.1 17 30.9 19.9Z" }));
        papillon.appendChild(svgFn("path", { d: "M35.6 17L40.3 14.1Q41.1 17 40.3 19.9Z" }));
        papillon.appendChild(svgFn("circle", { cx: 35.6, cy: 17, r: 1.35 }));
        corpo.appendChild(papillon);
      }
    },
    avvia: function () {
      avviaRazzo();
      avviaMezzanotte();
    }
  };
})();
