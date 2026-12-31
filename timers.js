/* ===== v1.4.18 — Timers VFC Botty (PWA) : AMRAP, EMOM / Blocs, Intervalles, For Time. Accès : onglet ERGON uniquement. ===== */
(function () {
  "use strict";
  var PRESET_KEY = "vfc_botty_timer_presets_v1";
  var SOUND_KEY = "vfc_botty_timer_sound_v1";
  /* v1.4.18 — 3 préréglages d’exemple semés une seule fois ; supprimés, ils ne reviennent jamais. */
  var SEED_FLAG = "vfc_botty_timer_presets_seeded_v2";

  var ICONS = {
    watch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.5h5M12 2.5V6"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2.5L4.5 13.5H12l-1 8 8.5-11H12l1-8z"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 21V4"/><path d="M5.5 4.5h12l-2.5 4 2.5 4h-12"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
    unlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7"/></svg>',
    sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
    mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5.5M14 11v5.5"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M14.5 7.5l3 3"/></svg>'
  };
  var MODE_META = {
    amrap: { label: "AMRAP", color: "blue", icon: "repeat" },
    emom: { label: "EMOM / Blocs", color: "teal", icon: "clock" },
    intervals: { label: "Intervalles", color: "amber", icon: "bolt" },
    fortime: { label: "For Time", color: "violet", icon: "flag" }
  };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? h + ":" + pad(m) + ":" + pad(s) : m + ":" + pad(s);
  }
  function fmtShort(sec) {
    sec = Math.round(sec);
    if (sec < 60) return sec + " s";
    return fmt(sec);
  }
  function fmt1(sec) { // dixièmes pour les splits
    sec = Math.max(0, sec);
    var m = Math.floor(sec / 60), s = sec - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(0);
  }
  function parseMMSS(str) {
    str = String(str || "").trim().replace(",", ".").replace(/[′']/g, ":").toLowerCase();
    if (!str) return null;
    var m;
    if ((m = str.match(/^(\d+)\s*s$/))) return Number(m[1]);
    if ((m = str.match(/^(\d+)\s*(?:m|min)$/))) return Number(m[1]) * 60;
    if ((m = str.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/))) {
      if (m[3] != null) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      return Number(m[1]) * 60 + Number(m[2]);
    }
    if ((m = str.match(/^(\d+(?:\.\d+)?)$/))) return Math.round(Number(m[1]) * 60); // nombre seul = minutes
    return null;
  }

  /* ---------- Préréglages ---------- */
  function defaults(kind) {
    var base = { kind: kind, countdown: 10, beeps: true, wake: true };
    if (kind === "emom") return Object.assign(base, {
      emomMode: "same", blockSec: 60, workSec: 40, restSec: 20, restRemainder: false, cycles: 5,
      blocks: [{ name: "Wall Balls (9 kg)" }, { name: "SkiErg" }, { name: "Burpees" }],
      seq: [
        { name: "SkiErg", work: 60, rest: 0, dur: 60 },
        { name: "Run", work: 120, rest: 0, dur: 120 },
        { name: "Wall Balls", work: 150, rest: 30, dur: 180 },
        { name: "Run", work: 120, rest: 0, dur: 120 },
        { name: "Burpees", work: 40, rest: 20, dur: 60 }
      ],
      seqCycles: 2
    });
    if (kind === "amrap") return Object.assign(base, { duration: 1200 });
    if (kind === "intervals") return Object.assign(base, { work: 40, rest: 20, rounds: 10, sets: 1, setRest: 60 });
    return Object.assign(base, { capOn: true, cap: 2700 });
  }
  function seedPresets() {
    var emom15 = Object.assign(defaults("emom"), { blockSec: 60, workSec: 40, restSec: 20, cycles: 5 });
    var pyr = Object.assign(defaults("emom"), { emomMode: "seq", seqCycles: 2 });
    return [
      { id: "seed-emom15", name: "EMOM 15' · 40 s / 20 s (5 cycles)", builtin: true, cfg: emom15 },
      { id: "seed-pyr", name: "Pyramide 1'–2'–3'–2'–1' (2 cycles)", builtin: true, cfg: pyr },
      { id: "seed-amrap60", name: "AMRAP 60' · Endurance HYROX", builtin: true, cfg: Object.assign(defaults("amrap"), { duration: 3600 }) }
    ];
  }
  /* v1.4.18 — exemples v1.4.16/17 retirés de la liste d’exemples (E2MOM, Intervalles, For Time) : retirés une seule fois lors de la migration. */
  var RETIRED_SEEDS = { "seed-e2mom": 1, "seed-int": 1, "seed-ft": 1 };
  /* v1.4.17 — Durée par bloc : chaque bloc = Travail + Récup (récup possible, 0 par défaut). dur = work + rest. */
  function normSeqBlock(s, i) {
    s = s || {};
    var work, rest;
    var hasRest = s.rest != null && isFinite(Number(s.rest));
    if (hasRest) {
      work = Math.max(0, Math.round(Number(s.work) || 0));
      rest = Math.max(0, Math.round(Number(s.rest) || 0));
    } else {
      var dur = Math.max(0, Math.round(Number(s.dur) || 0));
      if (s.split && s.work != null && Number(s.work) < dur) {
        work = Math.max(0, Math.round(Number(s.work) || 0));
        rest = dur - work;
      } else {
        work = dur || Math.max(0, Math.round(Number(s.work) || 0));
        rest = 0;
      }
    }
    if (work + rest < 5) { work = 5; rest = 0; }
    return { name: s.name || ("Bloc " + ((i || 0) + 1)), work: work, rest: rest, dur: work + rest };
  }
  function normCfg(c) {
    if (c && c.kind === "emom" && Array.isArray(c.seq)) c.seq = c.seq.map(normSeqBlock);
    return c;
  }

  function normPresets(arr) { return arr.filter(function (p) { return p && p.cfg; }).map(function (p) { normCfg(p.cfg); return p; }); }
  function loadPresets() {
    var raw = null, seeded = false;
    try { raw = localStorage.getItem(PRESET_KEY); } catch (e) {}
    try { seeded = localStorage.getItem(SEED_FLAG) === "1"; } catch (e) {}
    var arr = null;
    if (raw != null) { try { var parsed = JSON.parse(raw); if (Array.isArray(parsed)) arr = parsed; } catch (e) {} }
    if (seeded) return arr ? normPresets(arr) : [];
    /* Premier chargement v1.4.18 : liste existante (v1.4.16/17) → on garde les 3 exemples restants + les préréglages perso ;
       aucune liste → on sème les 3 exemples. Ensuite le drapeau empêche tout réensemencement. */
    var out;
    if (arr) out = normPresets(arr).filter(function (p) { return !(p.builtin && RETIRED_SEEDS[p.id]); });
    else out = seedPresets();
    savePresets(out);
    try { localStorage.setItem(SEED_FLAG, "1"); } catch (e) {}
    return out;
  }
  function savePresets(arr) { try { localStorage.setItem(PRESET_KEY, JSON.stringify(arr)); } catch (e) {} }

  function presetSub(p) {
    var c = p.cfg;
    if (c.kind === "emom") {
      if (c.emomMode === "seq") return c.seq.length + " blocs × " + c.seqCycles + " cycle" + (c.seqCycles > 1 ? "s" : "") + " · " + fmt(totalOf(c));
      return c.blocks.length + " bloc" + (c.blocks.length > 1 ? "s" : "") + " × " + c.cycles + " cycles · " + fmt(c.blockSec) + " · " + (c.restRemainder ? "récup = reste du bloc" : fmtShort(c.workSec) + " / " + fmtShort(c.restSec)) + " · " + fmt(totalOf(c));
    }
    if (c.kind === "amrap") return "Compte à rebours " + fmt(c.duration) + " + tours";
    if (c.kind === "intervals") return "Travail " + fmtShort(c.work) + " · Récup " + fmtShort(c.rest) + " × " + c.rounds + (c.sets > 1 ? " · " + c.sets + " séries" : "") + " · " + fmt(totalOf(c));
    return c.capOn ? "Chrono croissant · cap " + fmt(c.cap) : "Chrono croissant · sans limite";
  }

  /* ---------- Durées ---------- */
  function totalOf(c) {
    if (c.kind === "emom") {
      if (c.emomMode === "seq") return c.seq.reduce(function (a, b) { return a + b.dur; }, 0) * c.seqCycles;
      return c.blockSec * c.blocks.length * c.cycles;
    }
    if (c.kind === "amrap") return c.duration;
    if (c.kind === "intervals") {
      var per = c.rounds * (c.work + c.rest);
      return c.sets * per + Math.max(0, c.sets - 1) * c.setRest - (c.sets * c.rounds > 0 ? c.rest : 0);
    }
    return c.capOn ? c.cap : 0;
  }
  function cycleOf(c) { return c.seq.reduce(function (a, b) { return a + b.dur; }, 0); }

  /* Phases de travail : {type:'work'|'rest', dur, name, cycle, cycles, block, blocks, label, next...} */
  function buildPhases(c) {
    var ph = [];
    if (c.kind === "emom" && c.emomMode !== "seq") {
      var n = c.blocks.length;
      for (var cy = 1; cy <= c.cycles; cy++) {
        for (var b = 0; b < n; b++) {
          var nm = c.blocks[b].name || ("Bloc " + (b + 1));
          var meta = { cycle: cy, cycles: c.cycles, block: b + 1, blocks: n, name: nm, unit: "Bloc" };
          if (c.restRemainder) ph.push(Object.assign({ type: "work", dur: c.blockSec, free: true }, meta));
          else {
            if (c.workSec > 0) ph.push(Object.assign({ type: "work", dur: c.workSec }, meta));
            if (c.restSec > 0) ph.push(Object.assign({ type: "rest", dur: c.restSec }, meta));
          }
        }
      }
    } else if (c.kind === "emom") {
      var m = c.seq.length;
      for (var cy2 = 1; cy2 <= c.seqCycles; cy2++) {
        for (var k = 0; k < m; k++) {
          var s = c.seq[k];
          var meta2 = { cycle: cy2, cycles: c.seqCycles, block: k + 1, blocks: m, name: s.name || ("Bloc " + (k + 1)), unit: "Bloc" };
          // v1.4.17 : Travail puis Récup du bloc ; Récup ignorée si 0
          var bw = Math.max(0, Math.round(s.work != null ? s.work : s.dur));
          var br = Math.max(0, Math.round(s.rest != null ? s.rest : (s.split ? s.dur - bw : 0)));
          if (bw > 0) ph.push(Object.assign({ type: "work", dur: bw }, meta2));
          if (br > 0) ph.push(Object.assign({ type: "rest", dur: br }, meta2));
        }
      }
    } else if (c.kind === "intervals") {
      for (var st = 1; st <= c.sets; st++) {
        for (var r = 1; r <= c.rounds; r++) {
          var meta3 = { cycle: st, cycles: c.sets, block: r, blocks: c.rounds, name: "Tour " + r + " / " + c.rounds, unit: "Tour" };
          if (c.work > 0) ph.push(Object.assign({ type: "work", dur: c.work }, meta3));
          var last = st === c.sets && r === c.rounds;
          if (!last) {
            if (r === c.rounds) { if (c.setRest > 0) ph.push(Object.assign({ type: "rest", dur: c.setRest, setBreak: true }, meta3)); }
            else if (c.rest > 0) ph.push(Object.assign({ type: "rest", dur: c.rest }, meta3));
          }
        }
      }
    }
    var t = 0;
    ph.forEach(function (p) { p.start = t; t += p.dur; p.end = t; });
    return { phases: ph, total: t };
  }

  /* ---------- Audio ---------- */
  var audioCtx = null;
  var soundOn = true;
  try { soundOn = localStorage.getItem(SOUND_KEY) !== "0"; } catch (e) {}
  function unlockAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      // impulsion silencieuse pour débloquer iOS Safari
      var buf = audioCtx.createBuffer(1, 1, 22050);
      var src = audioCtx.createBufferSource();
      src.buffer = buf; src.connect(audioCtx.destination); src.start(0);
    } catch (e) {}
  }
  function tone(freq, dur, delay, vol) {
    if (!soundOn || !audioCtx) return;
    try {
      var t0 = audioCtx.currentTime + (delay || 0);
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.5, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  var SOUNDS = {
    tick: function () { tone(880, 0.12, 0, 0.4); },
    go: function () { tone(1320, 0.45, 0, 0.6); },
    work: function () { tone(1320, 0.35, 0, 0.6); },
    rest: function () { tone(620, 0.4, 0, 0.55); },
    block: function () { tone(1046, 0.16, 0, 0.5); tone(1318, 0.22, 0.18, 0.5); },
    lap: function () { tone(1500, 0.1, 0, 0.45); },
    done: function () { tone(880, 0.2, 0, 0.55); tone(1108, 0.2, 0.22, 0.55); tone(1318, 0.5, 0.44, 0.6); }
  };
  function play(name) { if (SOUNDS[name]) SOUNDS[name](); try { if (name === "done") navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch (e) {} }
  function setSound(on) { soundOn = on; try { localStorage.setItem(SOUND_KEY, on ? "1" : "0"); } catch (e) {} }

  /* ---------- Wake lock ---------- */
  var wakeLock = null, wantWake = false;
  function requestWake() {
    wantWake = true;
    try {
      if (navigator.wakeLock && navigator.wakeLock.request && !wakeLock) {
        navigator.wakeLock.request("screen").then(function (wl) {
          wakeLock = wl;
          wl.addEventListener("release", function () { wakeLock = null; });
          if (!wantWake) releaseWake();
        }).catch(function () {});
      }
    } catch (e) {}
  }
  function releaseWake() {
    wantWake = false;
    try { if (wakeLock) { wakeLock.release().catch(function () {}); } } catch (e) {}
    wakeLock = null;
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && wantWake && !wakeLock) requestWake();
    if (run && !run.finished) tick();
  });

  /* ---------- État UI ---------- */
  var root = null;
  var view = "hub"; // hub | config | run | summary
  var cfg = null;
  var cfgFrom = null;
  var editIdx = -1;
  var customOpen = {};
  var saveOpen = false;
  var saveMsg = "";
  var run = null;
  var summary = null;
  var confirmEnd = false;
  var raf = null;

  function ensureRoot() {
    if (root) return root;
    root = document.createElement("div");
    root.id = "vfc-timers";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Timers");
    document.body.appendChild(root);
    root.addEventListener("click", onClick);
    root.addEventListener("change", onChange);
    root.addEventListener("input", onMsInput);
    root.addEventListener("focusin", onMsFocusIn);
    root.addEventListener("mouseup", onMsPointerUp);
    root.addEventListener("touchend", onMsPointerUp);
    root.addEventListener("focusout", onMsFocusOut);
    root.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && ev.target && ev.target.tagName === "INPUT") { ev.target.blur(); } });
    bindSwipe(root);
    return root;
  }
  function openHub() {
    ensureRoot();
    view = "hub"; confirmEnd = false; openSwipeId = null;
    root.hidden = false;
    document.documentElement.style.overflow = "hidden";
    renderView();
  }
  function closeAll() {
    if (run && !run.finished) return;
    stopLoop();
    releaseWake();
    if (root) root.hidden = true;
    document.documentElement.style.overflow = "";
    run = null;
  }

  /* ---------- Rendu ---------- */
  function soundBtn() {
    return '<button type="button" class="tm-iconbtn' + (soundOn ? "" : " off") + '" data-tm="sound" aria-label="' + (soundOn ? "Couper le son" : "Activer le son") + '">' + (soundOn ? ICONS.sound : ICONS.mute) + "</button>";
  }
  function renderView() {
    if (!root) return;
    var scroll = root.scrollTop;
    if (view === "hub") root.innerHTML = hubHtml();
    else if (view === "config") root.innerHTML = configHtml();
    else if (view === "run") root.innerHTML = runHtml();
    else if (view === "summary") root.innerHTML = summaryHtml();
    root.scrollTop = view === "run" ? 0 : scroll;
    if (view === "run") updateRunDom();
  }

  function hubHtml() {
    var presets = loadPresets();
    var modes = [
      ["amrap", "Max de tours · Temps fixe", "ex. 20′ ou 60′"],
      ["emom", "Même durée ou durée par bloc", "ex. E2MOM · pyramide"],
      ["intervals", "Travail / Repos · Tabata", "ex. 40 s / 20 s × 10"],
      ["fortime", "Chrono libre · Time cap & splits", "ex. cap 45′"]
    ];
    return '<div class="tm-wrap">' +
      '<div class="tm-nav"><button type="button" class="tm-back" data-tm="close">' + ICONS.back + 'ERGON</button><span style="flex:1"></span>' + soundBtn() + "</div>" +
      '<div class="tm-hubhead"><h1>Timers</h1></div>' +
      '<div class="tm-modes">' + modes.map(function (m) {
        var meta = MODE_META[m[0]];
        return '<button type="button" class="tm-mode" data-tm="mode" data-kind="' + m[0] + '"><span class="tm-badge ' + meta.color + '">' + ICONS[meta.icon] + "</span><h3>" + meta.label + '</h3><div class="md">' + m[1] + '</div><div class="mx">' + m[2] + "</div></button>";
      }).join("") + "</div>" +
      '<div class="tm-sec"><span class="tm-eye">Préréglages rapides (HYROX / ERGON)</span></div>' +
      '<div class="tm-card tm-presets">' + (presets.length ? presets.map(function (p) {
        var meta = MODE_META[p.cfg.kind] || MODE_META.emom;
        return '<div class="tm-swipe" data-swipe-id="' + esc(p.id) + '">' +
          '<button type="button" class="tm-swipe-del" data-tm="preset-del" data-id="' + esc(p.id) + '" tabindex="-1" aria-label="Supprimer ' + esc(p.name) + '">' + ICONS.trash + "<span>Supprimer</span></button>" +
          '<div class="tm-prow"><span class="tm-badge ' + meta.color + '">' + ICONS[meta.icon] + "</span>" +
          '<button type="button" class="tm-popen" data-tm="preset-open" data-id="' + esc(p.id) + '"><b>' + esc(p.name) + "</b><span>" + esc(presetSub(p)) + "</span></button>" +
          '<button type="button" class="tm-play" data-tm="preset-play" data-id="' + esc(p.id) + '" aria-label="Lancer ' + esc(p.name) + '">' + ICONS.play + "</button>" +
          '<button type="button" class="tm-del tm-adel" data-tm="preset-del" data-id="' + esc(p.id) + '" aria-label="Supprimer ' + esc(p.name) + '">✕</button>' +
          "</div></div>";
      }).join("") : '<div class="tm-empty">Aucun préréglage — enregistre une config pour y accéder en un tap</div>') + "</div>" +
      (presets.length ? '<p class="tm-help">▶ lance directement le timer · touche une ligne pour l’ouvrir et la modifier.<br>Glisse une ligne vers la gauche pour la supprimer.</p>' : "") +
      "</div>";
  }

  function tg(key, on, small) {
    return '<button type="button" class="tm-tg' + (small ? " sm" : "") + (on ? " on" : "") + '" role="switch" aria-checked="' + (on ? "true" : "false") + '" data-tm="toggle" data-key="' + key + '"></button>';
  }
  function step(field, value, label, idx) {
    return '<span class="tm-step"><button type="button" data-tm="step" data-field="' + field + '" data-d="-1"' + (idx != null ? ' data-idx="' + idx + '"' : "") + ' aria-label="Moins">−</button>' +
      (label != null ? "<b>" + label + "</b>" : '<input inputmode="numeric" data-tm-input="' + field + '"' + (idx != null ? ' data-idx="' + idx + '"' : "") + ' value="' + esc(value) + '" aria-label="' + field + '">') +
      '<button type="button" data-tm="step" data-field="' + field + '" data-d="1"' + (idx != null ? ' data-idx="' + idx + '"' : "") + ' aria-label="Plus">+</button></span>';
  }
  /* v1.4.17 — saisie durée fixe [ min ] : [ sec ] : deux champs numériques, jamais besoin de taper « : » (clavier iOS chiffres). */
  function msWidget(field, sec, idx, label) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    var ix = idx != null ? ' data-idx="' + idx + '"' : "";
    var lab = label || field;
    return '<span class="tm-ms" data-ms-wrap="' + field + '"' + ix + ' role="group" aria-label="' + esc(lab) + '">' +
      '<span class="tm-msf"><input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" enterkeyhint="done" maxlength="3" data-ms="min" data-ms-field="' + field + '"' + ix + ' value="' + m + '" aria-label="' + esc(lab) + ' — minutes"><span class="u">min</span></span>' +
      '<span class="tm-msc" aria-hidden="true">:</span>' +
      '<span class="tm-msf"><input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" enterkeyhint="done" maxlength="3" data-ms="sec" data-ms-field="' + field + '"' + ix + ' value="' + pad(s) + '" aria-label="' + esc(lab) + ' — secondes"><span class="u">sec</span></span>' +
      "</span>";
  }
  function chips(field, values, current, customKey) {
    var known = values.some(function (v) { return v[0] === current; });
    return '<div class="tm-chips">' + values.map(function (v) {
      return '<button type="button" class="tm-chip' + (v[0] === current && !customOpen[customKey] ? " on" : "") + '" data-tm="chip" data-field="' + field + '" data-v="' + v[0] + '">' + v[1] + "</button>";
    }).join("") + '<button type="button" class="tm-chip' + (!known || customOpen[customKey] ? " on" : "") + '" data-tm="chip-custom" data-key="' + customKey + '">Perso</button></div>' +
      (!known || customOpen[customKey] ? '<div class="tm-custom"><label>Durée perso</label>' + msWidget(field, current, null, "Durée perso") + "</div>" : "");
  }
  function optionsHtml() {
    var cd = cfg.countdown;
    return '<div class="tm-opts">' +
      '<div class="tm-opt"><span>Décompte départ</span><div class="tm-chips">' + [0, 5, 10].map(function (v) { return '<button type="button" class="tm-chip' + (cd === v ? " on" : "") + '" data-tm="chip" data-field="countdown" data-v="' + v + '">' + v + " s</button>"; }).join("") + "</div></div>" +
      '<div class="tm-opt"><span>Bips<br><span class="one" style="white-space:nowrap">3-2-1</span></span>' + tg("beeps", cfg.beeps, true) + "</div>" +
      '<div class="tm-opt"><span>Écran<br>allumé</span>' + tg("wake", cfg.wake, true) + "</div>" +
      "</div>";
  }
  function cyclesHtml(field, value, formula) {
    return '<div class="tm-card tm-cyc"><div class="tm-cyc-top"><b>Cycles</b>' + step(field, value, String(value)) +
      '<div class="tm-total"><div class="tk">Total calculé</div><div class="tv" data-live="total">' + fmt(totalOf(cfg)) + "</div></div></div>" +
      '<div class="tm-formula" data-live="formula">' + formula + "</div></div>";
  }
  function actionsHtml(label) {
    return '<div class="tm-actions"><button type="button" class="tm-cta" data-tm="start" data-live="cta">' + ICONS.play + " " + label + "</button>" +
      '<button type="button" class="tm-secondary" data-tm="save-open">Sauver préréglage</button>' +
      (saveOpen ? '<div class="tm-savebox"><input class="tm-in name" id="tm-preset-name" maxlength="60" placeholder="Nom du préréglage" value="' + esc(suggestName()) + '"><button type="button" data-tm="save-confirm">Enregistrer</button></div>' : "") +
      (saveMsg ? '<div class="tm-formula">' + esc(saveMsg) + "</div>" : "") + "</div>";
  }
  function suggestName() {
    var c = cfg;
    if (c.kind === "emom") {
      if (c.emomMode === "seq") return "Séquence " + c.seq.map(function (s) { return fmt(s.dur).replace(/^0:/, "") ; }).join("–") + " (" + c.seqCycles + " cycle" + (c.seqCycles > 1 ? "s" : "") + ")";
      var mins = c.blockSec / 60;
      var tag = c.blockSec === 60 ? "EMOM" : (c.blockSec % 60 === 0 ? "E" + mins + "MOM" : "Blocs " + fmt(c.blockSec));
      return tag + " " + fmt(totalOf(c)) + " · " + (c.restRemainder ? "récup libre" : fmtShort(c.workSec) + " / " + fmtShort(c.restSec));
    }
    if (c.kind === "amrap") return "AMRAP " + fmt(c.duration);
    if (c.kind === "intervals") return "Intervalles " + fmtShort(c.work) + " / " + fmtShort(c.rest) + " × " + c.rounds + (c.sets > 1 ? " · " + c.sets + " séries" : "");
    return c.capOn ? "For Time · Cap " + fmt(c.cap) : "For Time · libre";
  }
  function navHtml(title, backLabel, backAction) {
    return '<div class="tm-nav"><button type="button" class="tm-back" data-tm="' + backAction + '">' + ICONS.back + backLabel + '</button><h2>' + title + '</h2><span class="tm-spacer"></span></div>';
  }

  function configHtml() {
    var c = cfg, body = "";
    var title = c.kind === "emom" ? "Configurer EMOM / Blocs" : c.kind === "amrap" ? "Configurer AMRAP" : c.kind === "intervals" ? "Configurer Intervalles" : "Configurer For Time";
    if (c.kind === "emom") {
      body += '<div class="tm-seg"><button type="button" class="' + (c.emomMode !== "seq" ? "on" : "") + '" data-tm="emom-mode" data-v="same">Même durée</button><button type="button" class="' + (c.emomMode === "seq" ? "on" : "") + '" data-tm="emom-mode" data-v="seq">Durée par bloc</button></div>';
      if (c.emomMode !== "seq") {
        body += '<div class="tm-card tm-cfg">' +
          '<div class="tm-crow"><div class="tm-clab"><b>Durée du bloc</b><span>libre · min : sec</span></div>' + chips("blockSec", [[60, "1:00"], [120, "2:00"], [180, "3:00"], [600, "10:00"]], c.blockSec, "block") + "</div>" +
          '<div class="tm-crow"><div class="tm-clab"><b>Partage du bloc</b><span data-live="share">Travail + Récup = ' + fmt(c.blockSec) + "</span></div>" +
          (c.restRemainder ? '<div class="tm-formula" style="margin-top:8px">Tu fais tes reps, puis tu récupères le reste du bloc.</div>' :
            '<div class="tm-split"><div class="tm-sp w"><span class="k">Travail</span>' + msWidget("workSec", c.workSec, null, "Travail") + '</div><div class="tm-sp r"><span class="k">Récup</span>' + msWidget("restSec", c.restSec, null, "Récup") + "</div></div>") + "</div>" +
          '<div class="tm-trow"><div class="tl"><b>Récup = reste du bloc</b><span>EMOM classique : finis tes reps, récupère ensuite</span></div>' + tg("restRemainder", c.restRemainder) + "</div>" +
          optionsHtml() + "</div>";
        body += '<div class="tm-card tm-blocks"><div class="tm-bhead"><span class="tm-eye">Blocs / Exercices</span><span class="tm-eye r">' + c.blocks.length + " bloc" + (c.blocks.length > 1 ? "s" : "") + "</span></div>" +
          c.blocks.map(function (b, i) {
            if (editIdx === i) return '<div class="tm-bedit"><div class="ln"><span class="tm-bn">' + (i + 1) + '</span><input class="tm-in name" data-tm-input="blockName" data-idx="' + i + '" value="' + esc(b.name) + '" maxlength="40" placeholder="Nom de l’exercice"><button type="button" class="tm-mini" data-tm="edit-done" aria-label="Valider">✓</button></div></div>';
            return '<div class="tm-brow"><span class="tm-bn">' + (i + 1) + '</span><button type="button" class="bt" data-tm="edit" data-idx="' + i + '">' + esc(b.name || "Bloc " + (i + 1)) + "</button>" +
              '<span class="tm-wr">' + (c.restRemainder ? '<em class="w">Bloc ' + fmt(c.blockSec) + "</em>" : '<em class="w">' + fmtShort(c.workSec) + '</em><em class="r">' + fmtShort(c.restSec) + "</em>") + "</span>" +
              '<button type="button" class="tm-mini" data-tm="edit" data-idx="' + i + '" aria-label="Modifier">' + ICONS.pencil + "</button>" +
              '<button type="button" class="tm-mini danger" data-tm="block-del" data-idx="' + i + '" aria-label="Supprimer"' + (c.blocks.length <= 1 ? " disabled" : "") + ">✕</button></div>";
          }).join("") +
          '<button type="button" class="tm-add" data-tm="block-add">+ Ajouter un bloc</button><div class="tm-hint">Si 1 seul exercice, il se répète à chaque bloc</div></div>';
        var nb = c.blocks.length * c.cycles;
        body += cyclesHtml("cycles", c.cycles, c.blocks.length + " bloc" + (c.blocks.length > 1 ? "s" : "") + " × " + c.cycles + " cycle" + (c.cycles > 1 ? "s" : "") + " = <strong>" + nb + " blocs</strong> · " + fmt(c.blockSec) + "/bloc");
        body += actionsHtml("Lancer " + (c.blockSec === 60 ? "l’EMOM" : c.blockSec % 60 === 0 ? "l’E" + (c.blockSec / 60) + "MOM" : "les blocs") + " (" + fmt(totalOf(c)) + ")");
      } else {
        body += '<p class="tm-help">Chaque bloc a son propre travail et sa propre récup (récup = 0 si aucune). Durée du bloc = Travail + Récup.</p>';
        var cyc = cycleOf(c);
        body += '<div class="tm-card tm-blocks"><div class="tm-bhead"><span class="tm-eye">Blocs de la séquence</span><span class="tm-eye r" data-live="seqhead">' + c.seq.length + " bloc" + (c.seq.length > 1 ? "s" : "") + " · 1 cycle = " + fmt(cyc) + "</span></div>" +
          c.seq.map(function (s, i) {
            if (editIdx === i) {
              return '<div class="tm-bedit" data-seq-edit="' + i + '"><div class="ln"><span class="tm-bn">' + (i + 1) + '</span><input class="tm-in name" data-tm-input="seqName" data-idx="' + i + '" value="' + esc(s.name) + '" maxlength="40" placeholder="Nom du bloc / exercice" aria-label="Nom du bloc / exercice"><button type="button" class="tm-mini" data-tm="edit-done" aria-label="Valider">✓</button></div>' +
                '<div class="tm-split"><div class="tm-sp w"><span class="k">Travail</span>' + msWidget("seqWork", s.work, i, "Travail") + '</div><div class="tm-sp r"><span class="k">Récup</span>' + msWidget("seqRest", s.rest, i, "Récup") + "</div></div>" +
                '<div class="tm-formula" data-live="seqdur">Durée du bloc ' + (i + 1) + ' = Travail + Récup = <strong>' + fmt(s.work + s.rest) + "</strong></div>" +
                "</div>";
            }
            return '<div class="tm-brow tm-srow"><span class="tm-bn">' + (i + 1) + '</span><button type="button" class="bt" data-tm="edit" data-idx="' + i + '"><span class="nm">' + esc(s.name || "Bloc " + (i + 1)) + "</span>" +
              '<span class="subp tm-wr"><em class="w">Travail ' + fmt(s.work) + "</em>" + (s.rest > 0 ? '<em class="r">Récup ' + fmt(s.rest) + "</em>" : "") + "</span></button>" +
              '<b class="tm-sdur" style="font-size:17px;font-weight:800;white-space:nowrap">' + fmt(s.work + s.rest) + "</b>" +
              '<span style="display:flex;flex-direction:column;gap:2px"><button type="button" class="tm-mini" style="height:22px" data-tm="seq-up" data-idx="' + i + '" aria-label="Monter"' + (i === 0 ? " disabled" : "") + ">↑</button><button type='button' class='tm-mini' style='height:22px' data-tm='seq-down' data-idx='" + i + "' aria-label='Descendre'" + (i === c.seq.length - 1 ? " disabled" : "") + ">↓</button></span>" +
              '<button type="button" class="tm-mini" data-tm="edit" data-idx="' + i + '" aria-label="Modifier">' + ICONS.pencil + "</button>" +
              '<button type="button" class="tm-mini danger" data-tm="seq-del" data-idx="' + i + '" aria-label="Supprimer"' + (c.seq.length <= 1 ? " disabled" : "") + ">✕</button></div>";
          }).join("") +
          '<button type="button" class="tm-add" data-tm="seq-add">+ Ajouter un bloc</button><div class="tm-hint">↑ ↓ pour réordonner · Tap pour éditer</div></div>';
        body += '<div class="tm-card tm-cfg" style="padding-top:0;padding-bottom:0">' + optionsHtml() + "</div>";
        body += cyclesHtml("seqCycles", c.seqCycles, c.seq.length + " blocs × " + c.seqCycles + " cycle" + (c.seqCycles > 1 ? "s" : "") + " · <strong>" + fmt(cyc) + " / cycle</strong>");
        body += actionsHtml("Lancer la séquence (" + fmt(totalOf(c)) + ")");
      }
    } else if (c.kind === "amrap") {
      body += '<div class="tm-card tm-cfg"><div class="tm-crow"><div class="tm-clab"><b>Durée totale</b><span>compte à rebours</span></div>' + chips("duration", [[600, "10:00"], [900, "15:00"], [1200, "20:00"], [1800, "30:00"], [3600, "60:00"]], c.duration, "amrap") + "</div>" + optionsHtml() + "</div>";
      body += actionsHtml("Lancer l’AMRAP (" + fmt(c.duration) + ")");
    } else if (c.kind === "intervals") {
      body += '<div class="tm-card tm-cfg">' +
        '<div class="tm-crow"><div class="tm-split" style="margin-top:0"><div class="tm-sp w"><span class="k">Travail</span>' + msWidget("work", c.work, null, "Travail") + '</div><div class="tm-sp r"><span class="k">Récup</span>' + msWidget("rest", c.rest, null, "Récup") + "</div></div></div>" +
        '<div class="tm-trow"><div class="tl"><b>Tours par série</b><span>Un tour = travail + récup</span></div>' + step("rounds", c.rounds, String(c.rounds)) + "</div>" +
        '<div class="tm-trow"><div class="tl"><b>Séries</b></div>' + step("sets", c.sets, String(c.sets)) + "</div>" +
        (c.sets > 1 ? '<div class="tm-trow"><div class="tl"><b>Récup entre séries</b></div>' + msWidget("setRest", c.setRest, null, "Récup entre séries") + "</div>" : "") +
        optionsHtml() + "</div>";
      body += '<div class="tm-card tm-cyc"><div class="tm-cyc-top"><b>' + c.rounds + " tours" + (c.sets > 1 ? " × " + c.sets + " séries" : "") + '</b><div class="tm-total"><div class="tk">Total calculé</div><div class="tv" data-live="total">' + fmt(totalOf(c)) + "</div></div></div></div>";
      body += actionsHtml("Lancer les intervalles (" + fmt(totalOf(c)) + ")");
    } else {
      body += '<div class="tm-card tm-cfg">' +
        '<div class="tm-trow"><div class="tl"><b>Time cap</b><span>Le chrono s’arrête à la limite</span></div>' + tg("capOn", c.capOn) + "</div>" +
        (c.capOn ? '<div class="tm-crow"><div class="tm-clab"><b>Durée du time cap</b><span>min : sec</span></div>' + chips("cap", [[600, "10:00"], [1200, "20:00"], [1800, "30:00"], [2700, "45:00"], [3600, "60:00"]], c.cap, "cap") + "</div>" : "") +
        optionsHtml() + "</div>";
      body += actionsHtml("Lancer le chrono" + (c.capOn ? " (cap " + fmt(c.cap) + ")" : ""));
    }
    return '<div class="tm-wrap">' + navHtml(title, "Timers", "hub") + body + "</div>";
  }

  /* ---------- Moteur ---------- */
  function nowMs() { return performance.now(); }
  function startRun(c) {
    unlockAudio();
    normCfg(c);
    var plan = buildPhases(c);
    var total = c.kind === "amrap" ? c.duration : c.kind === "fortime" ? (c.capOn ? c.cap : 0) : plan.total;
    run = {
      cfg: clone(c), phases: plan.phases, total: total,
      countdown: c.countdown || 0, cdStart: nowMs(),
      startAt: 0, pausedAt: 0, pausedTotal: 0, paused: false,
      inCountdown: (c.countdown || 0) > 0,
      splits: [], finished: false, locked: false,
      lastPhase: -2, lastCd: -1, lastWhole: -1
    };
    if (!run.inCountdown) beginWork();
    if (c.wake) requestWake(); else releaseWake();
    view = "run"; confirmEnd = false;
    renderView();
    startLoop();
  }
  function beginWork() {
    run.inCountdown = false;
    run.startAt = nowMs();
    run.pausedTotal = 0;
    run.paused = false;
  }
  function elapsed() {
    if (!run || run.inCountdown) return 0;
    var ref = run.paused ? run.pausedAt : (run.finished ? run.finishAt : nowMs());
    return Math.max(0, (ref - run.startAt - run.pausedTotal) / 1000);
  }
  function cdRemaining() {
    return Math.max(0, run.countdown - (nowMs() - run.cdStart) / 1000);
  }
  function phaseAt(e) {
    var ph = run.phases;
    for (var i = 0; i < ph.length; i++) if (e < ph[i].end) return i;
    return ph.length;
  }
  function startLoop() {
    stopLoop();
    var loop = function () { tick(); if (run && !run.finished) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
  }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = null; }

  function tick() {
    if (!run || run.finished || view !== "run") return;
    var c = run.cfg;
    if (run.inCountdown) {
      var rem = cdRemaining();
      var whole = Math.ceil(rem - 1e-6);
      if (whole !== run.lastCd) {
        if (run.lastCd !== -1 || whole <= run.countdown) {
          if (c.beeps && whole >= 1 && whole <= 3) play("tick");
        }
        run.lastCd = whole;
      }
      if (rem <= 0) { if (c.beeps) play("go"); beginWork(); renderView(); }
      updateRunDom();
      return;
    }
    if (run.paused) { updateRunDom(); return; }
    var e = elapsed();
    if (c.kind === "emom" || c.kind === "intervals") {
      var idx = phaseAt(e);
      if (idx !== run.lastPhase) {
        if (run.lastPhase !== -2 && idx < run.phases.length && c.beeps) {
          var p = run.phases[idx], prev = run.phases[run.lastPhase];
          if (p.type === "rest") play("rest");
          else if (prev && (prev.block !== p.block || prev.cycle !== p.cycle)) play("block");
          else play("work");
        }
        if (idx >= run.phases.length) { finishRun(false); return; }
        run.lastPhase = idx;
        renderView();
      }
      var ph = run.phases[idx];
      if (ph && c.beeps) {
        var left = Math.ceil(ph.end - e - 1e-6);
        if (left !== run.lastWhole) {
          if (run.lastWhole !== -1 && left >= 1 && left <= 3 && ph.end - e <= 3.05) play("tick");
          run.lastWhole = left;
        }
      }
    } else if (c.kind === "amrap") {
      var left2 = Math.ceil(c.duration - e - 1e-6);
      if (left2 !== run.lastWhole) {
        if (c.beeps && left2 >= 1 && left2 <= 3) play("tick");
        if (c.beeps && run.lastWhole !== -1 && (c.duration - e) <= 60.05 && (c.duration - e) > 59.0) play("block");
        run.lastWhole = left2;
      }
      if (e >= c.duration) { finishRun(false); return; }
    } else if (c.kind === "fortime") {
      if (c.capOn) {
        var left3 = Math.ceil(c.cap - e - 1e-6);
        if (left3 !== run.lastWhole) { if (c.beeps && left3 >= 1 && left3 <= 3) play("tick"); run.lastWhole = left3; }
        if (e >= c.cap) { finishRun(false); return; }
      }
    }
    updateRunDom();
  }

  function finishRun(manual) {
    if (!run || run.finished) return;
    var e = elapsed();
    run.finished = true;
    run.finishAt = run.paused ? run.pausedAt : nowMs();
    stopLoop();
    releaseWake();
    if (run.cfg.beeps) play("done");
    var c = run.cfg;
    var totalTime = manual ? e : (c.kind === "amrap" ? c.duration : c.kind === "fortime" ? (c.capOn ? Math.min(e, c.cap) : e) : run.total);
    if (run.inCountdown) totalTime = 0;
    var done = 0;
    if (c.kind === "emom" || c.kind === "intervals") {
      var idx = phaseAt(Math.min(e, run.total));
      var seen = {};
      run.phases.slice(0, manual ? idx : run.phases.length).forEach(function (p) { seen[p.cycle + "-" + p.block] = 1; });
      // bloc en cours non terminé non compté si arrêt manuel
      if (!manual) done = Object.keys(seen).length;
      else {
        var cur = run.phases[idx];
        done = Object.keys(seen).length;
        if (cur && seen[cur.cycle + "-" + cur.block]) done -= 1;
      }
    }
    summary = { cfg: clone(c), time: totalTime, manual: manual, splits: run.splits.slice(), blocksDone: done, rounds: run.splits.length, capped: !manual && c.kind === "fortime" && c.capOn };
    run = null;
    confirmEnd = false;
    view = "summary";
    renderView();
  }

  /* ---------- Écran séance ---------- */
  var RING_R = 128, RING_C = 2 * Math.PI * RING_R;
  function ringSvg(color) {
    return '<svg viewBox="0 0 290 290"><circle cx="145" cy="145" r="' + RING_R + '" fill="none" stroke="var(--fill)" stroke-width="18"/>' +
      '<circle class="tm-ring-fg" cx="145" cy="145" r="' + RING_R + '" fill="none" stroke="' + color + '" stroke-width="18" stroke-linecap="round" stroke-dasharray="' + RING_C.toFixed(2) + '" stroke-dashoffset="0"/></svg>';
  }
  function controlsHtml(extra) {
    var locked = run.locked;
    return (locked ? '<div class="tm-locknote">Écran verrouillé · touche Verrou pour débloquer Pause et Terminer</div>' : "") +
      '<div class="tm-ctrls"><button type="button" class="tm-cmain" data-tm="pause"' + (locked ? " disabled" : "") + ">" + (run.paused ? ICONS.play + " Reprendre" : ICONS.pause + " Pause") + "</button>" +
      '<button type="button" class="tm-cend" data-tm="end"' + (locked ? " disabled" : "") + ">Terminer</button>" +
      '<button type="button" class="tm-cside' + (soundOn ? " on" : "") + '" data-tm="sound">' + (soundOn ? ICONS.sound : ICONS.mute) + "<span>Son</span></button>" +
      '<button type="button" class="tm-cside' + (locked ? " on" : "") + '" data-tm="lock">' + (locked ? ICONS.lock : ICONS.unlock) + "<span>" + (locked ? "Ouvrir" : "Verrou") + "</span></button></div>" +
      (confirmEnd ? '<div class="tm-confirm"><div class="box"><h3>Terminer la séance ?</h3><p>Le chrono s’arrête et le résumé s’affiche.</p><div class="row2"><button type="button" class="no" data-tm="end-no">Annuler</button><button type="button" class="yes" data-tm="end-yes">Terminer</button></div></div></div>' : "");
  }
  function splitsHtml(prefix) {
    if (!run.splits.length) return '<div class="tm-splits"><span class="sl">Aucun split pour l’instant</span></div>';
    var laps = run.splits.map(function (s, i) { return s - (i ? run.splits[i - 1] : 0); });
    var items = laps.map(function (l, i) { return { n: i + 1, l: l }; }).reverse().slice(0, 6);
    return '<div class="tm-splits"><span class="sl">Splits</span>' + items.map(function (it) { return '<span class="tm-splitpill"><b>' + prefix + it.n + " ·</b>" + fmt1(it.l) + "</span>"; }).join("") + "</div>";
  }
  function runHtml() {
    var c = run.cfg;
    var html = '<div class="tm-wrap">';
    if (run.inCountdown) {
      html += '<div class="tm-top"><span class="tm-tpill">' + esc(MODE_META[c.kind].label) + '</span><span class="tm-tel">Départ dans…</span>' + soundBtn() + "</div>" +
        '<div class="tm-ringwrap">' + ringSvg("#2563EB") + '<div class="tm-rin"><span class="tm-phase prep">DÉCOMPTE</span><div class="tm-big" data-f="cd">10</div><div class="tm-biglbl">Prépare-toi</div></div></div>' +
        '<div class="tm-actions"><button type="button" class="tm-secondary" data-tm="skip">Passer</button></div>';
      return html + "</div>";
    }
    if (c.kind === "emom" || c.kind === "intervals") {
      var e = elapsed();
      var idx = Math.min(phaseAt(e), run.phases.length - 1);
      var p = run.phases[idx] || { type: "work", name: "", dur: 1, start: 0, end: 1 };
      var isRest = p.type === "rest";
      var pill = c.kind === "intervals" ? (c.sets > 1 ? "Série " + p.cycle + "/" + p.blocks * 0 + p.cycles + " · Tour " + p.block + "/" + p.blocks : "Tour " + p.block + " / " + p.blocks) : "Cycle " + p.cycle + "/" + p.cycles + " · Bloc " + p.block + "/" + p.blocks;
      html += '<div class="tm-top"><span class="tm-tpill">' + pill + '</span><span class="tm-tel" data-f="elapsed">0:00 / ' + fmt(run.total) + "</span>" + soundBtn() + "</div>" +
        '<div class="tm-ringwrap">' + ringSvg(isRest ? "#D97706" : "#16A34A") + '<div class="tm-rin"><span class="tm-phase ' + (isRest ? "rest" : "work") + '">' + (isRest ? (p.setBreak ? "RÉCUP SÉRIE" : "RÉCUP") : "TRAVAIL") + " · " + fmtShort(p.dur) + '</span><div class="tm-big" data-f="remain">0:00</div><div class="tm-biglbl">' + (isRest ? "Restant en récup" : "Restant en travail") + "</div></div></div>";
      // barre travail / récup du bloc courant
      var group = run.phases.filter(function (q) { return q.cycle === p.cycle && q.block === p.block; });
      var wDur = group.filter(function (q) { return q.type === "work"; }).reduce(function (a, q) { return a + q.dur; }, 0);
      var rDur = group.filter(function (q) { return q.type === "rest"; }).reduce(function (a, q) { return a + q.dur; }, 0);
      if (rDur > 0) {
        html += '<div class="tm-phases"><span class="pw" style="flex:' + wDur + '"><i data-f="pw" style="width:0%"></i></span><span class="pr" style="flex:' + rDur + '"><i data-f="pr" style="width:0%"></i></span></div>' +
          '<div class="tm-plabels"><span class="a">Travail ' + fmt(wDur) + '</span><span class="b">Récup ' + fmt(rDur) + "</span></div>";
      }
      var nx = run.phases[idx + 1], nx2 = run.phases[idx + 2];
      function desc(q) {
        if (!q) return "Fin de la séance";
        if (q.type === "rest") return (q.setBreak ? "Récup série " : "Récup ") + fmt(q.dur);
        return c.kind === "intervals" ? "Travail " + fmt(q.dur) + (q.block !== p.block || q.cycle !== p.cycle ? " · Tour " + q.block : "") : q.name;
      }
      html += '<div class="tm-card tm-ex' + (isRest ? " rest" : "") + '"><div class="ek">' + (c.kind === "intervals" ? "Tour " + p.block + " · " : "Bloc " + p.block + " · ") + (isRest ? "Récupération" : "En cours") + '</div><div class="en">' + esc(isRest && c.kind !== "intervals" ? "Récupération" : p.name) + '</div><div class="es">' +
        (isRest ? "Récupère avant la suite" : p.free ? "Bloc de " + fmt(p.dur) + " · finis tes reps, récupère ensuite" : "Phase de travail") + "</div></div>" +
        '<div class="tm-nxt"><div class="tm-nx' + (nx && nx.type === "rest" ? " amber" : "") + '"><div class="nk">Ensuite</div><div class="nv">' + esc(desc(nx)) + "</div></div>" +
        '<div class="tm-nx"><div class="nk">Puis</div><div class="nv">' + esc(nx ? desc(nx2) : "—") + "</div></div></div>";
    } else if (c.kind === "amrap") {
      html += '<div class="tm-top"><span class="tm-tpill">AMRAP · ' + fmt(c.duration) + '</span><span class="tm-tpill live"><i></i><span data-f="state">En cours</span></span>' + soundBtn() + "</div>" +
        '<div class="tm-ringwrap">' + ringSvg("#2563EB") + '<div class="tm-rin"><div class="tm-big" data-f="remain">0:00</div><div class="tm-biglbl">Temps restant</div></div></div>' +
        '<div class="tm-krow"><div class="tm-kc main"><div class="kk">Tours</div><div class="kv" data-f="rounds">' + run.splits.length + " tour" + (run.splits.length > 1 ? "s" : "") + '</div></div>' +
        '<div class="tm-kc"><div class="kk">Dernier tour</div><div class="kv" data-f="last">—</div></div><div class="tm-kc"><div class="kk">Moy. / tour</div><div class="kv" data-f="avg">—</div></div></div>' +
        '<button type="button" class="tm-plus" data-tm="lap"' + (run.paused || run.locked ? " disabled" : "") + ">+ 1 TOUR</button>" + splitsHtml("T");
    } else {
      html += '<div class="tm-top"><span class="tm-tpill">For Time' + (c.capOn ? " · Cap " + fmt(c.cap) : "") + '</span><span class="tm-tpill live"><i></i><span data-f="state">En cours</span></span>' + soundBtn() + "</div>" +
        '<div class="tm-ringwrap">' + ringSvg("#7C3AED") + '<div class="tm-rin"><div class="tm-big" data-f="up">0:00</div><div class="tm-biglbl" data-f="uplbl">' + (c.capOn ? "Temps écoulé" : "Chrono") + "</div></div></div>" +
        '<button type="button" class="tm-plus" data-tm="lap"' + (run.paused || run.locked ? " disabled" : "") + ">+ SPLIT / TOUR</button>" + splitsHtml("S");
    }
    if (run.paused) html += '<div class="tm-paused">En pause</div>';
    html += controlsHtml();
    return html + "</div>";
  }

  function setRing(frac, color) {
    var fg = root.querySelector(".tm-ring-fg");
    if (!fg) return;
    frac = Math.max(0, Math.min(1, frac));
    fg.setAttribute("stroke-dashoffset", (RING_C * (1 - frac)).toFixed(2));
    if (color) fg.setAttribute("stroke", color);
  }
  function setText(f, txt) { var el = root.querySelector('[data-f="' + f + '"]'); if (el && el.textContent !== txt) el.textContent = txt; }

  function updateRunDom() {
    if (!run || view !== "run" || !root) return;
    if (run.inCountdown) {
      var rem = cdRemaining();
      setText("cd", String(Math.max(1, Math.ceil(rem - 1e-6))));
      setRing(rem / run.countdown, "#2563EB");
      return;
    }
    var c = run.cfg, e = elapsed();
    if (c.kind === "emom" || c.kind === "intervals") {
      var idx = Math.min(phaseAt(e), run.phases.length - 1);
      var p = run.phases[idx];
      if (!p) return;
      var left = Math.max(0, p.end - e);
      setText("remain", fmt(Math.ceil(left - 1e-6)));
      setText("elapsed", fmt(Math.floor(e)) + " / " + fmt(run.total));
      setRing(left / p.dur);
      var group = run.phases.filter(function (q) { return q.cycle === p.cycle && q.block === p.block; });
      var w = group.filter(function (q) { return q.type === "work"; })[0];
      var r = group.filter(function (q) { return q.type === "rest"; })[0];
      var pw = root.querySelector('[data-f="pw"]'), pr = root.querySelector('[data-f="pr"]');
      if (pw && w) pw.style.width = (Math.min(1, Math.max(0, (e - w.start) / w.dur)) * 100).toFixed(1) + "%";
      if (pr && r) pr.style.width = (Math.min(1, Math.max(0, (e - r.start) / r.dur)) * 100).toFixed(1) + "%";
    } else if (c.kind === "amrap") {
      var leftA = Math.max(0, c.duration - e);
      setText("remain", fmt(Math.ceil(leftA - 1e-6)));
      setRing(leftA / c.duration, "#2563EB");
      var laps = run.splits.map(function (s, i) { return s - (i ? run.splits[i - 1] : 0); });
      setText("rounds", run.splits.length + " tour" + (run.splits.length > 1 ? "s" : ""));
      setText("last", laps.length ? fmt1(laps[laps.length - 1]) : "—");
      setText("avg", laps.length ? fmt1(run.splits[run.splits.length - 1] / laps.length) : "—");
      setText("state", run.paused ? "En pause" : "En cours");
    } else {
      setText("up", fmt(Math.floor(e)));
      if (c.capOn) { setRing(e / c.cap, "#7C3AED"); setText("uplbl", "Temps écoulé · reste " + fmt(Math.ceil(Math.max(0, c.cap - e) - 1e-6))); }
      else setRing(1, "#7C3AED");
      setText("state", run.paused ? "En pause" : "En cours");
    }
  }

  function summaryHtml() {
    var s = summary, c = s.cfg;
    var meta = MODE_META[c.kind];
    var rows = "";
    var title = meta.label;
    if (c.kind === "emom") title = c.emomMode === "seq" ? "Séquence · Durée par bloc" : (c.blockSec === 60 ? "EMOM" : c.blockSec % 60 === 0 ? "E" + (c.blockSec / 60) + "MOM" : "Blocs de " + fmt(c.blockSec));
    rows += '<div><span>Mode</span><b>' + esc(title) + "</b></div>";
    rows += "<div><span>Temps total</span><b>" + fmt(Math.round(s.time)) + "</b></div>";
    if (c.kind === "emom" || c.kind === "intervals") {
      var totalBlocks = c.kind === "intervals" ? c.rounds * c.sets : (c.emomMode === "seq" ? c.seq.length * c.seqCycles : c.blocks.length * c.cycles);
      rows += "<div><span>" + (c.kind === "intervals" ? "Tours terminés" : "Blocs terminés") + "</span><b>" + s.blocksDone + " / " + totalBlocks + "</b></div>";
    } else {
      rows += "<div><span>" + (c.kind === "amrap" ? "Tours" : "Splits") + "</span><b>" + s.rounds + "</b></div>";
      if (s.splits.length) {
        var laps = s.splits.map(function (x, i) { return x - (i ? s.splits[i - 1] : 0); });
        rows += laps.map(function (l, i) { return "<div><span>" + (c.kind === "amrap" ? "Tour " : "Split ") + (i + 1) + "</span><b>" + fmt1(l) + "</b></div>"; }).join("");
      }
    }
    if (s.manual) rows += "<div><span>Fin</span><b>Arrêt manuel</b></div>";
    else if (s.capped) rows += "<div><span>Fin</span><b>Time cap atteint</b></div>";
    return '<div class="tm-wrap">' + navHtml("Résumé", "Timers", "hub") +
      '<div class="tm-card tm-sum"><h2>Séance terminée</h2><div class="sub">' + esc(suggestNameFor(c)) + '</div><div class="tm-sumlist">' + rows + "</div></div>" +
      '<div class="tm-actions"><button type="button" class="tm-cta" data-tm="restart">' + ICONS.play + ' Relancer</button><button type="button" class="tm-secondary" data-tm="hub">Retour aux Timers</button></div></div>';
  }
  function suggestNameFor(c) { var prev = cfg; cfg = c; var n = suggestName(); cfg = prev; return n; }

  /* ---------- v1.4.18 — Suppression d’un préréglage (exemples compris) ---------- */
  function deletePreset(id) {
    if (!id) return;
    savePresets(loadPresets().filter(function (p) { return p.id !== id; }));
    openSwipeId = null;
    var wrap = null;
    if (root) Array.prototype.forEach.call(root.querySelectorAll(".tm-swipe"), function (w) { if (w.getAttribute("data-swipe-id") === id) wrap = w; });
    if (!wrap || view !== "hub") { renderView(); return; }
    wrap.style.maxHeight = wrap.offsetHeight + "px";
    wrap.classList.add("leaving");
    setTimeout(function () { if (view === "hub") renderView(); }, 230);
  }

  /* ---------- v1.4.18 — Swipe droite → gauche sur une ligne de préréglage (tactile + pointeur) ---------- */
  var SWIPE_W = 88, SWIPE_OPEN_AT = 36;
  var openSwipeId = null;
  var sw = null;          // geste en cours
  var swSuppressClick = false;

  function swipeRow(el) { return el && el.querySelector ? el.querySelector(".tm-prow") : null; }
  function setSwipeX(wrap, x, animate) {
    var row = swipeRow(wrap);
    if (!row) return;
    row.style.transition = animate ? "" : "none";
    row.style.transform = x ? "translateX(" + x + "px)" : "";
    if (!animate) { void row.offsetWidth; }
  }
  function openSwipe(wrap) {
    closeSwipes(wrap);
    wrap.classList.add("open");
    setSwipeX(wrap, -SWIPE_W, true);
    openSwipeId = wrap.getAttribute("data-swipe-id");
    var d = wrap.querySelector(".tm-swipe-del"); if (d) d.removeAttribute("tabindex");
  }
  function closeSwipe(wrap) {
    wrap.classList.remove("open");
    setSwipeX(wrap, 0, true);
    var d = wrap.querySelector(".tm-swipe-del"); if (d) d.setAttribute("tabindex", "-1");
    if (openSwipeId === wrap.getAttribute("data-swipe-id")) openSwipeId = null;
  }
  function closeSwipes(except) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll(".tm-swipe.open"), function (w) { if (w !== except) closeSwipe(w); });
    openSwipeId = except && except.classList.contains("open") ? except.getAttribute("data-swipe-id") : null;
  }
  function swStart(source, x, y, target) {
    swSuppressClick = false;
    if (sw && sw.source !== source) return; // le même geste tactile arrive aussi en pointer events
    var wrap = target && target.closest ? target.closest(".tm-swipe") : null;
    if (target && target.closest && target.closest(".tm-swipe-del")) wrap = null;
    sw = { source: source, wrap: wrap, x0: x, y0: y, dx: 0, dy: 0, axis: null, wasOpen: !!(wrap && wrap.classList.contains("open")), moved: false };
  }
  function swMove(source, x, y, ev) {
    if (!sw || sw.source !== source) return;
    sw.dx = x - sw.x0; sw.dy = y - sw.y0;
    if (!sw.axis) {
      if (Math.abs(sw.dx) > 8 && Math.abs(sw.dx) > Math.abs(sw.dy)) sw.axis = "h";
      else if (Math.abs(sw.dy) > 8) sw.axis = "v";
    }
    if (sw.axis !== "h" || !sw.wrap) return;
    sw.moved = true;
    if (ev && ev.cancelable) ev.preventDefault();
    var base = sw.wasOpen ? -SWIPE_W : 0;
    var nx = Math.max(-SWIPE_W - 24, Math.min(0, base + sw.dx));
    if (nx < -SWIPE_W) nx = -SWIPE_W + (nx + SWIPE_W) * 0.35; // léger élastique au-delà
    if (!sw.wrap.classList.contains("dragging")) { sw.wrap.classList.add("dragging"); closeSwipes(sw.wrap); }
    setSwipeX(sw.wrap, nx, false);
  }
  function swEnd(source, cancelled) {
    if (!sw || sw.source !== source) return;
    var g = sw; sw = null;
    if (!g.wrap) {
      if (!cancelled && Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8) { /* tap hors ligne : géré au clic */ }
      return;
    }
    g.wrap.classList.remove("dragging");
    if (g.axis !== "h" || cancelled) {
      if (g.axis === "h") { if (g.wasOpen) openSwipe(g.wrap); else closeSwipe(g.wrap); }
      return;
    }
    swSuppressClick = true;
    var base = g.wasOpen ? -SWIPE_W : 0;
    var nx = base + g.dx;
    if (g.dx < 0) { if (nx <= -SWIPE_OPEN_AT) openSwipe(g.wrap); else closeSwipe(g.wrap); }
    else if (g.dx > 0) { if (g.wasOpen && g.dx >= 20) closeSwipe(g.wrap); else if (g.wasOpen && nx <= -SWIPE_OPEN_AT) openSwipe(g.wrap); else closeSwipe(g.wrap); }
    else { if (g.wasOpen) openSwipe(g.wrap); else closeSwipe(g.wrap); }
  }
  function bindSwipe(r) {
    var pt = function (ev) { var t = ev.changedTouches && ev.changedTouches[0]; return t ? { x: t.clientX, y: t.clientY } : { x: ev.clientX, y: ev.clientY }; };
    r.addEventListener("touchstart", function (ev) { if (ev.touches.length !== 1) { sw = null; return; } var p = pt(ev); swStart("touch", p.x, p.y, ev.target); }, { passive: true });
    r.addEventListener("touchmove", function (ev) { if (ev.touches.length !== 1) return; var p = pt(ev); swMove("touch", p.x, p.y, ev); }, { passive: false });
    r.addEventListener("touchend", function (ev) { swEnd("touch", false); }, { passive: true });
    r.addEventListener("touchcancel", function () { swEnd("touch", true); }, { passive: true });
    r.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType === "touch") return; // géré par les touch events
      if (ev.button != null && ev.button !== 0) return;
      swStart("pointer", ev.clientX, ev.clientY, ev.target);
    });
    r.addEventListener("pointermove", function (ev) { if (ev.pointerType === "touch") return; swMove("pointer", ev.clientX, ev.clientY, ev); });
    window.addEventListener("pointerup", function (ev) { if (ev.pointerType === "touch") return; swEnd("pointer", false); });
    r.addEventListener("pointercancel", function (ev) { if (ev.pointerType === "touch") return; swEnd("pointer", true); });
    // Clic : après un swipe on l’ignore ; si une ligne est ouverte, un tap la referme (sans ouvrir / lancer).
    r.addEventListener("click", function (ev) {
      if (swSuppressClick) { swSuppressClick = false; ev.preventDefault(); ev.stopPropagation(); return; }
      var del = ev.target.closest && ev.target.closest(".tm-swipe-del");
      if (del) return;
      var anyOpen = r.querySelector(".tm-swipe.open");
      if (!anyOpen) return;
      ev.preventDefault(); ev.stopPropagation();
      closeSwipes(null);
    }, true);
  }

  /* ---------- Interactions ---------- */
  function openConfig(c, from) {
    cfg = normCfg(clone(c));
    cfgFrom = from || null;
    editIdx = -1; customOpen = {}; saveOpen = false; saveMsg = "";
    view = "config";
    renderView();
    root.scrollTop = 0;
  }
  function findPreset(id) { return loadPresets().filter(function (p) { return p.id === id; })[0]; }

  function onClick(ev) {
    var t = ev.target.closest("[data-tm]");
    if (!t || !root.contains(t)) return;
    var a = t.getAttribute("data-tm");
    if (view === "config") commitFocusedMs();
    var idx = t.hasAttribute("data-idx") ? Number(t.getAttribute("data-idx")) : -1;
    if (a === "close") { closeAll(); return; }
    if (a === "sound") { setSound(!soundOn); if (soundOn) unlockAudio(); renderView(); return; }
    if (a === "hub") { view = "hub"; renderView(); root.scrollTop = 0; return; }
    if (a === "mode") { openConfig(defaults(t.getAttribute("data-kind"))); return; }
    if (a === "preset-open") { var p = findPreset(t.getAttribute("data-id")); if (p) openConfig(p.cfg, p.id); return; }
    if (a === "preset-play") { var p2 = findPreset(t.getAttribute("data-id")); if (p2) { cfg = normCfg(clone(p2.cfg)); startRun(cfg); } return; }
    if (a === "preset-del") { deletePreset(t.getAttribute("data-id")); return; }
    if (a === "emom-mode") { cfg.emomMode = t.getAttribute("data-v"); editIdx = -1; renderView(); return; }
    if (a === "chip") {
      var f = t.getAttribute("data-field"), v = Number(t.getAttribute("data-v"));
      if (f === "countdown") cfg.countdown = v;
      else setTimeField(f, v);
      if (f === "blockSec") customOpen.block = false;
      if (f === "duration") customOpen.amrap = false;
      if (f === "cap") customOpen.cap = false;
      renderView(); return;
    }
    if (a === "chip-custom") { customOpen[t.getAttribute("data-key")] = true; renderView(); return; }
    if (a === "toggle") {
      var k = t.getAttribute("data-key");
      if (k === "seqSplit") { var s = cfg.seq[idx]; s.split = !s.split; if (s.split && !(s.work < s.dur)) s.work = Math.max(5, Math.round(s.dur * 2 / 3 / 5) * 5); if (s.work >= s.dur) s.work = Math.max(0, s.dur - 5); }
      else cfg[k] = !cfg[k];
      if (k === "restRemainder" && !cfg.restRemainder) { cfg.workSec = Math.min(cfg.workSec, cfg.blockSec); cfg.restSec = cfg.blockSec - cfg.workSec; }
      renderView(); return;
    }
    if (a === "step") { stepField(t.getAttribute("data-field"), Number(t.getAttribute("data-d")), idx); renderView(); return; }
    if (a === "edit") { editIdx = idx; renderView(); var inp = root.querySelector('[data-tm-input="blockName"],[data-tm-input="seqName"]'); if (inp) inp.focus(); return; }
    if (a === "edit-done") { editIdx = -1; renderView(); return; }
    if (a === "block-add") { cfg.blocks.push({ name: "Bloc " + (cfg.blocks.length + 1) }); editIdx = cfg.blocks.length - 1; renderView(); return; }
    if (a === "block-del") { if (cfg.blocks.length > 1) cfg.blocks.splice(idx, 1); editIdx = -1; renderView(); return; }
    if (a === "seq-add") { cfg.seq.push({ name: "Bloc " + (cfg.seq.length + 1), work: 60, rest: 0, dur: 60 }); editIdx = cfg.seq.length - 1; renderView(); return; }
    if (a === "seq-del") { if (cfg.seq.length > 1) cfg.seq.splice(idx, 1); editIdx = -1; renderView(); return; }
    if (a === "seq-up") { if (idx > 0) { var tmp = cfg.seq[idx - 1]; cfg.seq[idx - 1] = cfg.seq[idx]; cfg.seq[idx] = tmp; } editIdx = -1; renderView(); return; }
    if (a === "seq-down") { if (idx < cfg.seq.length - 1) { var tmp2 = cfg.seq[idx + 1]; cfg.seq[idx + 1] = cfg.seq[idx]; cfg.seq[idx] = tmp2; } editIdx = -1; renderView(); return; }
    if (a === "save-open") { saveOpen = !saveOpen; saveMsg = ""; renderView(); return; }
    if (a === "save-confirm") {
      var nameEl = root.querySelector("#tm-preset-name");
      var name = (nameEl && nameEl.value.trim()) || suggestName();
      var arr = loadPresets();
      arr.push({ id: "custom-" + Date.now(), name: name, builtin: false, cfg: clone(cfg) });
      savePresets(arr);
      saveOpen = false; saveMsg = "Préréglage « " + name + " » enregistré.";
      renderView(); return;
    }
    if (a === "start") { unlockAudio(); editIdx = -1; commitFocusedMs(); normCfg(cfg); startRun(cfg); return; }
    if (a === "skip") { if (run && run.inCountdown) { if (run.cfg.beeps) play("go"); beginWork(); renderView(); } return; }
    if (a === "pause") {
      if (!run || run.locked || run.inCountdown) return;
      if (run.paused) { run.pausedTotal += nowMs() - run.pausedAt; run.paused = false; }
      else { run.pausedAt = nowMs(); run.paused = true; }
      renderView(); return;
    }
    if (a === "end") { if (!run || run.locked) return; confirmEnd = true; renderView(); return; }
    if (a === "end-no") { confirmEnd = false; renderView(); return; }
    if (a === "end-yes") { finishRun(true); return; }
    if (a === "lock") { if (!run) return; run.locked = !run.locked; confirmEnd = false; renderView(); return; }
    if (a === "lap") {
      if (!run || run.paused || run.locked || run.inCountdown) return;
      run.splits.push(elapsed());
      if (run.cfg.beeps) play("lap");
      try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
      renderView(); return;
    }
    if (a === "restart") { if (summary) { cfg = clone(summary.cfg); startRun(summary.cfg); } return; }
  }

  function setTimeField(f, v) {
    v = Math.max(5, Math.min(6 * 3600, Math.round(v)));
    if (f === "blockSec") {
      var ratio = cfg.blockSec ? cfg.workSec / cfg.blockSec : 1;
      cfg.blockSec = v;
      if (!cfg.restRemainder) {
        cfg.workSec = Math.max(0, Math.min(v, Math.round(ratio * v)));
        cfg.restSec = v - cfg.workSec;
      }
    } else if (f === "duration") cfg.duration = v;
    else if (f === "cap") cfg.cap = v;
  }
  function stepField(f, d, idx) {
    var ts = 5;
    if (f === "cycles" || f === "seqCycles" || f === "rounds" || f === "sets") {
      var max = f === "rounds" ? 99 : 50;
      cfg[f] = Math.max(1, Math.min(max, cfg[f] + d));
      return;
    }
    if (f === "workSec") { cfg.workSec = Math.max(0, Math.min(cfg.blockSec, cfg.workSec + d * ts)); cfg.restSec = cfg.blockSec - cfg.workSec; return; }
    if (f === "restSec") { cfg.restSec = Math.max(0, Math.min(cfg.blockSec, cfg.restSec + d * ts)); cfg.workSec = cfg.blockSec - cfg.restSec; return; }
    if (f === "seqDur") { var s = cfg.seq[idx]; s.dur = Math.max(5, Math.min(3600, s.dur + d * ts)); if (s.work >= s.dur) s.work = Math.max(0, s.dur - 5); if (!s.split) s.work = s.dur; return; }
    if (f === "seqWork") { var s2 = cfg.seq[idx]; s2.work = Math.max(0, Math.min(s2.dur, s2.work + d * ts)); return; }
    if (f === "work" || f === "setRest") { cfg[f] = Math.max(f === "setRest" ? 0 : 5, Math.min(3600, cfg[f] + d * ts)); return; }
    if (f === "rest") { cfg.rest = Math.max(0, Math.min(3600, cfg.rest + d * ts)); return; }
  }
  /* ---------- v1.4.17 — saisie [ min ] : [ sec ] ---------- */
  function msDigits(v) { return String(v == null ? "" : v).replace(/[^0-9]/g, "").slice(0, 3); }
  function msNum(v) { var d = msDigits(v); return d ? parseInt(d, 10) : 0; }
  function msWrapOf(inp) { return inp.closest ? inp.closest(".tm-ms") : null; }
  function msFieldValue(f, idx) {
    if (f === "seqWork") return cfg.seq[idx] ? cfg.seq[idx].work : 0;
    if (f === "seqRest") return cfg.seq[idx] ? cfg.seq[idx].rest : 0;
    return cfg[f] || 0;
  }
  /* Applique une durée (secondes) saisie ; final = validation (blur) avec minimums. */
  function applyMsValue(f, v, idx, final) {
    v = Math.max(0, Math.min(180 * 60 + 59, Math.round(v)));
    if (f === "blockSec" || f === "duration" || f === "cap") {
      if (final) v = Math.max(5, v);
      else if (v < 1) return;
      if (f === "blockSec") {
        var ratio = cfg.blockSec ? cfg.workSec / cfg.blockSec : 1;
        cfg.blockSec = Math.max(5, v);
        if (!cfg.restRemainder) {
          cfg.workSec = Math.max(0, Math.min(cfg.blockSec, Math.round(ratio * cfg.blockSec)));
          cfg.restSec = cfg.blockSec - cfg.workSec;
        } else {
          cfg.workSec = Math.min(cfg.workSec, cfg.blockSec);
          cfg.restSec = cfg.blockSec - cfg.workSec;
        }
      } else cfg[f] = Math.max(5, v);
      return;
    }
    if (f === "workSec") { cfg.workSec = Math.max(0, Math.min(cfg.blockSec, v)); cfg.restSec = cfg.blockSec - cfg.workSec; return; }
    if (f === "restSec") { cfg.restSec = Math.max(0, Math.min(cfg.blockSec, v)); cfg.workSec = cfg.blockSec - cfg.restSec; return; }
    if (f === "work") { cfg.work = final ? Math.max(5, v) : v; return; }
    if (f === "rest" || f === "setRest") { cfg[f] = v; return; }
    if (f === "seqWork" || f === "seqRest") {
      var s = cfg.seq[idx];
      if (!s) return;
      if (f === "seqWork") s.work = v; else s.rest = v;
      if (final && s.work + s.rest < 5) { if (f === "seqWork") s.work = 5 - s.rest; else s.rest = 5 - s.work; }
      s.dur = s.work + s.rest;
    }
  }
  function setMsDisplay(wrap, sec, skip) {
    if (!wrap) return;
    sec = Math.max(0, Math.round(sec));
    var mi = wrap.querySelector('[data-ms="min"]'), si = wrap.querySelector('[data-ms="sec"]');
    if (mi && mi !== skip) mi.value = String(Math.floor(sec / 60));
    if (si && si !== skip) si.value = pad(sec % 60);
  }
  function syncMsWidgets(skip) {
    if (!root || !cfg) return;
    var wraps = root.querySelectorAll(".tm-ms");
    for (var i = 0; i < wraps.length; i++) {
      var w = wraps[i];
      if (skip && w === skip) continue;
      var f = w.getAttribute("data-ms-wrap");
      var idx = w.hasAttribute("data-idx") ? Number(w.getAttribute("data-idx")) : -1;
      setMsDisplay(w, msFieldValue(f, idx));
    }
  }
  function setLive(name, html, text) {
    var els = root.querySelectorAll('[data-live="' + name + '"]');
    for (var i = 0; i < els.length; i++) { if (html != null) els[i].innerHTML = html; else els[i].textContent = text; }
  }
  /* Met à jour totaux / libellés sans reconstruire les champs (le focus reste dans min ou sec). */
  function refreshLive() {
    if (!root || !cfg || view !== "config") return;
    var c = cfg;
    setLive("total", null, fmt(totalOf(c)));
    var cta = "";
    if (c.kind === "emom" && c.emomMode !== "seq") {
      var nb = c.blocks.length * c.cycles;
      setLive("formula", c.blocks.length + " bloc" + (c.blocks.length > 1 ? "s" : "") + " × " + c.cycles + " cycle" + (c.cycles > 1 ? "s" : "") + " = <strong>" + nb + " blocs</strong> · " + fmt(c.blockSec) + "/bloc");
      setLive("share", null, "Travail + Récup = " + fmt(c.blockSec));
      cta = "Lancer " + (c.blockSec === 60 ? "l’EMOM" : c.blockSec % 60 === 0 ? "l’E" + (c.blockSec / 60) + "MOM" : "les blocs") + " (" + fmt(totalOf(c)) + ")";
      var pills = c.restRemainder ? '<em class="w">Bloc ' + fmt(c.blockSec) + "</em>" : '<em class="w">' + fmtShort(c.workSec) + '</em><em class="r">' + fmtShort(c.restSec) + "</em>";
      var wrs = root.querySelectorAll(".tm-brow .tm-wr");
      for (var k = 0; k < wrs.length; k++) wrs[k].innerHTML = pills;
    } else if (c.kind === "emom") {
      var cyc = cycleOf(c);
      setLive("seqhead", null, c.seq.length + " bloc" + (c.seq.length > 1 ? "s" : "") + " · 1 cycle = " + fmt(cyc));
      setLive("formula", c.seq.length + " blocs × " + c.seqCycles + " cycle" + (c.seqCycles > 1 ? "s" : "") + " · <strong>" + fmt(cyc) + " / cycle</strong>");
      if (editIdx >= 0 && c.seq[editIdx]) setLive("seqdur", "Durée du bloc " + (editIdx + 1) + " = Travail + Récup = <strong>" + fmt(c.seq[editIdx].work + c.seq[editIdx].rest) + "</strong>");
      cta = "Lancer la séquence (" + fmt(totalOf(c)) + ")";
    } else if (c.kind === "amrap") cta = "Lancer l’AMRAP (" + fmt(c.duration) + ")";
    else if (c.kind === "intervals") cta = "Lancer les intervalles (" + fmt(totalOf(c)) + ")";
    else cta = "Lancer le chrono" + (c.capOn ? " (cap " + fmt(c.cap) + ")" : "");
    var ctaEl = root.querySelector('[data-live="cta"]');
    if (ctaEl) ctaEl.innerHTML = ICONS.play + " " + cta;
  }
  function commitMs(inp, final) {
    var wrap = msWrapOf(inp);
    if (!wrap || !cfg) return;
    var f = wrap.getAttribute("data-ms-wrap");
    var idx = wrap.hasAttribute("data-idx") ? Number(wrap.getAttribute("data-idx")) : -1;
    var mi = wrap.querySelector('[data-ms="min"]'), si = wrap.querySelector('[data-ms="sec"]');
    var m = msNum(mi.value), s = msNum(si.value);
    if (final) {
      // normalise : 75 sec → +1 min 15 s ; minutes plafonnées à 180
      m += Math.floor(s / 60); s = s % 60;
      if (m > 180) { m = 180; s = 59; }
    }
    applyMsValue(f, m * 60 + s, idx, final);
    if (final) setMsDisplay(wrap, msFieldValue(f, idx));
    else {
      // garde la valeur tapée dans le champ actif ; réaligne l'autre champ si la valeur a été bornée
      var stored = msFieldValue(f, idx);
      if (stored !== m * 60 + s) setMsDisplay(wrap, stored, inp);
    }
    syncMsWidgets(wrap);
    refreshLive();
  }
  function commitFocusedMs() {
    var a = document.activeElement;
    if (a && root && root.contains(a) && a.hasAttribute && a.hasAttribute("data-ms")) commitMs(a, true);
  }
  function onMsInput(ev) {
    var inp = ev.target;
    if (!inp || !inp.hasAttribute || !inp.hasAttribute("data-ms")) return;
    var d = msDigits(inp.value);
    if (inp.value !== d) inp.value = d;
    commitMs(inp, false);
  }
  function onMsFocusIn(ev) {
    var inp = ev.target;
    if (!inp || !inp.hasAttribute || !inp.hasAttribute("data-ms")) return;
    // sélectionne tout : la frappe remplace la valeur (différé + après le relâchement du doigt / clic qui replace le curseur)
    var doSelect = function () { if (document.activeElement === inp) { try { inp.select(); } catch (e) {} } };
    setTimeout(doSelect, 0);
    setTimeout(doSelect, 60);
    msPendingSelect = inp;
  }
  var msPendingSelect = null;
  function onMsPointerUp(ev) {
    var inp = ev.target;
    if (!msPendingSelect || inp !== msPendingSelect) return;
    msPendingSelect = null;
    if (ev.cancelable && ev.type === "mouseup") ev.preventDefault();
    try { inp.select(); } catch (e) {}
    setTimeout(function () { if (document.activeElement === inp) { try { inp.select(); } catch (x) {} } }, 0);
  }
  function onMsFocusOut(ev) {
    var inp = ev.target;
    if (!inp || !inp.hasAttribute || !inp.hasAttribute("data-ms")) return;
    commitMs(inp, true);
  }

  function onChange(ev) {
    var inp = ev.target;
    if (!inp || !inp.getAttribute) return;
    var f = inp.getAttribute("data-tm-input");
    if (!f || !cfg) return;
    var idx = inp.hasAttribute("data-idx") ? Number(inp.getAttribute("data-idx")) : -1;
    if (f === "blockName") { cfg.blocks[idx].name = inp.value.trim() || ("Bloc " + (idx + 1)); renderView(); return; }
    if (f === "seqName") { cfg.seq[idx].name = inp.value.trim() || ("Bloc " + (idx + 1)); renderView(); return; }
    var v = parseMMSS(inp.value);
    if (v == null) { renderView(); return; }
    if (f === "blockSec" || f === "duration" || f === "cap") setTimeField(f, v);
    else if (f === "workSec") { cfg.workSec = Math.max(0, Math.min(cfg.blockSec, Math.round(v))); cfg.restSec = cfg.blockSec - cfg.workSec; }
    else if (f === "restSec") { cfg.restSec = Math.max(0, Math.min(cfg.blockSec, Math.round(v))); cfg.workSec = cfg.blockSec - cfg.restSec; }
    else if (f === "seqDur") { var s = cfg.seq[idx]; s.dur = Math.max(5, Math.round(v)); if (s.work >= s.dur) s.work = Math.max(0, s.dur - 5); if (!s.split) s.work = s.dur; }
    else if (f === "seqWork") { var s2 = cfg.seq[idx]; s2.work = Math.max(0, Math.min(s2.dur, Math.round(v))); }
    else if (f === "work") cfg.work = Math.max(5, Math.round(v));
    else if (f === "rest" || f === "setRest") cfg[f] = Math.max(0, Math.round(v));
    renderView();
  }

  /* ---------- Point d'entrée : bouton dans l'onglet ERGON uniquement ---------- */
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-timers-open]");
    if (!b) return;
    ev.preventDefault();
    openHub();
  });

  /* ===================== v1.4.39 — Timers → montre (séries, noms 18 caractères, section montre, API /api/timers) ===================== */
  var WATCH_KEY = "vfc_botty_watch_timer_v1";
  var SYNC_META_KEY = "vfc_botty_timers_sync_v1";
  var NAME_MAX = 18;
  var blockSheet = null; // { si, bi, isNew, name, work, rest, role, attach, err }
  var watchMsg = "";
  var apiState = "unknown"; // unknown | ok | missing | offline | noauth
  var watchSel = null; // { timerId, status, sentAt, lastAckAt, lastAckStatus, name }
  var syncing = false;

  ICONS.watchSq = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="3.5"/><path d="M9 6l.6-3.5h4.8L15 6M9 18l.6 3.5h4.8L15 18"/></svg>';
  ICONS.watchSqOn = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="3.5" fill="currentColor" fill-opacity=".18"/><path d="M9 6l.6-3.5h4.8L15 6M9 18l.6 3.5h4.8L15 18"/><path d="M9.3 12.2l1.9 1.9 3.6-3.8"/></svg>';
  ICONS.star = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4 6.4 20.4l1.1-6.3L3 9.7l6.2-.9z"/></svg>';
  ICONS.starOn = '<svg viewBox="0 0 24 24" fill="#F5B800" stroke="#F5B800" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4 6.4 20.4l1.1-6.3L3 9.7l6.2-.9z"/></svg>';
  ICONS.chevR = '<svg viewBox="0 0 12 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l8 8-8 8"/></svg>';
  ICONS.series = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/></svg>';

  function uid(prefix) {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return (prefix || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }
  function isSeq(c) { return c && c.kind === "emom" && c.emomMode === "seq"; }
  function cpLen(s) { return Array.from(String(s || "")).length; }
  function cpSlice(s, n) { return Array.from(String(s || "")).slice(0, n).join(""); }

  /* ---------- Séquence : blocs seuls et séries ---------- */
  function mkBlock(name, work, rest, role) {
    return { type: "block", id: uid("b"), name: name, role: role || "work", workSec: work, restSec: rest };
  }
  function ensureSequence(c) {
    if (!isSeq(c)) return c;
    if (!Array.isArray(c.sequence)) {
      var blocks = (c.seq || []).map(function (s, i) { var n = normSeqBlock(s, i); return mkBlock(n.name, n.work, n.rest, "work"); });
      if (!blocks.length) blocks = [mkBlock("Bloc 1", 60, 0)];
      var rep = Math.max(1, Math.round(Number(c.seqCycles) || 1));
      c.sequence = rep > 1 ? [{ type: "series", id: uid("s"), name: "Série", repeats: Math.min(50, rep), blocks: blocks }] : blocks;
    }
    c.sequence = c.sequence.filter(function (it) { return it && (it.type === "series" ? Array.isArray(it.blocks) : true); }).map(function (it) {
      if (it.type === "series") {
        it.repeats = Math.max(1, Math.min(50, Math.round(Number(it.repeats) || 1)));
        it.blocks = it.blocks.map(normBlock);
        return it;
      }
      return normBlock(it);
    }).filter(function (it) { return it.type !== "series" || it.blocks.length; });
    if (!c.sequence.length) c.sequence = [mkBlock("Bloc 1", 60, 0)];
    return c;
  }
  function normBlock(b) {
    b = b || {};
    var w = Math.max(0, Math.round(Number(b.workSec != null ? b.workSec : b.work) || 0));
    var r = Math.max(0, Math.round(Number(b.restSec != null ? b.restSec : b.rest) || 0));
    if (w < 1) w = 1;
    return { type: "block", id: b.id || uid("b"), name: b.name || "Bloc", role: b.role || "work", workSec: w, restSec: r };
  }
  function flatSeq(c) {
    var out = [];
    (c.sequence || []).forEach(function (it, si) {
      if (it.type === "series") it.blocks.forEach(function (b, bi) { out.push({ b: b, si: si, bi: bi, series: it }); });
      else out.push({ b: it, si: si, bi: -1, series: null });
    });
    return out;
  }
  function bDur(b) { return (b.workSec || 0) + (b.restSec || 0); }
  function seriesOne(s) { return s.blocks.reduce(function (a, b) { return a + bDur(b); }, 0); }
  function seqTotal(c) {
    return (c.sequence || []).reduce(function (a, it) { return a + (it.type === "series" ? it.repeats * seriesOne(it) : bDur(it)); }, 0);
  }
  function blockCount(c) { return flatSeq(c).length; }
  function inferredRole(c, si) {
    var it = c.sequence[si];
    if (!it || it.type !== "block") return "work";
    if (it.role && it.role !== "work") return it.role;
    var hasSeries = c.sequence.some(function (x) { return x.type === "series"; });
    if (hasSeries && si === 0) return "warmup";
    if (hasSeries && si === c.sequence.length - 1) return "cooldown";
    return "work";
  }
  function seqBreakdown(c) {
    var nSeries = 0;
    return (c.sequence || []).map(function (it, si) {
      if (it.type === "series") { nSeries++; return (it.name && it.name !== "Série" ? it.name : "Série") + " " + it.repeats + " × " + fmt(seriesOne(it)); }
      var role = inferredRole(c, si);
      var lab = role === "warmup" ? "Échauffement" : role === "cooldown" ? "Retour au calme" : it.name;
      return lab + " " + fmt(bDur(it));
    }).join(" · ");
  }
  function getBlock(c, si, bi) {
    var it = c.sequence[si];
    if (!it) return null;
    return bi >= 0 ? it.blocks[bi] : it;
  }

  /* ---------- Noms de blocs : 18 caractères + largeur montre (spec §8) ---------- */
  var _mctx = null;
  function textW(txt, font) {
    if (!_mctx) _mctx = document.createElement("canvas").getContext("2d");
    _mctx.font = font;
    return _mctx.measureText(txt).width;
  }
  var NOTO_TRIED = false;
  function ensureNoto() {
    if (NOTO_TRIED) return;
    NOTO_TRIED = true;
    try {
      if (document.fonts && !document.fonts.check('700 30px "Noto Sans"')) {
        var f1 = new FontFace("Noto Sans", "url(https://fonts.gstatic.com/s/notosans/v36/o-0IIpQlx3QUlC5A4PNr5TRA.woff2)", { weight: "100 900" });
        f1.load().then(function (f) { document.fonts.add(f); if (blockSheet) renderView(); }).catch(function () {});
      }
    } catch (e) {}
  }
  function nameProblem(raw) {
    var n = String(raw == null ? "" : raw).normalize("NFC").trim();
    if (!n) return "Donne un nom au bloc.";
    if (/[\n\r\t]/.test(String(raw))) return "Pas de retour à la ligne dans le nom.";
    if (/\p{Extended_Pictographic}/u.test(n)) return "Les emoji ne s’affichent pas sur la montre.";
    if (cpLen(n) > NAME_MAX) return "Limite de 18 caractères atteinte.";
    var cur = textW(n, '700 30px "Noto Sans", Roboto, sans-serif');
    var nxt = textW("→ " + n, '600 26px "Noto Sans", Roboto, sans-serif');
    if (cur > 367.8 || nxt > 328.1) return "Nom trop large pour l’écran de la montre";
    return "";
  }
  function limitNameInput(inp) {
    var v = inp.value.normalize ? inp.value.normalize("NFC") : inp.value;
    var hit = false;
    if (cpLen(v) > NAME_MAX) { v = cpSlice(v, NAME_MAX); hit = true; }
    if (v !== inp.value) inp.value = v;
    return hit;
  }

  /* ---------- Normalisation / migration ---------- */
  var _normCfg = normCfg;
  normCfg = function (c) {
    _normCfg(c);
    if (!c) return c;
    if (c.watchVibration == null) c.watchVibration = true;
    if (c.watchBeep == null) c.watchBeep = true;
    if (c.watchBackground !== "black" && c.watchBackground !== "stadium_night") c.watchBackground = "stadium_night";
    if (c.kind === "emom" && Array.isArray(c.blocks)) c.blocks.forEach(function (b, i) { if (!b.name) b.name = "Bloc " + (i + 1); });
    ensureSequence(c);
    return c;
  };
  var _loadPresets = loadPresets;
  loadPresets = function () {
    var arr = _loadPresets();
    arr.forEach(function (p) { if (!p.uid) p.uid = uid("t"); if (p.favorite == null) p.favorite = false; if (!p.revision) p.revision = 1; });
    return arr;
  };

  /* ---------- Durées ---------- */
  var _totalOf = totalOf;
  totalOf = function (c) {
    if (isSeq(c)) { ensureSequence(c); return seqTotal(c); }
    return _totalOf(c);
  };
  var _presetSub = presetSub;
  presetSub = function (p) {
    var c = p.cfg;
    if (isSeq(c)) {
      ensureSequence(c);
      var ns = c.sequence.filter(function (x) { return x.type === "series"; });
      var n = blockCount(c);
      return n + " bloc" + (n > 1 ? "s" : "") + (ns.length ? " · " + ns.map(function (s) { return "série ×" + s.repeats; }).join(", ") : "") + " · " + fmt(totalOf(c));
    }
    return _presetSub(p);
  };

  /* ---------- Moteur : la séquence avec séries ---------- */
  var _buildPhases = buildPhases;
  buildPhases = function (c) {
    if (!isSeq(c)) return _buildPhases(c);
    ensureSequence(c);
    var ph = [], flat = flatSeq(c), nAll = flat.length;
    var seriesNo = 0;
    c.sequence.forEach(function (it, si) {
      var reps = it.type === "series" ? it.repeats : 1;
      if (it.type === "series") seriesNo++;
      var list = it.type === "series" ? it.blocks : [it];
      for (var r = 1; r <= reps; r++) {
        list.forEach(function (b) {
          var pos = 0;
          for (var k = 0; k < flat.length; k++) if (flat[k].b === b) { pos = k + 1; break; }
          var meta = {
            cycle: r, cycles: reps, block: pos, blocks: nAll, name: b.name || ("Bloc " + pos), unit: "Bloc",
            role: it.type === "series" ? (b.role || "work") : inferredRole(c, si),
            inSeries: it.type === "series", seriesNo: it.type === "series" ? seriesNo : 0, rep: r, reps: reps
          };
          if (b.workSec > 0) ph.push(Object.assign({ type: "work", dur: b.workSec }, meta));
          if (b.restSec > 0) ph.push(Object.assign({ type: "rest", dur: b.restSec }, meta));
        });
      }
    });
    var t = 0;
    ph.forEach(function (p) { p.start = t; t += p.dur; p.end = t; });
    return { phases: ph, total: t };
  };

  function seqPill(p) {
    if (p.type === "rest") return "TRANSITION" + (p.inSeries ? " · SÉRIE " + p.rep + "/" + p.reps : "");
    if (p.inSeries) return "SÉRIE " + p.rep + "/" + p.reps + " · BLOC " + p.block + "/" + p.blocks;
    if (p.role === "warmup") return "ÉCHAUFFEMENT · " + p.block + "/" + p.blocks;
    if (p.role === "cooldown") return "RETOUR AU CALME · " + p.block + "/" + p.blocks;
    return "BLOC " + p.block + "/" + p.blocks;
  }

  /* ---------- API /api/timers ---------- */
  function apiToken() { try { return (localStorage.getItem("vfc_botty_api_token_v1") || "").trim(); } catch (e) { return ""; } }
  function apiCall(method, path, body) {
    var tok = apiToken();
    if (!tok) { apiState = "noauth"; return Promise.resolve({ status: 0, ok: false }); }
    var h = { "Authorization": "Bearer " + tok };
    if (body !== undefined) h["Content-Type"] = "application/json";
    return fetch("https://vfc-botty.apps.grok.bot" + path, { method: method, headers: h, cache: "no-store", body: body !== undefined ? JSON.stringify(body) : undefined })
      .then(function (res) {
        return res.text().then(function (txt) {
          var json = null; try { json = txt ? JSON.parse(txt) : null; } catch (e) {}
          if (res.status === 404 && method === "GET" && path === "/api/timers") apiState = "missing";
          else if (res.ok) apiState = "ok";
          return { status: res.status, ok: res.ok, json: json };
        });
      }).catch(function () { apiState = "offline"; return { status: 0, ok: false }; });
  }
  function apiKind(c) { return isSeq(c) ? "blocks" : c.kind; }
  function toApiTimer(p) {
    var c = normCfg(clone(p.cfg));
    var t = {
      schemaVersion: 1, id: p.uid || p.id, name: p.name, favorite: !!p.favorite, revision: p.revision || 1,
      kind: apiKind(c), countdownSec: c.countdown || 0,
      alerts: { vibration: c.watchVibration !== false, beep: c.watchBeep !== false, lastThreeSeconds: c.beeps !== false },
      watchBackground: c.watchBackground || "stadium_night", phoneKeepAwake: c.wake !== false,
      pwa: { localId: p.id, cfg: c }
    };
    if (isSeq(c)) t.sequence = c.sequence.map(function (it) {
      if (it.type === "series") return { type: "series", id: it.id, name: it.name || "Série", repeats: it.repeats, blocks: it.blocks.map(apiBlock) };
      return apiBlock(it);
    });
    else if (c.kind === "emom") { t.intervalSec = c.blockSec; t.exercises = c.blocks.map(function (b) { return { name: b.name }; }); t.repeats = c.cycles; t.workSec = c.workSec; t.restSec = c.restSec; t.restRemainder = !!c.restRemainder; }
    else if (c.kind === "amrap") t.durationSec = c.duration;
    else if (c.kind === "intervals") { t.workSec = c.work; t.restSec = c.rest; t.rounds = c.rounds; t.sets = c.sets; t.setRestSec = c.setRest; }
    else { t.capEnabled = !!c.capOn; t.capSec = c.cap; }
    return t;
  }
  function apiBlock(b) { return { type: "block", id: b.id, name: b.name, role: b.role || "work", workSec: b.workSec, restSec: b.restSec }; }
  function fromApiTimer(t) {
    if (!t) return null;
    var local = t.pwa && t.pwa.cfg ? clone(t.pwa.cfg) : null;
    if (!local) {
      var kind = t.kind === "blocks" ? "emom" : t.kind;
      local = defaults(kind || "emom");
      local.countdown = t.countdownSec != null ? t.countdownSec : 10;
      if (t.kind === "blocks") { local.emomMode = "seq"; local.sequence = (t.sequence || []).map(function (it) { return it.type === "series" ? { type: "series", id: it.id, name: it.name, repeats: it.repeats, blocks: (it.blocks || []).map(normBlock) } : normBlock(it); }); }
      else if (t.kind === "emom") { local.emomMode = "same"; if (t.intervalSec) local.blockSec = t.intervalSec; if (Array.isArray(t.exercises) && t.exercises.length) local.blocks = t.exercises.map(function (e) { return { name: typeof e === "string" ? e : e.name }; }); if (t.repeats) local.cycles = t.repeats; if (t.workSec != null) local.workSec = t.workSec; if (t.restSec != null) local.restSec = t.restSec; local.restRemainder = !!t.restRemainder; }
      else if (t.kind === "amrap" && t.durationSec) local.duration = t.durationSec;
      else if (t.kind === "intervals") { if (t.workSec) local.work = t.workSec; if (t.restSec != null) local.rest = t.restSec; if (t.rounds) local.rounds = t.rounds; if (t.sets) local.sets = t.sets; if (t.setRestSec != null) local.setRest = t.setRestSec; }
      else if (t.kind === "fortime") { local.capOn = !!t.capEnabled; if (t.capSec) local.cap = t.capSec; }
    }
    if (t.alerts) { local.watchVibration = t.alerts.vibration !== false; local.watchBeep = t.alerts.beep !== false; if (t.alerts.lastThreeSeconds != null) local.beeps = !!t.alerts.lastThreeSeconds; }
    if (t.watchBackground) local.watchBackground = t.watchBackground;
    if (t.phoneKeepAwake != null) local.wake = !!t.phoneKeepAwake;
    normCfg(local);
    return { id: (t.pwa && t.pwa.localId) || t.id, uid: t.id, name: t.name || "Timer", favorite: !!t.favorite, revision: t.revision || 1, builtin: false, cfg: local, synced: true, updatedAt: t.updated_at || t.updatedAt || null };
  }
  function readWatchLocal() { try { return JSON.parse(localStorage.getItem(WATCH_KEY) || "null"); } catch (e) { return null; } }
  function writeWatchLocal(v) { try { if (v) localStorage.setItem(WATCH_KEY, JSON.stringify(v)); else localStorage.removeItem(WATCH_KEY); } catch (e) {} watchSel = v; }
  function applyWatchPayload(j) {
    if (!j) return;
    var w = j.watch || j;
    var id = w.timerId != null ? w.timerId : (w.timer && w.timer.id) || (w.activeTimerId != null ? w.activeTimerId : null);
    if (id == null && w.timerId === undefined && !w.timer && w.activeTimerId === undefined && j.watchTimerId !== undefined) id = j.watchTimerId;
    if (!id) { writeWatchLocal(null); return; }
    var prev = readWatchLocal() || {};
    writeWatchLocal({ timerId: id, status: w.status || prev.status || "sent", sentAt: w.sentAt || prev.sentAt || new Date().toISOString(), lastAckAt: w.lastAckAt || null, lastAckStatus: w.lastAckStatus || null, revision: w.revision });
  }
  function syncFromServer() {
    if (syncing) return Promise.resolve();
    syncing = true;
    return apiCall("GET", "/api/timers").then(function (r) {
      syncing = false;
      if (!r.ok || !r.json) { if (view === "hub") renderView(); return; }
      var list = Array.isArray(r.json) ? r.json : (r.json.timers || []);
      var local = loadPresets();
      var byUid = {};
      local.forEach(function (p) { byUid[p.uid] = p; });
      var serverUids = {};
      var merged = [];
      list.forEach(function (t) {
        var p = fromApiTimer(t);
        if (!p) return;
        serverUids[p.uid] = 1;
        var lp = byUid[p.uid];
        if (lp && lp.dirty) merged.push(lp); else merged.push(p);
      });
      var toUpload = [];
      local.forEach(function (p) { if (!serverUids[p.uid]) { merged.push(p); if (!p.builtin || p.dirty) toUpload.push(p); } });
      // ordre local conservé quand possible
      var order = {}; local.forEach(function (p, i) { order[p.uid] = i; });
      merged.sort(function (a, b) { var ia = order[a.uid], ib = order[b.uid]; if (ia == null && ib == null) return 0; if (ia == null) return 1; if (ib == null) return -1; return ia - ib; });
      savePresets(merged);
      if (r.json && !Array.isArray(r.json) && (r.json.watch || r.json.watchTimerId !== undefined || r.json.activeTimerId !== undefined)) applyWatchPayload(r.json);
      else apiCall("GET", "/api/timers/watch").then(function (w) { if (w.ok) { applyWatchPayload(w.json); if (view === "hub") renderView(); } });
      if (view === "hub" || view === "config") renderView();
      return Promise.all(toUpload.map(function (p) { return pushPreset(p, merged); }));
    });
  }
  function pushPreset(p, arr) {
    var body = toApiTimer(p);
    var req = p.synced ? apiCall("PUT", "/api/timers/" + encodeURIComponent(p.uid), body) : apiCall("POST", "/api/timers", body);
    return req.then(function (r) {
      if (r.status === 409 && p.synced) return apiCall("GET", "/api/timers/" + encodeURIComponent(p.uid)).then(function (g) {
        if (g.ok && g.json) { body.revision = (g.json.revision || (g.json.timer && g.json.timer.revision) || p.revision); return apiCall("PUT", "/api/timers/" + encodeURIComponent(p.uid), body); }
        return r;
      });
      if (r.status === 404 && p.synced) return apiCall("POST", "/api/timers", body);
      return r;
    }).then(function (r) {
      var all = loadPresets();
      var cur = all.filter(function (x) { return x.uid === p.uid; })[0];
      if (cur && r && (r.ok || r.status === 201)) {
        cur.synced = true; cur.dirty = false;
        var t = r.json && (r.json.timer || r.json);
        if (t && t.revision) cur.revision = t.revision; else cur.revision = (cur.revision || 1) + 1;
        savePresets(all);
      }
      return r;
    });
  }
  function deleteOnServer(p) {
    if (!p || !p.synced) return;
    apiCall("DELETE", "/api/timers/" + encodeURIComponent(p.uid)).then(function () {
      var w = readWatchLocal();
      if (w && w.timerId === p.uid) writeWatchLocal(null);
      if (view === "hub") renderView();
    });
  }

  /* ---------- Enregistrement du timer courant ---------- */
  function currentPreset() { return cfgFrom ? findPreset(cfgFrom) : null; }
  function persistCurrent(name) {
    var arr = loadPresets();
    var p = cfgFrom ? arr.filter(function (x) { return x.id === cfgFrom; })[0] : null;
    if (p) { p.cfg = clone(cfg); p.dirty = true; p.updatedAt = new Date().toISOString(); }
    else {
      p = { id: "custom-" + Date.now(), uid: uid("t"), name: name || suggestName(), favorite: !!cfg.favorite, revision: 1, builtin: false, cfg: clone(cfg), dirty: true };
      arr.push(p);
      cfgFrom = p.id;
    }
    savePresets(arr);
    pushPreset(p).then(function () { if (view === "hub" || view === "config") renderView(); });
    return p;
  }
  function longNamesIn(c) {
    var bad = [];
    if (isSeq(c)) flatSeq(c).forEach(function (f) { if (nameProblem(f.b.name)) bad.push(f.b.name); });
    else if (c.kind === "emom") (c.blocks || []).forEach(function (b) { if (nameProblem(b.name)) bad.push(b.name); });
    return bad;
  }

  /* ---------- Rendu : hub ---------- */
  function sentPreset() {
    var w = readWatchLocal();
    if (!w || !w.timerId) return null;
    return loadPresets().filter(function (p) { return p.uid === w.timerId || p.id === w.timerId; })[0] || null;
  }
  function watchStatusText() {
    var w = readWatchLocal();
    if (!w) return "";
    if (apiState !== "ok") return apiState === "missing" ? "Enregistré sur ce téléphone · l’API timers n’est pas encore disponible" : apiState === "noauth" ? "Enregistré sur ce téléphone · ajoute ton jeton API pour l’envoyer" : "Enregistré sur ce téléphone · sera envoyé à la montre à la reconnexion";
    var s = w.lastAckStatus || w.status;
    if (s === "running") return "Séance en cours";
    if (s === "done") return "Dernière séance terminée" + (w.lastAckAt ? " le " + fmtWhen(w.lastAckAt) : "");
    if (s === "received" || w.lastAckAt) return "Sur la montre" + (w.lastAckAt ? " · synchro " + fmtWhen(w.lastAckAt) : "");
    return "Envoyé · en attente de la montre";
  }
  function fmtWhen(iso) {
    try { var d = new Date(iso); return d.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; }
  }
  hubHtml = function () {
    var presets = loadPresets();
    var modes = [
      ["amrap", "Max de tours · Temps fixe", "ex. 20′ ou 60′"],
      ["emom", "Même durée ou durée par bloc", "ex. E2MOM · pyramide"],
      ["intervals", "Travail / Repos · Tabata", "ex. 40 s / 20 s × 10"],
      ["fortime", "Chrono libre · Time cap & splits", "ex. cap 45′"]
    ];
    var w = readWatchLocal();
    var sp = sentPreset();
    var card = "";
    if (w && w.timerId) {
      var nm = sp ? sp.name : (w.name || "Timer");
      var sub = sp ? presetSub(sp) : "";
      card = '<button type="button" class="tm-card tm-wcard" data-tm="watch-screen" aria-label="Timer envoyé à la montre : ' + esc(nm) + '">' +
        '<span class="tm-whead"><span class="tm-wico">' + ICONS.watchSqOn + '</span><span class="tm-wtxt"><span class="lbl">Timer envoyé à la montre</span><b>' + esc(nm) + "</b>" + (sub ? "<span>" + esc(sub) + "</span>" : "") + '</span><span class="tm-wchev">' + ICONS.chevR + "</span></span>" +
        '<span class="tm-wstatus"><i></i><span>' + esc(watchStatusText()) + "</span></span></button>";
    }
    return '<div class="tm-wrap">' +
      '<div class="tm-nav"><button type="button" class="tm-back" data-tm="close">' + ICONS.back + 'ERGON</button><span style="flex:1"></span>' + soundBtn() + "</div>" +
      '<div class="tm-hubhead"><h1>Timers</h1></div>' + card +
      '<div class="tm-modes">' + modes.map(function (m) {
        var meta = MODE_META[m[0]];
        return '<button type="button" class="tm-mode" data-tm="mode" data-kind="' + m[0] + '"><span class="tm-badge ' + meta.color + '">' + ICONS[meta.icon] + "</span><h3>" + meta.label + '</h3><div class="md">' + m[1] + '</div><div class="mx">' + m[2] + "</div></button>";
      }).join("") + "</div>" +
      '<div class="tm-sec"><span class="tm-eye">Préréglages rapides</span></div>' +
      '<div class="tm-card tm-presets">' + (presets.length ? presets.map(function (p) {
        var meta = MODE_META[p.cfg.kind] || MODE_META.emom;
        var on = !!(w && (w.timerId === p.uid || w.timerId === p.id));
        return '<div class="tm-swipe" data-swipe-id="' + esc(p.id) + '">' +
          '<button type="button" class="tm-swipe-del" data-tm="preset-del" data-id="' + esc(p.id) + '" tabindex="-1" aria-label="Supprimer ' + esc(p.name) + '">' + ICONS.trash + "<span>Supprimer</span></button>" +
          '<div class="tm-prow"><span class="tm-badge ' + meta.color + '">' + ICONS[meta.icon] + "</span>" +
          '<button type="button" class="tm-popen" data-tm="preset-open" data-id="' + esc(p.id) + '"><b>' + (p.favorite ? '<span class="tm-fav" aria-label="Favori">★</span> ' : "") + esc(p.name) + "</b><span>" + esc(presetSub(p)) + "</span></button>" +
          '<button type="button" class="tm-wsend' + (on ? " on" : "") + '" data-tm="preset-send" data-id="' + esc(p.id) + '" aria-pressed="' + (on ? "true" : "false") + '" aria-label="Envoyer ' + esc(p.name) + ' à la montre">' + (on ? ICONS.watchSqOn : ICONS.watchSq) + "</button>" +
          '<button type="button" class="tm-play" data-tm="preset-play" data-id="' + esc(p.id) + '" aria-label="Lancer ' + esc(p.name) + '">' + ICONS.play + "</button>" +
          '<button type="button" class="tm-del tm-adel" data-tm="preset-del" data-id="' + esc(p.id) + '" aria-label="Supprimer ' + esc(p.name) + '">✕</button>' +
          "</div></div>";
      }).join("") : '<div class="tm-empty">Aucun préréglage — enregistre une config pour y accéder en un tap</div>') + "</div>" +
      (watchMsg ? '<div class="tm-wmsg" role="status">' + esc(watchMsg) + "</div>" : "") +
      (presets.length ? '<p class="tm-help">L’icône montre choisit le timer à envoyer. Le bouton lecture le lance sur le téléphone. Touche une ligne pour la modifier.<br>Glisse une ligne vers la gauche pour la supprimer.</p>' : "") +
      "</div>";
  };

  /* ---------- Rendu : éditeur ---------- */
  function fmtPill(sec) { return sec < 60 ? sec + " s" : fmt(sec); }
  function blockRowHtml(c, f, num) {
    var b = f.b;
    return '<div class="tm-sblk"><span class="tm-bn">' + num + '</span><button type="button" class="tm-sname" data-tm="blk-open" data-si="' + f.si + '" data-bi="' + f.bi + '">' + esc(b.name) + "</button>" +
      '<span class="tm-pills"><em class="w">' + fmtPill(b.workSec) + "</em>" + (b.restSec > 0 ? '<em class="r">+ ' + fmtPill(b.restSec) + "</em>" : "") + "</span>" +
      '<button type="button" class="tm-schev" data-tm="blk-open" data-si="' + f.si + '" data-bi="' + f.bi + '" aria-label="Modifier ' + esc(b.name) + '">' + ICONS.chevR + "</button></div>";
  }
  function sequenceHtml(c) {
    var num = 0, html = "";
    var flat = flatSeq(c);
    c.sequence.forEach(function (it, si) {
      if (it.type === "series") {
        var first = num + 1, last = num + it.blocks.length;
        html += '<div class="tm-series"><div class="tm-shead"><span class="tm-slbl">' + ICONS.series + " " + esc(it.name || "Série") + '</span><span class="tm-sinfo">Bloc' + (it.blocks.length > 1 ? "s " + first + " à " + last : " " + first) + " · " + fmt(seriesOne(it)) + "</span>" +
          '<span class="tm-sstep"><button type="button" data-tm="series-rep" data-si="' + si + '" data-d="-1" aria-label="Moins de répétitions"' + (it.repeats <= 1 ? " disabled" : "") + '>−</button><b>× ' + it.repeats + '</b><button type="button" data-tm="series-rep" data-si="' + si + '" data-d="1" aria-label="Plus de répétitions"' + (it.repeats >= 50 ? " disabled" : "") + ">+</button></span></div>";
        it.blocks.forEach(function (b, bi) { num++; html += blockRowHtml(c, { b: b, si: si, bi: bi }, num); });
        html += '<button type="button" class="tm-sungroup" data-tm="series-ungroup" data-si="' + si + '">Dégrouper la série</button></div>';
      } else { num++; html += blockRowHtml(c, { b: it, si: si, bi: -1 }, num); }
    });
    return '<div class="tm-card tm-seqcard"><div class="tm-bhead"><span class="tm-eye">Blocs / exercices</span><span class="tm-legend"><i class="w"></i>travail · <i class="r"></i>transition</span></div>' + html +
      '<div class="tm-addrow"><button type="button" class="tm-addpill" data-tm="seq-add"' + (flat.length >= 40 ? " disabled" : "") + '>+ Ajouter un bloc</button><button type="button" class="tm-addpill" data-tm="series-add"' + (flat.length >= 40 ? " disabled" : "") + ">+ Ajouter une série</button></div></div>";
  }
  function watchSectionHtml(c) {
    var p = currentPreset();
    var w = readWatchLocal();
    var on = !!(p && w && (w.timerId === p.uid));
    var bg = c.watchBackground || "stadium_night";
    return '<div class="tm-card tm-wsec">' +
      '<div class="tm-trow"><div class="tl"><b>Envoyer à la montre</b><span>Ce timer devient le timer actif sur la montre</span></div>' + '<button type="button" class="tm-tg' + (on ? " on" : "") + '" role="switch" aria-checked="' + (on ? "true" : "false") + '" data-tm="watch-toggle" aria-label="Envoyer à la montre"></button></div>' +
      '<div class="tm-trow"><div class="tl"><b>Vibrations sur la montre</b><span>À chaque fin de bloc</span></div>' + tg("watchVibration", c.watchVibration !== false) + "</div>" +
      '<div class="tm-trow"><div class="tl"><b>Bips sur la montre</b><span>À chaque fin de bloc et sur 3-2-1</span></div>' + tg("watchBeep", c.watchBeep !== false) + "</div>" +
      '<div class="tm-bgrow"><b>Fond de la montre</b><div class="tm-bgchoices" role="radiogroup" aria-label="Fond de la montre">' +
      '<button type="button" class="tm-bgchoice' + (bg === "black" ? " on" : "") + '" role="radio" aria-checked="' + (bg === "black" ? "true" : "false") + '" data-tm="bg" data-v="black"><span class="tm-bgthumb black"></span><span>Noir</span>' + (bg === "black" ? '<span class="tm-bgcheck">✓</span>' : "") + "</button>" +
      '<button type="button" class="tm-bgchoice' + (bg === "stadium_night" ? " on" : "") + '" role="radio" aria-checked="' + (bg === "stadium_night" ? "true" : "false") + '" data-tm="bg" data-v="stadium_night"><span class="tm-bgthumb stadium"></span><span>Stade la nuit</span>' + (bg === "stadium_night" ? '<span class="tm-bgcheck">✓</span>' : "") + "</button>" +
      "</div></div></div>";
  }
  function bottomActionsHtml() {
    return '<div class="tm-duo"><button type="button" class="tm-here" data-tm="start">Lancer ici</button><button type="button" class="tm-sendw" data-tm="send-watch">' + ICONS.watchSq + " Envoyer à la montre</button></div>" +
      '<button type="button" class="tm-secondary tm-savebtn" data-tm="save-open">' + (cfgFrom ? "Enregistrer les modifications" : "Sauver préréglage") + "</button>" +
      (saveOpen ? '<div class="tm-savebox"><input class="tm-in name" id="tm-preset-name" maxlength="60" placeholder="Nom du préréglage" value="' + esc(currentPreset() ? currentPreset().name : suggestName()) + '"><button type="button" data-tm="save-confirm">Enregistrer</button></div>' : "") +
      (saveMsg ? '<div class="tm-formula" role="status">' + esc(saveMsg) + "</div>" : "") +
      (watchMsg && view === "config" ? '<div class="tm-wmsg" role="status">' + esc(watchMsg) + "</div>" : "");
  }
  function navConfigHtml(title) {
    var p = currentPreset();
    var fav = p ? !!p.favorite : !!cfg.favorite;
    return '<div class="tm-nav"><button type="button" class="tm-back tm-backcircle" data-tm="hub" aria-label="Retour aux Timers">' + ICONS.back + '</button><h2>' + title + '</h2><button type="button" class="tm-starbtn' + (fav ? " on" : "") + '" data-tm="fav" aria-pressed="' + (fav ? "true" : "false") + '" aria-label="' + (fav ? "Retirer des favoris" : "Ajouter aux favoris") + '">' + (fav ? ICONS.starOn : ICONS.star) + "</button></div>";
  }
  function totalCardHtml(c, sub) {
    return '<div class="tm-card tm-totalcard"><div class="tm-totalrow"><b>Durée totale</b><span class="tm-totalpill" data-live="total">' + fmt(totalOf(c)) + '</span></div>' + (sub ? '<div class="tm-break" data-live="breakdown">' + esc(sub) + "</div>" : "") + "</div>";
  }
  function optsCardHtml() { return '<div class="tm-card tm-cfg tm-optscard">' + optionsHtml().replace('Décompte départ', 'Décompte') + "</div>"; }

  var _configHtml = configHtml;
  configHtml = function () {
    var c = cfg, body = "";
    normCfg(c);
    var title = c.kind === "emom" ? "Configurer EMOM / Blocs" : c.kind === "amrap" ? "Configurer AMRAP" : c.kind === "intervals" ? "Configurer Intervalles" : "Configurer For Time";
    if (c.kind === "emom") {
      body += '<div class="tm-seg"><button type="button" class="' + (c.emomMode !== "seq" ? "on" : "") + '" data-tm="emom-mode" data-v="same">Même durée</button><button type="button" class="' + (c.emomMode === "seq" ? "on" : "") + '" data-tm="emom-mode" data-v="seq">Durée par bloc</button></div>';
      if (c.emomMode !== "seq") {
        body += '<div class="tm-card tm-cfg">' +
          '<div class="tm-crow"><div class="tm-clab"><b>Durée du bloc</b><span>libre · min : sec</span></div>' + chips("blockSec", [[60, "1:00"], [120, "2:00"], [180, "3:00"], [600, "10:00"]], c.blockSec, "block") + "</div>" +
          '<div class="tm-crow"><div class="tm-clab"><b>Partage du bloc</b><span data-live="share">Travail + Récup = ' + fmt(c.blockSec) + "</span></div>" +
          (c.restRemainder ? '<div class="tm-formula" style="margin-top:8px">Tu fais tes reps, puis tu récupères le reste du bloc.</div>' :
            '<div class="tm-split"><div class="tm-sp w"><span class="k">Travail</span>' + msWidget("workSec", c.workSec, null, "Travail") + '</div><div class="tm-sp r"><span class="k">Récup</span>' + msWidget("restSec", c.restSec, null, "Récup") + "</div></div>") + "</div>" +
          '<div class="tm-trow"><div class="tl"><b>Récup = reste du bloc</b><span>EMOM classique : finis tes reps, récupère ensuite</span></div>' + tg("restRemainder", c.restRemainder) + "</div>" +
          "</div>";
        body += '<div class="tm-card tm-blocks"><div class="tm-bhead"><span class="tm-eye">Blocs / Exercices</span><span class="tm-eye r">' + c.blocks.length + " bloc" + (c.blocks.length > 1 ? "s" : "") + "</span></div>" +
          c.blocks.map(function (b, i) {
            return '<div class="tm-brow"><span class="tm-bn">' + (i + 1) + '</span><button type="button" class="bt" data-tm="blk-open-same" data-idx="' + i + '">' + esc(b.name || "Bloc " + (i + 1)) + "</button>" +
              '<span class="tm-wr">' + (c.restRemainder ? '<em class="w">Bloc ' + fmt(c.blockSec) + "</em>" : '<em class="w">' + fmtShort(c.workSec) + '</em><em class="r">' + fmtShort(c.restSec) + "</em>") + "</span>" +
              '<button type="button" class="tm-mini" data-tm="blk-open-same" data-idx="' + i + '" aria-label="Modifier">' + ICONS.pencil + "</button>" +
              '<button type="button" class="tm-mini danger" data-tm="block-del" data-idx="' + i + '" aria-label="Supprimer"' + (c.blocks.length <= 1 ? " disabled" : "") + ">✕</button></div>";
          }).join("") +
          '<button type="button" class="tm-add" data-tm="block-add">+ Ajouter un bloc</button><div class="tm-hint">Si 1 seul exercice, il se répète à chaque bloc</div></div>';
        var nb = c.blocks.length * c.cycles;
        body += cyclesHtml("cycles", c.cycles, c.blocks.length + " bloc" + (c.blocks.length > 1 ? "s" : "") + " × " + c.cycles + " cycle" + (c.cycles > 1 ? "s" : "") + " = <strong>" + nb + " blocs</strong> · " + fmt(c.blockSec) + "/bloc");
      } else {
        body += sequenceHtml(c);
      }
    } else if (c.kind === "amrap") {
      body += '<div class="tm-card tm-cfg"><div class="tm-crow"><div class="tm-clab"><b>Durée totale</b><span>compte à rebours</span></div>' + chips("duration", [[600, "10:00"], [900, "15:00"], [1200, "20:00"], [1800, "30:00"], [3600, "60:00"]], c.duration, "amrap") + "</div></div>";
    } else if (c.kind === "intervals") {
      body += '<div class="tm-card tm-cfg">' +
        '<div class="tm-crow"><div class="tm-split" style="margin-top:0"><div class="tm-sp w"><span class="k">Travail</span>' + msWidget("work", c.work, null, "Travail") + '</div><div class="tm-sp r"><span class="k">Récup</span>' + msWidget("rest", c.rest, null, "Récup") + "</div></div></div>" +
        '<div class="tm-trow"><div class="tl"><b>Tours par série</b><span>Un tour = travail + récup</span></div>' + step("rounds", c.rounds, String(c.rounds)) + "</div>" +
        '<div class="tm-trow"><div class="tl"><b>Séries</b></div>' + step("sets", c.sets, String(c.sets)) + "</div>" +
        (c.sets > 1 ? '<div class="tm-trow"><div class="tl"><b>Récup entre séries</b></div>' + msWidget("setRest", c.setRest, null, "Récup entre séries") + "</div>" : "") +
        "</div>";
    } else {
      body += '<div class="tm-card tm-cfg">' +
        '<div class="tm-trow"><div class="tl"><b>Time cap</b><span>Le chrono s’arrête à la limite</span></div>' + tg("capOn", c.capOn) + "</div>" +
        (c.capOn ? '<div class="tm-crow"><div class="tm-clab"><b>Durée du time cap</b><span>min : sec</span></div>' + chips("cap", [[600, "10:00"], [1200, "20:00"], [1800, "30:00"], [2700, "45:00"], [3600, "60:00"]], c.cap, "cap") + "</div>" : "") +
        "</div>";
    }
    body += optsCardHtml();
    if (c.kind === "fortime" && !c.capOn) body += "";
    else if (isSeq(c)) body += totalCardHtml(c, seqBreakdown(c));
    else if (!(c.kind === "emom" && c.emomMode !== "seq")) body += totalCardHtml(c, c.kind === "intervals" ? c.rounds + " tours · " + c.sets + " série" + (c.sets > 1 ? "s" : "") : "");
    body += watchSectionHtml(c);
    body += bottomActionsHtml();
    var html = '<div class="tm-wrap">' + navConfigHtml(title) + body + "</div>";
    if (blockSheet) html += blockSheetHtml();
    return html;
  };

  /* ---------- Feuille « Modifier le bloc » ---------- */
  function attachLabel(c, sh) {
    if (sh.same) return "";
    if (sh.attach === "none") return "Hors série";
    var s = c.sequence.filter(function (x) { return x.type === "series" && x.id === sh.attach; })[0];
    if (!s) return "Hors série";
    return "Série · × " + s.repeats;
  }
  function sheetStep(field, val, label) {
    return '<span class="tm-shstep"><button type="button" data-tm="sh-step" data-field="' + field + '" data-d="-1" aria-label="Moins">−</button><b>' + fmt(val) + '</b><button type="button" data-tm="sh-step" data-field="' + field + '" data-d="1" aria-label="Plus">+</button></span>';
  }
  function blockSheetHtml() {
    var sh = blockSheet, c = cfg;
    var n = cpLen(sh.name.normalize("NFC"));
    var prob = nameProblem(sh.name);
    var atLimit = n >= NAME_MAX;
    var series = isSeq(c) ? c.sequence.filter(function (x) { return x.type === "series"; }) : [];
    var pos = "";
    if (!sh.same && !sh.isNew) {
      var flat = flatSeq(c), k = 0;
      flat.forEach(function (f, i) { if (f.si === sh.si && f.bi === sh.bi) k = i + 1; });
      pos = "Bloc " + k;
    }
    var hint = prob && prob !== "Limite de 18 caractères atteinte." ? prob : atLimit ? "Limite de 18 caractères atteinte : saisie et collage arrêtés." : "18 caractères maximum. Un nom trop large pour l’écran de la montre sera refusé.";
    var bg = c.watchBackground === "black" ? "" : ' style="background-image:linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.55)),url(timer-fond-stade-la-nuit.png)"';
    var timeTxt = sh.same ? fmt(c.blockSec) : fmt(sh.work);
    return '<div class="tm-sheetback" data-tm="sh-cancel"><div class="tm-sheet" role="dialog" aria-modal="true" aria-label="Modifier le bloc" data-sheet="1">' +
      '<div class="tm-grab"></div>' +
      '<div class="tm-shnav"><button type="button" class="tm-shcancel" data-tm="sh-cancel">Annuler</button><b>Modifier le bloc</b><button type="button" class="tm-shok" data-tm="sh-save" aria-label="Valider"' + (prob ? " disabled" : "") + '>✓</button></div>' +
      '<div class="tm-shlbl"><span>Nom du bloc</span><span class="tm-count' + (atLimit ? " lim" : "") + (prob && !atLimit ? " bad" : "") + '" data-live="count">' + n + "/18</span></div>" +
      '<div class="tm-shfield' + (atLimit ? " lim" : "") + (prob && n ? " bad" : "") + '"><input type="text" id="tm-blk-name" data-blk-name="1" value="' + esc(sh.name) + '" autocomplete="off" enterkeyhint="done" aria-label="Nom du bloc"><button type="button" class="tm-clear" data-tm="sh-clear" aria-label="Effacer le nom">×</button></div>' +
      '<div class="tm-shhint' + (atLimit || (prob && n) ? " warn" : "") + '" data-live="namehint">' + esc(hint) + "</div>" +
      (sh.same ? "" :
        '<div class="tm-shtitle">Temps</div><div class="tm-card tm-shcard">' +
        '<div class="tm-trow"><div class="tl"><b>Durée du bloc</b></div>' + sheetStep("work", sh.work) + "</div>" +
        '<div class="tm-trow"><div class="tl"><b>Transition</b><span>Après ce bloc</span></div>' + sheetStep("rest", sh.rest) + "</div></div>" +
        '<div class="tm-shtitle">Rattachement</div><div class="tm-card tm-shcard"><button type="button" class="tm-trow tm-attach" data-tm="sh-attach"><span class="tl"><b>Série</b></span><span class="tm-attachv">' + esc(attachLabel(c, sh)) + " " + ICONS.chevR + "</span></button>" +
        (sh.attachOpen ? '<div class="tm-attachlist">' + '<button type="button" data-tm="sh-attach-set" data-v="none"' + (sh.attach === "none" ? ' class="on"' : "") + ">Hors série</button>" +
          series.map(function (s, i) { return '<button type="button" data-tm="sh-attach-set" data-v="' + esc(s.id) + '"' + (sh.attach === s.id ? ' class="on"' : "") + ">Série " + (i + 1) + " · × " + s.repeats + "</button>"; }).join("") +
          '<button type="button" data-tm="sh-attach-set" data-v="new">Nouvelle série × 2</button></div>' : "") +
        "</div>" +
        (sh.isNew ? "" : '<div class="tm-shmove"><button type="button" data-tm="sh-up">↑ Monter</button><button type="button" data-tm="sh-down">↓ Descendre</button><button type="button" class="danger" data-tm="sh-del">Supprimer</button></div>')) +
      '<div class="tm-card tm-preview"><div class="tm-watchprev' + (c.watchBackground === "black" ? " black" : "") + '"' + bg + '><span class="tp">' + esc((pos ? "BLOC" : "BLOC").toUpperCase()) + '</span><span class="tt">' + timeTxt + '</span><span class="tn" data-live="prevname">' + esc(sh.name) + '</span><span class="tz">Z3 · 152 bpm</span></div>' +
      '<div class="tm-prevtxt"><b>Aperçu sur la montre</b><span>' + (atLimit ? "Ce nom utilise les 18 caractères autorisés." : "Le nom s’affiche sous le temps restant.") + "</span></div></div>" +
      '<button type="button" class="tm-shsave" data-tm="sh-save"' + (prob ? " disabled" : "") + ">Enregistrer</button>" +
      "</div></div>";
  }
  function openBlockSheet(si, bi, same, idx) {
    ensureNoto();
    if (same) {
      var b = cfg.blocks[idx];
      blockSheet = { same: true, idx: idx, name: b.name || "", isNew: false };
    } else {
      var blk = getBlock(cfg, si, bi);
      var it = cfg.sequence[si];
      blockSheet = { si: si, bi: bi, name: blk.name || "", work: blk.workSec, rest: blk.restSec, role: blk.role, attach: it && it.type === "series" ? it.id : "none", isNew: false };
    }
    renderView();
    var inp = root.querySelector("#tm-blk-name");
    if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
  }
  function refreshSheetLive() {
    if (!blockSheet) return;
    var sh = blockSheet;
    var n = cpLen(sh.name.normalize("NFC"));
    var prob = nameProblem(sh.name);
    var atLimit = n >= NAME_MAX;
    setLive("count", null, n + "/18");
    var cnt = root.querySelector('[data-live="count"]'); if (cnt) { cnt.classList.toggle("lim", atLimit); cnt.classList.toggle("bad", !!prob && !atLimit); }
    var hint = prob && prob !== "Limite de 18 caractères atteinte." ? prob : atLimit ? "Limite de 18 caractères atteinte : saisie et collage arrêtés." : "18 caractères maximum. Un nom trop large pour l’écran de la montre sera refusé.";
    setLive("namehint", null, hint);
    var h = root.querySelector('[data-live="namehint"]'); if (h) h.classList.toggle("warn", atLimit || (!!prob && n > 0));
    setLive("prevname", null, sh.name);
    Array.prototype.forEach.call(root.querySelectorAll('[data-tm="sh-save"]'), function (b) { b.disabled = !!prob; });
  }
  function removeBlockAt(si, bi) {
    var it = cfg.sequence[si];
    if (bi >= 0) { it.blocks.splice(bi, 1); if (!it.blocks.length) cfg.sequence.splice(si, 1); }
    else cfg.sequence.splice(si, 1);
    if (!cfg.sequence.length) cfg.sequence.push(mkBlock("Bloc 1", 60, 0));
  }
  function insertStandaloneAfter(si, blk) {
    cfg.sequence.splice(si + 1, 0, blk);
  }
  function applyAttach(blk, fromSi, fromBi, attach) {
    var cur = cfg.sequence[fromSi];
    var curSeriesId = cur && cur.type === "series" ? cur.id : "none";
    if (attach === curSeriesId) return;
    removeBlockAt(fromSi, fromBi);
    if (attach === "none") {
      // placer juste après la série d'origine si elle existe encore, sinon à la fin
      var idx = -1;
      if (curSeriesId !== "none") cfg.sequence.forEach(function (x, i) { if (x.id === curSeriesId) idx = i; });
      if (idx >= 0) cfg.sequence.splice(idx + 1, 0, blk); else cfg.sequence.push(blk);
      return;
    }
    if (attach === "new") {
      var at = cfg.sequence.length;
      if (curSeriesId !== "none") cfg.sequence.forEach(function (x, i) { if (x.id === curSeriesId) at = i + 1; });
      else at = Math.min(fromSi, cfg.sequence.length);
      cfg.sequence.splice(at, 0, { type: "series", id: uid("s"), name: "Série", repeats: 2, blocks: [blk] });
      return;
    }
    cfg.sequence.forEach(function (x) { if (x.type === "series" && x.id === attach) x.blocks.push(blk); });
  }
  function moveBlock(si, bi, dir) {
    var flat = flatSeq(cfg);
    var k = -1;
    flat.forEach(function (f, i) { if (f.si === si && f.bi === bi) k = i; });
    var j = k + dir;
    if (k < 0 || j < 0 || j >= flat.length) return { si: si, bi: bi };
    var a = flat[k], b = flat[j];
    // échange simple si même conteneur
    if (a.si === b.si) {
      var arr = a.bi >= 0 ? cfg.sequence[a.si].blocks : null;
      if (arr) { var t = arr[a.bi]; arr[a.bi] = arr[b.bi]; arr[b.bi] = t; return { si: a.si, bi: b.bi }; }
    }
    // sinon : sortir puis insérer à la place de l'autre en conservant l'ordre
    var blk = a.b;
    var target = b;
    removeBlockAt(a.si, a.bi);
    // retrouver la cible
    for (var s = 0; s < cfg.sequence.length; s++) {
      var it = cfg.sequence[s];
      if (it.type === "series") {
        var p = it.blocks.indexOf(target.b);
        if (p >= 0) { var ins = dir > 0 ? p + 1 : p; it.blocks.splice(ins, 0, blk); return { si: s, bi: ins }; }
      } else if (it === target.b) {
        if (dir > 0) { cfg.sequence.splice(s + 1, 0, blk); return { si: s + 1, bi: -1 }; }
        cfg.sequence.splice(s, 0, blk); return { si: s, bi: -1 };
      }
    }
    cfg.sequence.push(blk);
    return { si: cfg.sequence.length - 1, bi: -1 };
  }
  function saveSheet() {
    var sh = blockSheet;
    if (!sh) return;
    var prob = nameProblem(sh.name);
    if (prob) { refreshSheetLive(); return; }
    var name = sh.name.normalize("NFC").trim();
    if (sh.same) cfg.blocks[sh.idx].name = name;
    else if (sh.isNew) {
      var nb = mkBlock(name, sh.work, sh.rest, "work");
      if (sh.attach && sh.attach !== "none" && sh.attach !== "new") cfg.sequence.forEach(function (x) { if (x.type === "series" && x.id === sh.attach) x.blocks.push(nb); });
      else if (sh.attach === "new") cfg.sequence.push({ type: "series", id: uid("s"), name: "Série", repeats: 2, blocks: [nb] });
      else cfg.sequence.push(nb);
    } else {
      var blk = getBlock(cfg, sh.si, sh.bi);
      blk.name = name; blk.workSec = sh.work; blk.restSec = sh.rest;
      applyAttach(blk, sh.si, sh.bi, sh.attach);
    }
    blockSheet = null;
    renderView();
  }

  /* ---------- Actions ---------- */
  function sendPresetToWatch(p) {
    if (!p) return;
    var bad = longNamesIn(p.cfg);
    if (bad.length) { watchMsg = "Corrige le nom « " + bad[0] + " » avant l’envoi à la montre (18 caractères maximum)."; renderView(); return; }
    writeWatchLocal({ timerId: p.uid, name: p.name, status: "sent", sentAt: new Date().toISOString(), lastAckAt: null, lastAckStatus: null });
    watchMsg = "« " + p.name + " » envoyé à la montre.";
    renderView();
    var chain = p.dirty || !p.synced ? pushPreset(p) : Promise.resolve({ ok: true });
    chain.then(function () {
      return apiCall("PUT", "/api/timers/watch", { timerId: p.uid });
    }).then(function (r) {
      if (r && r.ok) { applyWatchPayload(r.json && (r.json.watch || r.json.timerId !== undefined) ? r.json : { timerId: p.uid, status: "sent", sentAt: new Date().toISOString() }); watchMsg = "« " + p.name + " » envoyé · sera récupéré par la montre."; }
      else if (r && r.status === 404) { apiState = "missing"; watchMsg = "« " + p.name + " » enregistré sur ce téléphone. L’API timers n’est pas encore disponible : l’envoi à la montre se fera dès qu’elle sera en ligne."; }
      else if (apiState === "noauth") watchMsg = "« " + p.name + " » enregistré sur ce téléphone. Ajoute ton jeton API dans les réglages pour l’envoyer à la montre.";
      else watchMsg = "« " + p.name + " » enregistré sur ce téléphone. Envoi à la montre impossible pour le moment.";
      if (view === "hub" || view === "config") renderView();
    });
  }
  function sendCurrentToWatch() {
    commitFocusedMs();
    normCfg(cfg);
    var bad = longNamesIn(cfg);
    if (bad.length) { watchMsg = "Corrige le nom « " + bad[0] + " » avant l’envoi à la montre."; renderView(); return; }
    var p = persistCurrent();
    sendPresetToWatch(p);
  }

  var _onClick = onClick;
  onClick = function (ev) {
    var t = ev.target.closest("[data-tm]");
    if (ev.target.classList && ev.target.classList.contains("tm-sheetback") && blockSheet) { blockSheet = null; renderView(); return; }
    if (!t || !root.contains(t)) return;
    var a = t.getAttribute("data-tm");
    var si = t.hasAttribute("data-si") ? Number(t.getAttribute("data-si")) : -1;
    var bi = t.hasAttribute("data-bi") ? Number(t.getAttribute("data-bi")) : -1;
    if (a === "watch-screen") { return; } // écran Montre : maquette en attente de validation
    if (a === "preset-send") { var p = findPreset(t.getAttribute("data-id")); if (p) sendPresetToWatch(p); return; }
    if (a === "send-watch") { sendCurrentToWatch(); return; }
    if (a === "watch-toggle") {
      var cp = currentPreset();
      var w = readWatchLocal();
      if (cp && w && w.timerId === cp.uid) { watchMsg = "Pour retirer ce timer, passe par l’écran Montre."; renderView(); return; }
      sendCurrentToWatch(); return;
    }
    if (a === "bg") { cfg.watchBackground = t.getAttribute("data-v"); renderView(); return; }
    if (a === "fav") {
      var fp = currentPreset();
      if (fp) { var arr = loadPresets(); var x = arr.filter(function (q) { return q.id === fp.id; })[0]; x.favorite = !x.favorite; x.dirty = true; savePresets(arr); pushPreset(x); }
      else cfg.favorite = !cfg.favorite;
      renderView(); return;
    }
    if (a === "save-confirm") {
      var nameEl = root.querySelector("#tm-preset-name");
      var nm = (nameEl && nameEl.value.trim()) || suggestName();
      var pr = persistCurrent(nm);
      if (pr && !cfgFrom || true) { var all = loadPresets(); var pp = all.filter(function (q) { return q.id === pr.id; })[0]; if (pp && !currentPresetNameLocked(pp)) { pp.name = nm; savePresets(all); pushPreset(pp); } }
      saveOpen = false; saveMsg = "Préréglage « " + nm + " » enregistré.";
      renderView(); return;
    }
    if (a === "hub" || a === "close") { blockSheet = null; }
    if (a === "blk-open") { openBlockSheet(si, bi, false); return; }
    if (a === "blk-open-same") { openBlockSheet(0, -1, true, Number(t.getAttribute("data-idx"))); return; }
    if (a === "block-add" && cfg.kind === "emom" && cfg.emomMode !== "seq") { cfg.blocks.push({ name: "Bloc " + (cfg.blocks.length + 1) }); renderView(); openBlockSheet(0, -1, true, cfg.blocks.length - 1); return; }
    if (a === "seq-add") { ensureNoto(); blockSheet = { si: -1, bi: -1, name: "Bloc " + (blockCount(cfg) + 1), work: 60, rest: 0, attach: "none", isNew: true }; renderView(); var i1 = root.querySelector("#tm-blk-name"); if (i1) { i1.focus(); i1.select(); } return; }
    if (a === "series-add") {
      var n0 = blockCount(cfg);
      cfg.sequence.push({ type: "series", id: uid("s"), name: "Série", repeats: 2, blocks: [mkBlock("Bloc " + (n0 + 1), 60, 0)] });
      renderView(); return;
    }
    if (a === "series-rep") { var s = cfg.sequence[si]; if (s && s.type === "series") s.repeats = Math.max(1, Math.min(50, s.repeats + Number(t.getAttribute("data-d")))); renderView(); return; }
    if (a === "series-ungroup") { var ss = cfg.sequence[si]; if (ss && ss.type === "series") { var args = [si, 1].concat(ss.blocks); cfg.sequence.splice.apply(cfg.sequence, args); } renderView(); return; }
    if (a === "sh-cancel") { blockSheet = null; renderView(); return; }
    if (a === "sh-save") { saveSheet(); return; }
    if (a === "sh-clear") { blockSheet.name = ""; renderView(); var i2 = root.querySelector("#tm-blk-name"); if (i2) i2.focus(); return; }
    if (a === "sh-step") {
      var f = t.getAttribute("data-field"), d = Number(t.getAttribute("data-d"));
      if (f === "work") blockSheet.work = Math.max(5, Math.min(3600 * 3, blockSheet.work + d * 5));
      else blockSheet.rest = Math.max(0, Math.min(3600, blockSheet.rest + d * 5));
      renderView(); return;
    }
    if (a === "sh-attach") { blockSheet.attachOpen = !blockSheet.attachOpen; renderView(); return; }
    if (a === "sh-attach-set") { blockSheet.attach = t.getAttribute("data-v"); blockSheet.attachOpen = false; renderView(); return; }
    if (a === "sh-up" || a === "sh-down") {
      var sh = blockSheet;
      var blk0 = getBlock(cfg, sh.si, sh.bi);
      blk0.name = sh.name.normalize("NFC").trim() || blk0.name; blk0.workSec = sh.work; blk0.restSec = sh.rest;
      var np = moveBlock(sh.si, sh.bi, a === "sh-up" ? -1 : 1);
      sh.si = np.si; sh.bi = np.bi;
      var it2 = cfg.sequence[sh.si];
      sh.attach = it2 && it2.type === "series" ? it2.id : "none";
      renderView(); return;
    }
    if (a === "sh-del") { if (blockCount(cfg) > 1) removeBlockAt(blockSheet.si, blockSheet.bi); blockSheet = null; renderView(); return; }
    if (a === "emom-mode") { blockSheet = null; }
    _onClick(ev);
  };
  function currentPresetNameLocked() { return false; }

  var _openHub = openHub;
  openHub = function () { watchMsg = ""; _openHub(); syncFromServer(); };
  var _openConfig = openConfig;
  openConfig = function (c, from) { blockSheet = null; watchMsg = ""; saveMsg = ""; _openConfig(c, from); normCfg(cfg); };

  /* saisie du nom : limite 18 + compteur */
  root; // rien
  document.addEventListener("input", function (ev) {
    var inp = ev.target;
    if (!inp || !inp.getAttribute || !inp.getAttribute("data-blk-name") || !blockSheet) return;
    limitNameInput(inp);
    blockSheet.name = inp.value;
    refreshSheetLive();
  });
  document.addEventListener("paste", function (ev) {
    var inp = ev.target;
    if (!inp || !inp.getAttribute || !inp.getAttribute("data-blk-name")) return;
    setTimeout(function () { limitNameInput(inp); if (blockSheet) { blockSheet.name = inp.value; refreshSheetLive(); } }, 0);
  });

  /* ---------- Séance : libellés de série ---------- */
  var _runHtml = runHtml;
  runHtml = function () {
    var html = _runHtml();
    if (!run || run.inCountdown || !isSeq(run.cfg)) return html;
    var e = elapsed();
    var idx = Math.min(phaseAt(e), run.phases.length - 1);
    var p = run.phases[idx];
    if (!p) return html;
    var pill = seqPill(p);
    html = html.replace(/<span class="tm-tpill">[^<]*<\/span>/, '<span class="tm-tpill">' + esc(pill) + "</span>");
    if (p.type === "rest") {
      var nx = run.phases[idx + 1];
      html = html.replace('<div class="en">Récupération</div>', '<div class="en">' + esc(nx ? "Après · " + p.name : "Transition") + "</div>");
      html = html.replace(/(<span class="tm-phase rest">)RÉCUP/, "$1TRANSITION");
    } else if (p.role === "warmup" || p.role === "cooldown") {
      html = html.replace(/(<span class="tm-phase work">)TRAVAIL/, "$1" + (p.role === "warmup" ? "ÉCHAUFFEMENT" : "RETOUR AU CALME"));
    }
    return html;
  };

  var _refreshLive = refreshLive;
  refreshLive = function () {
    _refreshLive();
    if (cfg && isSeq(cfg) && view === "config") {
      setLive("breakdown", null, seqBreakdown(cfg));
      setLive("total", null, fmt(totalOf(cfg)));
    }
  };


  window.VFCTimers = { sequence: function () { return cfg && cfg.sequence; }, open: openHub, buildPhases: buildPhases, totalOf: totalOf, parseMMSS: parseMMSS, nameProblem: nameProblem, syncFromServer: syncFromServer };

  /* ===================== v1.4.40 — Écran « Sur la montre » (jusqu’à 5 timers, 0 ou 1 actif), fiche détail, appairage montre ===================== */
  var watchSet = { revision: null, activeTimerId: null, timers: [], devices: [], loaded: false };
  var watchDetailId = null;     // fiche détail ouverte (id du timer)
  var watchPicker = false;      // sélecteur « Ajouter à la montre »
  var watchConfirm = null;      // { id, name } confirmation de retrait
  var watchMenuId = null;       // menu ⋯ ouvert (repli sans glissement)
  var watchReturn = "hub";      // vue de retour depuis l’éditeur ouvert par « Modifier »
  var pairToken = null;         // jeton d’appairage montré une seule fois (jamais stocké)
  var pairConfirmId = null;     // révocation à confirmer
  var pairMsg = "";
  var watchBusy = false;
  var MIGRATED_KEY = "vfc_botty_timers_migrated_v1440";

  ICONS.dots = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="19" cy="12" r="2.1"/></svg>';
  ICONS.close = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  ICONS.plus = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';

  function kindLabel(kind) {
    return kind === "blocks" ? "Blocs" : kind === "amrap" ? "AMRAP" : kind === "intervals" ? "Intervalles" : kind === "fortime" ? "For Time" : "EMOM";
  }
  function presetKind(p) { return p ? apiKind(p.cfg) : "emom"; }
  function presetByUid(id) { return loadPresets().filter(function (p) { return p.uid === id || p.id === id; })[0] || null; }
  function watchItem(id) { return watchSet.timers.filter(function (t) { return t.id === id; })[0] || null; }
  function onWatch(id) { return !!watchItem(id); }
  function hhmm(iso) {
    try { var d = new Date(iso); if (isNaN(d.getTime())) return ""; return pad(d.getHours()) + ":" + pad(d.getMinutes()); } catch (e) { return ""; }
  }
  function itemStatusHtml(it) {
    if (it.status === "on_watch" || (it.status !== "pending" && it.lastAckAt)) {
      var h = hhmm(it.lastAckAt);
      return '<span class="ws-st ok"><i></i>Sur la montre' + (h ? " · synchro " + h : "") + "</span>";
    }
    return '<span class="ws-st wait"><i></i>En attente de synchro</span>';
  }
  function itemKind(it) {
    var p = presetByUid(it.id);
    return p ? presetKind(p) : (it.kind || "emom");
  }
  function itemTotal(it) {
    var p = presetByUid(it.id);
    if (p) { var t = totalOf(normCfg(clone(p.cfg))); if (t) return t; }
    return it.totalSeconds || 0;
  }
  function itemSub(it) {
    var k = itemKind(it), tot = itemTotal(it);
    if (k === "fortime" && !tot) return "For Time · sans limite";
    return kindLabel(k) + " · " + fmt(tot);
  }
  function applyWatchSet(j) {
    if (!j) return;
    var w = j.watch && Array.isArray(j.watch.timers) ? j.watch : j;
    if (!Array.isArray(w.timers)) return;
    watchSet.revision = w.revision;
    watchSet.activeTimerId = w.activeTimerId || null;
    watchSet.timers = w.timers;
    watchSet.devices = Array.isArray(w.devices) ? w.devices : watchSet.devices;
    watchSet.loaded = true;
  }
  function refreshWatchSet() {
    return apiCall("GET", "/api/timers/watch").then(function (r) {
      if (r.ok && r.json) applyWatchSet(r.json);
      if ((view === "hub" || view === "watch") && !(root && root.querySelector(".tm-swipe.dragging"))) renderView();
      return r;
    });
  }
  function apiProblem(r, fallback) {
    if (!r || r.status === 0) return apiState === "noauth" ? "Ajoute ton jeton API dans les réglages pour synchroniser les timers." : "Pas de connexion au serveur VFC Botty. Réessaie dans un instant.";
    if (r.status === 401 || r.status === 403) return "Jeton API refusé : vérifie-le dans les réglages.";
    if (r.json && r.json.error) return r.json.error;
    return fallback || "Action impossible pour le moment.";
  }

  /* ---------- Synchro bibliothèque : /api/timers fait foi, migration unique des timers locaux ---------- */
  function migrated() { try { return localStorage.getItem(MIGRATED_KEY) === "1"; } catch (e) { return false; } }
  function markMigrated() { try { localStorage.setItem(MIGRATED_KEY, "1"); } catch (e) {} }
  syncFromServer = function () {
    if (syncing) return Promise.resolve();
    syncing = true;
    return apiCall("GET", "/api/timers").then(function (r) {
      if (!r.ok || !r.json) {
        syncing = false;
        if ((view === "hub" || view === "watch") && !(root && root.querySelector(".tm-swipe.dragging"))) renderView();
        return;
      }
      var list = Array.isArray(r.json) ? r.json : (r.json.timers || []);
      var local = loadPresets();
      var byUid = {};
      local.forEach(function (p) { byUid[p.uid] = p; });
      var serverUids = {}, merged = [], uploads = [];
      var first = !migrated();
      list.forEach(function (t) {
        var p = fromApiTimer(t);
        if (!p) return;
        serverUids[p.uid] = 1;
        var lp = byUid[p.uid];
        if (lp) p.id = lp.id; // garde l’identifiant local (ouverture de l’éditeur)
        if (lp && lp.dirty) merged.push(lp); else merged.push(p);
        if (lp && lp.dirty) uploads.push(lp);
      });
      local.forEach(function (p) {
        if (serverUids[p.uid]) return;
        if (p.synced && !p.dirty) return; // supprimé depuis un autre appareil
        if (!first && !p.dirty && p.builtin) return;
        if (p.builtin && !p.dirty) { merged.push(p); return; } // exemples non modifiés : restent locaux
        if (!p.dirty && !first) { merged.push(p); return; }
        merged.push(p);
        uploads.push(p);
      });
      var order = {};
      local.forEach(function (p, i) { order[p.uid] = i; });
      merged.sort(function (a, b) { var ia = order[a.uid], ib = order[b.uid]; if (ia == null && ib == null) return 0; if (ia == null) return 1; if (ib == null) return -1; return ia - ib; });
      savePresets(merged);
      return Promise.all(uploads.map(function (p) { return pushPreset(p); })).then(function (rs) {
        if (rs.every(function (x) { return x && (x.ok || x.status === 201); })) markMigrated();
        syncing = false;
        return refreshWatchSet();
      });
    }).catch(function () { syncing = false; });
  };
  var _pushPreset = pushPreset;
  pushPreset = function (p) {
    var before = p.uid;
    return _pushPreset(p).then(function (r) {
      var t = r && r.json && (r.json.timer || r.json);
      if (t && t.id && t.id !== before) {
        var all = loadPresets();
        all.forEach(function (x) { if (x.uid === before || x.id === p.id) x.uid = t.id; });
        savePresets(all);
        p.uid = t.id;
      }
      return r;
    });
  };
  var _deletePreset = deletePreset;
  deletePreset = function (id) {
    var p = findPreset(id);
    _deletePreset(id);
    if (p && p.synced) deleteOnServer(p);
  };
  deleteOnServer = function (p) {
    if (!p || !p.synced) return;
    apiCall("DELETE", "/api/timers/" + encodeURIComponent(p.uid)).then(function () { refreshWatchSet(); });
  };

  /* ---------- Actions montre ---------- */
  function ensureSynced(p) {
    if (p.synced && !p.dirty) return Promise.resolve({ ok: true });
    return pushPreset(p);
  }
  function addToWatch(p, activate) {
    if (!p) return Promise.resolve();
    if (watchSet.timers.length >= 5 && !onWatch(p.uid)) { watchMsg = "5 timers max sur la montre · retire un timer pour en ajouter un."; renderView(); return Promise.resolve(); }
    var bad = longNamesIn(p.cfg);
    if (bad.length) { watchMsg = "Corrige le nom « " + bad[0] + " » avant l’ajout à la montre (18 caractères maximum)."; renderView(); return Promise.resolve(); }
    watchBusy = true;
    return ensureSynced(p).then(function (s) {
      if (!(s && (s.ok || s.status === 201))) { watchMsg = apiProblem(s, "Impossible d’enregistrer ce timer sur le serveur."); return null; }
      if (onWatch(p.uid)) return { ok: true };
      return apiCall("POST", "/api/timers/watch/items", { timerId: p.uid }).then(function (r) {
        if (r.ok || r.status === 409) { if (r.json && Array.isArray(r.json.timers)) applyWatchSet(r.json); return { ok: true }; }
        watchMsg = r.status === 409 ? "5 timers max sur la montre." : apiProblem(r, "Ajout à la montre impossible.");
        return null;
      });
    }).then(function (ok) {
      if (ok && activate) return apiCall("PUT", "/api/timers/watch/active", { timerId: p.uid }).then(function (r) { if (r.ok) applyWatchSet(r.json); });
      return null;
    }).then(function () {
      watchBusy = false;
      return refreshWatchSet();
    });
  }
  function setActive(id) {
    var target = watchSet.activeTimerId === id ? null : id;
    var prev = watchSet.activeTimerId;
    watchSet.activeTimerId = target; // retour visuel immédiat
    renderView();
    return apiCall("PUT", "/api/timers/watch/active", { timerId: target }).then(function (r) {
      if (r.ok && r.json) applyWatchSet(r.json);
      else { watchSet.activeTimerId = prev; watchMsg = apiProblem(r, "Changement du timer actif impossible."); }
      renderView();
      return refreshWatchSet();
    });
  }
  function removeFromWatch(id) {
    return apiCall("DELETE", "/api/timers/watch/items/" + encodeURIComponent(id)).then(function (r) {
      if (r.ok && r.json && Array.isArray(r.json.timers)) applyWatchSet(r.json);
      else if (!r.ok && r.status !== 404) watchMsg = apiProblem(r, "Retrait impossible pour le moment.");
      if (watchDetailId === id) watchDetailId = null;
      watchConfirm = null; watchMenuId = null; openSwipeId = null;
      return refreshWatchSet();
    });
  }

  /* ---------- Hub ---------- */
  var _hubHtml139 = hubHtml;
  hubHtml = function () {
    var html = _hubHtml139();
    var n = watchSet.timers.length;
    var act = watchSet.activeTimerId ? watchSet.timers.filter(function (t) { return t.id === watchSet.activeTimerId; })[0] : null;
    var state = act ? "actif" : "aucun actif";
    var card = '<button type="button" class="tm-card ws-hubcard" data-tm="watch-screen" aria-label="Sur la montre : ' + n + " timer" + (n > 1 || n === 0 ? "s" : "") + " · " + state + '">' +
      '<span class="tm-wico">' + (act ? ICONS.watchSqOn : ICONS.watchSq) + '</span>' +
      '<span class="ws-hubtxt"><b>Sur la montre · ' + n + " timer" + (n > 1 || n === 0 ? "s" : "") + " · " + state + '</b><span>' + n + "/5 timers enregistrés</span></span>" +
      '<span class="tm-wchev">' + ICONS.chevR + "</span></button>";
    // remplace l’ancienne carte « Timer envoyé à la montre » si présente, sinon insère avant les modes
    if (/<button type="button" class="tm-card tm-wcard"[\s\S]*?<\/button>/.test(html)) html = html.replace(/<button type="button" class="tm-card tm-wcard"[\s\S]*?<\/button>/, card);
    else html = html.replace('<div class="tm-modes">', card + '<div class="tm-modes">');
    // icône montre des préréglages : ajoute à la montre
    loadPresets().forEach(function (p) {
      var on = onWatch(p.uid);
      var re = new RegExp('<button type="button" class="tm-wsend( on)?" data-tm="preset-send" data-id="' + p.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$") + '"[^>]*>[\\s\\S]*?</button>');
      html = html.replace(re, '<button type="button" class="tm-wsend' + (on ? " on" : "") + '" data-tm="preset-send" data-id="' + esc(p.id) + '" aria-pressed="' + (on ? "true" : "false") + '" aria-label="' + (on ? esc(p.name) + " est sur la montre" : "Ajouter " + esc(p.name) + " à la montre") + '">' + (on ? ICONS.watchSqOn : ICONS.watchSq) + "</button>");
    });
    html = html.replace("L’icône montre choisit le timer à envoyer.", "L’icône montre ajoute le timer à la montre.");
    if (watchMsg && html.indexOf("tm-wmsg") < 0) html = html.replace(/<\/div>\s*$/, '<div class="tm-wmsg" role="status">' + esc(watchMsg) + "</div></div>");
    return html;
  };

  /* ---------- Écran « Sur la montre » ---------- */
  function bannerHtml() {
    var act = watchSet.activeTimerId ? watchSet.timers.filter(function (t) { return t.id === watchSet.activeTimerId; })[0] : null;
    if (act) return '<div class="ws-banner on"><span class="ws-bico">' + ICONS.watchSqOn + '</span><span><b>Actif à la prochaine séance</b><span>' + esc(act.name) + " · démarre avec ton activité</span></span></div>";
    return '<div class="ws-banner"><span class="ws-bico">' + ICONS.watchSq + '</span><span><b>Aucun timer actif · course libre</b><span>Active un timer pour ta prochaine séance.</span></span></div>';
  }
  function watchRowHtml(it) {
    var active = watchSet.activeTimerId === it.id;
    var menu = watchMenuId === it.id;
    return '<div class="ws-item">' +
      '<div class="tm-swipe ws-swipe' + (menu ? " menu" : "") + '" data-swipe-id="w:' + esc(it.id) + '">' +
      '<button type="button" class="tm-swipe-del ws-del" data-tm="w-remove-ask" data-id="' + esc(it.id) + '" tabindex="-1" aria-label="Retirer ' + esc(it.name) + ' de la montre">' + ICONS.trash + "<span>Retirer</span></button>" +
      '<div class="tm-prow ws-row' + (active ? " active" : "") + '">' +
      '<button type="button" class="ws-open" data-tm="w-detail" data-id="' + esc(it.id) + '" aria-label="Détail de ' + esc(it.name) + '">' +
      '<span class="ws-name">' + esc(it.name) + '</span><span class="ws-sub">' + esc(itemSub(it)) + "</span>" + itemStatusHtml(it) + "</button>" +
      '<span class="ws-chev" aria-hidden="true">' + ICONS.chevR + "</span>" +
      '<button type="button" class="ws-more" data-tm="w-menu" data-id="' + esc(it.id) + '" aria-haspopup="menu" aria-expanded="' + (menu ? "true" : "false") + '" aria-label="Options de ' + esc(it.name) + '">' + ICONS.dots + "</button>" +
      '<span class="ws-tgwrap"><span class="ws-tglbl' + (active ? " on" : "") + '">Actif</span><button type="button" class="tm-tg' + (active ? " on" : "") + '" role="switch" aria-checked="' + (active ? "true" : "false") + '" data-tm="w-active" data-id="' + esc(it.id) + '" aria-label="Actif : ' + esc(it.name) + '"></button></span>' +
      "</div></div>" +
      (menu ? '<div class="ws-menu" role="menu"><button type="button" role="menuitem" data-tm="w-detail" data-id="' + esc(it.id) + '">Voir le détail</button><button type="button" role="menuitem" class="danger" data-tm="w-remove-ask" data-id="' + esc(it.id) + '">' + ICONS.trash + "Retirer de la montre</button></div>" : "") +
      "</div>";
  }
  function pairingHtml() {
    var devs = watchSet.devices || [];
    var h = '<div class="tm-sec ws-pairsec"><span class="tm-eye">Appairage de la montre</span></div><div class="tm-card ws-pair">';
    h += '<p class="ws-pairtxt">Crée un code d’appairage, puis colle-le dans les réglages Connect IQ du champ <b>VFC Botty Timer</b>.</p>';
    if (devs.length) {
      h += '<div class="ws-devs">' + devs.map(function (d, i) {
        var when = d.lastAckAt ? "Dernière synchro " + fmtWhen(d.lastAckAt) : "Pas encore synchronisée";
        return '<div class="ws-dev"><span class="ws-devico">' + ICONS.watchSq + '</span><span class="ws-devtxt"><b>' + esc(d.label || ("Montre " + (i + 1))) + "</b><span>" + esc(when) + "</span></span>" +
          '<button type="button" class="ws-revoke" data-tm="pair-revoke-ask" data-id="' + esc(d.id) + '">Révoquer</button></div>';
      }).join("") + "</div>";
    } else h += '<div class="ws-nodev">Aucune montre appairée.</div>';
    if (pairToken) {
      h += '<div class="ws-token" role="status"><span class="ws-tlbl">Code d’appairage · affiché une seule fois</span><code id="ws-token">' + esc(pairToken) + '</code>' +
        '<div class="ws-tbtns"><button type="button" class="ws-copy" data-tm="pair-copy">Copier</button><button type="button" class="ws-hide" data-tm="pair-hide">Masquer</button></div>' +
        '<p>Colle ce code dans le champ « Jeton » ou « Code d’appairage » des réglages Connect IQ de <b>VFC Botty Timer</b>. Il ne sera plus affiché ensuite : en cas de perte, crée un nouveau code.</p></div>';
    }
    h += '<button type="button" class="ws-pairbtn" data-tm="pair-create">' + (devs.length ? "Créer un nouveau code d’appairage" : "Créer un code d’appairage") + "</button>";
    if (pairMsg) h += '<div class="tm-wmsg" role="status">' + esc(pairMsg) + "</div>";
    return h + "</div>";
  }
  function watchScreenHtml() {
    var n = watchSet.timers.length;
    var full = n >= 5;
    var body;
    if (!n) {
      body = '<div class="tm-card ws-empty"><span class="ws-emptyico">' + ICONS.watchSq + '</span><b>Aucun timer sur la montre</b><p>Ajoute jusqu’à 5 timers, puis active celui de ta prochaine séance.</p>' +
        '<button type="button" class="ws-emptybtn" data-tm="w-add">Ajouter depuis mes timers</button></div>';
    } else {
      body = bannerHtml() + '<div class="ws-list">' + watchSet.timers.map(watchRowHtml).join("") + "</div>" +
        '<p class="ws-help">Touche un timer pour voir le détail.<br>Un seul timer peut être actif. Glisse une ligne vers la gauche pour le retirer.</p>';
    }
    var bottom = n ? '<div class="ws-bottom">' + (full ? '<div class="ws-limit"><b>5 timers max</b><span> · Retire un timer pour en ajouter un</span></div>' : "") +
      '<button type="button" class="ws-add" data-tm="w-add"' + (full ? ' disabled aria-disabled="true"' : "") + '>' + ICONS.plus + "<span>Ajouter à la montre</span></button></div>" : "";
    var note = "";
    if (apiState === "noauth") note = '<div class="tm-wmsg" role="status">Ajoute ton jeton API dans les réglages pour voir les timers de la montre.</div>';
    else if (apiState === "offline") note = '<div class="tm-wmsg" role="status">Hors connexion · état de la montre indisponible.</div>';
    return '<div class="tm-wrap ws-wrap">' +
      '<div class="tm-nav ws-nav"><button type="button" class="tm-back" data-tm="hub">' + ICONS.back + 'Timers</button><h2 class="ws-title">Sur la montre</h2><span class="ws-count' + (full ? " full" : "") + '">' + n + "/5</span></div>" +
      note + body + bottom + pairingHtml() +
      (watchMsg ? '<div class="tm-wmsg" role="status">' + esc(watchMsg) + "</div>" : "") +
      "</div>" + (watchPicker ? pickerHtml() : "") + (watchDetailId ? detailHtml(watchDetailId) : "") + confirmHtml() + pairConfirmHtml();
  }
  function pickerHtml() {
    var lib = loadPresets();
    var full = watchSet.timers.length >= 5;
    var rows = lib.map(function (p) {
      var already = onWatch(p.uid);
      var meta = MODE_META[p.cfg.kind] || MODE_META.emom;
      var dis = already || full;
      return '<button type="button" class="ws-pick' + (already ? " already" : "") + '" data-tm="w-pick" data-id="' + esc(p.id) + '"' + (dis ? " disabled" : "") + '>' +
        '<span class="tm-badge ' + meta.color + '">' + ICONS[meta.icon] + '</span><span class="ws-picktxt"><b>' + esc(p.name) + "</b><span>" + esc(kindLabel(presetKind(p))) + (totalOf(p.cfg) ? " · " + fmt(totalOf(p.cfg)) : "") + "</span></span>" +
        (already ? '<span class="ws-pickstate">Sur la montre</span>' : '<span class="ws-pickadd">' + ICONS.plus + "</span>") + "</button>";
    }).join("");
    return '<div class="tm-sheetback ws-back" data-tm="w-pick-close"><div class="tm-sheet ws-sheet" role="dialog" aria-label="Ajouter à la montre">' +
      '<div class="ws-grab"></div><div class="ws-sheethead"><span></span><b>Ajouter à la montre</b><button type="button" class="ws-x" data-tm="w-pick-close" aria-label="Fermer">' + ICONS.close + "</button></div>" +
      '<p class="ws-pickhelp">' + (full ? "<b>5 timers max</b> · retire un timer pour en ajouter un." : "Choisis un timer de ta bibliothèque. Il est ajouté désactivé.") + "</p>" +
      '<div class="ws-picklist">' + (rows || '<div class="tm-empty">Aucun timer dans ta bibliothèque.</div>') + "</div></div></div>";
  }
  function confirmHtml() {
    if (!watchConfirm) return "";
    return '<div class="ws-modalback" data-tm="w-remove-cancel"><div class="ws-modal" role="alertdialog" aria-labelledby="ws-cf-t">' +
      '<b id="ws-cf-t">Retirer de la montre ?</b><p>« ' + esc(watchConfirm.name) + ' » sera retiré de la montre à la prochaine synchronisation. Il restera dans les Timers.</p>' +
      '<div class="ws-modalbtns"><button type="button" data-tm="w-remove-cancel">Annuler</button><button type="button" class="danger" data-tm="w-remove-ok">Retirer</button></div></div></div>';
  }
  function pairConfirmHtml() {
    if (!pairConfirmId) return "";
    return '<div class="ws-modalback" data-tm="pair-revoke-cancel"><div class="ws-modal" role="alertdialog">' +
      '<b>Révoquer cette montre ?</b><p>Elle ne pourra plus récupérer tes timers tant qu’un nouveau code n’aura pas été collé dans ses réglages.</p>' +
      '<div class="ws-modalbtns"><button type="button" data-tm="pair-revoke-cancel">Annuler</button><button type="button" class="danger" data-tm="pair-revoke-ok">Révoquer</button></div></div></div>';
  }

  /* ---------- Fiche détail (lecture seule) ---------- */
  function roleInfo(role) {
    if (role === "warmup") return { label: "Échauffement", cls: "warm" };
    if (role === "cooldown") return { label: "Retour au calme", cls: "cool" };
    if (role === "recovery") return { label: "Récupération", cls: "rec" };
    return { label: "Travail", cls: "work" };
  }
  function transTxt(rest) { return rest > 0 ? "Transition " + rest + " s" : "Sans transition"; }
  function tlBlock(num, name, role, rest, dur, sub) {
    var ri = roleInfo(role);
    return '<div class="wd-step"><span class="wd-num">' + num + '</span><span class="wd-txt"><b>' + esc(name) + '</b><span><i class="wd-dot ' + ri.cls + '"></i>' + ri.label + " · " + esc(sub != null ? sub : transTxt(rest)) + '</span></span><span class="wd-dur">' + fmt(dur) + "</span></div>";
  }
  function timelineHtml(c) {
    var num = 0, html = "", count = 0;
    if (isSeq(c)) {
      ensureSequence(c);
      count = blockCount(c);
      c.sequence.forEach(function (it, si) {
        if (it.type === "series") {
          var one = seriesOne(it);
          var work = it.blocks.reduce(function (a, b) { return a + (b.workSec || 0); }, 0);
          var rest = it.blocks.reduce(function (a, b) { return a + (b.restSec || 0); }, 0);
          html += '<div class="wd-series"><div class="wd-shead"><span><b>' + esc(it.name && it.name !== "Série" ? it.name : "Série") + " · " + it.repeats + " répétition" + (it.repeats > 1 ? "s" : "") + '</b><span>Sous-total : ' + fmt(one) + " × " + it.repeats + " = <em>" + fmt(one * it.repeats) + '</em></span></span><span class="wd-x">×' + it.repeats + "</span></div>";
          it.blocks.forEach(function (b) { num++; html += tlBlock(num, b.name, b.role || "work", b.restSec, b.workSec); });
          if (rest > 0) html += '<div class="wd-sfoot">Travail ' + fmt(work) + " × " + it.repeats + " = " + fmt(work * it.repeats) + " + transitions " + fmt(rest * it.repeats) + "</div>";
          html += "</div>";
        } else {
          num++;
          html += tlBlock(num, it.name, inferredRole(c, si), it.restSec, it.workSec);
        }
      });
      return { html: html, count: count + " bloc" + (count > 1 ? "s" : ""), note: "" };
    }
    if (c.kind === "emom") {
      var blocks = c.blocks || [];
      var cyc = Math.max(1, c.cycles || 1);
      var iv = c.blockSec || 60;
      var totalIv = blocks.length * cyc;
      html += '<div class="wd-series"><div class="wd-shead"><span><b>EMOM · toutes les ' + fmt(iv) + '</b><span>' + totalIv + " intervalle" + (totalIv > 1 ? "s" : "") + " de " + fmt(iv) + (blocks.length > 1 ? " · " + blocks.length + " blocs × " + cyc : "") + '</span></span><span class="wd-x">×' + totalIv + "</span></div>";
      blocks.forEach(function (b, i) {
        num++;
        var sub;
        if (c.restRemainder) sub = "Travail · récup = reste du bloc";
        else if (c.restSec > 0) sub = "Travail " + fmt(c.workSec) + " · Récupération " + fmt(c.restSec);
        else sub = "Sans transition";
        html += tlBlock(num, b.name || ("Bloc " + (i + 1)), "work", 0, c.restRemainder ? iv : (c.workSec || iv), sub);
      });
      html += "</div>";
      return { html: html, count: "", note: "" };
    }
    if (c.kind === "amrap") {
      html += tlBlock(1, "AMRAP", "work", 0, c.duration);
      return { html: html, count: "", note: "Fais le maximum de tours pendant " + fmt(c.duration) + ". Le compte à rebours porte sur toute la durée." };
    }
    if (c.kind === "intervals") {
      var sets = Math.max(1, c.sets || 1), rounds = Math.max(1, c.rounds || 1);
      var head = sets > 1 ? sets + " séries × " + rounds + " tours" : rounds + " tour" + (rounds > 1 ? "s" : "");
      html += '<div class="wd-series"><div class="wd-shead"><span><b>' + esc("Intervalles " + c.work + "/" + c.rest) + '</b><span>' + head + " · Travail " + fmt(c.work) + " / Récupération " + fmt(c.rest) + (sets > 1 ? " · repos " + fmt(c.setRest) + " entre séries" : "") + '</span></span><span class="wd-x">×' + (sets * rounds) + "</span></div>";
      html += tlBlock(1, "Travail", "work", 0, c.work);
      html += tlBlock(2, "Récupération", "recovery", 0, c.rest);
      html += '<div class="wd-sfoot">La dernière récupération est omise.</div></div>';
      return { html: html, count: "", note: "" };
    }
    html += tlBlock(1, "For Time", "work", 0, c.capOn ? c.cap : 0, c.capOn ? "Chrono croissant · plafond " + fmt(c.cap) : "Chrono croissant · sans limite");
    return { html: html, count: "", note: c.capOn ? "Chronomètre croissant : arrête le timer quand tu as fini, ou au plafond de " + fmt(c.cap) + "." : "Chronomètre croissant, sans limite de temps." };
  }
  function detailHtml(id) {
    var it = watchItem(id);
    if (!it) return "";
    var p = presetByUid(id);
    var c = p ? normCfg(clone(p.cfg)) : null;
    var active = watchSet.activeTimerId === id;
    var pending = !(it.status === "on_watch" || (it.status !== "pending" && it.lastAckAt));
    var kind = itemKind(it);
    var tot = itemTotal(it);
    var tl = c ? timelineHtml(c) : { html: '<div class="wd-step"><span class="wd-txt"><b>Détail indisponible</b><span>Ce timer n’est pas dans la bibliothèque de cet appareil.</span></span></div>', count: "", note: "" };
    var vib = c ? c.watchVibration !== false : true, beep = c ? c.watchBeep !== false : true;
    var bg = c && c.watchBackground === "black" ? "black" : "stadium_night";
    var statusChip = active ? '<span class="wd-chip on"><i></i>Actif</span>' : (pending ? '<span class="wd-chip wait"><i></i>En attente de synchro</span>' : '<span class="wd-chip"><i></i>Inactif</span>');
    var tgSub = active ? "Désactive-le pour une course libre." : pending ? "En attente de la prochaine synchronisation." : "Un seul timer peut être actif à la fois.";
    if (active && pending) tgSub = "Démarre avec la prochaine activité.";
    var totTxt = kind === "fortime" && !tot ? "∞" : fmt(tot);
    return '<div class="tm-sheetback ws-back" data-tm="w-detail-close"><div class="tm-sheet ws-sheet wd" role="dialog" aria-label="Détail du timer">' +
      '<div class="ws-grab"></div><div class="ws-sheethead"><span></span><b>Détail du timer</b><button type="button" class="ws-x" data-tm="w-detail-close" aria-label="Fermer">' + ICONS.close + "</button></div>" +
      '<div class="wd-head"><div class="wd-hl"><h3>' + esc(it.name) + '</h3><div class="wd-chips"><span class="wd-kind">' + kindLabel(kind) + "</span>" + statusChip + '</div></div><div class="wd-hr"><b>' + totTxt + '</b><span>' + (kind === "fortime" ? "Plafond" : "Durée totale") + "</span></div></div>" +
      '<div class="wd-sec"><span>Déroulement</span>' + (tl.count ? "<span>" + tl.count + "</span>" : "") + "</div>" +
      '<div class="tm-card wd-tl">' + tl.html + (tl.note ? '<p class="wd-note">' + esc(tl.note) + "</p>" : "") +
      '<div class="wd-total"><b>Total</b><span>' + totTxt + "</span></div></div>" +
      '<div class="tm-card wd-meta"><div><span>Alertes</span><b>' + (vib ? "Vibrations activées" : "Vibrations désactivées") + " · " + (beep ? "Bips activés" : "Bips désactivés") + '</b></div><div><span>Fond</span><b><i class="wd-bg ' + bg + '"></i>' + (bg === "black" ? "Noir" : "Stade la nuit") + "</b></div></div>" +
      '<div class="tm-card wd-act"><span class="wd-acttxt"><b>Activer sur la montre</b><span>' + tgSub + '</span></span><button type="button" class="tm-tg' + (active ? " on" : "") + '" role="switch" aria-checked="' + (active ? "true" : "false") + '" data-tm="w-active" data-id="' + esc(id) + '" aria-label="Activer sur la montre"></button></div>' +
      '<div class="wd-btns"><button type="button" class="wd-edit" data-tm="w-edit" data-id="' + esc(id) + '"' + (p ? "" : " disabled") + '>Modifier</button><button type="button" class="wd-remove" data-tm="w-remove-ask" data-id="' + esc(id) + '">Retirer de la montre</button></div>' +
      "</div></div>";
  }

  /* ---------- Rendu ---------- */
  var _renderView140 = renderView;
  renderView = function () {
    if (root && view === "watch") {
      var scroll = root.scrollTop;
      var sheetScroll = 0;
      var sh = root.querySelector(".ws-sheet"); if (sh) sheetScroll = sh.scrollTop;
      root.innerHTML = watchScreenHtml();
      root.scrollTop = scroll;
      sh = root.querySelector(".ws-sheet"); if (sh && sheetScroll) sh.scrollTop = sheetScroll;
      if (openSwipeId && String(openSwipeId).indexOf("w:") === 0) {
        Array.prototype.forEach.call(root.querySelectorAll(".ws-swipe"), function (w) { if (w.getAttribute("data-swipe-id") === openSwipeId) openSwipe(w); });
      }
      return;
    }
    _renderView140();
  };

  /* ---------- Clics ---------- */
  var _onClick140 = onClick;
  onClick = function (ev) {
    var t = ev.target.closest("[data-tm]");
    var onBack = ev.target.classList && (ev.target.classList.contains("ws-back") || ev.target.classList.contains("ws-modalback"));
    if (!t && !onBack) { if (watchMenuId) { watchMenuId = null; renderView(); } return _onClick140(ev); }
    if (onBack && (!t || t === ev.target)) {
      if (ev.target.classList.contains("ws-modalback")) { watchConfirm = null; pairConfirmId = null; }
      else if (watchDetailId) watchDetailId = null; else watchPicker = false;
      renderView(); return;
    }
    if (!t || !root.contains(t)) return _onClick140(ev);
    var a = t.getAttribute("data-tm");
    var id = t.getAttribute("data-id");
    if (a === "watch-screen") { view = "watch"; watchMsg = ""; watchMenuId = null; openSwipeId = null; renderView(); root.scrollTop = 0; refreshWatchSet(); syncFromServer(); return; }
    if (a === "hub" && view === "watch") { view = "hub"; watchDetailId = null; watchPicker = false; watchMsg = ""; renderView(); root.scrollTop = 0; return; }
    if (a === "w-detail") { watchDetailId = id; watchMenuId = null; renderView(); return; }
    if (a === "w-detail-close") { watchDetailId = null; renderView(); return; }
    if (a === "w-menu") { watchMenuId = watchMenuId === id ? null : id; renderView(); return; }
    if (a === "w-active") { watchMsg = ""; setActive(id); return; }
    if (a === "w-remove-ask") {
      var it = watchItem(id);
      watchConfirm = { id: id, name: it ? it.name : "Ce timer" }; watchMenuId = null;
      renderView(); return;
    }
    if (a === "w-remove-cancel") { watchConfirm = null; openSwipeId = null; renderView(); return; }
    if (a === "w-remove-ok") { if (watchConfirm) removeFromWatch(watchConfirm.id); return; }
    if (a === "w-add") { if (watchSet.timers.length >= 5) return; watchPicker = true; watchMsg = ""; renderView(); return; }
    if (a === "w-pick-close") { watchPicker = false; renderView(); return; }
    if (a === "w-pick") {
      var p = findPreset(id);
      if (!p) return;
      addToWatch(p, false).then(function () { if (onWatch(p.uid)) watchPicker = false; renderView(); });
      return;
    }
    if (a === "w-edit") {
      var pe = presetByUid(id);
      if (!pe) return;
      watchDetailId = null; watchReturn = "watch";
      openConfig(pe.cfg, pe.id);
      return;
    }
    if (a === "hub" && view === "config" && watchReturn === "watch") {
      watchReturn = "hub"; view = "watch"; blockSheet = null; renderView(); root.scrollTop = 0; syncFromServer(); return;
    }
    if (a === "preset-send") {
      var ps = findPreset(id);
      if (!ps) return;
      watchMsg = "";
      if (onWatch(ps.uid)) { view = "watch"; renderView(); root.scrollTop = 0; refreshWatchSet(); return; }
      addToWatch(ps, false).then(function () { if (onWatch(ps.uid)) watchMsg = "« " + ps.name + " » ajouté à la montre. Active-le depuis « Sur la montre »."; if (view === "hub") renderView(); });
      return;
    }
    if (a === "send-watch" || a === "watch-toggle") {
      if (view === "config") commitFocusedMs();
      normCfg(cfg);
      var cp = currentPreset();
      if (a === "watch-toggle" && cp && onWatch(cp.uid)) { watchMsg = "Ce timer est sur la montre. Pour le retirer, passe par l’écran « Sur la montre »." ; renderView(); return; }
      var bad = longNamesIn(cfg);
      if (bad.length) { watchMsg = "Corrige le nom « " + bad[0] + " » avant l’envoi à la montre (18 caractères maximum)."; renderView(); return; }
      var pc = persistCurrent();
      addToWatch(pc, true).then(function () { if (onWatch(pc.uid)) watchMsg = "« " + pc.name + " » ajouté et activé sur la montre."; renderView(); });
      return;
    }
    if (a === "pair-create") {
      pairMsg = "";
      apiCall("POST", "/api/timers/watch/devices", {}).then(function (r) {
        if ((r.ok || r.status === 201) && r.json && r.json.token) { pairToken = r.json.token; pairMsg = ""; }
        else pairMsg = apiProblem(r, "Création du code impossible.");
        renderView();
        return refreshWatchSet();
      });
      return;
    }
    if (a === "pair-copy") {
      var done = function () { pairMsg = "Code copié."; renderView(); };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(pairToken || "").then(done, function () { fallbackCopy(); done(); });
        else { fallbackCopy(); done(); }
      } catch (e) { fallbackCopy(); done(); }
      return;
    }
    if (a === "pair-hide") { pairToken = null; pairMsg = ""; renderView(); return; }
    if (a === "pair-revoke-ask") { pairConfirmId = id; renderView(); return; }
    if (a === "pair-revoke-cancel") { pairConfirmId = null; renderView(); return; }
    if (a === "pair-revoke-ok") {
      var did = pairConfirmId; pairConfirmId = null;
      apiCall("DELETE", "/api/timers/watch/devices/" + encodeURIComponent(did)).then(function (r) {
        pairMsg = r.ok || r.status === 404 ? "Montre révoquée." : apiProblem(r, "Révocation impossible.");
        return refreshWatchSet();
      });
      return;
    }
    if (watchMenuId) watchMenuId = null;
    _onClick140(ev);
  };
  function fallbackCopy() {
    try { var ta = document.createElement("textarea"); ta.value = pairToken || ""; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); } catch (e) {}
  }

  /* ---------- Section montre de l’éditeur : état « sur la montre » ---------- */
  var _watchSectionHtml = watchSectionHtml;
  watchSectionHtml = function (c) {
    var html = _watchSectionHtml(c);
    var p = currentPreset();
    var on = !!(p && onWatch(p.uid));
    html = html.replace(/<button type="button" class="tm-tg( on)?" role="switch" aria-checked="(true|false)" data-tm="watch-toggle"/, '<button type="button" class="tm-tg' + (on ? " on" : "") + '" role="switch" aria-checked="' + (on ? "true" : "false") + '" data-tm="watch-toggle"');
    html = html.replace("Ce timer devient le timer actif sur la montre", on ? "Sur la montre · gère-le depuis « Sur la montre »" : "L’ajoute à la montre et l’active");
    return html;
  };
  var _openConfig140 = openConfig;
  openConfig = function (c, from) { if (view !== "watch") watchReturn = "hub"; _openConfig140(c, from); };

})();

