/* ===== v1.4.20 — Estimation IA asynchrone via Garmin Botty (202 → pending → done)
   ===== v1.4.19 — Saisie nutrition manuelle v2 (PWA, onglet Nutrition uniquement) =====
   + par repas · ★ repas favori du créneau · favoris par repas · Ciqual / Open Food Facts · code-barres · estimation IA
   · réglage du poids avec macros en direct. Les repas sont écrits dans VFC Botty (POST /api/nutrition, calories brûlées conservées). */
(function () {
  "use strict";
  var API_BASE = "https://vfc-botty.apps.grok.bot";
  var LS_CATALOG = "vfc_botty_nutrition_catalog_v2";
  var LS_DAYS = "vfc_botty_nutrition_days_local_v2";
  var SLOTS = [
    { key: "breakfast", label: "Petit-déjeuner", add: "Petit-déjeuner", pill: "Pti déj", fav: "Pti déj", color: "#F59E0B" },
    { key: "lunch", label: "Déjeuner", add: "Déjeuner", pill: "Déjeuner", fav: "Déj", color: "#2563EB" },
    { key: "day", label: "Encas journée", add: "Encas journée", pill: "Encas", fav: "Encas", color: "#14B8A6" },
    { key: "dinner", label: "Dîner", add: "Dîner", pill: "Dîner", fav: "Dîner", color: "#7C3AED" },
    { key: "evening", label: "Encas soir", add: "Encas soir", pill: "Soir", fav: "Soir", color: "#0D9488" }
  ];
  var catalog = null, catalogReady = null, ciqual = null, ciqualReady = null;
  var sheet = null; // état de la feuille ouverte
  var scanStream = null, scanTimer = null;

  function bridge() { return window.VFC_PWA || null; }
  function coachMode() { var b = bridge(); return !!(b && b.isCoach && b.isCoach()); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(v) { if (typeof v === "string") v = v.replace(",", "."); var n = Number(v); return Number.isFinite(n) ? n : null; }
  function rnd(v) { return v == null ? null : Math.round(v); }
  function frNum(v, d) {
    if (v == null || !Number.isFinite(Number(v))) return "—";
    var n = Number(v); d = d == null ? 0 : d;
    var s = n.toFixed(d);
    if (d > 0) s = s.replace(/\.?0+$/, "");
    var parts = s.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f").replace("-", "−");
    return parts.join(",");
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9%]+/g, " ").trim(); }
  function slotOf(key) { for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].key === key) return SLOTS[i]; return SLOTS[1]; }
  function toast(msg, ms) { var b = bridge(); if (b && b.toast) b.toast(msg, ms || 3200); }
  function token() { var b = bridge(); return b && b.token ? b.token() : ""; }
  function rerender() { var b = bridge(); if (b && b.render) b.render(); }

  /* ---------------- catalogue ---------------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function loadLocalCatalog() { try { var c = JSON.parse(localStorage.getItem(LS_CATALOG) || "null"); return c && Array.isArray(c.foods) ? c : null; } catch (e) { return null; } }
  function saveLocalCatalog() { try { localStorage.setItem(LS_CATALOG, JSON.stringify(catalog)); } catch (e) {} }
  function ensureFavMaps(c) {
    c.mealFavorites = c.mealFavorites || {};
    c.favoriteMeals = c.favoriteMeals || {};
    SLOTS.forEach(function (s) { if (!Array.isArray(c.mealFavorites[s.key])) c.mealFavorites[s.key] = []; if (!Array.isArray(c.favoriteMeals[s.key])) c.favoriteMeals[s.key] = []; });
    c.presets = c.presets || {};
    return c;
  }
  function mergeCatalog(base, extra) {
    if (!extra || !Array.isArray(extra.foods)) return base;
    var byId = {};
    base.foods.forEach(function (f) { byId[f.id] = f; });
    extra.foods.forEach(function (f) { if (!f || !f.id) return; if (byId[f.id]) Object.assign(byId[f.id], f); else { base.foods.push(f); byId[f.id] = f; } });
    if (extra.mealFavorites) SLOTS.forEach(function (s) { if (Array.isArray(extra.mealFavorites[s.key])) base.mealFavorites[s.key] = extra.mealFavorites[s.key].slice(); });
    if (extra.favoriteMeals) SLOTS.forEach(function (s) { if (Array.isArray(extra.favoriteMeals[s.key])) base.favoriteMeals[s.key] = clone(extra.favoriteMeals[s.key]); });
    if (extra.presets) Object.keys(extra.presets).forEach(function (k) { base.presets[k] = extra.presets[k]; });
    if (extra.updatedAt) base.updatedAt = extra.updatedAt;
    return base;
  }
  function initCatalog() {
    if (catalogReady) return catalogReady;
    catalogReady = fetch("./nutrition-catalog.json?v=1.4.20", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (seed) {
        var local = loadLocalCatalog();
        catalog = ensureFavMaps(seed ? clone(seed) : { foods: [], presets: {} });
        if (local) mergeCatalog(catalog, local);
        var t = token();
        if (!t) return catalog;
        return fetch(API_BASE + "/api/nutrition/catalog", { cache: "no-store", headers: { "Authorization": "Bearer " + t } })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (remote) {
            if (remote) {
              var rc = remote.catalog && Array.isArray(remote.catalog.foods) ? remote.catalog : remote;
              if (rc && Array.isArray(rc.foods)) { mergeCatalog(catalog, rc); saveLocalCatalog(); }
            }
            return catalog;
          }).catch(function () { return catalog; });
      });
    return catalogReady;
  }
  var putTimer = null;
  function persistCatalog() {
    catalog.updatedAt = new Date().toISOString();
    saveLocalCatalog();
    var t = token();
    if (!t) return;
    clearTimeout(putTimer);
    putTimer = setTimeout(function () {
      fetch(API_BASE + "/api/nutrition/catalog", { method: "PUT", cache: "no-store", headers: { "Authorization": "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify(catalog) })
        .then(function () {}, function () {});
    }, 400);
  }
  function foodById(id) { if (!catalog) return null; for (var i = 0; i < catalog.foods.length; i++) if (catalog.foods[i].id === id) return catalog.foods[i]; return null; }
  function foodByName(name) {
    if (!catalog) return null;
    var n = norm(name);
    for (var i = 0; i < catalog.foods.length; i++) {
      var f = catalog.foods[i];
      if (norm(f.name) === n) return f;
      var al = f.aliases || [];
      for (var j = 0; j < al.length; j++) if (norm(al[j]) === n) return f;
    }
    return null;
  }
  function slug(s) { return norm(s).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60) || ("aliment_" + Date.now()); }

  /* ---------------- quantités & macros ---------------- */
  function parseQty(text) {
    if (text == null || String(text).trim() === "") return { amount: null, unit: null };
    var t = String(text).trim().replace(",", ".");
    var m = t.match(/^([\d.]+)\s*x\s*100\s*(g|ml)$/i);
    if (m) return { amount: parseFloat(m[1]) * 100, unit: m[2].toLowerCase() };
    m = t.match(/^([\d.]+)\s*(g|gr|grammes?|ml)?$/i);
    if (m) return { amount: parseFloat(m[1]), unit: m[2] ? (/ml/i.test(m[2]) ? "ml" : "g") : null };
    m = t.match(/^([\d.]+)\s+(.+)$/);
    if (m) return { amount: parseFloat(m[1]), unit: m[2].toLowerCase() };
    return { amount: null, unit: t.toLowerCase() };
  }
  function plural(unit, n) {
    if (!unit) return "";
    if (n > 1 && !/(s|x)$/.test(unit)) return unit + "s";
    return unit;
  }
  function fmtAmount(a) { return frNum(a, Math.abs(a - Math.round(a)) < 1e-9 ? 0 : 1); }
  function qtyLabel(food, amount) {
    if (!food) return "";
    if (food.kind === "weight") {
      if (food.defaultQty && /x\s*100/i.test(food.defaultQty) && Math.abs(amount - food.defaultAmount) < 1e-6) return food.defaultQty;
      return fmtAmount(amount) + " " + (food.unit || "g");
    }
    if (food.kind === "portion") return amount === 1 ? (food.defaultQty || "1 portion") : fmtAmount(amount) + " portions";
    return fmtAmount(amount) + " " + plural(food.unit || "unité", amount);
  }
  function computeMacros(food, amount) {
    var typ = food.typical || {};
    if (food.defaultAmount != null && Math.abs(amount - food.defaultAmount) < 1e-6 && typ.calories != null) {
      return { calories: rnd(typ.calories), protein: rnd(typ.protein), carbs: rnd(typ.carbs), fat: rnd(typ.fat) };
    }
    var per = food.per || {};
    var factor = food.kind === "weight" ? amount / (food.perAmount || 100) : amount;
    function c(k) { return per[k] == null ? 0 : rnd(factor * Number(per[k])); }
    return { calories: c("calories"), protein: c("protein"), carbs: c("carbs"), fat: c("fat") };
  }
  function baseLabel(food) {
    var per = food.per || {};
    if (food.kind === "weight") return frNum(per.calories, 0) + " kcal / " + fmtAmount(food.perAmount || 100) + " " + (food.unit || "g");
    if (food.kind === "portion") return frNum(per.calories, 0) + " kcal / portion";
    return frNum(per.calories, 0) + " kcal / " + (food.unit || "unité");
  }
  function stepOf(food) { return food.kind === "weight" ? 10 : (food.kind === "portion" ? 0.5 : 1); }
  function stepLabel(food) { var s = stepOf(food); return fmtAmount(s) + (food.kind === "weight" ? " " + (food.unit || "g") : ""); }

  /* ---------------- jour / repas ---------------- */
  function dayData(date) {
    var b = bridge(); var st = b && b.state;
    if (!st) return {};
    if (!st.nutrition) st.nutrition = { days: {} };
    if (!st.nutrition.days) st.nutrition.days = {};
    return st.nutrition.days[date] || {};
  }
  function currentDate() { var b = bridge(); return b && b.state ? b.state.date : ""; }
  function mealItems(n, slot) {
    if (!n || !n.meals) return [];
    var m = n.meals;
    if (slot === "breakfast" || slot === "lunch" || slot === "dinner") return Array.isArray(m[slot]) ? m[slot] : [];
    if (slot === "day") {
      if (Array.isArray(m.daySnacks)) return m.daySnacks;
      if (Array.isArray(n.daySnacks)) return n.daySnacks;
      return [];
    }
    if (slot === "evening") {
      if (Array.isArray(m.eveningSnacks)) return m.eveningSnacks;
      if (Array.isArray(n.eveningSnacks)) return n.eveningSnacks;
      return [];
    }
    return [];
  }
  function ensureMeals(n) {
    n.meals = n.meals || {};
    var m = n.meals;
    ["breakfast", "lunch", "dinner", "snacks"].forEach(function (k) { if (!Array.isArray(m[k])) m[k] = []; });
    if (!Array.isArray(m.daySnacks) || !Array.isArray(m.eveningSnacks)) {
      if (Array.isArray(n.daySnacks) || Array.isArray(n.eveningSnacks)) {
        m.daySnacks = (n.daySnacks || []).slice(); m.eveningSnacks = (n.eveningSnacks || []).slice();
      } else {
        m.daySnacks = m.snacks.filter(function (it) { return !(it.time && it.time >= "21:00"); });
        m.eveningSnacks = m.snacks.filter(function (it) { return it.time && it.time >= "21:00"; });
      }
    }
    return n;
  }
  function syncSnacks(n) {
    var m = n.meals;
    m.snacks = m.daySnacks.concat(m.eveningSnacks);
    n.daySnacks = clone(m.daySnacks);
    n.eveningSnacks = clone(m.eveningSnacks);
  }
  function recalc(n) {
    ensureMeals(n);
    var items = [].concat(n.meals.breakfast, n.meals.lunch, n.meals.dinner, n.meals.daySnacks, n.meals.eveningSnacks);
    ["calories", "protein", "carbs", "fat"].forEach(function (k) {
      n[k] = items.length ? items.reduce(function (s, it) { return s + (num(it[k]) || 0); }, 0) : null;
    });
  }
  function slotArray(n, slot) {
    ensureMeals(n);
    if (slot === "day") return n.meals.daySnacks;
    if (slot === "evening") return n.meals.eveningSnacks;
    return n.meals[slot];
  }
  function defaultTime(slot) { return slot === "evening" ? "21:30" : slot === "day" ? "15:30" : null; }

  /* ----- stockage local des jours modifiés (repli si l'API n'est pas joignable) ----- */
  function localDays() { try { var d = JSON.parse(localStorage.getItem(LS_DAYS) || "{}"); return d && typeof d === "object" ? d : {}; } catch (e) { return {}; } }
  function saveLocalDay(date, n) {
    var all = localDays();
    all[date] = { savedAt: new Date().toISOString(), calories: n.calories, protein: n.protein, carbs: n.carbs, fat: n.fat, meals: clone(n.meals), daySnacks: clone(n.daySnacks || []), eveningSnacks: clone(n.eveningSnacks || []) };
    try { localStorage.setItem(LS_DAYS, JSON.stringify(all)); } catch (e) {}
  }
  function applyLocalDays() {
    var b = bridge(); if (!b || !b.state || coachMode()) return;
    var st = b.state;
    if (!st.nutrition || !st.nutrition.days) return;
    var all = localDays();
    Object.keys(all).forEach(function (date) {
      var l = all[date]; if (!l || !l.meals) return;
      var cur = st.nutrition.days[date] || {};
      var merged = Object.assign({}, cur);
      ["calories", "protein", "carbs", "fat"].forEach(function (k) { merged[k] = l[k]; });
      merged.meals = clone(l.meals);
      merged.daySnacks = clone(l.daySnacks || []);
      merged.eveningSnacks = clone(l.eveningSnacks || []);
      st.nutrition.days[date] = merged;
    });
  }
  function clearLocalDay(date) {
    var all = localDays();
    if (all[date]) { delete all[date]; try { localStorage.setItem(LS_DAYS, JSON.stringify(all)); } catch (e) {} }
  }
  function pushDay(date, n) {
    // Copie locale seulement en attendant / en cas d’échec de l’API ; une fois VFC Botty à jour, la copie locale est retirée
    // pour ne jamais masquer un repas enregistré ensuite côté serveur.
    saveLocalDay(date, n);
    var t = token();
    if (!t) { toast("Enregistré sur cet appareil. Ajoute le jeton API (⚙) pour synchroniser VFC Botty.", 4500); return Promise.resolve(false); }
    var body = { date: date, calories: n.calories, protein: n.protein, carbs: n.carbs, fat: n.fat, meals: clone(n.meals), daySnacks: clone(n.meals.daySnacks || []), eveningSnacks: clone(n.meals.eveningSnacks || []) };
    ["burned", "burnedResting", "burnedActive", "burnedUpdatedAt"].forEach(function (k) { if (n[k] !== undefined) body[k] = n[k]; });
    return fetch(API_BASE + "/api/nutrition", { method: "POST", cache: "no-store", headers: { "Authorization": "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) {
        if (r.ok) { clearLocalDay(date); toast("Enregistré dans VFC Botty ✓", 2600); return true; }
        toast("Enregistré sur cet appareil — synchro VFC Botty refusée (HTTP " + r.status + ").", 4500); return false;
      })
      .catch(function () { toast("Enregistré sur cet appareil — VFC Botty injoignable pour l’instant.", 4500); return false; });
  }
  function commit(date) {
    var n = dayData(date);
    recalc(n); syncSnacks(n);
    var b = bridge(); if (b && b.state) b.state.nutrition.days[date] = n;
    rerender();
    return pushDay(date, n);
  }
  function makeEntry(food, amount, slot) {
    var m = computeMacros(food, amount);
    var it = { name: food.name, qty: qtyLabel(food, amount), calories: m.calories, protein: m.protein, carbs: m.carbs, fat: m.fat };
    var tm = defaultTime(slot); if (tm) it.time = tm;
    return it;
  }
  function addItems(date, slot, items) {
    var n = dayData(date);
    var arr = slotArray(n, slot);
    items.forEach(function (it) {
      var c = clone(it);
      var tm = defaultTime(slot);
      if (tm) c.time = c.time || tm; else delete c.time;
      delete c.food;
      arr.push(c);
    });
    var b = bridge(); if (b && b.state) b.state.nutrition.days[date] = n;
    return commit(date);
  }

  /* ---------------- favoris ---------------- */
  function mealSignature(items) {
    return items.map(function (it) { return norm(it.name) + "@" + norm(it.qty); }).sort().join("|");
  }
  function matchingFavoriteMeal(slot, items) {
    if (!catalog || !items.length) return null;
    var sig = mealSignature(items);
    var list = catalog.favoriteMeals[slot] || [];
    for (var i = 0; i < list.length; i++) if (mealSignature(list[i].items || []) === sig) return list[i];
    return null;
  }
  function isFavFood(slot, id) { return !!catalog && (catalog.mealFavorites[slot] || []).indexOf(id) >= 0; }
  function toggleFavFood(slot, id) {
    var list = catalog.mealFavorites[slot];
    var i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1); else list.push(id);
    persistCatalog();
    return i < 0;
  }
  function totalsOf(items) {
    var t = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    items.forEach(function (it) { ["calories", "protein", "carbs", "fat"].forEach(function (k) { t[k] += num(it[k]) || 0; }); });
    ["calories", "protein", "carbs", "fat"].forEach(function (k) { t[k] = Math.round(t[k]); });
    return t;
  }

  /* ---------------- icônes ---------------- */
  var STAR_PATH = "M12 2.6l2.86 5.8 6.4.93-4.63 4.51 1.09 6.37L12 17.2l-5.72 3.01 1.09-6.37L2.74 9.33l6.4-.93L12 2.6Z";
  function starSvg(on, size) {
    size = size || 18;
    return on
      ? '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + STAR_PATH + '" fill="#FFD60A" stroke="#EAB308" stroke-width="1.2" stroke-linejoin="round"/></svg>'
      : '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + STAR_PATH + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  }
  var BARCODE_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M7 8v8M10 8v8M12.5 8v8M15 8v8M17.5 8v8"/></svg>';

  /* ---------------- écran 1 : cartes repas ---------------- */
  function enhance() {
    if (coachMode() || !catalog) return;
    var b = bridge(); if (!b || !b.state || b.state.tab !== "nutrition") return;
    var cards = document.querySelectorAll("#app section.card.meal");
    if (!cards.length) return;
    var date = currentDate();
    var n = dayData(date);
    cards.forEach(function (card, idx) {
      if (card.getAttribute("data-ne-done") === "1") return;
      var slot = SLOTS[idx]; if (!slot) return;
      card.setAttribute("data-ne-done", "1");
      card.setAttribute("data-ne-slot", slot.key);
      var items = mealItems(n, slot.key);
      var head = card.querySelector(".between");
      if (head) {
        var h2 = head.querySelector("h2");
        if (h2 && slot.key === "day") h2.textContent = slot.label; // « Collation » → « Encas journée » (maquette v2)
        var kcal = items.reduce(function (s, it) { return s + (num(it.calories) || 0); }, 0);
        var mt = totalsOf(items);
        var left = document.createElement("div");
        left.className = "ne-mt";
        left.innerHTML = (h2 ? h2.outerHTML : "<h2>" + esc(slot.label) + "</h2>") +
          '<small>' + (items.length ? items.length + " aliment" + (items.length > 1 ? "s" : "") + " · P " + mt.protein + " · G " + mt.carbs + " · L " + mt.fat : "Aucun aliment") + "</small>";
        var right = document.createElement("div");
        right.className = "ne-actions";
        var fav = matchingFavoriteMeal(slot.key, items);
        right.innerHTML = '<div class="ne-mkcal">' + frNum(kcal, 0) + "<small>kcal</small></div>" +
          (items.length ? '<button type="button" class="ne-star' + (fav ? " on" : "") + '" data-ne-mealstar="' + slot.key + '" aria-pressed="' + (fav ? "true" : "false") + '" aria-label="' + (fav ? "Retirer ce repas des favoris" : "Enregistrer ce repas en favori") + '">' + starSvg(!!fav, 17) + "</button>" : "") +
          '<button type="button" class="ne-plus" data-ne-add="' + slot.key + '" aria-label="Ajouter au ' + esc(slot.label) + '">+</button>';
        head.innerHTML = "";
        head.appendChild(left); head.appendChild(right);
        head.classList.add("ne-head");
      }
      // lignes aliments
      var rows = card.querySelectorAll(".food");
      rows.forEach(function (row, i) {
        row.classList.add("ne-food");
        row.setAttribute("data-ne-edit", slot.key + ":" + i);
        row.setAttribute("role", "button");
        row.setAttribute("tabindex", "0");
        var del = document.createElement("button");
        del.type = "button";
        del.className = "ne-del";
        del.setAttribute("data-ne-del", slot.key + ":" + i);
        del.setAttribute("aria-label", "Supprimer " + ((items[i] && items[i].name) || "cet aliment"));
        del.textContent = "×";
        row.appendChild(del);
      });
      if (!items.length && (slot.key === "breakfast" || slot.key === "evening")) {
        var pk = slot.key === "breakfast" ? "pti_dej" : "encas_soir";
        var preset = catalog.presets[pk];
        if (preset) {
          var empty = card.querySelector(".faint");
          var box = document.createElement("div");
          box.className = "ne-quick";
          box.innerHTML = '<button type="button" class="ne-quick-pill" data-ne-preset="' + pk + ":" + slot.key + '">⚡ ' + (slot.key === "breakfast" ? "Pti dej" : "Encas soir") + " habituel · " + frNum(preset.totals.calories, 0) + " kcal</button>" +
            '<button type="button" class="ne-quick-sub" data-ne-customize="' + pk + ":" + slot.key + '">✎ Personnaliser · <u>Sans framboises ?</u> · ajuster avant d’enregistrer</button>';
          if (empty && empty.textContent.indexOf("Aucun aliment") >= 0) empty.replaceWith(box); else card.appendChild(box);
        }
      } else if (!items.length) {
        var emptyOther = card.querySelector(".faint");
        if (emptyOther && emptyOther.textContent.indexOf("Aucun aliment enregistré") >= 0) emptyOther.remove();
      }
    });
  }

  /* ---------------- feuilles ---------------- */
  function closeSheet() {
    stopScan();
    stopAiPoll(); // v1.4.20 : fermer la feuille annule l’attente Garmin Botty
    var el = document.getElementById("neSheetBack");
    if (el) el.remove();
    sheet = null;
  }
  function openBack(html, cls) {
    var old = document.getElementById("neSheetBack");
    if (old) old.remove();
    var back = document.createElement("div");
    back.id = "neSheetBack";
    back.className = "sheet-back ne-back";
    back.innerHTML = '<div class="sheet ne-sheet ' + (cls || "") + '" role="dialog" aria-modal="true">' + html + "</div>";
    back.addEventListener("click", function (e) { if (e.target === back) closeSheet(); });
    document.body.appendChild(back);
    return back;
  }
  function mealPills(active) {
    return '<div class="ne-pills" role="tablist" aria-label="Repas">' + SLOTS.map(function (s) {
      return '<button type="button" role="tab" class="ne-pill' + (s.key === active ? " on" : "") + '" data-ne-slotpick="' + s.key + '" aria-selected="' + (s.key === active ? "true" : "false") + '">' + esc(s.pill) + "</button>";
    }).join("") + "</div>";
  }

  function openAdd(slot, tab) {
    sheet = { kind: "add", slot: slot, tab: tab || "fav", q: "", results: null, searching: false, ai: { text: "", result: null, busy: false, error: "" }, custom: null };
    renderAdd();
  }
  function foodRow(food, slot, opts) {
    opts = opts || {};
    var amount = food.defaultAmount != null ? food.defaultAmount : (food.kind === "weight" ? 100 : 1);
    var m = computeMacros(food, amount);
    var fav = isFavFood(slot, food.id);
    var badge = opts.badge ? '<span class="ne-badge ' + (opts.badge === "Ciqual" ? "cq" : opts.badge === "Perso" ? "perso" : "off") + '">' + esc(opts.badge) + "</span>" : "";
    var star = opts.noStar ? "" : '<button type="button" class="ne-star sm' + (fav ? " on" : "") + '" data-ne-favfood="' + esc(food.id) + '" aria-label="' + (fav ? "Retirer des favoris" : "Épingler aux favoris") + '">' + starSvg(fav, 16) + "</button>";
    var line2 = opts.badge
      ? esc(opts.badge === "Ciqual" || opts.per100 !== false ? baseLabel(food) : baseLabel(food)) + " · P " + frNum(food.per.protein, 0) + " · G " + frNum(food.per.carbs, 0) + " · L " + frNum(food.per.fat, 0) + (opts.brand ? " · " + esc(opts.brand) : "")
      : '<span class="ne-def">Défaut</span> ' + esc(qtyLabel(food, amount)) + " · " + frNum(m.calories, 0) + " kcal · P " + frNum(m.protein, 0) + " · G " + frNum(m.carbs, 0) + " · L " + frNum(m.fat, 0);
    return '<div class="ne-row" data-ne-food="' + esc(food.id) + '">' + star +
      '<div class="ne-row-main"><div class="ne-row-name">' + esc(opts.shortName || food.name) + badge + '</div><div class="ne-row-sub">' + line2 + "</div></div>" +
      '<button type="button" class="ne-plus sm" data-ne-quickadd="' + esc(food.id) + '" aria-label="Ajouter ' + esc(food.name) + '">+</button></div>';
  }
  function shortName(food) {
    if (food.id === "blanc_de_poulet_grille_roti_ou_cuit_au_four_peau_pas_mangee") return "Blanc de Poulet Grillé";
    if (food.id === "chocolat_noir_excellence_90") return "Chocolat Noir 90 % Lindt";
    return food.name;
  }
  function mealCard(fm, slot) {
    var t = fm.totals || totalsOf(fm.items || []);
    var names = (fm.items || []).map(function (it) { return (it.qty ? it.qty + " " : "") + it.name; }).join(" · ");
    return '<div class="ne-row ne-mealrow" data-ne-favmeal="' + esc(fm.id) + '"><span class="ne-star sm on" aria-hidden="true">' + starSvg(true, 16) + "</span>" +
      '<div class="ne-row-main"><div class="ne-row-name">' + esc(fm.name) + '</div><div class="ne-row-sub">' + esc(names) + "</div></div>" +
      '<b class="ne-meal-kcal">' + frNum(t.calories, 0) + " kcal</b>" +
      '<button type="button" class="ne-plus sm" data-ne-addmeal="' + esc(fm.id) + '" aria-label="Ajouter ' + esc(fm.name) + '">+</button></div>';
  }
  function aiCard(compact) {
    var ai = sheet.ai;
    var res = ai.result;
    var busy = !!ai.busy;
    var html = '<div class="ne-ai"><div class="ne-ai-head"><span>✨ Estimer par IA</span><small>plat, resto, recette</small></div>' +
      '<div class="ne-ai-input"><input type="text" id="neAiText" placeholder="« 1 assiette de pâtes bolognaise au resto »" value="' + esc(ai.text) + '" enterkeyhint="go"' + (busy ? " disabled" : "") + '><button type="button" class="ne-ai-go" data-ne-ai' + (busy ? " disabled" : "") + '>' + (busy ? "…" : "Estimer") + "</button></div>";
    if (busy) {
      html += '<div class="ne-ai-wait" role="status" aria-live="polite"><span class="ne-spin" aria-hidden="true"></span><span>Garmin Botty estime ton plat… (15–30 s)</span></div>' +
        '<button type="button" class="ne-ai-cancel" data-ne-aicancel>Annuler</button>';
    }
    if (ai.error) html += '<div class="ne-note warn">' + esc(ai.error) + "</div>";
    if (busy) {
      // attente : pas de résultat affiché
    } else if (ai.items && ai.items.length) {
      html += aiItemsHtml();
    } else if (res) {
      html += '<div class="ne-ai-res"><div class="ne-eyebrow">Estimation IA · modifiable</div><div class="ne-ai-grid">' +
        '<label><span>Nom</span><input type="text" data-ne-aif="name" value="' + esc(res.name) + '"></label>' +
        '<label><span>Quantité</span><input type="text" data-ne-aif="qty" value="' + esc(res.qty || "") + '"></label>' +
        '<label class="k"><span>kcal</span><input type="text" inputmode="decimal" data-ne-aif="calories" value="' + esc(res.calories) + '"></label>' +
        '<label class="p"><span>Protéines</span><input type="text" inputmode="decimal" data-ne-aif="protein" value="' + esc(res.protein) + '"><em>g</em></label>' +
        '<label class="g"><span>Glucides</span><input type="text" inputmode="decimal" data-ne-aif="carbs" value="' + esc(res.carbs) + '"><em>g</em></label>' +
        '<label class="l"><span>Lipides</span><input type="text" inputmode="decimal" data-ne-aif="fat" value="' + esc(res.fat) + '"><em>g</em></label>' +
        '</div><button type="button" class="ne-cta" data-ne-aiadd>Ajuster &amp; Ajouter</button><div class="ne-cap">Enregistré dans tes habituels après validation</div></div>';
    } else if (ai.manual) {
      html += manualForm();
    }
    html += "</div>";
    return html;
  }
  /* v1.4.20 — résultat Garmin Botty : liste d’aliments avec poids ajustable et macros recalculées en direct */
  function aiItemMacros(it) {
    var g = num(it.grams), bg = num(it.baseGrams);
    var b = it.base || {};
    var f = (g != null && g > 0 && bg != null && bg > 0) ? g / bg : 1;
    function c(k) { var v = (num(b[k]) || 0) * f; return k === "calories" ? Math.round(v) : Math.round(v * 10) / 10; }
    return { calories: c("calories"), protein: c("protein"), carbs: c("carbs"), fat: c("fat") };
  }
  function aiTotalsHtml() {
    var t = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    (sheet.ai.items || []).forEach(function (it) { var m = aiItemMacros(it); ["calories", "protein", "carbs", "fat"].forEach(function (k) { t[k] += m[k]; }); });
    return 'Total : <b>' + frNum(t.calories, 0) + ' kcal</b> · P ' + frNum(t.protein, 1) + ' · G ' + frNum(t.carbs, 1) + ' · L ' + frNum(t.fat, 1);
  }
  function aiMacroLine(i, m) {
    return '<b class="k" data-ne-aik="' + i + '">' + frNum(m.calories, 0) + ' kcal</b><span class="p" data-ne-aip="' + i + '">P ' + frNum(m.protein, 1) + ' g</span><span class="g" data-ne-aig="' + i + '">G ' + frNum(m.carbs, 1) + ' g</span><span class="l" data-ne-ail="' + i + '">L ' + frNum(m.fat, 1) + ' g</span>';
  }
  function aiItemsHtml() {
    var ai = sheet.ai;
    var html = '<div class="ne-ai-res ne-ai-items"><div class="ne-eyebrow">Estimation Garmin Botty · ajuste les poids</div>';
    if (ai.note) html += '<div class="ne-ai-note">' + esc(ai.note) + "</div>";
    ai.items.forEach(function (it, i) {
      var m = aiItemMacros(it);
      html += '<div class="ne-ai-item" data-ne-aiitem="' + i + '"><div class="ne-ai-item-name">' + esc(it.name) + (it.qty && it.grams == null ? ' <small>' + esc(it.qty) + "</small>" : "") + "</div>" +
        (it.note ? '<div class="ne-ai-item-note">' + esc(it.note) + "</div>" : "") +
        '<div class="ne-ai-grams"><button type="button" data-ne-aistep="-1" data-i="' + i + '" aria-label="Moins 10 g">−</button>' +
        '<label><input type="text" inputmode="decimal" id="neAiG' + i + '" data-ne-aigrams="' + i + '" value="' + esc(it.grams != null ? fmtAmount(it.grams) : "") + '" placeholder="—" aria-label="Poids en grammes de ' + esc(it.name) + '"><span>g</span></label>' +
        '<button type="button" data-ne-aistep="1" data-i="' + i + '" aria-label="Plus 10 g">+</button></div>' +
        '<div class="ne-ai-macros">' + aiMacroLine(i, m) + "</div></div>";
    });
    html += '<div class="ne-ai-total" id="neAiTotal">' + aiTotalsHtml() + "</div>" +
      '<button type="button" class="ne-cta" data-ne-aiitemsadd>Ajouter au ' + esc(slotOf(sheet.slot).add) + "</button></div>";
    return html;
  }
  function refreshAiItem(i) {
    var it = sheet.ai && sheet.ai.items && sheet.ai.items[i];
    if (!it) return;
    var m = aiItemMacros(it);
    var set = function (attr, txt) { var el = document.querySelector('#neSheetBack [data-ne-ai' + attr + '="' + i + '"]'); if (el) el.textContent = txt; };
    set("k", frNum(m.calories, 0) + " kcal"); set("p", "P " + frNum(m.protein, 1) + " g"); set("g", "G " + frNum(m.carbs, 1) + " g"); set("l", "L " + frNum(m.fat, 1) + " g");
    var tot = document.getElementById("neAiTotal"); if (tot) tot.innerHTML = aiTotalsHtml();
  }
  function setAiGrams(i, grams, syncInput) {
    var it = sheet.ai && sheet.ai.items && sheet.ai.items[i];
    if (!it || grams == null || !(grams > 0)) return;
    grams = Math.round(grams * 10) / 10;
    if (it.baseGrams == null || !(it.baseGrams > 0)) it.baseGrams = grams; // poids inconnu : le premier poids saisi devient la référence
    it.grams = grams;
    if (syncInput) { var inp = document.getElementById("neAiG" + i); if (inp) inp.value = fmtAmount(grams); }
    refreshAiItem(i);
  }
  function manualForm() {
    var c = sheet.custom || { name: "", qty: "", calories: "", protein: "", carbs: "", fat: "" };
    return '<div class="ne-ai-res ne-manual"><div class="ne-eyebrow">Saisie libre · aliment personnalisé</div><div class="ne-ai-grid">' +
      '<label><span>Nom</span><input type="text" data-ne-cf="name" value="' + esc(c.name) + '"></label>' +
      '<label><span>Quantité</span><input type="text" data-ne-cf="qty" value="' + esc(c.qty) + '" placeholder="ex. 1 part"></label>' +
      '<label class="k"><span>kcal</span><input type="text" inputmode="decimal" data-ne-cf="calories" value="' + esc(c.calories) + '"></label>' +
      '<label class="p"><span>Protéines</span><input type="text" inputmode="decimal" data-ne-cf="protein" value="' + esc(c.protein) + '"><em>g</em></label>' +
      '<label class="g"><span>Glucides</span><input type="text" inputmode="decimal" data-ne-cf="carbs" value="' + esc(c.carbs) + '"><em>g</em></label>' +
      '<label class="l"><span>Lipides</span><input type="text" inputmode="decimal" data-ne-cf="fat" value="' + esc(c.fat) + '"><em>g</em></label>' +
      '</div><button type="button" class="ne-cta" data-ne-customadd>Ajouter au ' + esc(slotOf(sheet.slot).add) + "</button></div>";
  }
  function renderAdd() {
    if (!sheet || sheet.kind !== "add") return;
    var s = slotOf(sheet.slot);
    var prevScroll = 0;
    var oldBody = document.querySelector("#neSheetBack .ne-body");
    if (oldBody) prevScroll = oldBody.scrollTop;
    var active = document.activeElement;
    var focusId = active && active.id ? active.id : null;
    var selStart = null;
    try { selStart = active && active.selectionStart; } catch (e) {}
    var tabs = [["fav", "★ Favoris " + s.fav], ["types", "Repas types"], ["ext", "Ciqual / OFF"], ["ia", "✨ IA"]];
    var html = '<div class="ne-top"><h3>Ajouter au ' + esc(s.add) + '</h3><button type="button" class="ne-x" data-ne-close aria-label="Fermer">×</button></div>' +
      mealPills(sheet.slot) + '<div class="ne-cap center">Les favoris affichés suivent le repas sélectionné</div>' +
      '<div class="ne-search"><span class="ne-mag" aria-hidden="true">⌕</span><input type="search" id="neSearch" placeholder="Rechercher (Perso, Ciqual, OFF)…" value="' + esc(sheet.q) + '" autocomplete="off" enterkeyhint="search">' +
      '<button type="button" class="ne-barcode" data-ne-barcode aria-label="Scanner un code-barres">' + BARCODE_SVG + "</button></div>" +
      '<div class="ne-tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" class="ne-tab' + (sheet.tab === t[0] ? " on" : "") + (t[0] === "ia" ? " ia" : "") + '" data-ne-tab="' + t[0] + '">' + esc(t[1]) + "</button>"; }).join("") + "</div>" +
      '<div class="ne-body">';
    var q = norm(sheet.q);
    if (sheet.tab === "fav" && !q) {
      var meals = catalog.favoriteMeals[sheet.slot] || [];
      html += '<div class="ne-sec"><span>Repas favoris · ' + esc(s.add) + "</span><small>1 tap</small></div>";
      html += meals.length ? meals.map(function (fm) { return mealCard(fm, sheet.slot); }).join("") : '<div class="ne-empty">Aucun repas favori pour ce créneau. Touche ☆ sur un repas rempli pour l’enregistrer.</div>';
      var favIds = catalog.mealFavorites[sheet.slot] || [];
      html += '<div class="ne-sec"><span>Aliments favoris · ' + esc(s.add) + "</span><small>★ épingle au " + esc(s.fav) + "</small></div>";
      var favFoods = favIds.map(foodById).filter(Boolean);
      html += favFoods.length ? favFoods.map(function (f) { return foodRow(f, sheet.slot, { shortName: shortName(f) }); }).join("") : '<div class="ne-empty">Aucun aliment favori. Touche ☆ sur un aliment pour l’épingler ici.</div>';
    } else if (sheet.tab === "types" && !q) {
      var all = [];
      SLOTS.forEach(function (sl) { (catalog.favoriteMeals[sl.key] || []).forEach(function (fm) { if (!all.some(function (x) { return x.id === fm.id; })) all.push(fm); }); });
      Object.keys(catalog.presets || {}).forEach(function (k) {
        var p = catalog.presets[k];
        if (!all.some(function (x) { return x.preset === k; })) all.push({ id: "preset_" + k, preset: k, name: p.label, items: p.items, totals: p.totals });
      });
      html += '<div class="ne-sec"><span>Repas types</span><small>1 tap</small></div>';
      html += all.map(function (fm) { return mealCard(fm, sheet.slot); }).join("");
      html += '<div class="ne-sec"><span>Tous tes aliments habituels</span><small>' + catalog.foods.length + " aliments</small></div>";
      html += catalog.foods.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "fr"); }).map(function (f) { return foodRow(f, sheet.slot, { shortName: shortName(f) }); }).join("");
    } else if (sheet.tab === "ia" && !q) {
      html += aiCard(false);
    } else {
      // recherche (perso + Ciqual / OFF) ou onglet Ciqual / OFF
      var perso = catalog.foods.filter(function (f) { return !q || norm(f.name).indexOf(q) >= 0 || (f.aliases || []).some(function (a) { return norm(a).indexOf(q) >= 0; }); });
      if (q && perso.length) {
        html += '<div class="ne-sec"><span>Tes aliments habituels</span><small>' + perso.length + "</small></div>";
        html += perso.map(function (f) { return foodRow(f, sheet.slot, { shortName: shortName(f) }); }).join("");
      }
      html += '<div class="ne-sec"><span>Résultats Ciqual &amp; Open Food Facts</span><small>' + (sheet.searching ? "recherche…" : "") + "</small></div>";
      if (!q && !sheet.barcodeResult) html += '<div class="ne-empty">Tape un aliment (ex. « skyr ») ou scanne un code-barres.</div>';
      var ext = sheet.barcodeResult ? [sheet.barcodeResult] : (sheet.results || []);
      if (sheet.searchError) html += '<div class="ne-note warn">' + esc(sheet.searchError) + "</div>";
      html += ext.map(function (f) { return foodRow(f, sheet.slot, { badge: f.source === "ciqual" ? "Ciqual" : f.source === "perso" ? "Perso" : "Open Food Facts", brand: f.brand, noStar: false }); }).join("");
      if (q && !sheet.searching && !ext.length && !sheet.searchError) html += '<div class="ne-empty">Aucun résultat Ciqual / Open Food Facts.</div>';
      html += aiCard(true);
    }
    html += "</div>";
    openBack(html);
    var body = document.querySelector("#neSheetBack .ne-body");
    if (body) body.scrollTop = prevScroll;
    if (focusId) {
      var f = document.getElementById(focusId);
      if (f) { f.focus(); try { if (selStart != null) f.setSelectionRange(selStart, selStart); } catch (e) {} }
    }
  }

  /* ---------------- recherche externe ---------------- */
  function loadCiqual() {
    if (ciqualReady) return ciqualReady;
    ciqualReady = fetch("./nutrition-ciqual.json?v=1.4.20", { cache: "force-cache" }).then(function (r) { return r.ok ? r.json() : []; }).then(function (d) { ciqual = Array.isArray(d) ? d : []; return ciqual; }).catch(function () { ciqual = []; return ciqual; });
    return ciqualReady;
  }
  function ciqualSearch(q) {
    var words = norm(q).split(" ").filter(Boolean);
    if (!words.length || !ciqual) return [];
    var hits = [];
    for (var i = 0; i < ciqual.length; i++) {
      var row = ciqual[i];
      var n = norm(row[1]);
      var ok = words.every(function (w) { return n.indexOf(w) >= 0; });
      if (!ok) continue;
      var score = (n.indexOf(words[0]) === 0 ? 0 : 1) * 1000 + n.length;
      hits.push({ row: row, score: score });
    }
    hits.sort(function (a, b) { return a.score - b.score; });
    return hits.slice(0, 8).map(function (h) {
      var r = h.row;
      return { id: "ciqual_" + r[0], name: r[1], source: "ciqual", kind: "weight", unit: "g", perAmount: 100, per: { calories: r[2] || 0, protein: r[3] || 0, carbs: r[4] || 0, fat: r[5] || 0 }, defaultAmount: 100, defaultQty: "100 g", typical: {}, historyAmounts: [100], aliases: [] };
    });
  }
  function offProduct(p) {
    var n = p.nutriments || {};
    var kcal = num(n["energy-kcal_100g"]);
    if (kcal == null && num(n["energy_100g"]) != null) kcal = num(n["energy_100g"]) / 4.184;
    if (kcal == null) return null;
    var name = p.product_name_fr || p.product_name || "";
    if (Array.isArray(name)) name = name[0] || "";
    if (!name) return null;
    var brand = Array.isArray(p.brands) ? p.brands.join(", ") : (p.brands || "");
    brand = String(brand).replace(/^xx:/, "");
    var unit = (p.nutrition_data_per === "100ml" || /ml/i.test(p.serving_quantity_unit || "")) ? "ml" : "g";
    return { id: "off_" + (p.code || slug(name)), name: name + (brand && norm(name).indexOf(norm(brand)) < 0 ? " (" + brand + ")" : ""), brand: "", source: "off", kind: "weight", unit: unit, perAmount: 100, per: { calories: kcal, protein: num(n["proteins_100g"]) || 0, carbs: num(n["carbohydrates_100g"]) || 0, fat: num(n["fat_100g"]) || 0 }, defaultAmount: 100, defaultQty: "100 " + unit, typical: {}, historyAmounts: [100], aliases: [], barcode: p.code || null };
  }
  function offSearch(q) {
    return fetch("https://search.openfoodfacts.org/search?q=" + encodeURIComponent(q) + "&page_size=8&langs=fr", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) { return (d.hits || []).map(offProduct).filter(Boolean).slice(0, 6); });
  }
  function apiSearch(params) {
    var t = token();
    return fetch(API_BASE + "/api/nutrition/search?" + params, { cache: "no-store", headers: t ? { "Authorization": "Bearer " + t } : {} })
      .then(function (r) { if (!r.ok) return null; return r.json(); })
      .then(function (d) {
        if (!d) return null;
        var list = Array.isArray(d) ? d : (d.results || d.items || []);
        return list.map(normalizeApiResult).filter(Boolean);
      }).catch(function () { return null; });
  }
  function normalizeApiResult(r) {
    if (!r || !r.name) return null;
    var src = String(r.source || r.badge || "").toLowerCase();
    src = src.indexOf("ciqual") >= 0 ? "ciqual" : src.indexOf("perso") >= 0 || src.indexOf("catalog") >= 0 ? "perso" : "off";
    var per = r.per100 || r.per || r;
    var unit = r.unit === "ml" ? "ml" : "g";
    return { id: (src + "_" + (r.id || r.code || slug(r.name))), name: r.name, brand: r.brand || "", source: src, kind: "weight", unit: unit, perAmount: 100, per: { calories: num(per.calories != null ? per.calories : per.kcal) || 0, protein: num(per.protein) || 0, carbs: num(per.carbs) || 0, fat: num(per.fat) || 0 }, defaultAmount: 100, defaultQty: "100 " + unit, typical: {}, historyAmounts: [100], aliases: [] };
  }
  var searchSeq = 0, searchDebounce = null;
  function runSearch() {
    if (!sheet || sheet.kind !== "add") return;
    var q = sheet.q.trim();
    sheet.barcodeResult = null;
    if (!q) { sheet.results = null; sheet.searching = false; renderAdd(); return; }
    var seq = ++searchSeq;
    sheet.searching = true; sheet.searchError = "";
    renderAdd();
    apiSearch("q=" + encodeURIComponent(q)).then(function (apiRes) {
      if (apiRes && apiRes.length) return apiRes;
      return Promise.all([loadCiqual(), offSearch(q).catch(function () { return null; })]).then(function (r) {
        var off = r[1];
        if (off === null && !ciqualSearch(q).length) sheet.searchError = "Open Food Facts indisponible pour l’instant.";
        return ciqualSearch(q).concat(off || []);
      });
    }).then(function (list) {
      if (!sheet || seq !== searchSeq) return;
      sheet.results = list; sheet.searching = false;
      renderAdd();
    });
  }
  function lookupBarcode(code) {
    code = String(code || "").replace(/\D/g, "");
    if (code.length < 6) { toast("Code-barres invalide."); return; }
    sheet.searching = true; sheet.searchError = ""; sheet.results = []; sheet.barcodeResult = null; sheet.tab = "ext";
    renderAdd();
    apiSearch("barcode=" + encodeURIComponent(code)).then(function (apiRes) {
      if (apiRes && apiRes.length) return apiRes[0];
      return fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(code) + ".json?fields=code,product_name,product_name_fr,brands,nutriments,nutrition_data_per", { cache: "no-store" })
        .then(function (r) { return r.json(); })
        .then(function (d) { return d && d.product ? offProduct(d.product) : null; });
    }).then(function (p) {
      if (!sheet) return;
      sheet.searching = false;
      if (p) { sheet.barcodeResult = p; rememberExternal(p); }
      else sheet.searchError = "Produit " + code + " introuvable.";
      renderAdd();
    }).catch(function () { if (!sheet) return; sheet.searching = false; sheet.searchError = "Recherche du code-barres impossible."; renderAdd(); });
  }
  function rememberExternal(f) {
    if (!sheet) return;
    sheet.external = sheet.external || {};
    sheet.external[f.id] = f;
  }
  function resolveFood(id) {
    var f = foodById(id);
    if (f) return f;
    if (sheet && sheet.external && sheet.external[id]) return sheet.external[id];
    var lists = sheet ? [].concat(sheet.results || [], sheet.barcodeResult ? [sheet.barcodeResult] : []) : [];
    for (var i = 0; i < lists.length; i++) if (lists[i].id === id) return lists[i];
    return null;
  }
  function saveToCatalog(food) {
    if (foodById(food.id) || foodByName(food.name)) return foodById(food.id) || foodByName(food.name);
    var c = clone(food);
    catalog.foods.push(c);
    persistCatalog();
    return c;
  }

  /* ---------------- code-barres ---------------- */
  function stopScan() {
    if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
    if (scanStream) { try { scanStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} scanStream = null; }
    var m = document.getElementById("neScan");
    if (m) m.remove();
  }
  function openBarcode() {
    stopScan();
    var supported = "BarcodeDetector" in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    var box = document.createElement("div");
    box.id = "neScan";
    box.className = "ne-scan";
    box.innerHTML = '<div class="ne-scan-card"><div class="ne-top"><h3>Code-barres</h3><button type="button" class="ne-x" data-ne-scanclose aria-label="Fermer">×</button></div>' +
      (supported ? '<video id="neVideo" playsinline muted></video><div class="ne-cap center" id="neScanHint">Place le code-barres dans le cadre.</div>' : '<div class="ne-note">Le scan caméra n’est pas disponible sur ce navigateur. Saisis le code-barres (EAN) à la main.</div>') +
      '<div class="ne-ai-input"><input type="text" id="neEan" inputmode="numeric" pattern="[0-9]*" placeholder="Ex. 3017620422003" aria-label="Code-barres EAN"><button type="button" class="ne-ai-go" data-ne-ean>Chercher</button></div></div>';
    document.body.appendChild(box);
    if (!supported) return;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then(function (stream) {
      scanStream = stream;
      var v = document.getElementById("neVideo");
      if (!v) { stopScan(); return; }
      v.srcObject = stream;
      v.play().catch(function () {});
      var det = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"] });
      var tick = function () {
        if (!scanStream) return;
        det.detect(v).then(function (codes) {
          if (codes && codes.length && codes[0].rawValue) { var c = codes[0].rawValue; stopScan(); lookupBarcode(c); return; }
          scanTimer = setTimeout(tick, 350);
        }).catch(function () { scanTimer = setTimeout(tick, 600); });
      };
      tick();
    }).catch(function () {
      var hint = document.getElementById("neScanHint");
      if (hint) hint.textContent = "Caméra indisponible : saisis le code-barres à la main.";
    });
  }

  /* ---------------- IA ---------------- */
  /* v1.4.20 — flux asynchrone Garmin Botty :
     POST /api/nutrition/estimate { description, meal, date }
       → 200 { items: [...] } (ou ancien format estimation unique) : affichage immédiat
       → 202 / { status: "pending", requestId } : attente puis GET /api/nutrition/estimate?id=… toutes les 1,5 s (max 40 essais / 60 s) */
  var aiSeq = 0, aiTimer = null;
  var AI_POLL_MS = 1500, AI_MAX_ATTEMPTS = 40, AI_MAX_MS = 60000;
  var AI_ERR_GENERIC = "Estimation IA indisponible pour l’instant : saisis les valeurs toi-même (étiquette, photo ou estimation).";
  function stopAiPoll() { aiSeq++; if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; } }
  function authHeaders(t, json) { var h = json ? { "Content-Type": "application/json" } : {}; if (t) h["Authorization"] = "Bearer " + t; return h; }
  function readJson(r) { return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, ok: r.ok, d: d && typeof d === "object" ? d : {} }; }); }
  function parseGrams(it) {
    var keys = ["grams", "weight", "weightGrams", "grammes", "weightG"];
    for (var i = 0; i < keys.length; i++) { var v = num(it[keys[i]]); if (v != null && v > 0) return v; }
    var q = it.qty != null ? it.qty : it.quantity;
    if (typeof q === "number" && q > 0 && (it.unit === "g" || it.unit == null)) return q;
    if (typeof q === "string") {
      var m = q.replace(",", ".").match(/([0-9]+(?:\.[0-9]+)?)\s*(g|gr|grammes?)\b/i);
      if (m) return Number(m[1]);
    }
    return null;
  }
  function normalizeAiItem(it, fallbackName) {
    it = it && typeof it === "object" ? it : { name: String(it || "") };
    var grams = parseGrams(it);
    var per = it.per100 || it.per100g || it.per_100g || null;
    var kcal = num(it.calories != null ? it.calories : it.kcal);
    var base, baseGrams;
    if (kcal == null && per && typeof per === "object") {
      baseGrams = 100;
      base = { calories: num(per.calories != null ? per.calories : per.kcal) || 0, protein: num(per.protein) || 0, carbs: num(per.carbs) || 0, fat: num(per.fat) || 0 };
      if (grams == null) grams = 100;
    } else {
      base = { calories: kcal || 0, protein: num(it.protein != null ? it.protein : it.proteines) || 0, carbs: num(it.carbs != null ? it.carbs : (it.glucides != null ? it.glucides : it.carbohydrates)) || 0, fat: num(it.fat != null ? it.fat : it.lipides) || 0 };
      baseGrams = grams;
    }
    return { name: String(it.name || it.label || fallbackName || "Aliment"), grams: grams, baseGrams: baseGrams, base: base, qty: typeof (it.qty != null ? it.qty : it.quantity) === "string" ? (it.qty != null ? it.qty : it.quantity) : "", note: it.note ? String(it.note) : "" };
  }
  function aiItemsOf(d) {
    if (Array.isArray(d.items)) return d.items;
    if (d.result && Array.isArray(d.result.items)) return d.result.items;
    if (d.estimate && Array.isArray(d.estimate.items)) return d.estimate.items;
    return null;
  }
  function applyAiPayload(d, text) {
    if (!sheet || !sheet.ai) return true;
    var items = aiItemsOf(d);
    if (items) {
      if (!items.length) return false;
      sheet.ai.items = items.map(function (it) { return normalizeAiItem(it, text); });
      var note = d.note || (d.result && d.result.note) || (d.estimate && d.estimate.note) || "";
      sheet.ai.note = note ? String(note) : "";
      sheet.ai.result = null; sheet.ai.busy = false; sheet.ai.manual = false; sheet.ai.error = "";
      if (sheet.kind === "add") renderAdd();
      return true;
    }
    var e = d.estimate || d.result || d;
    var kcal = num(e.calories != null ? e.calories : e.kcal);
    if (kcal == null) return false;
    sheet.ai.result = { name: e.name || text, qty: e.qty || e.quantity || "", calories: rnd(kcal), protein: rnd(num(e.protein) || 0), carbs: rnd(num(e.carbs) || 0), fat: rnd(num(e.fat) || 0) };
    sheet.ai.items = null; sheet.ai.busy = false; sheet.ai.manual = false;
    if (sheet.kind === "add") renderAdd();
    return true;
  }
  function aiFail(msg) {
    if (!sheet || !sheet.ai) return;
    sheet.ai.busy = false;
    sheet.ai.manual = true;
    sheet.ai.items = null;
    sheet.ai.result = null;
    sheet.ai.error = msg || AI_ERR_GENERIC;
    if (!sheet.custom || !(sheet.custom.name || sheet.custom.calories)) sheet.custom = { name: sheet.ai.text, qty: "", calories: "", protein: "", carbs: "", fat: "" };
    if (sheet.kind === "add") renderAdd();
  }
  function serverMsg(d) { var m = d && (d.error || d.message); return typeof m === "string" && m.trim() ? m.trim() : ""; }
  function estimateAI() {
    if (!sheet || !sheet.ai) return;
    if (sheet.ai.busy) return; // pas de double envoi pendant l’attente
    var input = document.getElementById("neAiText");
    var text = input ? input.value.trim() : sheet.ai.text;
    sheet.ai.text = text;
    if (!text) { toast("Décris le plat à estimer."); return; }
    stopAiPoll();
    var seq = aiSeq;
    sheet.ai.busy = true; sheet.ai.error = ""; sheet.ai.manual = false; sheet.ai.result = null; sheet.ai.items = null; sheet.ai.note = "";
    renderAdd();
    var t = token();
    var date = sheet.date || currentDate();
    fetch(API_BASE + "/api/nutrition/estimate", { method: "POST", cache: "no-store", headers: authHeaders(t, true), body: JSON.stringify({ text: text, description: text, meal: sheet.slot, date: date }) })
      .then(readJson)
      .then(function (res) {
        if (seq !== aiSeq) return;
        var d = res.d;
        if (res.status === 202 || d.status === "pending" || d.status === "queued" || d.status === "running") {
          var id = d.requestId || d.id;
          if (!id) { aiFail(AI_ERR_GENERIC); return; }
          aiTimer = setTimeout(function () { pollAi(String(id), seq, 1, Date.now()); }, AI_POLL_MS);
          return;
        }
        if (d.status === "error") { var sm = serverMsg(d); aiFail(sm ? "Garmin Botty n’a pas pu estimer ce plat : " + sm + " Tu peux saisir les valeurs toi-même." : AI_ERR_GENERIC); return; }
        if (!res.ok) { aiFail(AI_ERR_GENERIC); return; }
        if (!applyAiPayload(d, text)) aiFail(AI_ERR_GENERIC);
      })
      .catch(function () { if (seq === aiSeq) aiFail(AI_ERR_GENERIC); });
  }
  function pollAi(id, seq, attempt, started) {
    if (seq !== aiSeq) return;
    if (attempt > AI_MAX_ATTEMPTS || Date.now() - started > AI_MAX_MS + AI_POLL_MS) {
      aiFail("Garmin Botty n’a pas répondu à temps (plus d’une minute). Réessaie, ou saisis les valeurs toi-même.");
      return;
    }
    var t = token();
    fetch(API_BASE + "/api/nutrition/estimate?id=" + encodeURIComponent(id), { method: "GET", cache: "no-store", headers: authHeaders(t, false) })
      .then(readJson)
      .then(function (res) {
        if (seq !== aiSeq) return;
        var d = res.d;
        if (d.status === "error") { var sm = serverMsg(d); aiFail(sm ? "Garmin Botty n’a pas pu estimer ce plat : " + sm + " Tu peux saisir les valeurs toi-même." : "L’estimation Garmin Botty a échoué. Réessaie, ou saisis les valeurs toi-même."); return; }
        if (res.status === 401 || res.status === 403) { aiFail(AI_ERR_GENERIC); return; }
        var items = aiItemsOf(d);
        if (d.status === "done" || (items && d.status !== "pending" && res.ok && res.status !== 202)) {
          if (!applyAiPayload(d, sheet.ai.text)) aiFail("Garmin Botty n’a renvoyé aucune estimation exploitable. Réessaie, ou saisis les valeurs toi-même.");
          return;
        }
        schedulePoll(id, seq, attempt, started);
      })
      .catch(function () { if (seq === aiSeq) schedulePoll(id, seq, attempt, started); });
  }
  function schedulePoll(id, seq, attempt, started) {
    aiTimer = setTimeout(function () { pollAi(id, seq, attempt + 1, started); }, AI_POLL_MS);
  }
  function cancelAI() {
    stopAiPoll();
    if (sheet && sheet.ai) { sheet.ai.busy = false; }
    if (sheet && sheet.kind === "add") renderAdd();
  }
  function addAiItems() {
    var items = (sheet.ai && sheet.ai.items) || [];
    if (!items.length) return;
    var out = items.map(function (it) {
      var m = aiItemMacros(it);
      return { name: it.name, qty: it.grams != null ? fmtAmount(it.grams) + " g" : (it.qty || ""), calories: Math.round(m.calories), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) };
    });
    var slot = sheet.slot, date = sheet.date || currentDate();
    closeSheet();
    addItems(date, slot, out);
  }

  function addCustom(c, source) {
    var kcal = num(c.calories);
    if (!String(c.name || "").trim() || kcal == null) { toast("Indique au moins un nom et les kcal."); return; }
    var item = { name: String(c.name).trim(), qty: String(c.qty || "").trim(), calories: rnd(kcal), protein: rnd(num(c.protein) || 0), carbs: rnd(num(c.carbs) || 0), fat: rnd(num(c.fat) || 0) };
    var slot = sheet.slot, date = sheet.date || currentDate();
    if (!foodByName(item.name)) {
      catalog.foods.push({ id: (source === "ia" ? "ia_" : "libre_") + slug(item.name), name: item.name, aliases: [], source: source || "libre", kind: "portion", unit: "portion", perAmount: 1, per: { calories: item.calories, protein: item.protein, carbs: item.carbs, fat: item.fat }, defaultAmount: 1, defaultQty: item.qty || null, typical: { qty: item.qty || null, calories: item.calories, protein: item.protein, carbs: item.carbs, fat: item.fat }, historyAmounts: [1], loggedMeals: {} });
      persistCatalog();
    }
    closeSheet();
    addItems(date, slot, [item]);
  }

  /* ---------------- écran 4 : poids & macros ---------------- */
  function openWeight(opts) {
    // opts: {food, slot, date, amount, mode: 'add'|'edit', index}
    var food = opts.food;
    var amount = opts.amount != null ? opts.amount : (food.defaultAmount != null ? food.defaultAmount : (food.kind === "weight" ? 100 : 1));
    sheet = { kind: "weight", food: food, slot: opts.slot, date: opts.date || currentDate(), amount: amount, mode: opts.mode || "add", index: opts.index, returnTo: opts.returnTo || null };
    renderWeight();
  }
  function dayTotalsPreview() {
    var n = dayData(sheet.date);
    var cur = num(n.calories) || 0;
    var m = computeMacros(sheet.food, sheet.amount);
    var next = cur + m.calories;
    if (sheet.mode === "edit") {
      var arr = slotArray(clone(n), sheet.slot);
      var old = arr[sheet.index];
      next = cur - (old ? (num(old.calories) || 0) : 0) + m.calories;
    }
    var burned = num(n.burned);
    return { cur: cur, next: next, burned: burned, m: m };
  }
  function renderWeight() {
    if (!sheet || sheet.kind !== "weight") return;
    var food = sheet.food, s = slotOf(sheet.slot);
    var p = dayTotalsPreview();
    var m = p.m;
    var fav = isFavFood(sheet.slot, food.id);
    var def = food.defaultAmount;
    var unitTxt = food.kind === "weight" ? (food.unit || "g") : "";
    var diff = def != null ? sheet.amount - def : 0;
    var nudge = def == null ? "" : Math.abs(diff) < 1e-9 ? "Portion par défaut : " + qtyLabel(food, def) : (diff > 0 ? "+" : "−") + fmtAmount(Math.abs(diff)) + (unitTxt ? " " + unitTxt : "") + " par rapport au défaut de " + qtyLabel(food, def);
    var hist = (food.historyAmounts || []).slice();
    if (hist.indexOf(sheet.amount) < 0 && sheet.mode === "edit") { hist.push(sheet.amount); hist.sort(function (a, b) { return a - b; }); }
    var sub = food.kind === "weight" ? "Base historique : " : "Base : ";
    var html = '<div class="ne-top ne-wtop"><span class="ne-slot-chip">' + esc(s.add) + '</span><div class="ne-wactions">' +
      '<button type="button" class="ne-star lg' + (fav ? " on" : "") + '" data-ne-favfood="' + esc(food.id) + '" aria-pressed="' + (fav ? "true" : "false") + '" aria-label="' + (fav ? "Retirer des favoris" : "Épingler aux favoris") + '">' + starSvg(fav, 20) + "</button>" +
      '<button type="button" class="ne-x" data-ne-wclose aria-label="Fermer">×</button></div></div>' +
      '<div class="ne-wname">' + esc(shortName(food)) + "</div>" +
      (shortName(food) !== food.name ? '<div class="ne-wsub">' + esc(food.name.replace(shortName(food), "").replace(/^\s+/, "")) + "</div>" : "") +
      '<div class="ne-wsub">' + sub + esc(baseLabel(food)) + (food.source === "ciqual" ? ' · <span class="ne-badge cq">Ciqual</span>' : food.source === "off" ? ' · <span class="ne-badge off">Open Food Facts</span>' : "") + "</div>" +
      '<div class="ne-fav-hint">' + (fav ? "<span>★ Favori " + esc(s.fav) + "</span> · épinglé aux favoris du " + esc(s.add) : "☆ Touche l’étoile pour l’épingler aux favoris du " + esc(s.add)) + "</div>" +
      '<div class="ne-wrow"><button type="button" class="ne-wbtn" data-ne-step="-1" aria-label="Moins"><b>−</b><small>' + esc(stepLabel(food)) + '</small></button>' +
      '<label class="ne-wbox"><input type="text" inputmode="decimal" id="neAmount" value="' + esc(fmtAmount(sheet.amount)) + '" aria-label="Quantité"><span>' + esc(food.kind === "weight" ? (food.unit || "g") : food.kind === "portion" ? "portion" + (sheet.amount > 1 ? "s" : "") : plural(food.unit || "unité", sheet.amount)) + "</span></label>" +
      '<button type="button" class="ne-wbtn" data-ne-step="1" aria-label="Plus"><b>+</b><small>' + esc(stepLabel(food)) + "</small></button></div>" +
      '<div class="ne-nudge" id="neNudge">' + esc(nudge) + "</div>" +
      (hist.length ? '<div class="ne-hist">' + hist.map(function (h) { return '<button type="button" class="' + (Math.abs(h - sheet.amount) < 1e-9 ? "on" : "") + '" data-ne-hist="' + h + '">' + esc(qtyLabel(food, h)) + "</button>"; }).join("") + '</div><div class="ne-cap center">Poids déjà enregistrés dans ton historique</div>' : "") +
      '<div class="ne-live"><div class="ne-big" id="neKcal">' + frNum(m.calories, 0) + "<small>kcal</small></div>" +
      '<div class="ne-mpills"><div class="ne-mp p"><span>Protéines</span><b id="neP">' + frNum(m.protein, 0) + ' g</b></div><div class="ne-mp g"><span>Glucides</span><b id="neG">' + frNum(m.carbs, 0) + ' g</b></div><div class="ne-mp l"><span>Lipides</span><b id="neL">' + frNum(m.fat, 0) + " g</b></div></div>" +
      '<div class="ne-impact" id="neImpact">Total journée : <b>' + frNum(p.cur, 0) + " → " + frNum(p.next, 0) + " kcal</b>" + (p.burned != null ? " · Solde <b>" + frNum(p.next - p.burned, 0) + " kcal</b>" : "") + "</div></div>" +
      (sheet.mode === "edit"
        ? '<div class="ne-edit-cta"><button type="button" class="ne-cta danger" data-ne-delete>Supprimer</button><button type="button" class="ne-cta" data-ne-save>Mettre à jour</button></div>'
        : '<button type="button" class="ne-cta" data-ne-save>Ajouter au ' + esc(s.add) + "</button>");
    openBack(html, "ne-weight");
  }
  function refreshWeightLive() {
    if (!sheet || sheet.kind !== "weight") return;
    var food = sheet.food;
    var p = dayTotalsPreview(), m = p.m;
    var set = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
    set("neKcal", frNum(m.calories, 0)); var k = document.getElementById("neKcal"); if (k) k.innerHTML = frNum(m.calories, 0) + "<small>kcal</small>";
    set("neP", frNum(m.protein, 0) + " g"); set("neG", frNum(m.carbs, 0) + " g"); set("neL", frNum(m.fat, 0) + " g");
    var imp = document.getElementById("neImpact");
    if (imp) imp.innerHTML = "Total journée : <b>" + frNum(p.cur, 0) + " → " + frNum(p.next, 0) + " kcal</b>" + (p.burned != null ? " · Solde <b>" + frNum(p.next - p.burned, 0) + " kcal</b>" : "");
    var def = food.defaultAmount, unitTxt = food.kind === "weight" ? (food.unit || "g") : "";
    var diff = def != null ? sheet.amount - def : 0;
    set("neNudge", def == null ? "" : Math.abs(diff) < 1e-9 ? "Portion par défaut : " + qtyLabel(food, def) : (diff > 0 ? "+" : "−") + fmtAmount(Math.abs(diff)) + (unitTxt ? " " + unitTxt : "") + " par rapport au défaut de " + qtyLabel(food, def));
    document.querySelectorAll("#neSheetBack [data-ne-hist]").forEach(function (b) { b.classList.toggle("on", Math.abs(Number(b.getAttribute("data-ne-hist")) - sheet.amount) < 1e-9); });
    var sp = document.querySelector("#neSheetBack .ne-wbox span");
    if (sp && food.kind !== "weight") sp.textContent = food.kind === "portion" ? "portion" + (sheet.amount > 1 ? "s" : "") : plural(food.unit || "unité", sheet.amount);
  }
  function setAmount(a, updateInput) {
    if (!(a > 0)) a = stepOf(sheet.food);
    sheet.amount = Math.round(a * 10) / 10;
    if (updateInput) { var inp = document.getElementById("neAmount"); if (inp) inp.value = fmtAmount(sheet.amount); }
    refreshWeightLive();
  }
  function saveWeight() {
    var food = sheet.food, slot = sheet.slot, date = sheet.date;
    var entry = makeEntry(food, sheet.amount, slot);
    if (food.source && food.source !== "perso" && sheet.mode !== "edit") saveToCatalog(food);
    if (sheet.mode === "edit") {
      var n = dayData(date);
      var arr = slotArray(n, slot);
      var old = arr[sheet.index];
      if (old && old.time) entry.time = old.time;
      arr[sheet.index] = entry;
      var b = bridge(); if (b && b.state) b.state.nutrition.days[date] = n;
      closeSheet();
      commit(date);
      return;
    }
    closeSheet();
    addItems(date, slot, [entry]);
  }
  function deleteAt(date, slot, index) {
    var n = dayData(date);
    var arr = slotArray(n, slot);
    if (index < 0 || index >= arr.length) return;
    var removed = arr.splice(index, 1)[0];
    var b = bridge(); if (b && b.state) b.state.nutrition.days[date] = n;
    commit(date);
    toast("Supprimé : " + (removed && removed.name ? removed.name : "aliment"), 2400);
  }
  function openEdit(slot, index) {
    var date = currentDate();
    var n = dayData(date);
    var items = mealItems(n, slot);
    var it = items[index];
    if (!it) return;
    var food = foodByName(it.name);
    var q = parseQty(it.qty);
    if (!food) {
      // aliment hors catalogue : base = valeurs enregistrées pour la quantité enregistrée
      var amt = q.amount != null ? q.amount : 1;
      var isWeight = q.unit === "g" || q.unit === "ml" || /x\s*100/.test(it.qty || "");
      food = { id: "logged_" + slug(it.name), name: it.name, aliases: [], source: "perso", kind: isWeight ? "weight" : (q.unit ? "unit" : "portion"), unit: isWeight ? (q.unit || "g") : (q.unit || "portion"), perAmount: amt, per: { calories: num(it.calories) || 0, protein: num(it.protein) || 0, carbs: num(it.carbs) || 0, fat: num(it.fat) || 0 }, defaultAmount: amt, defaultQty: it.qty || null, typical: { qty: it.qty, calories: it.calories, protein: it.protein, carbs: it.carbs, fat: it.fat }, historyAmounts: [amt] };
      if (!isWeight && q.unit) { food.perAmount = 1; food.per = { calories: (num(it.calories) || 0) / amt, protein: (num(it.protein) || 0) / amt, carbs: (num(it.carbs) || 0) / amt, fat: (num(it.fat) || 0) / amt }; }
    }
    var amount = q.amount != null ? q.amount : (food.kind === "portion" ? 1 : food.defaultAmount);
    if (food.kind === "unit" && q.amount == null) amount = 1;
    // si la quantité enregistrée diffère de la portion de référence, garder les valeurs enregistrées comme référence
    if (food.source === "perso" && foodByName(it.name)) {
      var m = computeMacros(food, amount);
      if (Math.abs((m.calories || 0) - (num(it.calories) || 0)) > 2 && amount > 0) {
        food = clone(food);
        var factor = food.kind === "weight" ? amount / (food.perAmount || 100) : amount;
        food.typical = {};
        food.per = { calories: (num(it.calories) || 0) / factor, protein: (num(it.protein) || 0) / factor, carbs: (num(it.carbs) || 0) / factor, fat: (num(it.fat) || 0) / factor };
      }
    }
    openWeight({ food: food, slot: slot, date: date, amount: amount, mode: "edit", index: index });
  }

  /* ---------------- repas favoris / presets ---------------- */
  function openMealStar(slot) {
    var date = currentDate();
    var items = mealItems(dayData(date), slot);
    if (!items.length) return;
    var fav = matchingFavoriteMeal(slot, items);
    var s = slotOf(slot);
    if (fav) {
      sheet = { kind: "mealstar", slot: slot, date: date, fav: fav };
      openBack('<div class="ne-top"><h3>Repas favori · ' + esc(s.add) + '</h3><button type="button" class="ne-x" data-ne-close aria-label="Fermer">×</button></div>' +
        '<p class="ne-note">« ' + esc(fav.name) + ' » est enregistré comme repas favori de ce créneau.</p>' +
        '<button type="button" class="ne-cta danger" data-ne-unstar>Retirer des favoris</button>');
      return;
    }
    sheet = { kind: "mealstar", slot: slot, date: date };
    var t = totalsOf(items);
    openBack('<div class="ne-top"><h3>Enregistrer en favori · ' + esc(s.add) + '</h3><button type="button" class="ne-x" data-ne-close aria-label="Fermer">×</button></div>' +
      '<p class="ne-note">' + items.length + " aliment" + (items.length > 1 ? "s" : "") + " · " + frNum(t.calories, 0) + " kcal. Ce repas sera proposé en 1 tap dans ★ Favoris " + esc(s.fav) + ".</p>" +
      '<div class="ne-ai-input"><input type="text" id="neMealName" value="' + esc(defaultMealName(items)) + '" aria-label="Nom du repas favori"><button type="button" class="ne-ai-go" data-ne-savestar>Enregistrer</button></div>');
  }
  function defaultMealName(items) {
    return items.slice(0, 3).map(function (it) { return shortName({ id: "", name: it.name }).split("(")[0].trim(); }).join(" · ") + (items.length > 3 ? " · …" : "");
  }
  function openCustomize(pk, slot) {
    var preset = catalog.presets[pk]; if (!preset) return;
    sheet = { kind: "customize", preset: pk, slot: slot, date: currentDate(), checked: preset.items.map(function () { return true; }) };
    renderCustomize();
  }
  function renderCustomize() {
    var preset = catalog.presets[sheet.preset];
    var items = preset.items.filter(function (_, i) { return sheet.checked[i]; });
    var t = totalsOf(items);
    var s = slotOf(sheet.slot);
    openBack('<div class="ne-top"><h3>' + esc(preset.label) + ' · ' + esc(s.add) + '</h3><button type="button" class="ne-x" data-ne-close aria-label="Fermer">×</button></div>' +
      '<p class="ne-note">Décoche ce que tu n’as pas mangé (ex. framboises), puis enregistre.</p>' +
      '<div class="ne-check">' + preset.items.map(function (it, i) {
        return '<label class="ne-check-row"><input type="checkbox" data-ne-check="' + i + '"' + (sheet.checked[i] ? " checked" : "") + '><span class="ne-row-main"><b>' + esc(it.name) + '</b><small>' + esc(it.qty || "") + "</small></span><span>" + frNum(it.calories, 0) + " kcal</span></label>";
      }).join("") + "</div>" +
      '<div class="ne-impact center">Total : <b>' + frNum(t.calories, 0) + " kcal</b> · P " + t.protein + " · G " + t.carbs + " · L " + t.fat + "</div>" +
      '<button type="button" class="ne-cta" data-ne-addchecked' + (items.length ? "" : " disabled") + ">Ajouter au " + esc(s.add) + "</button>");
  }
  function findMeal(id) {
    var found = null;
    SLOTS.forEach(function (sl) { (catalog.favoriteMeals[sl.key] || []).forEach(function (fm) { if (fm.id === id) found = fm; }); });
    if (!found && id.indexOf("preset_") === 0) { var p = catalog.presets[id.slice(7)]; if (p) found = { id: id, name: p.label, items: p.items, totals: p.totals }; }
    return found;
  }

  /* ---------------- événements ---------------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!(t instanceof Element)) return;
    if (t.closest("[data-ne-scanclose]")) { stopScan(); return; }
    if (t.closest("[data-ne-ean]")) { var e = document.getElementById("neEan"); stopScan(); if (e) lookupBarcode(e.value); return; }
    var el;
    if ((el = t.closest("[data-ne-add]"))) { ev.preventDefault(); var slot = el.getAttribute("data-ne-add"); initCatalog().then(function () { openAdd(slot); }); return; }
    if ((el = t.closest("[data-ne-mealstar]"))) { ev.preventDefault(); openMealStar(el.getAttribute("data-ne-mealstar")); return; }
    if ((el = t.closest("[data-ne-del]"))) {
      ev.preventDefault(); ev.stopPropagation();
      var p = el.getAttribute("data-ne-del").split(":");
      deleteAt(currentDate(), p[0], Number(p[1]));
      return;
    }
    if ((el = t.closest("[data-ne-edit]"))) {
      if (el.classList.contains("ne-swiped")) { el.classList.remove("ne-swiped"); return; }
      var pe = el.getAttribute("data-ne-edit").split(":");
      initCatalog().then(function () { openEdit(pe[0], Number(pe[1])); });
      return;
    }
    if ((el = t.closest("[data-ne-preset]"))) {
      var pp = el.getAttribute("data-ne-preset").split(":");
      var preset = catalog.presets[pp[0]];
      if (preset) addItems(currentDate(), pp[1], preset.items);
      return;
    }
    if ((el = t.closest("[data-ne-customize]"))) { var pc = el.getAttribute("data-ne-customize").split(":"); openCustomize(pc[0], pc[1]); return; }
    if (!sheet) return;
    if (t.closest("[data-ne-close]")) { closeSheet(); return; }
    if (t.closest("[data-ne-wclose]")) {
      var back = sheet.returnTo;
      if (back) { var rb = back; sheet = rb; renderAdd(); } else closeSheet();
      return;
    }
    if (sheet.kind === "add") {
      if ((el = t.closest("[data-ne-slotpick]"))) { sheet.slot = el.getAttribute("data-ne-slotpick"); renderAdd(); return; }
      if ((el = t.closest("[data-ne-tab]"))) { sheet.tab = el.getAttribute("data-ne-tab"); renderAdd(); return; }
      if (t.closest("[data-ne-barcode]")) { openBarcode(); return; }
      if ((el = t.closest("[data-ne-favfood]"))) {
        ev.stopPropagation();
        var fid = el.getAttribute("data-ne-favfood");
        var f = resolveFood(fid);
        if (f && !foodById(fid)) { f = saveToCatalog(f); fid = f.id; }
        var on = toggleFavFood(sheet.slot, fid);
        toast(on ? "Épinglé aux favoris " + slotOf(sheet.slot).fav : "Retiré des favoris " + slotOf(sheet.slot).fav, 1800);
        renderAdd(); return;
      }
      if ((el = t.closest("[data-ne-quickadd]"))) {
        ev.stopPropagation();
        var fq = resolveFood(el.getAttribute("data-ne-quickadd"));
        if (!fq) return;
        var amount = fq.defaultAmount != null ? fq.defaultAmount : 100;
        var slot2 = sheet.slot;
        if (fq.source && fq.source !== "perso") fq = saveToCatalog(fq);
        closeSheet();
        addItems(currentDate(), slot2, [makeEntry(fq, amount, slot2)]);
        return;
      }
      if ((el = t.closest("[data-ne-addmeal]"))) {
        ev.stopPropagation();
        var fm = findMeal(el.getAttribute("data-ne-addmeal"));
        if (!fm) return;
        var slot3 = sheet.slot;
        closeSheet();
        addItems(currentDate(), slot3, fm.items || []);
        return;
      }
      if ((el = t.closest("[data-ne-food]"))) {
        var fr = resolveFood(el.getAttribute("data-ne-food"));
        if (!fr) return;
        rememberExternal(fr);
        var snapshot = clone(sheet);
        openWeight({ food: fr, slot: sheet.slot, date: currentDate(), mode: "add", returnTo: snapshot });
        return;
      }
      if (t.closest("[data-ne-ai]")) { estimateAI(); return; }
      if (t.closest("[data-ne-aicancel]")) { cancelAI(); return; }
      if ((el = t.closest("[data-ne-aistep]"))) { var gi = Number(el.getAttribute("data-i")); var git = sheet.ai.items && sheet.ai.items[gi]; if (git) { var cur = num(git.grams) || 0; setAiGrams(gi, Math.max(1, cur + 10 * Number(el.getAttribute("data-ne-aistep"))), true); } return; }
      if (t.closest("[data-ne-aiitemsadd]")) { addAiItems(); return; }
      if (t.closest("[data-ne-aiadd]")) { readAiFields(); addCustom(sheet.ai.result, "ia"); return; }
      if (t.closest("[data-ne-customadd]")) { readCustomFields(); addCustom(sheet.custom, "libre"); return; }
    }
    if (sheet.kind === "weight") {
      if ((el = t.closest("[data-ne-step]"))) { setAmount(sheet.amount + Number(el.getAttribute("data-ne-step")) * stepOf(sheet.food), true); return; }
      if ((el = t.closest("[data-ne-hist]"))) { setAmount(Number(el.getAttribute("data-ne-hist")), true); return; }
      if ((el = t.closest("[data-ne-favfood]"))) {
        var fid2 = sheet.food.id;
        if (!foodById(fid2)) { saveToCatalog(sheet.food); }
        var on2 = toggleFavFood(sheet.slot, fid2);
        toast(on2 ? "Épinglé aux favoris " + slotOf(sheet.slot).fav : "Retiré des favoris " + slotOf(sheet.slot).fav, 1800);
        renderWeight(); return;
      }
      if (t.closest("[data-ne-save]")) { saveWeight(); return; }
      if (t.closest("[data-ne-delete]")) { var d = sheet.date, s = sheet.slot, i = sheet.index; closeSheet(); deleteAt(d, s, i); return; }
    }
    if (sheet.kind === "mealstar") {
      if (t.closest("[data-ne-savestar]")) {
        var inp = document.getElementById("neMealName");
        var name = inp ? inp.value.trim() : "";
        var items = mealItems(dayData(sheet.date), sheet.slot);
        if (!name) name = defaultMealName(items);
        catalog.favoriteMeals[sheet.slot].push({ id: "fav_" + slug(name) + "_" + Date.now().toString(36), name: name, items: items.map(function (it) { var c = clone(it); delete c.time; return c; }), totals: totalsOf(items) });
        persistCatalog(); closeSheet(); rerender(); toast("Repas favori enregistré ★", 2200); return;
      }
      if (t.closest("[data-ne-unstar]")) {
        var list = catalog.favoriteMeals[sheet.slot];
        var idx = list.indexOf(sheet.fav);
        if (idx >= 0) list.splice(idx, 1);
        persistCatalog(); closeSheet(); rerender(); toast("Repas retiré des favoris", 2000); return;
      }
    }
    if (sheet.kind === "customize") {
      if (t.closest("[data-ne-addchecked]")) {
        var preset2 = catalog.presets[sheet.preset];
        var chosen = preset2.items.filter(function (_, i) { return sheet.checked[i]; });
        var slot4 = sheet.slot, date4 = sheet.date;
        closeSheet();
        if (chosen.length) addItems(date4, slot4, chosen);
        return;
      }
    }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (sheet && sheet.kind === "customize" && t.matches && t.matches("[data-ne-check]")) {
      sheet.checked[Number(t.getAttribute("data-ne-check"))] = t.checked;
      renderCustomize();
    }
  });
  function readAiFields() {
    document.querySelectorAll("#neSheetBack [data-ne-aif]").forEach(function (i) { sheet.ai.result[i.getAttribute("data-ne-aif")] = i.value; });
  }
  function readCustomFields() {
    sheet.custom = sheet.custom || {};
    document.querySelectorAll("#neSheetBack [data-ne-cf]").forEach(function (i) { sheet.custom[i.getAttribute("data-ne-cf")] = i.value; });
  }
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if (!sheet) return;
    if (t.id === "neSearch" && sheet.kind === "add") {
      sheet.q = t.value;
      clearTimeout(searchDebounce);
      var hadQuery = sheet.lastQ || "";
      sheet.lastQ = sheet.q;
      if (sheet.q.trim()) {
        if (sheet.tab === "fav" || sheet.tab === "types" || sheet.tab === "ia") sheet.tabBeforeSearch = sheet.tabBeforeSearch || sheet.tab;
        sheet.tab = "ext";
        searchDebounce = setTimeout(runSearch, 450);
      } else {
        sheet.results = null; sheet.barcodeResult = null; sheet.searchError = "";
        if (sheet.tabBeforeSearch) { sheet.tab = sheet.tabBeforeSearch; sheet.tabBeforeSearch = null; }
        renderAdd();
      }
      return;
    }
    if (t.id === "neAiText" && sheet.kind === "add") { sheet.ai.text = t.value; return; }
    if (t.matches && t.matches("[data-ne-aigrams]") && sheet.kind === "add") { setAiGrams(Number(t.getAttribute("data-ne-aigrams")), num(t.value), false); return; }
    if (t.id === "neAmount" && sheet.kind === "weight") {
      var v = num(t.value);
      if (v != null && v > 0) { sheet.amount = v; refreshWeightLive(); }
      return;
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { if (document.getElementById("neScan")) stopScan(); else if (sheet) closeSheet(); return; }
    if (ev.key === "Enter" && ev.target && ev.target.id === "neEan") { var c = ev.target.value; stopScan(); lookupBarcode(c); return; }
    if (ev.key === "Enter" && ev.target && ev.target.id === "neAiText") { ev.preventDefault(); estimateAI(); return; }
    if ((ev.key === "Enter" || ev.key === " ") && ev.target instanceof Element && ev.target.matches("[data-ne-edit]")) { ev.preventDefault(); ev.target.click(); }
  });

  /* swipe droite → gauche pour révéler la suppression */
  (function () {
    var startX = 0, startY = 0, row = null, dx = 0;
    document.addEventListener("pointerdown", function (ev) {
      var r = ev.target instanceof Element ? ev.target.closest(".ne-food") : null;
      row = r; startX = ev.clientX; startY = ev.clientY; dx = 0;
    }, { passive: true });
    document.addEventListener("pointermove", function (ev) {
      if (!row) return;
      dx = ev.clientX - startX;
      var dy = ev.clientY - startY;
      if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx)) { row = null; return; }
      if (dx < -40) { row.classList.add("ne-swiped"); row = null; }
      else if (dx > 40) { row.classList.remove("ne-swiped"); row = null; }
    }, { passive: true });
    document.addEventListener("pointerup", function () { row = null; }, { passive: true });
  })();

  function boot() {
    if (coachMode()) return;
    initCatalog().then(function () { applyLocalDays(); enhance(); });
  }
  window.VFCNutritionEntry = { enhance: enhance, applyLocalDays: applyLocalDays, boot: boot, catalog: function () { return catalog; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