/* v1.4.25 — mise à jour automatique de la PWA, sans effacer les données locales */
(function () {
  "use strict";
  var checking = false, lastCheck = 0, pending = null;
  function parse(v) { return String(v || "").split(".").map(function (n) { return Number(n) || 0; }); }
  function newer(a, b) {
    var x = parse(a), y = parse(b);
    for (var i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
    return false;
  }
  function current() {
    var scripts = document.querySelectorAll('script[src*="nutrition-entry.js"]');
    for (var i = 0; i < scripts.length; i++) {
      var m = scripts[i].getAttribute("src").match(/[?&]v=([0-9.]+)/);
      if (m) return m[1];
    }
    return "";
  }
  function busy() {
    if (document.querySelector('#neSheetBack, .sheet-back:not([hidden])')) return true;
    var a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  async function apply() {
    if (!pending || busy() || document.visibilityState === "hidden") return;
    var v = pending;
    try {
      var key = "vfc_botty_update_attempt";
      var prev = JSON.parse(sessionStorage.getItem(key) || "null");
      if (prev && prev.version === v && Date.now() - prev.at < 60000) return;
      sessionStorage.setItem(key, JSON.stringify({ version: v, at: Date.now() }));
    } catch (e) {}
    pending = null;
    var url = new URL(location.href);
    var directory = new URL("./", url);
    var requests = [directory.href];
    if (url.pathname !== directory.pathname) { var plain = new URL(url.href); plain.search = ""; plain.hash = ""; requests.push(plain.href); }
    try {
      await Promise.all(requests.map(function (u) { return fetch(u, { cache: "reload" }); }).concat([
        fetch(new URL("nutrition-entry.js?v=" + encodeURIComponent(v), directory).href, { cache: "reload" })
      ]));
    } catch (e) { pending = v; return; }
    if (busy()) { pending = v; try { sessionStorage.removeItem("vfc_botty_update_attempt"); } catch (e) {} return; }
    url.searchParams.set("pwa", v);
    location.replace(url.href);
  }
  async function check(force) {
    if (document.visibilityState === "hidden") return;
    if (pending) { apply(); return; }
    if (checking || (!force && Date.now() - lastCheck < 5000)) return;
    checking = true; lastCheck = Date.now();
    try {
      var res = await fetch("./index.html?update=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return;
      var html = await res.text();
      var m = html.match(/<!-- PWA v([0-9.]+) -->/);
      var cur = current();
      if (m && cur && newer(m[1], cur)) { pending = m[1]; await apply(); }
    } catch (e) {} finally { checking = false; }
  }
  function start() {
    setTimeout(function () { check(true); }, 300);
    setInterval(function () { if (pending) apply(); }, 2000);
    setInterval(function () { check(false); }, 120000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.addEventListener("pageshow", function () { check(false); });
  window.addEventListener("online", function () { check(true); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState !== "hidden") check(false); });
})();
