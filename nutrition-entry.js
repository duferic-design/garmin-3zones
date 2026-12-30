/* ===== v1.4.33 — Audit ergonomie =====
===== v1.4.32 — Cartes repas pliables =====
===== v1.4.31 — Protection du catalogue contre les conflits de synchronisation =====
===== v1.4.30 — Dictée vocale dans l’estimation IA =====
===== v1.4.29 — Estimation IA par photo =====
===== v1.4.28 — Pictogrammes et hiérarchie des cartes de repas =====
===== v1.4.27 — Résultats USDA dans la recherche et estimation IA directe =====
===== v1.4.26 — Table Ciqual 2025 (3 479 aliments) à la place de Ciqual 2020 =====
===== v1.4.25 — Repas types filtrés par repas et ajout rapide ⚡ synchronisé =====
===== v1.4.24 — Catalogue, favoris et repas types synchronisés immédiatement avec VFC Botty, avec reprise hors connexion =====
===== v1.4.21 — Module nutrition : feuille iOS commune (modale, crans moyen/plein écran, poignée, fond bloqué),
   onglets Favoris / Repas types / IA, recherche unifiée, repas types éditables (favoris multi-créneaux), poids IA conservé
===== v1.4.20 — Estimation IA asynchrone via Garmin Botty (202 → pending → done)
   ===== v1.4.19 — Saisie nutrition manuelle v2 (PWA, onglet Nutrition uniquement) =====
   + par repas · ★ repas favori du créneau · favoris par repas · Ciqual / Open Food Facts · code-barres · estimation IA
   · réglage du poids avec macros en direct. Les repas sont écrits dans VFC Botty (POST /api/nutrition, calories brûlées conservées). */
(function () {
  "use strict";
  var API_BASE = "https://vfc-botty.apps.grok.bot";
  var LS_CATALOG = "vfc_botty_nutrition_catalog_v2";
  var LS_DAYS = "vfc_botty_nutrition_days_local_v2";
  var SLOTS = [
    { key: "breakfast", label: "Petit-déjeuner", add: "Petit-déjeuner", pill: "Petit-déj", fav: "Petit-déj", color: "#F59E0B" },
    { key: "lunch", label: "Déjeuner", add: "Déjeuner", pill: "Déjeuner", fav: "Déj", color: "#2563EB" },
    { key: "day", label: "Encas journée", add: "Encas journée", pill: "Encas", fav: "Encas", color: "#14B8A6" },
    { key: "dinner", label: "Dîner", add: "Dîner", pill: "Dîner", fav: "Dîner", color: "#7C3AED" },
    { key: "evening", label: "Encas soir", add: "Encas soir", pill: "Soir", fav: "Soir", color: "#0D9488" }
  ];
  var catalog = null, catalogReady = null, ciqual = null, ciqualReady = null, seedCatalog = null;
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
    if (Array.isArray(extra.templates)) { base.templates = clone(extra.templates); base.templatesMigrated = true; }
    if (extra.templatesUpdatedAt) base.templatesUpdatedAt = extra.templatesUpdatedAt;
    if (extra.updatedAt) base.updatedAt = extra.updatedAt;
    if (extra.authority) base.authority = extra.authority;
    if (extra.quickMeal) base.quickMeal = clone(extra.quickMeal);
    return base;
  }
  /* ---------------- catalogue serveur : conversion, fusion et reprise ---------------- */
  var LS_CAT_BASE = "vfc_botty_nutrition_catalog_base_v3";
  var LS_CAT_PENDING = "vfc_botty_nutrition_catalog_pending_v3";
  var LS_CAT_AUTHORITY = "vfc_botty_nutrition_catalog_authority_v1";
  var META_FOOD = "__vfc_food_meta__:";
  var META_CAT = "__vfc_catalog_meta__:";
  var SLOT_TO_API = { breakfast: "breakfast", lunch: "lunch", day: "daySnacks", dinner: "dinner", evening: "eveningSnacks" };
  var catBase = null, catPending = false, catChain = Promise.resolve(), catQueued = null, catRetry = null, catRevision = 0;
  var catBaseKnown = false;
  var remoteAuthoritySeen = null;
  var LS_CAT_MIGRATION = "vfc_botty_nutrition_catalog_migration_v1425";
  var catMigrated = false, catSyncError = "", preMigrationCatalog = null;
  try { catMigrated = localStorage.getItem(LS_CAT_MIGRATION) === "1"; } catch (e) {}

  function quickMap(q) {
    var out = {};
    SLOTS.forEach(function (sl) {
      var api = SLOT_TO_API[sl.key];
      var id = q && (q[api] || q[sl.key]);
      out[api] = id ? String(id) : null;
    });
    return out;
  }
  function pinnedTo(t, slot) {
    return !!t && (t.slots || []).some(function (k) { return aliasSlot(k) === slot; });
  }
  function cleanQuick(c) {
    var q = quickMap(c.quickMeal);
    SLOTS.forEach(function (sl) {
      var api = SLOT_TO_API[sl.key];
      if (q[api] && !(c.templates || []).some(function (t) { return t.id === q[api] && pinnedTo(t, sl.key); })) q[api] = null;
    });
    return q;
  }
  function quickTemplate(slot) {
    if (!catalog || !catMigrated) return null;
    var id = quickMap(catalog.quickMeal)[SLOT_TO_API[slot]];
    if (!id) return null;
    return (catalog.templates || []).filter(function (t) { return t.id === id && pinnedTo(t, slot); })[0] || null;
  }

  function stable(v) {
    if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
    if (v && typeof v === "object") return "{" + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ":" + stable(v[k]); }).join(",") + "}";
    return JSON.stringify(v === undefined ? null : v);
  }
  function sameCat(a, b) { return stable(a) === stable(b); }
  function storeCat(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); } catch (e) {} }
  function readCat(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function setCatPending(on) { catPending = !!on; storeCat(LS_CAT_PENDING, on ? "1" : null); }
  function apiMacro(m, factor) {
    m = m || {}; var o = {};
    ["calories", "protein", "carbs", "fat"].forEach(function (k) {
      var n = num(m[k] != null ? m[k] : (k === "calories" ? m.kcal : null));
      n = n == null || !isFinite(n) ? 0 : n * (factor == null ? 1 : factor);
      o[k] = Math.max(0, Math.round(n * 1000000) / 1000000);
    });
    return o;
  }
  function foodToApi(f) {
    var weight = f.kind === "weight" || (!f.kind && (f.unit === "g" || f.unit === "ml"));
    var basis = num(f.perAmount) || (weight ? 100 : 1);
    var out = {
      id: String(f.id), name: String(f.name || f.id),
      unit: weight ? (f.unit === "ml" ? "ml" : "g") : "unit",
      per100: apiMacro(f.per, weight ? 100 / basis : 1 / basis),
      defaultQty: num(f.defaultAmount) > 0 ? num(f.defaultAmount) : (weight ? 100 : 1),
      source: f.source === "ciqual" ? "ciqual" : f.source === "usda" ? "usda" : f.source === "off" ? "off" : f.source === "ia" || f.source === "ai" ? "ai" : f.source === "garmin" ? "garmin" : "custom"
    };
    if (!weight) out.perUnit = apiMacro(f.per, 1 / basis);
    if (f.brand) out.brand = String(f.brand);
    if (Array.isArray(f.historyAmounts)) out.historyWeights = f.historyAmounts.map(num).filter(function (n) { return n != null && isFinite(n); });
    out.aliases = (Array.isArray(f.aliases) ? f.aliases : []).filter(function (a) { return typeof a === "string"; });
    // Le serveur ne conserve que ses champs : les métadonnées PWA préservent les portions et les quantités calibrées.
    var extra = clone(f); delete extra.aliases;
    if (!(num(extra.servingGrams) > 0) && SERVING_DEFAULTS[extra.id]) {
      extra.servingGrams = SERVING_DEFAULTS[extra.id].servingGrams;
      extra.servingLabel = extra.servingLabel || SERVING_DEFAULTS[extra.id].servingLabel;
    }
    var sorted = {};
    Object.keys(extra).sort().forEach(function (k) { sorted[k] = extra[k]; });
    out.aliases.push(META_FOOD + JSON.stringify(sorted));
    return out;
  }
  function apiItem(it) {
    var m = apiMacro(it);
    return { name: String(it.name || "Aliment"), qty: it.qty == null ? "" : String(it.qty), calories: m.calories, protein: m.protein, carbs: m.carbs, fat: m.fat };
  }
  function catalogState(c) {
    c = c || {};
    var ts = Array.isArray(c.templates) ? c.templates : [];
    return {
      foods: clone(c.foods || []),
      mealFavorites: clone(c.mealFavorites || {}),
      templates: clone(ts),
      authority: c.authority || null,
      quickMeal: quickMap(c.quickMeal),
      presets: clone(c.presets || {}),
      deletedTemplates: clone(c.deletedTemplates || [])
    };
  }
  function encodeCatalog(c) {
    var body = { foods: (c.foods || []).filter(function (f) { return f && f.id; }).map(foodToApi), mealFavorites: {}, favoriteMeals: {} };
    SLOTS.forEach(function (s) {
      var api = SLOT_TO_API[s.key];
      body.mealFavorites[api] = ((c.mealFavorites || {})[s.key] || []).map(String);
      body.favoriteMeals[api] = (c.templates || []).filter(function (t) { return (t.slots || []).map(aliasSlot).indexOf(s.key) >= 0; }).map(function (t) {
        return { id: String(t.id), name: String(t.name || "Repas"), items: (t.items || []).map(apiItem) };
      });
    });
    if (body.foods.length) {
      body.foods[0].aliases.push(META_CAT + JSON.stringify({ version: 1, templates: c.templates || [], presets: c.presets || {}, deletedTemplates: c.deletedTemplates || [], authority: c.authority || undefined, quickMeal: cleanQuick(c) }));
    }
    // Si une future version du serveur accepte ces champs, elle reçoit aussi la forme directe.
    body.templates = clone(c.templates || []);
    body.quickMeal = cleanQuick(c);
    body.templatesMigrated = true;
    return body;
  }
  function decodeCatalog(remote) {
    var rc = remote && (remote.catalog && Array.isArray(remote.catalog.foods) ? remote.catalog : remote);
    if (!rc || !Array.isArray(rc.foods)) throw new Error("catalogue serveur invalide");
    var out = { foods: [], mealFavorites: {}, favoriteMeals: {}, templates: [], presets: {}, deletedTemplates: [] };
    var meta = null;
    rc.foods.forEach(function (f) {
      if (!f || !f.id) return;
      var food = null, aliases = [];
      (f.aliases || []).forEach(function (a) {
        if (typeof a === "string" && a.indexOf(META_FOOD) === 0) { try { food = JSON.parse(a.slice(META_FOOD.length)); } catch (e) {} }
        else if (typeof a === "string" && a.indexOf(META_CAT) === 0) { try { meta = JSON.parse(a.slice(META_CAT.length)); } catch (e) {} }
        else aliases.push(a);
      });
      if (food) food.aliases = aliases;
      if (food && num(f.servingGrams) > 0 && !(num(food.servingGrams) > 0)) { food.servingGrams = num(f.servingGrams); if (f.servingLabel) food.servingLabel = String(f.servingLabel); }
      if (!food && f.per) food = clone(f);
      else if (!food) {
        var weight = f.unit === "g" || f.unit === "ml";
        var src = f.source === "custom" ? "perso" : f.source === "ai" ? "ia" : (f.source || "perso");
        food = { id: f.id, name: f.name, aliases: aliases, source: src, kind: weight ? "weight" : "unit", unit: weight ? f.unit : "unité", perAmount: weight ? 100 : 1,
          per: apiMacro(weight ? f.per100 : (f.perUnit || f.per100)), defaultAmount: f.defaultQty || (weight ? 100 : 1), defaultQty: null, typical: {}, historyAmounts: f.historyWeights || [] };
        if (f.brand) food.brand = f.brand;
      }
      out.foods.push(food);
    });
    SLOTS.forEach(function (s) {
      var api = SLOT_TO_API[s.key], mf = rc.mealFavorites || {}, fm = rc.favoriteMeals || {};
      var a = Array.isArray(mf[api]) ? mf[api] : [], b = api !== s.key && Array.isArray(mf[s.key]) ? mf[s.key] : [];
      out.mealFavorites[s.key] = a.concat(b.filter(function (x) { return a.indexOf(x) < 0; }));
      out.favoriteMeals[s.key] = clone((Array.isArray(fm[api]) ? fm[api] : []).concat(api !== s.key && Array.isArray(fm[s.key]) ? fm[s.key] : []));
    });
    if (meta && meta.quickMeal) out.quickMeal = quickMap(meta.quickMeal);
    else if (rc.quickMeal) out.quickMeal = quickMap(rc.quickMeal);
    else out.quickMeal = quickMap(null);
    if (meta) {
      if (meta.authority) out.authority = String(meta.authority);
      out.templates = clone(meta.templates || []);
      out.presets = clone(meta.presets || {});
      out.deletedTemplates = clone(meta.deletedTemplates || []);
    } else if (Array.isArray(rc.templates)) {
      out.templates = clone(rc.templates);
      out.presets = clone(rc.presets || {});
    }
    SLOTS.forEach(function (s) {
      out.favoriteMeals[s.key].forEach(function (fm) {
        var t = out.templates.filter(function (x) { return x.id === fm.id; })[0];
        if (!t && out.deletedTemplates.indexOf(fm.id) < 0) {
          t = { id: fm.id, name: fm.name, items: clone(fm.items || []), slots: [] };
          out.templates.push(t);
        }
        if (t && !meta && !Array.isArray(rc.templates) && t.slots.indexOf(s.key) < 0) t.slots.push(s.key);
      });
    });
    out.blank = !out.foods.length && !out.templates.length && !out.deletedTemplates.length && !SLOTS.some(function (s) { return out.mealFavorites[s.key].length; });
    return out;
  }
  function dictOf(list) { var d = Object.create(null); (list || []).forEach(function (x) { if (x && x.id) d[x.id] = x; }); return d; }
  function mergeList3(base, local, remote, hasBase, preferLocal) {
    var b = dictOf(base), l = dictOf(local), r = dictOf(remote), out = [], seen = Object.create(null);
    (remote || []).concat(local || []).forEach(function (x) {
      if (!x || !x.id || seen[x.id]) return;
      var k = x.id; seen[k] = true;
      var chosen;
      if (!hasBase) {
        if (l[k] && r[k]) chosen = preferLocal ? l[k] : r[k];
        else chosen = l[k] || r[k];
      } else if (sameCat(l[k], b[k])) chosen = r[k];
      else if (sameCat(r[k], b[k])) chosen = l[k];
      else if (!l[k]) chosen = r[k]; // modification concurrente : conserver la donnée existante
      else if (!r[k]) chosen = l[k];
      else chosen = preferLocal ? l[k] : r[k];
      if (chosen) out.push(clone(chosen));
    });
    return out;
  }
  function mergeState3(base, local, remote, hasBase, preferLocal) {
    base = base || { foods: [], mealFavorites: {}, templates: [], presets: {}, deletedTemplates: [] };
    var out = { foods: [], mealFavorites: {}, templates: [], presets: {}, deletedTemplates: [] };
    // Les aliments ne sont jamais supprimés par une fusion.
    out.foods = mergeList3(base.foods, local.foods, remote.foods, hasBase, preferLocal);
    dictOf(remote.foods); 
    var foodIds = dictOf(out.foods);
    (local.foods || []).concat(remote.foods || []).forEach(function (f) { if (f && f.id && !foodIds[f.id]) { out.foods.push(clone(f)); foodIds[f.id] = f; } });
    // servingGrams / servingLabel : une copie sans ces champs ne les efface pas s'ils sont connus de l'autre côté.
    out.foods.forEach(function (f) {
      if (!f || !f.id || num(f.servingGrams) > 0) return;
      var src = [local, remote, base].map(function (st) { return dictOf(st && st.foods)[f.id]; }).filter(function (x) { return x && num(x.servingGrams) > 0; })[0];
      if (src) { f.servingGrams = num(src.servingGrams); if (src.servingLabel) f.servingLabel = src.servingLabel; }
    });

    SLOTS.forEach(function (s) {
      function asList(st) { return ((st.mealFavorites || {})[s.key] || []).map(function (id) { return { id: String(id) }; }); }
      out.mealFavorites[s.key] = mergeList3(asList(base), asList(local), asList(remote), hasBase, preferLocal).map(function (x) { return x.id; });
    });
    out.templates = mergeList3(base.templates, local.templates, remote.templates, hasBase, preferLocal);
    var deleted = (base.deletedTemplates || []).concat(local.deletedTemplates || [], remote.deletedTemplates || []);
    out.deletedTemplates = deleted.filter(function (id, i) { return deleted.indexOf(id) === i; });

    var lt = dictOf(local.templates), rt = dictOf(remote.templates), bt = dictOf(base.templates);
    out.templates = out.templates.filter(function (t) {
      if (out.deletedTemplates.indexOf(t.id) < 0) return true;
      // Un modèle recréé après suppression est conservé.
      return (lt[t.id] && !bt[t.id] && hasBase) || (rt[t.id] && !bt[t.id] && hasBase) ? true : false;
    });
    out.deletedTemplates = out.deletedTemplates.filter(function (id) { return !out.templates.some(function (t) { return t.id === id; }); });
    ["presets"].forEach(function () {
      var bp = base.presets || {}, lp = local.presets || {}, rp = remote.presets || {};
      Object.keys(Object.assign({}, rp, lp)).forEach(function (k) {
        var chosen;
        if (!hasBase) chosen = rp[k] && lp[k] ? (preferLocal ? lp[k] : rp[k]) : (lp[k] || rp[k]);
        else if (sameCat(lp[k], bp[k])) chosen = rp[k];
        else if (sameCat(rp[k], bp[k])) chosen = lp[k];
        else chosen = preferLocal ? (lp[k] || rp[k]) : (rp[k] || lp[k]);
        if (chosen) out.presets[k] = clone(chosen);
      });
    });
    var bq = quickMap(base.quickMeal), lq = quickMap(local.quickMeal), rq = quickMap(remote.quickMeal);
    out.quickMeal = {};
    SLOTS.forEach(function (sl) {
      var k = SLOT_TO_API[sl.key];
      if (hasBase) out.quickMeal[k] = lq[k] === bq[k] ? rq[k] : (rq[k] === bq[k] || preferLocal ? lq[k] : rq[k]);
      else out.quickMeal[k] = preferLocal && lq[k] ? lq[k] : rq[k];
    });
    return out;
  }
  function applyCatalogState(st) {
    catalog.foods = clone(st.foods || []);
    catalog.mealFavorites = clone(st.mealFavorites || {});
    catalog.templates = clone(st.templates || []);
    catalog.templatesMigrated = true;
    catalog.presets = clone(st.presets || {});
    catalog.deletedTemplates = clone(st.deletedTemplates || []);
    catalog.quickMeal = quickMap(st.quickMeal);
    if (st.authority) catalog.authority = st.authority;
    else if (remoteAuthoritySeen) catalog.authority = remoteAuthoritySeen;
    ensureFavMaps(catalog);
    syncFavoriteMealsFromTemplates(false);
    saveLocalCatalog();
  }
  function rememberBase(st) {
    catBase = catalogState(st); catBaseKnown = true;
    storeCat(LS_CAT_BASE, catBase);
  }
  function scheduleCatalogRetry() {
    if (catRetry || coachMode()) return;
    catRetry = setTimeout(function () {
      catRetry = null;
      if (catalog && token()) refreshCatalog();
      else if (catalog && (!catMigrated || catPending)) scheduleCatalogRetry();
    }, 15000);
  }
  var catServerUpdatedAt = null;
  var catServerRaw = null;

  function serverCatalogUpdatedAt(d) {
    if (!d) return null;
    if (d.catalog && Array.isArray(d.catalog.foods)) return d.catalog.updatedAt || d.updatedAt || null;
    return d.updatedAt || null;
  }
  function readServerCatalog(d) {
    var decoded = decodeCatalog(d);
    catServerUpdatedAt = serverCatalogUpdatedAt(d);
    catServerRaw = clone(d.catalog && Array.isArray(d.catalog.foods) ? d.catalog : d);
    return decoded;
  }

  // Conserve la représentation serveur des aliments et modèles qui n'ont pas changé.
  function encodeFullCatalog(c) {
    if (!c || !Array.isArray(c.foods) || !c.foods.length || !Array.isArray(c.templates) ||
        !c.mealFavorites || !catServerRaw || !catServerUpdatedAt || !catServerRaw.foods || !catServerRaw.foods.length) {
      throw new Error("catalogue complet indisponible");
    }
    var full = catalogState(c);
    var body = encodeCatalog(full);
    var raw = catServerRaw;
    var originals = Object.create(null);
    raw.foods.forEach(function (f) { if (f && f.id) originals[String(f.id)] = f; });

    function withoutMeta(f) {
      var o = clone(f);
      if (Array.isArray(o.aliases)) o.aliases = o.aliases.filter(function (a) { return !(typeof a === "string" && a.indexOf(META_CAT) === 0); });
      return o;
    }
    function findMeta(foods) {
      for (var i = 0; i < (foods || []).length; i++) {
        var aliases = (foods[i] && foods[i].aliases) || [];
        for (var j = 0; j < aliases.length; j++) {
          var a = aliases[j];
          if (typeof a === "string" && a.indexOf(META_CAT) === 0) return { food: String(foods[i].id), index: j, value: a };
        }
      }
      return null;
    }
    var oldMeta = findMeta(raw.foods);
    var newMeta = findMeta(body.foods);
    var metaValue = newMeta ? newMeta.value : null;
    if (oldMeta && newMeta) {
      try {
        if (sameCat(JSON.parse(oldMeta.value.slice(META_CAT.length)), JSON.parse(newMeta.value.slice(META_CAT.length)))) metaValue = oldMeta.value;
      } catch (e) {}
    }
    body.foods = body.foods.map(function (f) {
      var original = originals[String(f.id)];
      if (!original) return withoutMeta(f);
      try {
        var decoded = decodeCatalog({ foods: [withoutMeta(original)], mealFavorites: {}, favoriteMeals: {} }).foods[0];
        if (decoded && sameCat(withoutMeta(foodToApi(decoded)), withoutMeta(f))) {
          var kept = withoutMeta(original);
          if (decoded.id === "chocolat_noir_excellence_90" && !(num(decoded.servingGrams) > 0)) return foodToApi(decoded);
          return kept;
        }
      } catch (e) {}
      return withoutMeta(f);
    });
    if (metaValue) {
      var first = body.foods[0];
      first.aliases = first.aliases || [];
      if (oldMeta && oldMeta.food === String(first.id) && oldMeta.index <= first.aliases.length) first.aliases.splice(oldMeta.index, 0, metaValue);
      else first.aliases.push(metaValue);
    }
    // Les autres champs de premier niveau du serveur restent présents dans le catalogue complet.
    Object.keys(raw).forEach(function (k) {
      if (k !== "ok" && k !== "error" && k !== "updatedAt" && k !== "baseUpdatedAt" && !Object.prototype.hasOwnProperty.call(body, k)) body[k] = clone(raw[k]);
    });
    body.favoriteMeals = body.favoriteMeals || {};
    try {
      var originalEncoded = encodeCatalog(catalogState(decodeCatalog(raw)));
      SLOTS.forEach(function (sl) {
        var api = SLOT_TO_API[sl.key];
        if (raw.favoriteMeals && Array.isArray(raw.favoriteMeals[api]) && sameCat(originalEncoded.favoriteMeals[api], body.favoriteMeals[api])) {
          body.favoriteMeals[api] = clone(raw.favoriteMeals[api]);
        }
      });
    } catch (e) {}
    body.baseUpdatedAt = catServerUpdatedAt;
    return body;
  }

  function catalogRequest(method, body) {
    var t = token();
    if (!t) return Promise.reject(new Error("jeton API absent"));
    if (method === "PUT") {
      if (!body || !Array.isArray(body.foods) || !body.foods.length || !Array.isArray(body.templates) ||
          !body.mealFavorites || !body.favoriteMeals || !catServerUpdatedAt) {
        return Promise.reject(new Error("catalogue complet indisponible"));
      }
      body = clone(body);
      body.baseUpdatedAt = catServerUpdatedAt;
    }
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    var opts = { method: method, cache: "no-store", headers: { "Authorization": "Bearer " + t } };
    if (ctl) opts.signal = ctl.signal;
    if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(API_BASE + "/api/nutrition/catalog", opts).then(function (r) {
      if (method === "PUT" && r.status === 409) {
        return r.json().catch(function () { return null; }).then(function (data) {
          var err = new Error("HTTP 409");
          err.status = 409;
          err.data = data;
          throw err;
        });
      }
      if (!r.ok) {
        var err = new Error("HTTP " + r.status);
        err.status = r.status;
        throw err;
      }
      return r.json();
    }).finally(function () { if (timer) clearTimeout(timer); });
  }

  async function conflictServerCatalog(err) {
    var d = err && err.data;
    if (d) {
      try {
        var candidate = d.catalog && Array.isArray(d.catalog.foods) ? d.catalog : d;
        if (Array.isArray(candidate.foods) && Array.isArray(d.foods || (d.catalog && d.catalog.foods)) &&
            candidate.mealFavorites && candidate.favoriteMeals && serverCatalogUpdatedAt(d)) {
          return readServerCatalog(d);
        }
      } catch (e) {}
    }
    return readServerCatalog(await catalogRequest("GET"));
  }

  function storeWrittenCatalog(response, body) {
    var updated = serverCatalogUpdatedAt(response);
    catServerUpdatedAt = updated;
    var raw = response && response.catalog && Array.isArray(response.catalog.foods) ? response.catalog :
      response && Array.isArray(response.foods) ? response : body;
    catServerRaw = clone(raw);
    delete catServerRaw.baseUpdatedAt;
  }

  function catalogSyncMessage() {
    if (coachMode() || !catalog) return "";
    if (!token()) return "Pour afficher tes favoris et repas types du serveur, ajoute ton jeton API dans les réglages (⚙).";
    if (catSyncError) return catMigrated
      ? "Synchronisation indisponible. Tes favoris seront resynchronisés automatiquement."
      : "Impossible de lire tes favoris sur le serveur. Nouvelle tentative automatique…";
    if (!catMigrated) return "Chargement de tes favoris depuis le serveur…";
    return "";
  }
  function catalogSyncNotice() {
    var msg = catalogSyncMessage();
    if (!msg) return "";
    return '<div class="ne-sync" role="status"><span>' + esc(msg) + '</span>' +
      (token() && catSyncError ? '<button type="button" data-ne-catsync>Réessayer</button>' : '') + '</div>';
  }
  function refreshCatalogViews() {
    try {
      rerender();
      enhance();
      if (sheet && sheet.kind === "add" && sheet.view === "main" && !sheet.q) renderAdd();
    } catch (e) {}
  }

  function adoptConflictServer(server) {
    if (server.authority) {
      remoteAuthoritySeen = server.authority;
      storeCat(LS_CAT_AUTHORITY, server.authority);
    }
    applyCatalogState(catalogState(server));
    rememberBase(server);
    setCatPending(false);
    catSyncError = "";
    if (catRetry) { clearTimeout(catRetry); catRetry = null; }
    // Une synchronisation déjà en file ne doit pas renvoyer la modification abandonnée.
    if (catQueued) catQueued.force = false;
  }

  async function syncCatalogOnce(forceWrite) {
    if (!catalog || coachMode()) return false;
    if (!token()) { scheduleCatalogRetry(); return false; }
    try {
      var startRev = catRevision;
      var remote = readServerCatalog(await catalogRequest("GET"));
      var local = catalogState(catalog);
      var merged;
      var adopting = !catMigrated;
      var remoteAuthority = remote.authority || null;
      if (remoteAuthority) remoteAuthoritySeen = remoteAuthority;
      var seenAuthority = null;
      try { seenAuthority = localStorage.getItem(LS_CAT_AUTHORITY); } catch (e) {}
      if (remoteAuthority && remoteAuthority !== seenAuthority) adopting = true;

      if (adopting) {
        if (remote.blank) throw new Error("catalogue serveur vide");
        // La première lecture de cette version reprend exactement le serveur, sans rien lui envoyer.
        try {
          if (!catMigrated) localStorage.setItem("vfc_botty_nutrition_catalog_backup_v1425", JSON.stringify(catalogState(catalog)));
        } catch (e) {}
        merged = catalogState(remote);
      } else if (!forceWrite && !catPending && startRev === catRevision) {
        // Une actualisation sans modification locale prend toujours la version du serveur.
        merged = remote.blank ? local : catalogState(remote);
      } else {
        merged = remote.blank ? local : mergeState3(catBaseKnown ? catBase : remote, local, remote, true, true);
      }
      if (!merged.authority && remoteAuthority) merged.authority = remoteAuthority;
      merged.quickMeal = cleanQuick(merged);

      var beforeLocal = stable(local);
      var beforeNotice = catalogSyncMessage();
      var beforeMigrated = catMigrated;
      var needsWrite = !adopting && (forceWrite || catPending);
      delete catalog.legacyCatalogChanges;
      applyCatalogState(merged);
      catSyncError = "";

      if (adopting) {
        catMigrated = true;
        preMigrationCatalog = null;
        rememberBase(remote);
        setCatPending(false);
        storeCat(LS_CAT_MIGRATION, "1");
        if (remoteAuthority) storeCat(LS_CAT_AUTHORITY, remoteAuthority);
      } else if (needsWrite && merged.foods.length) {
        if (remote.blank) throw new Error("catalogue serveur vide");
        var sent = clone(merged);
        var rev = catRevision;
        setCatPending(true);
        var body = encodeFullCatalog(sent);
        var response;
        try {
          response = await catalogRequest("PUT", body);
        } catch (conflict) {
          if (!conflict || conflict.status !== 409) throw conflict;
          var latest = null, latestRaw = null;
          var initialRaw = clone(catServerRaw);
          try {
            latest = await conflictServerCatalog(conflict);
            latestRaw = clone(catServerRaw);
            if (latest.blank) throw new Error("catalogue serveur vide");

            if (latest.authority && latest.authority !== (remote.authority || null)) {
              adoptConflictServer(latest);
              toast("Le catalogue a été restauré sur le serveur. Ta modification n’a pas été enregistrée.", 4500);
              refreshCatalogViews();
              return false;
            }

            // Réappliquer seulement les changements locaux sur le catalogue actuel du serveur.
            var localNow = catRevision !== rev ? catalogState(catalog) : sent;
            sent = mergeState3(catalogState(remote), localNow, latest, true, true);
            sent.authority = latest.authority || remote.authority || null;
            sent.quickMeal = cleanQuick(sent);
            rev = catRevision;
            applyCatalogState(sent);
            body = encodeFullCatalog(sent);
            response = await catalogRequest("PUT", body);
          } catch (retryError) {
            // Un seul nouvel essai : en cas d'échec, garder exclusivement les données du serveur.
            var serverAfter = null;
            if (retryError && retryError.status === 409) {
              try { serverAfter = await conflictServerCatalog(retryError); } catch (e) {}
            }
            if (!serverAfter) {
              try { serverAfter = readServerCatalog(await catalogRequest("GET")); } catch (e) {}
            }
            if (!serverAfter) {
              serverAfter = latest || remote;
              catServerRaw = clone(latestRaw || initialRaw);
              catServerUpdatedAt = serverCatalogUpdatedAt(catServerRaw);
            }
            adoptConflictServer(serverAfter);
            toast("Modification non enregistrée : le catalogue a changé ou le serveur est indisponible. Les données du serveur ont été conservées.", 5000);
            refreshCatalogViews();
            return false;
          }
        }
        storeWrittenCatalog(response, body);
        // Réappliquer les modifications faites pendant l'envoi.
        if (catRevision !== rev) {
          var after = mergeState3(sent, catalogState(catalog), sent, true, true);
          rememberBase(sent);
          applyCatalogState(after);
          setCatPending(true);
        } else {
          rememberBase(sent);
          setCatPending(false);
        }
      } else {
        rememberBase(remote.blank ? merged : remote);
        setCatPending(false);
      }
      if (beforeMigrated !== catMigrated || beforeNotice !== catalogSyncMessage() || !sameCat(beforeLocal, stable(catalogState(catalog)))) refreshCatalogViews();
      return true;
    } catch (e) {
      var previousNotice = catalogSyncMessage();
      catSyncError = String(e && e.message || e || "erreur");
      scheduleCatalogRetry();
      if (previousNotice !== catalogSyncMessage()) refreshCatalogViews();
      return false;
    }
  }
    function enqueueCatalog(forceWrite) {
    // Une seule synchronisation en attente suffit : elle enverra l'état le plus récent.
    if (catQueued) { catQueued.force = catQueued.force || !!forceWrite; return catQueued.promise; }
    var job = { force: !!forceWrite, promise: null };
    job.promise = catChain.catch(function () { return false; }).then(function () {
      if (catQueued === job) catQueued = null;
      return syncCatalogOnce(job.force);
    });
    catQueued = job;
    catChain = job.promise;
    return job.promise;
  }
  function pushCatalog() { return enqueueCatalog(true); }
  function refreshCatalog() {
    if (!catalog) return initCatalog();
    return enqueueCatalog(false);
  }
  function persistCatalog() {
    if (!catMigrated) {
      if (preMigrationCatalog) applyCatalogState(preMigrationCatalog);
      setTimeout(function () {
        toast(token() ? "Modification non enregistrée : attends la synchronisation avec le serveur." : "Modification non enregistrée : connecte-toi à VFC Botty (⚙).", 4500);
        refreshCatalogViews();
      }, 0);
      if (token()) refreshCatalog();
      return;
    }
    catalog.quickMeal = cleanQuick(catalog);
    catalog.updatedAt = new Date().toISOString();
    var currentIds = {};
    (catalog.templates || []).forEach(function (t) { currentIds[t.id] = true; });
    if (catBase && Array.isArray(catalog.templates)) {
      catalog.deletedTemplates = (catalog.deletedTemplates || []).filter(function (id) { return !currentIds[id]; });
      (catBase.templates || []).forEach(function (t) {
        if (!currentIds[t.id] && catalog.deletedTemplates.indexOf(t.id) < 0) catalog.deletedTemplates.push(t.id);
      });
    }
    saveLocalCatalog();
    catRevision++;
    setCatPending(true);
    if (!coachMode()) pushCatalog();
  }
  function initCatalog() {
    if (catalogReady) return catalogReady;
    catalogReady = fetch("./nutrition-catalog.json?v=1.4.25", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (seed) {
        var local = loadLocalCatalog();
        seedCatalog = seed ? clone(seed) : null;
        if (seedCatalog) {
          ensureFavMaps(seedCatalog);
          catalog = clone(seedCatalog);
          migrateTemplates();
          seedCatalog = clone(catalog);
        }
        var localEmpty = !local || ((!local.foods || !local.foods.length) && (!local.templates || !local.templates.length));
        catalog = ensureFavMaps(seed ? clone(seed) : { foods: [], presets: {} });
        if (local && !localEmpty) mergeCatalog(catalog, local);
        migrateTemplates();
        if (!catMigrated) preMigrationCatalog = catalogState(catalog);
        var savedBase = readCat(LS_CAT_BASE);
        if (savedBase && local && !localEmpty) { catBase = savedBase; catBaseKnown = true; }
        catPending = !!readCat(LS_CAT_PENDING);
        if (local && !localEmpty && !savedBase && local.updatedAt) {
          // Sauvegardes faites par les versions précédentes, dont l'envoi au serveur a pu échouer.
          catalog.legacyCatalogChanges = true;
          setCatPending(true);
        }
        if (!token() || coachMode()) { if (!coachMode()) scheduleCatalogRetry(); return catalog; }
        return enqueueCatalog(false).then(function () { return catalog; });
      });
    return catalogReady;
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
    if (!(n > 1) || /(s|x|z)$/.test(unit)) return unit;
    if (/(eau|eu|au)$/.test(unit)) return unit + "x";
    if (/al$/.test(unit) && unit !== "bal") return unit.slice(0, -2) + "aux";
    return unit + "s";
  }
  function fmtAmount(a) {
    if (Math.abs(a - Math.round(a)) < 1e-9) return frNum(a, 0);
    if (Math.abs(a * 10 - Math.round(a * 10)) < 1e-6) return frNum(a, 1);
    return frNum(a, 2);
  }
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
  /* ---------------- v1.4.34 : portions à la pièce (servingGrams / servingLabel) ---------------- */
  var SERVING_DEFAULTS = { chocolat_noir_excellence_90: { servingGrams: 10, servingLabel: "Carré" } };
  var PIECE_WORDS = ["biscuit", "carre", "galette", "tranche", "pot", "barre", "sachet"];
  function capFirst(s) { s = String(s || "").trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function pieceLabelOf(food) {
    var l = food && food.servingLabel ? String(food.servingLabel).trim() : "";
    if (!l && food && food.kind === "unit" && food.unit && food.unit !== "unité") l = String(food.unit);
    return capFirst(l || "Pièce");
  }
  function servingOf(food) {
    if (!food) return null;
    var g = num(food.servingGrams), label = food.servingLabel;
    if (!(g > 0) && SERVING_DEFAULTS[food.id]) { g = SERVING_DEFAULTS[food.id].servingGrams; label = label || SERVING_DEFAULTS[food.id].servingLabel; }
    if (!(g > 0)) return null;
    if (food.kind === "portion") return null;
    return { grams: g, label: capFirst(label || (food.kind === "unit" && food.unit && food.unit !== "unité" ? food.unit : "Pièce")) };
  }
  function isPieceFood(food) { return !!food && food.kind === "unit"; }
  function piecePromptNeeded(food) {
    return isPieceFood(food) && !servingOf(food) && !food.servingPromptDone;
  }
  // Quantité affichée <-> quantité native de l'aliment
  function altMode(food, mode) {
    var sv = servingOf(food);
    if (!sv) return false;
    return isPieceFood(food) ? mode === "g" : mode === "piece";
  }
  function toDisplay(food, nativeAmount, mode) {
    var sv = servingOf(food);
    if (!sv || !altMode(food, mode)) return nativeAmount;
    return isPieceFood(food) ? nativeAmount * sv.grams : nativeAmount / sv.grams;
  }
  function toNative(food, displayAmount, mode) {
    var sv = servingOf(food);
    if (!sv || !altMode(food, mode)) return displayAmount;
    return isPieceFood(food) ? displayAmount / sv.grams : displayAmount * sv.grams;
  }
  function pieceDe(label) {
    var w = String(label || "").toLowerCase();
    var fem = /^(galette|tranche|barre|portion|unité|unite|pièce|piece|part|boule|cuillère|cuillere|tasse|boîte|boite)$/;
    if (fem.test(w) || /(ette|tion|sion)$/.test(w)) return "d’une";
    return "d’un";
  }
  function pieceWord(label, n) { return plural(String(label || "Pièce").toLowerCase(), n); }
  function displayUnitText(food, mode, displayAmount) {
    if (altMode(food, mode)) {
      if (isPieceFood(food)) return food.unit === "ml" ? "ml" : "g";
      return pieceWord(servingOf(food).label, displayAmount);
    }
    if (food.kind === "weight") return food.unit || "g";
    if (food.kind === "portion") return "portion" + (displayAmount > 1 ? "s" : "");
    if (servingOf(food)) return pieceWord(servingOf(food).label, displayAmount);
    return plural(food.unit || "unité", displayAmount);
  }
  function displayQtyLabel(food, nativeAmount, mode) {
    var d = toDisplay(food, nativeAmount, mode);
    if (!servingOf(food)) return qtyLabel(food, nativeAmount);
    return fmtAmount(Math.round(d * 10) / 10) + " " + displayUnitText(food, mode, d);
  }
  function displayStep(food, mode) {
    if (altMode(food, mode)) return isPieceFood(food) ? 10 : 1;
    return stepOf(food);
  }
  // Unité enregistrée d'une entrée : « 20 g » sur un aliment à la pièce, « 2 biscuits » sur un aliment au poids.
  function loggedMode(food, qty) {
    var sv = servingOf(food);
    if (!sv || !qty) return null;
    var q = parseQty(qty);
    if (q.amount == null || !q.unit) return null;
    var u = norm(q.unit);
    if (isPieceFood(food)) return (u === "g" || u === "ml") ? "g" : "piece";
    if (food.kind === "weight") {
      if (u === "g" || u === "ml") return "g";
      var lab = norm(sv.label);
      if (u.replace(/s$/, "") === lab.replace(/s$/, "") || u === "piece" || u === "pieces") return "piece";
    }
    return null;
  }
  function loggedNativeAmount(food, qty) {
    var q = parseQty(qty);
    var mode = loggedMode(food, qty);
    if (q.amount == null) return null;
    if (mode && altMode(food, mode)) return toNative(food, q.amount, mode);
    return q.amount;
  }
  function offServing(p) {
    var sq = num(p && p.serving_quantity);
    if (!(sq > 0)) return null;
    var su = String(p.serving_quantity_unit || "").trim().toLowerCase();
    if (su && su !== "g" && su !== "gr" && su !== "grammes") return null;
    var size = norm(p.serving_size || "");
    if (!size) return null;
    var found = null;
    PIECE_WORDS.forEach(function (w) { if (!found && new RegExp("(^| )" + w + "s?( |$)").test(size)) found = w; });
    if (!found) return null;
    var m = String(p.serving_size || "").replace(",", ".").match(/^\s*(\d+(?:\.\d+)?)\s*(?:x\s*)?/);
    var count = m ? Number(m[1]) : 1;
    if (!(count > 0)) count = 1;
    var grams = sq / count;
    if (!(grams > 0)) return null;
    var label = { biscuit: "Biscuit", carre: "Carré", galette: "Galette", tranche: "Tranche", pot: "Pot", barre: "Barre", sachet: "Sachet" }[found];
    return { servingGrams: Math.round(grams * 100) / 100, servingLabel: label };
  }
  function applyServingFields(food, src) {
    if (!food || !src) return food;
    var g = num(src.servingGrams);
    if (g > 0) {
      food.servingGrams = g;
      if (src.servingLabel) food.servingLabel = capFirst(src.servingLabel);
    }
    return food;
  }
  function mealToPhrase(slot) {
    return ({ breakfast: "au petit-déjeuner", lunch: "au déjeuner", day: "à l’encas journée", dinner: "au dîner", evening: "à l’encas du soir" })[slot] || ("au " + slotOf(slot).add.toLowerCase());
  }
  function favOfPhrase(slot) {
    return ({ breakfast: "du petit-déjeuner", lunch: "du déjeuner", day: "de l’encas journée", dinner: "du dîner", evening: "de l’encas du soir" })[slot] || ("du " + slotOf(slot).add.toLowerCase());
  }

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
      n[k] = items.length ? items.reduce(function (s, it) { return s + (num(it[k]) || 0); }, 0) : 0;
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
  var dayWriteChain = Promise.resolve();
  var quietDayToast = false;
  function pushDay(date, n) {
    // Copie locale seulement en attendant / en cas d’échec de l’API ; une fois VFC Botty à jour, la copie locale est retirée
    // pour ne jamais masquer un repas enregistré ensuite côté serveur.
    saveLocalDay(date, n);
    var t = token();
    if (!t) { toast("Enregistré sur cet appareil. Ajoute le jeton API (⚙) pour synchroniser VFC Botty.", 4500); return Promise.resolve(false); }
    var body = { date: date, calories: n.calories, protein: n.protein, carbs: n.carbs, fat: n.fat, meals: clone(n.meals), daySnacks: clone(n.meals.daySnacks || []), eveningSnacks: clone(n.meals.eveningSnacks || []) };
    var dayItems = [].concat(body.meals.breakfast || [], body.meals.lunch || [], body.meals.dinner || [], body.daySnacks || [], body.eveningSnacks || []);
    if (!dayItems.length && Array.isArray(body.meals.snacks)) dayItems = body.meals.snacks;
    if (!dayItems.length) {
      ["calories", "protein", "carbs", "fat"].forEach(function (k) { body[k] = 0; });
    }
    ["burned", "burnedResting", "burnedActive", "burnedUpdatedAt"].forEach(function (k) { if (n[k] !== undefined) body[k] = n[k]; });
    // v1.4.34 : les écritures rapprochées partent l'une après l'autre, dans l'ordre.
    var quiet = quietDayToast;
    var send = function () { return fetch(API_BASE + "/api/nutrition", { method: "POST", cache: "no-store", headers: { "Authorization": "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) {
        if (r.ok) { clearLocalDay(date); if (!quiet) toast("Enregistré dans VFC Botty ✓", 2600); return true; }
        toast("Enregistré sur cet appareil — synchro VFC Botty refusée (HTTP " + r.status + ").", 4500); return false;
      })
      .catch(function () { toast("Enregistré sur cet appareil — VFC Botty injoignable pour l’instant.", 4500); return false; }); };
    var queued = dayWriteChain.then(send, send);
    dayWriteChain = queued.catch(function () { return false; });
    return queued;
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

  /* ---------------- v1.4.21 : repas types éditables ---------------- */
  var SLOT_CHIP = { breakfast: "Petit-déj", lunch: "Déjeuner", day: "En-cas journée", dinner: "Dîner", evening: "En-cas soir" };
  function aliasSlot(k) { return k === "daySnacks" ? "day" : k === "eveningSnacks" ? "evening" : k; }
  function migrateTemplates() {
    if (!catalog) return;
    if (catalog.templatesMigrated && Array.isArray(catalog.templates)) { syncFavoriteMealsFromTemplates(false); return; }
    if (Array.isArray(catalog.templates) && catalog.templates.length) { catalog.templatesMigrated = true; syncFavoriteMealsFromTemplates(false); return; }
    var map = {}, order = [];
    function add(fm, slot) {
      if (!fm || !(fm.name || fm.label)) return;
      var id = fm.id || (fm.preset ? "preset_" + fm.preset : "tpl_" + slug(fm.name));
      var key = fm.preset ? "preset:" + fm.preset : "id:" + id;
      // même repas présent dans plusieurs créneaux (ex. Poulet · Pâtes · Légumes au déjeuner et au dîner) → un seul modèle
      if (!map[key]) {
        var same = order.filter(function (k) { return norm(map[k].name) === norm(fm.name || fm.label); })[0];
        if (same) key = same;
      }
      if (!map[key]) { map[key] = { id: id, name: fm.name || fm.label, items: clone(fm.items || []), slots: [], preset: fm.preset || undefined }; order.push(key); }
      if (slot && map[key].slots.indexOf(slot) < 0) map[key].slots.push(slot);
    }
    [seedCatalog && seedCatalog.favoriteMeals, catalog.favoriteMeals].forEach(function (fm) {
      if (!fm) return;
      Object.keys(fm).forEach(function (k) { var slot = aliasSlot(k); if (!SLOTS.some(function (x) { return x.key === slot; })) return; (fm[k] || []).forEach(function (m) { add(m, slot); }); });
    });
    var presets = Object.assign({}, (seedCatalog && seedCatalog.presets) || {}, catalog.presets || {});
    Object.keys(presets).forEach(function (k) {
      var p = presets[k]; if (!p) return;
      var found = order.some(function (key) { return map[key].preset === k; });
      if (!found) add({ id: "preset_" + k, preset: k, name: p.label, items: p.items }, k === "pti_dej" ? "breakfast" : k === "encas_soir" ? "evening" : null);
    });
    catalog.templates = order.map(function (k) { return map[k]; });
    catalog.templatesMigrated = true;
    syncFavoriteMealsFromTemplates(false);
  }
  function templates() { if (!catalog) return []; if (!Array.isArray(catalog.templates)) migrateTemplates(); return catalog.templates || []; }
  function templateById(id) {
    var list = templates();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    // anciens identifiants de presets
    if (id && id.indexOf("preset_") === 0) { var pk = id.slice(7); for (var j = 0; j < list.length; j++) if (list[j].preset === pk) return list[j]; }
    return null;
  }
  function syncFavoriteMealsFromTemplates(touch) {
    if (!Array.isArray(catalog.templates)) return;
    var fm = {};
    SLOTS.forEach(function (sl) { fm[sl.key] = []; });
    catalog.templates.forEach(function (t) {
      (t.slots || []).forEach(function (slot) {
        slot = aliasSlot(slot);
        if (!fm[slot]) return;
        var o = { id: t.id, name: t.name, items: clone(t.items || []), totals: totalsOf(t.items || []) };
        if (t.preset) o.preset = t.preset;
        fm[slot].push(o);
      });
    });
    catalog.favoriteMeals = fm;
    if (touch) catalog.templatesUpdatedAt = new Date().toISOString();
  }
  function syncPresetsFromTemplates() {
    (catalog.templates || []).forEach(function (t) {
      if (t.preset && catalog.presets && catalog.presets[t.preset]) {
        catalog.presets[t.preset].items = clone(t.items || []);
        catalog.presets[t.preset].totals = totalsOf(t.items || []);
      }
    });
  }

  /* éléments éditables d'un repas type : quantité + valeurs de référence pour recalculer en direct */
  function draftFromLogged(it) {
    var q = parseQty(it.qty);
    var amount = q.amount != null && q.amount > 0 ? q.amount : 1;
    var unit = q.unit || "";
    if (/x\s*100/i.test(it.qty || "")) unit = "g";
    if (!unit && q.amount == null) unit = "";
    return { name: it.name, food: it.food || null, amount: amount, unit: unit, baseAmount: amount, qty: it.qty || "",
      base: { calories: num(it.calories) || 0, protein: num(it.protein) || 0, carbs: num(it.carbs) || 0, fat: num(it.fat) || 0 } };
  }
  function draftFromFood(food, amount, qtyMode) {
    if (amount == null) amount = food.defaultAmount != null ? food.defaultAmount : (food.kind === "weight" ? 100 : 1);
    var m = computeMacros(food, amount);
    var unit = food.kind === "weight" ? (food.unit || "g") : food.kind === "portion" ? "portion" : (food.unit || "unité");
    var draft = { name: food.name, food: food.id || null, amount: amount, unit: unit, baseAmount: amount, qty: qtyLabel(food, amount), base: { calories: m.calories || 0, protein: m.protein || 0, carbs: m.carbs || 0, fat: m.fat || 0 }, foodObj: food.source && food.source !== "perso" ? clone(food) : null };
    if (qtyMode && servingOf(food)) { draft.qtyMode = qtyMode; draft.qty = savedQtyLabel(food, amount, qtyMode); }
    return draft;
  }
  function draftFromAi(it) {
    var m = aiItemMacros(it);
    var g = num(it.grams);
    if (g == null || !(g > 0)) g = 100;
    return { name: it.name, food: null, amount: g, unit: "g", baseAmount: g, qty: fmtAmount(g) + " g", base: { calories: m.calories, protein: m.protein, carbs: m.carbs, fat: m.fat } };
  }
  function draftMacros(d) {
    var f = d.baseAmount > 0 ? d.amount / d.baseAmount : 1;
    function c(k) { var v = (num(d.base[k]) || 0) * f; return Math.round(v * 10) / 10; }
    return { calories: c("calories"), protein: c("protein"), carbs: c("carbs"), fat: c("fat") };
  }
  function draftUnitLabel(d) {
    if (!d.unit) return "";
    if (d.unit === "g" || d.unit === "ml") return d.unit;
    // Affichage uniquement : retrouver le singulier d’une unité enregistrée au pluriel.
    var unit = d.unit;
    var candidates = ["portion", "biscuit", "carré", "galette", "tranche", "pot", "barre", "sachet"];
    var f = (d.food && foodById(d.food)) || d.foodObj;
    if (f) {
      if (f.unit && f.unit !== "unit" && f.unit !== "g" && f.unit !== "ml") candidates.push(String(f.unit));
      var sv = servingOf(f);
      if (sv) candidates.push(pieceWord(sv.label, 1));
    }
    for (var i = 0; i < candidates.length; i++) {
      var base = candidates[i].toLowerCase();
      if (String(unit).toLowerCase() === base || String(unit).toLowerCase() === plural(base, 2)) {
        unit = String(unit).toLowerCase() === base ? unit : base;
        break;
      }
    }
    return plural(unit, d.amount);
  }
  function draftToLogged(d) {
    var m = draftMacros(d);
    var qty;
    var qf = d.qtyMode && d.food ? (foodById(d.food) || d.foodObj) : null;
    if (d.qty && Math.abs(d.amount - d.baseAmount) < 1e-6) qty = d.qty;
    else if (qf && servingOf(qf)) qty = savedQtyLabel(qf, d.amount, d.qtyMode);
    else if (d.unit === "g" || d.unit === "ml") qty = fmtAmount(d.amount) + " " + d.unit;
    else if (d.unit === "portion") qty = d.amount === 1 ? "1 portion" : fmtAmount(d.amount) + " portions";
    else if (d.unit) qty = fmtAmount(d.amount) + " " + plural(d.unit, d.amount);
    else qty = fmtAmount(d.amount);
    var o = { name: d.name, qty: qty, calories: Math.round(m.calories), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) };
    if (d.food) o.food = d.food;
    return o;
  }
  function draftStep(d) { return d.unit === "g" || d.unit === "ml" ? 10 : d.unit === "portion" ? 0.5 : 1; }
  function draftTotals(items) {
    var t = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    (items || []).forEach(function (d) { var m = draftMacros(d); ["calories", "protein", "carbs", "fat"].forEach(function (k) { t[k] += m[k]; }); });
    return t;
  }

  function openTemplate(id, slot) {
    if (slot && !sheet) sheet = { kind: "add", view: "main", slot: slot, tab: "types", q: "", results: null, searching: false, ai: { text: "", result: null, busy: false, error: "" }, custom: null, date: currentDate() };
    var t = templateById(id);
    if (!t || !sheet) return;
    sheet.view = "template";
    sheet.tpl = { id: t.id, isNew: false, name: t.name, slots: (t.slots || []).map(aliasSlot), items: (t.items || []).map(draftFromLogged), confirmDelete: false, tool: "search", dirty: false, quick: quickMap(catalog.quickMeal)[SLOT_TO_API[sheet.slot]] === t.id, quickChanged: false };
    sheet.q = ""; sheet.results = null; sheet.barcodeResult = null; sheet.searchError = "";
    sheet.ai = { text: "", result: null, busy: false, error: "" };
    renderAdd();
    var b = document.querySelector("#neSheetBack .ne-body"); if (b) b.scrollTop = 0;
  }
  function openNewTemplate() {
    if (!sheet) return;
    sheet.view = "new";
    sheet.tpl = { id: null, isNew: true, name: "", slots: [sheet.slot], items: [], confirmDelete: false, tool: "search", dirty: false };
    sheet.q = ""; sheet.results = null; sheet.barcodeResult = null; sheet.searchError = "";
    sheet.ai = { text: "", result: null, busy: false, error: "" };
    renderAdd();
  }
  function leaveTemplateView() {
    if (!sheet) return;
    if (sheet.tpl && sheet.tpl.fromNutrition) { closeSheet(); return; }
    stopAiPoll();
    sheet.view = "main";
    sheet.tpl = null;
    sheet.q = ""; sheet.results = null; sheet.barcodeResult = null; sheet.searchError = "";
    sheet.ai = { text: "", result: null, busy: false, error: "" };
    renderAdd();
  }
  function inTemplate() { return !!(sheet && sheet.kind === "add" && sheet.tpl && (sheet.view === "template" || sheet.view === "new")); }
  function templateAddDraft(d) {
    if (!inTemplate()) return;
    sheet.tpl.items.push(d);
    sheet.tpl.dirty = true;
  }
  function readTemplateName() {
    var inp = document.getElementById("neTplName");
    if (inp && sheet && sheet.tpl) sheet.tpl.name = inp.value;
  }

  function tplItemHtml(d, i) {
    var m = draftMacros(d);
    return '<div class="ne-titem" data-ne-titem="' + i + '"><div class="ne-titem-row">' +
      '<div class="ne-titem-main"><div class="ne-titem-name">' + esc(shortName({ id: d.food || "", name: d.name })) + '</div>' +
      '<div class="ne-titem-macros"><b class="k" data-ne-tk="' + i + '">' + frNum(m.calories, 0) + ' kcal</b><span class="p" data-ne-tp="' + i + '">P ' + frNum(m.protein, 1) + '</span><span class="g" data-ne-tg="' + i + '">G ' + frNum(m.carbs, 1) + '</span><span class="l" data-ne-tl="' + i + '">L ' + frNum(m.fat, 1) + '</span></div></div>' +
      '<div class="ne-tqty"><button type="button" data-ne-tstep="-1" data-i="' + i + '" aria-label="Diminuer">−</button>' +
      '<label><input type="text" inputmode="decimal" data-ne-tqty="' + i + '" value="' + esc(fmtAmount(d.amount)) + '" aria-label="Quantité de ' + esc(d.name) + '"><span>' + esc(draftUnitLabel(d)) + '</span></label>' +
      '<button type="button" data-ne-tstep="1" data-i="' + i + '" aria-label="Augmenter">+</button></div>' +
      '<button type="button" class="ne-tx" data-ne-tremove="' + i + '" aria-label="Retirer ' + esc(d.name) + '">×</button></div>' +
      '<button type="button" class="ne-tswipe-del" data-ne-tremove="' + i + '" tabindex="-1">Retirer</button></div>';
  }
  function tplTotalsHtml() {
    var t = draftTotals(sheet.tpl.items);
    var n = sheet.tpl.items.length;
    return '<span>' + n + " aliment" + (n > 1 ? "s" : "") + '</span><span>Total : <b>' + frNum(t.calories, 0) + ' kcal</b> · P ' + frNum(t.protein, 0) + ' · G ' + frNum(t.carbs, 0) + ' · L ' + frNum(t.fat, 0) + "</span>";
  }
  function refreshTplItem(i) {
    if (!inTemplate()) return;
    var d = sheet.tpl.items[i]; if (!d) return;
    var m = draftMacros(d);
    var set = function (a, txt) { var el = document.querySelector('#neSheetBack [data-ne-t' + a + '="' + i + '"]'); if (el) el.textContent = txt; };
    var unitEl = document.querySelector('#neSheetBack [data-ne-tqty="' + i + '"]');
    unitEl = unitEl && unitEl.parentElement ? unitEl.parentElement.querySelector("span") : null;
    if (unitEl) unitEl.textContent = draftUnitLabel(d);
    set("k", frNum(m.calories, 0) + " kcal"); set("p", "P " + frNum(m.protein, 1)); set("g", "G " + frNum(m.carbs, 1)); set("l", "L " + frNum(m.fat, 1));
    var tot = document.getElementById("neTplTotal"); if (tot) tot.innerHTML = tplTotalsHtml();
  }
  function setTplAmount(i, amount, syncInput) {
    if (!inTemplate()) return;
    var d = sheet.tpl.items[i];
    if (!d || amount == null || !(amount > 0)) return;
    d.amount = Math.round(amount * 10) / 10;
    sheet.tpl.dirty = true;
    if (syncInput) { var inp = document.querySelector('#neSheetBack [data-ne-tqty="' + i + '"]'); if (inp) inp.value = fmtAmount(d.amount); }
    refreshTplItem(i);
  }
  function slotChipsHtml() {
    return '<div class="ne-slots" role="group" aria-label="Favori pour">' + SLOTS.map(function (sl) {
      var on = sheet.tpl.slots.indexOf(sl.key) >= 0;
      return '<button type="button" class="ne-slotchip' + (on ? " on" : "") + '" data-ne-tslot="' + sl.key + '" aria-pressed="' + (on ? "true" : "false") + '">' + (on ? "★ " : "☆ ") + esc(SLOT_CHIP[sl.key]) + "</button>";
    }).join("") + "</div>";
  }
  function templateHtml() {
    var tp = sheet.tpl, s = slotOf(sheet.slot);
    var html = '<div class="ne-top ne-tpltop"><button type="button" class="ne-backbtn" data-ne-tplback aria-label="Retour">‹</button>' +
      '<h3>' + (tp.isNew ? "Nouveau repas type" : "Repas type") + '</h3><button type="button" class="ne-x" data-ne-close aria-label="Fermer">×</button></div>' +
      '<div class="ne-body ne-tplbody">';
    html += '<label class="ne-tplname"><span>Nom</span><textarea id="neTplName" rows="1" placeholder="Ex. Galettes de riz · Compote" autocomplete="off">' + esc(tp.name) + '</textarea></label>';
    html += '<div class="ne-sec"><span>Favori pour</span><small>plusieurs créneaux possibles</small></div>' + slotChipsHtml();
    html += '<div class="ne-editor-quick">' + templateToggles(tp.slots.map(aliasSlot).indexOf(sheet.slot) >= 0, !!tp.quick, sheet.slot, 'data-ne-editorfav', 'data-ne-editorquick', tp.name || "ce repas") +
      '<div><b>' + esc(s.label) + '</b><span>' + (tp.quick ? 'Raccourci activé' : 'Raccourci quand le repas est vide') + ' · « Enregistrer le modèle » pour valider</span></div></div>';
    html += '<div class="ne-sec"><span>Aliments</span><small>glisse vers la gauche pour retirer</small></div>';
    html += '<div class="ne-tlist" id="neTplList">' + (tp.items.length ? tp.items.map(tplItemHtml).join("") : '<div class="ne-empty">Aucun aliment. Ajoute-en avec la recherche ou l’IA ci-dessous.</div>') + "</div>";
    html += '<div class="ne-ttotal" id="neTplTotal">' + tplTotalsHtml() + "</div>";
    html += '<div class="ne-sec"><span>Ajouter des aliments</span></div>';
    html += '<div class="ne-search"><span class="ne-mag" aria-hidden="true">⌕</span><input type="search" id="neSearch" placeholder="Rechercher un aliment…" value="' + esc(sheet.q) + '" autocomplete="off" enterkeyhint="search">' +
      '<button type="button" class="ne-barcode" data-ne-barcode aria-label="Scanner un code-barres">' + BARCODE_SVG + "</button></div>";
    var q = norm(sheet.q);
    if (q || sheet.barcodeResult || sheet.searching) {
      html += unifiedResultsHtml(true);
    } else {
      html += '<div class="ne-tabs ne-tpltools" role="tablist"><button type="button" role="tab" class="ne-tab' + (tp.tool !== "ia" ? " on" : "") + '" data-ne-tpltool="search">★ Favoris ' + esc(s.fav) + '</button>' +
        '<button type="button" role="tab" class="ne-tab ia' + (tp.tool === "ia" ? " on" : "") + '" data-ne-tpltool="ia">✨ IA</button></div>';
      if (tp.tool === "ia") html += aiCard(false);
      else {
        var favIds = catalog.mealFavorites[sheet.slot] || [];
        var favFoods = favIds.map(foodById).filter(Boolean);
        html += favFoods.length ? favFoods.map(function (f) { return foodRow(f, sheet.slot, { shortName: shortName(f) }); }).join("") : '<div class="ne-empty">Aucun aliment favori pour ce créneau. Utilise la recherche.</div>';
        html += '<div class="ne-sec"><span>Tous tes aliments habituels</span><small>' + catalog.foods.length + " aliments</small></div>";
        html += catalog.foods.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "fr"); }).map(function (f) { return foodRow(f, sheet.slot, { shortName: shortName(f) }); }).join("");
      }
    }
    html += "</div>";
    html += '<div class="ne-foot ne-tplfoot">';
    if (tp.confirmDelete) {
      html += '<div class="ne-confirm"><span>Supprimer « ' + esc(tp.name || "ce repas type") + ' » ?</span><div><button type="button" class="ne-cta ghost" data-ne-tpldelcancel>Annuler</button><button type="button" class="ne-cta danger solid" data-ne-tpldelok>Supprimer</button></div></div>';
    } else {
      html += '<button type="button" class="ne-cta" data-ne-tpladd' + (tp.items.length ? "" : " disabled") + ">Ajouter " + esc(mealToPhrase(sheet.slot)) + "</button>" +
        '<div class="ne-foot-row"><button type="button" class="ne-cta secondary" data-ne-tplsave>Enregistrer le modèle</button>' +
        (tp.isNew ? "" : '<button type="button" class="ne-cta danger" data-ne-tpldel>Supprimer</button>') + "</div>" +
        '<div class="ne-cap center">« Ajouter » ne modifie pas le modèle · « Enregistrer le modèle » sauvegarde nom, aliments et favoris</div>';
    }
    html += "</div>";
    return html;
  }
  function saveTemplate() {
    if (!inTemplate()) return;
    readTemplateName();
    var tp = sheet.tpl;
    var name = String(tp.name || "").trim();
    if (!name) { toast("Donne un nom au repas type."); var inp = document.getElementById("neTplName"); if (inp) inp.focus(); return; }
    var items = tp.items.map(draftToLogged);
    var list = templates();
    var t = tp.id ? templateById(tp.id) : null;
    if (!t) {
      t = { id: "tpl_" + slug(name) + "_" + Date.now().toString(36), name: name, items: items, slots: [] };
      list.push(t);
      tp.id = t.id;
    }
    t.name = name; t.items = items; t.slots = tp.slots.slice();
    catalog.quickMeal = quickMap(catalog.quickMeal);
    if (tp.quickChanged) {
      var qapi = SLOT_TO_API[sheet.slot];
      if (tp.quick && pinnedTo(t, sheet.slot)) catalog.quickMeal[qapi] = t.id;
      else if (!tp.quick && catalog.quickMeal[qapi] === t.id) catalog.quickMeal[qapi] = null;
    }
    if (!catMigrated) { persistCatalog(); leaveTemplateView(); return; }
    tp.quickChanged = false;
    tp.isNew = false; sheet.view = "template"; tp.dirty = false;
    syncFavoriteMealsFromTemplates(true);
    syncPresetsFromTemplates();
    persistCatalog();
    toast("Modèle enregistré ✓", 2200);
    renderAdd();
  }
  function deleteTemplate() {
    if (!inTemplate()) return;
    var id = sheet.tpl.id;
    catalog.templates = templates().filter(function (t) { return t.id !== id; });
    catalog.deletedTemplates = catalog.deletedTemplates || [];
    if (id && catalog.deletedTemplates.indexOf(id) < 0) catalog.deletedTemplates.push(id);
    syncFavoriteMealsFromTemplates(true);
    persistCatalog();
    toast("Repas type supprimé", 2000);
    leaveTemplateView();
    rerender();
  }
  function addTemplateToMeal() {
    if (!inTemplate()) return;
    if (!sheet.tpl.items.length) return;
    var items = sheet.tpl.items.map(draftToLogged);
    var slot = sheet.slot, date = sheet.date || currentDate();
    closeSheet();
    addItems(date, slot, items);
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
  function boltSvg(on, size) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 5 13.5h6L10 22l9-12h-6.2L13.5 2Z" fill="' + (on ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  }
  var BARCODE_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M7 8v8M10 8v8M12.5 8v8M15 8v8M17.5 8v8"/></svg>';

  var MEAL_ICONS = {
    breakfast: "<path d=\"M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Zm13 1h1.5a2.5 2.5 0 0 1 0 5H17M3 22h15M8 3v3m5-3v3\"/>",
    lunch: "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5\"/>",
    day: "<path d=\"M12 7c-3-3-8-1-8 4 0 5 3 10 5.5 10 1.2 0 1.5-.7 2.5-.7s1.3.7 2.5.7C17 21 20 16 20 11c0-5-5-7-8-4Z\"/><path d=\"M12 7c0-3 2-4 4-4\"/>",
    dinner: "<path d=\"M7 2v7m-3-7v5a3 3 0 0 0 6 0V2M7 9v13M18 22V2c-4 3-5 8-4 12h4\"/>",
    evening: "<path d=\"M20.5 14.5A8.7 8.7 0 0 1 9.5 3.5a8.7 8.7 0 1 0 11 11Z\"/>"
  };
  function mealIconSvg(key) {
    if (!MEAL_ICONS[key]) return "";
    return '<span class="ne-meal-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + MEAL_ICONS[key] + "</svg></span>";
  }

  /* ---------------- écran 1 : cartes repas ---------------- */
  var MEAL_FOLD_KEY = "vfc_botty_nutrition_meal_open_v1";
  var mealFoldMemory = {};
  function mealFoldState() {
    try {
      var raw = window.sessionStorage.getItem(MEAL_FOLD_KEY);
      if (!raw) return mealFoldMemory;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) mealFoldMemory = parsed;
    } catch (e) {}
    return mealFoldMemory;
  }
  function mealIsOpen(key) { return mealFoldState()[key] === true; }
  function applyMealFold(card, open, animate) {
    var toggle = card.querySelector("[data-ne-toggle]");
    var panel = card.querySelector(".ne-meal-panel");
    if (!toggle || !panel) return;
    clearTimeout(panel._neFoldTimer);
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.classList.toggle("ne-meal-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    panel.setAttribute("aria-hidden", open ? "false" : "true");
    panel.inert = !open;
    if (animate && !reduced) {
      panel.classList.add("ne-fold-animating");
      panel._neFoldTimer = setTimeout(function () { panel.classList.remove("ne-fold-animating"); }, 240);
    } else {
      panel.classList.remove("ne-fold-animating");
    }
  }
  function toggleMeal(card) {
    var key = card.getAttribute("data-ne-slot");
    if (!key) return;
    var state = mealFoldState();
    state[key] = !mealIsOpen(key);
    mealFoldMemory = state;
    try { window.sessionStorage.setItem(MEAL_FOLD_KEY, JSON.stringify(state)); } catch (e) {}
    applyMealFold(card, state[key], true);
  }

  function enhance() {
    var readOnly = coachMode();
    if (!readOnly && !catalog) return;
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
        var kcal = items.reduce(function (s, it) { return s + (num(it.calories) || 0); }, 0);
        var mt = totalsOf(items);
        var count = items.length ? items.length + " aliment" + (items.length > 1 ? "s" : "") : "Aucun aliment";
        var heading = document.createElement("h2");
        heading.className = "ne-meal-heading";
        heading.innerHTML = '<button type="button" class="ne-meal-toggle" data-ne-toggle="' + slot.key + '" aria-expanded="false" aria-controls="ne-meal-panel-' + slot.key + '">' +
          mealIconSvg(slot.key) +
          '<span class="ne-mt"><span class="ne-meal-title">' + esc(slot.label) + '</span>' +
          '<small>' + esc(frNum(kcal, 0)) + ' kcal · ' + count + '</small>' +
          '<small>P ' + mt.protein + ' · G ' + mt.carbs + ' · L ' + mt.fat + '</small></span>' +
          '<span class="ne-meal-chevron" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>' +
          '</button>';
        var right = document.createElement("div");
        right.className = "ne-actions";
        if (!readOnly) {
          var fav = matchingFavoriteMeal(slot.key, items);
          right.innerHTML =
            (items.length ? '<button type="button" class="ne-star' + (fav ? " on" : "") + '" data-ne-mealstar="' + slot.key + '" aria-pressed="' + (fav ? "true" : "false") + '" aria-label="' + (fav ? "Retirer ce repas des favoris" : "Enregistrer ce repas en favori") + '"><span class="ne-action-visual">' + starSvg(!!fav, 17) + '</span></button>' : '<span class="ne-star-placeholder" aria-hidden="true"></span>') +
            '<button type="button" class="ne-plus" data-ne-add="' + slot.key + '" aria-label="Ajouter ' + esc(mealToPhrase(slot.key)) + '"><span class="ne-action-visual" aria-hidden="true">+</span></button>';
        }
        head.innerHTML = "";
        head.appendChild(heading);
        if (!readOnly) head.appendChild(right);
        head.classList.add("ne-head", "ne-fold-head");

        right.querySelectorAll("button").forEach(function (btn) {
          btn.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            if (btn.hasAttribute("data-ne-mealstar")) {
              openMealStar(btn.getAttribute("data-ne-mealstar"));
            } else {
              var targetSlot = btn.getAttribute("data-ne-add");
              initCatalog().then(function () { openAdd(targetSlot); });
            }
          });
          btn.addEventListener("keydown", function (ev) {
            // Activation native indépendante : Entrée et Espace ne touchent pas la carte.
            if (ev.key === "Enter" || ev.key === " ") ev.stopPropagation();
          });
        });
        head.addEventListener("click", function (ev) {
          var t = ev.target instanceof Element ? ev.target : null;
          if (t && t.closest(".ne-actions")) return;
          toggleMeal(card);
        });
      }
      // lignes aliments
      var rows = card.querySelectorAll(".food");
      if (!readOnly) rows.forEach(function (row, i) {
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
      var quick = !readOnly && !items.length ? quickTemplate(slot.key) : null;
      if (quick) {
        var empty = card.querySelector(".faint");
        var box = document.createElement("div");
        box.className = "ne-quick";
        box.innerHTML = '<button type="button" class="ne-quick-pill" data-ne-preset="' + esc(quick.id) + '" data-ne-qslot="' + slot.key + '">' + boltSvg(true, 15) + '<span class="ne-quick-name">' + esc(quick.name) + ' · ' + frNum(totalsOf(quick.items || []).calories, 0) + ' kcal</span></button>' +
          '<button type="button" class="ne-quick-sub" data-ne-customize="' + esc(quick.id) + '" data-ne-qslot="' + slot.key + '">✎ Personnaliser · ajuster avant d’enregistrer</button>';
        if (empty && empty.textContent.indexOf("Aucun aliment") >= 0) empty.replaceWith(box); else card.appendChild(box);
      } else if (!items.length) {
        var emptyOther = card.querySelector(".faint");
        if (emptyOther && emptyOther.textContent.indexOf("Aucun aliment enregistré") >= 0) emptyOther.remove();
      }
      if (head) {
        var panel = document.createElement("div");
        panel.className = "ne-meal-panel";
        panel.id = "ne-meal-panel-" + slot.key;
        panel.setAttribute("role", "region");
        panel.setAttribute("aria-label", slot.label);
        var inner = document.createElement("div");
        inner.className = "ne-meal-inner";
        var clip = document.createElement("div");
        clip.className = "ne-meal-clip";
        panel.appendChild(clip);
        clip.appendChild(inner);
        Array.prototype.slice.call(card.childNodes).forEach(function (node) {
          if (node !== head) inner.appendChild(node);
        });
        card.appendChild(panel);
        applyMealFold(card, mealIsOpen(slot.key), false);
      }
    });
  }

  /* ---------------- feuilles ----------------
     v1.4.21 — composant de feuille commun à TOUT le module nutrition (ajout, recherche, IA, code-barres,
     poids d'un aliment, repas favori, personnalisation, détail / édition / création de repas type).
     Modale : fond bloqué (body position:fixed + scroll mémorisé), fond assombri qui absorbe les touchers.
     Crans iOS : moyen (~60 %) à l'ouverture, plein écran (100dvh, zones sûres) en tirant la poignée / l'en-tête vers le haut ;
     tirer vers le bas : plein → moyen, moyen → retour (sous-vue) ou fermeture. */
  var lockState = null;
  var detent = "medium";
  var drag = null;
  function lockBody() {
    if (lockState) return;
    var y = window.scrollY || window.pageYOffset || 0;
    lockState = { y: y };
    var st = document.body.style;
    st.position = "fixed"; st.top = (-y) + "px"; st.left = "0"; st.right = "0"; st.width = "100%";
    document.body.classList.add("ne-locked");
    document.documentElement.classList.add("ne-locked");
  }
  function unlockBody() {
    if (!lockState) return;
    var y = lockState.y; lockState = null;
    var st = document.body.style;
    st.position = ""; st.top = ""; st.left = ""; st.right = ""; st.width = "";
    document.body.classList.remove("ne-locked");
    document.documentElement.classList.remove("ne-locked");
    window.scrollTo(0, y);
  }
  function sheetEl() { return document.querySelector("#neSheetBack .ne-sheet"); }
  function applyDetent(d, animate) {
    detent = d === "full" ? "full" : "medium";
    var el = sheetEl(); if (!el) return;
    el.style.transition = animate === false ? "none" : "";
    el.style.height = "";
    el.classList.toggle("ne-full", detent === "full");
    el.classList.toggle("ne-medium", detent !== "full");
    el.setAttribute("data-detent", detent);
  }
  function subViewBack() {
    // retour d'une sous-vue vers l'écran précédent ; false si on est à la racine
    if (!sheet) return false;
    if (sheet.kind === "scan") { stopScan(); sheet = sheet.returnTo || null; if (sheet) renderCurrent(); else closeSheet(); return true; }
    if (sheet.kind === "weight" && sheet.returnTo) { sheet = sheet.returnTo; renderCurrent(); return true; }
    if (sheet.kind === "add" && sheet.view && sheet.view !== "main") { leaveTemplateView(); return true; }
    if (sheet.kind === "customize" && sheet.returnTo) { sheet = sheet.returnTo; renderCurrent(); return true; }
    return false;
  }
  function renderCurrent() {
    if (!sheet) return;
    if (sheet.kind === "add") renderAdd();
    else if (sheet.kind === "weight") renderWeight();

    else if (sheet.kind === "scan") renderScan();
    else if (sheet.html) openBack(sheet.html, sheet.cls);
  }
  function closeSheet() {
    cancelVoice(true);
    stopScan();
    stopAiPoll(); // v1.4.20 : fermer la feuille annule l'attente Garmin Botty
    var el = document.getElementById("neSheetBack");
    if (el) el.remove();
    sheet = null;
    detent = "medium";
    unlockBody();
  }
  function structureSheet(sh) {
    // poignée + en-tête collant + contenu défilant (+ pied fixe éventuel)
    var grab = document.createElement("div");
    grab.className = "ne-grabzone";
    grab.setAttribute("data-ne-drag", "1");
    grab.innerHTML = '<div class="ne-grabber" aria-hidden="true"></div>';
    var sticky = document.createElement("div");
    sticky.className = "ne-sticky";
    sticky.setAttribute("data-ne-drag", "1");
    sh.insertBefore(grab, sh.firstChild);
    sh.insertBefore(sticky, grab.nextSibling);
    var kids = Array.prototype.slice.call(sh.children);
    var body = null, foot = null;
    kids.forEach(function (k) { if (k.classList.contains("ne-body")) body = k; if (k.classList.contains("ne-foot")) foot = k; });
    if (body) {
      kids.forEach(function (k) {
        if (k === grab || k === sticky || k === body || k === foot) return;
        if (k.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING) sticky.appendChild(k);
      });
    } else {
      var top = sh.querySelector(":scope > .ne-top");
      if (top) sticky.appendChild(top);
      body = document.createElement("div");
      body.className = "ne-body";
      Array.prototype.slice.call(sh.children).forEach(function (k) { if (k !== grab && k !== sticky && k !== foot) body.appendChild(k); });
      sh.insertBefore(body, foot || null);
    }
    if (!sticky.children.length) sticky.classList.add("empty");
  }
  function openBack(html, cls) {
    var old = document.getElementById("neSheetBack");
    var keptToast = old && old.querySelector("#neVisitToast");
    var prevBody = old && old.querySelector(".ne-body");
    var prevScroll = prevBody ? prevBody.scrollTop : 0;
    var prevKey = old ? old.getAttribute("data-view") : null;
    if (old) old.remove();
    if (!old) detent = "medium";
    lockBody();
    var back = document.createElement("div");
    back.id = "neSheetBack";
    back.className = "sheet-back ne-back";
    var viewKey = sheet ? (sheet.kind + ":" + (sheet.view || "") + ":" + (sheet.tab || "") + ":" + (sheet.mode || "")) : "";
    back.setAttribute("data-view", viewKey);
    back.innerHTML = '<div class="sheet ne-sheet ' + (cls || "") + " " + (detent === "full" ? "ne-full" : "ne-medium") + '" role="dialog" aria-modal="true" data-detent="' + detent + '">' + html + "</div>";
    var sh = back.firstChild;
    structureSheet(sh);
    back.addEventListener("click", function (e) { if (e.target === back) { if (!subViewBack()) closeSheet(); } });
    attachVisitBar(sh, keptToast);
    ["touchmove", "wheel"].forEach(function (evt) {
      back.addEventListener(evt, function (e) { if (e.target === back || !sh.contains(e.target)) e.preventDefault(); }, { passive: false });
    });
    document.body.appendChild(back);
    var body = sh.querySelector(".ne-body");
    if (body && prevKey === viewKey) body.scrollTop = prevScroll;
    bindDrag(sh);
    if (voiceSession && (!voiceCurrent(voiceSession) || !back.querySelector("#neAiText"))) cancelVoice(true);
    resizeAiText();
    return back;
  }
  var dragBound = false;
  function bindDrag(sh) {
    if (dragBound) return;
    dragBound = true;
    document.addEventListener("pointerdown", function (ev) {
      sh = sheetEl();
      if (!sh || !(ev.target instanceof Element) || !sh.contains(ev.target)) { drag = null; return; }
      if (!(ev.target instanceof Element)) return;
      var onHandle = !!ev.target.closest("[data-ne-drag]");
      var body = ev.target.closest(".ne-body");
      if (!onHandle && !body) return;
      if (onHandle && ev.target.closest("input, textarea, select, button, a")) onHandle = false;
      if (!onHandle && !body) return;
      drag = { id: ev.pointerId, y: ev.clientY, t: Date.now(), onHandle: onHandle, body: body, active: false, h0: sh.getBoundingClientRect().height, dy: 0 };
    });
    document.addEventListener("pointermove", function (ev) {
      sh = sheetEl();
      if (!sh) return;
      if (!drag || ev.pointerId !== drag.id) return;
      var dy = ev.clientY - drag.y;
      if (!drag.active) {
        if (Math.abs(dy) < 8) return;
        if (!drag.onHandle) {
          // depuis le contenu : seulement si on est en haut du défilement et qu'on tire vers le bas
          if (!(dy > 0 && drag.body && drag.body.scrollTop <= 0)) { if (dy < 0 && detent === "medium" && drag.body && drag.body.scrollTop <= 0 && Math.abs(dy) > 24) { /* tirer vers le haut depuis le contenu en haut : agrandir */ } else { drag = null; return; } }
        }
        drag.active = true;
        sh.style.transition = "none";
        try { sh.setPointerCapture(ev.pointerId); } catch (e) {}
      }
      if (ev.cancelable) ev.preventDefault();
      drag.dy = dy;
      var vh = window.innerHeight;
      var h = Math.max(120, Math.min(vh, drag.h0 - dy));
      sh.style.height = h + "px";
      if (detent !== "full" && h > vh * 0.9) sh.classList.add("ne-near-full"); else sh.classList.remove("ne-near-full");
    }, { passive: false });
    function end(ev) {
      if (!drag || (ev && ev.pointerId !== drag.id)) return;
      var d = drag; drag = null;
      sh = sheetEl();
      if (!d.active || !sh) return;
      var dt = Math.max(1, Date.now() - d.t);
      var v = d.dy / dt; // px/ms, positif = vers le bas
      var dy = d.dy;
      sh.style.transition = "";
      sh.classList.remove("ne-near-full");
      if (dy < 0) {
        if (detent === "medium" && (dy < -50 || v < -0.5)) applyDetent("full", true);
        else applyDetent(detent, true);
      } else {
        var far = dy > 70 || v > 0.5;
        if (!far) { applyDetent(detent, true); return; }
        if (detent === "full") { applyDetent("medium", true); return; }
        if (subViewBack()) { applyDetent("medium", true); return; }
        sh.style.transition = "transform .22s ease";
        sh.style.transform = "translateY(105%)";
        setTimeout(closeSheet, 200);
      }
    }
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  }
  function mealPills(active) {
    return '<div class="ne-pills" role="tablist" aria-label="Repas">' + SLOTS.map(function (s) {
      return '<button type="button" role="tab" class="ne-pill' + (s.key === active ? " on" : "") + '" data-ne-slotpick="' + s.key + '" aria-selected="' + (s.key === active ? "true" : "false") + '">' + esc(s.pill) + "</button>";
    }).join("") + "</div>";
  }

  /* ---------------- v1.4.34 : ajout multiple sans fermer la feuille ---------------- */
  var visitToastTimer = null;
  function visitOf() {
    if (!sheet) return null;
    var host = sheet.kind === "add" ? sheet : (sheet.returnTo && sheet.returnTo.kind === "add" ? sheet.returnTo : null);
    if (!host) return null;
    if (!host.visit) host.visit = { adds: [], lastTap: {} };
    return host.visit;
  }
  function tooSoon(key) {
    var v = visitOf();
    if (!v) return false;
    var now = Date.now();
    if (v.lastTap[key] && now - v.lastTap[key] < 800) return true;
    v.lastTap[key] = now;
    return false;
  }
  function recordVisitAdd(date, slot, items, name, key) {
    var v = visitOf();
    var copies = items.map(function (it) { var c = clone(it); delete c.food; return c; });
    quietDayToast = true;
    try { addItems(date, slot, items); } finally { quietDayToast = false; }
    if (!v) return;
    var arr = slotArray(dayData(date), slot);
    var ids = arr.slice(arr.length - copies.length).map(function (it) { return it; });
    var kcal = copies.reduce(function (a, it) { return a + (num(it.calories) || 0); }, 0);
    v.adds.push({ date: date, slot: slot, items: ids, name: name, kcal: kcal, key: key || "" });
    showVisitToast("Ajouté : " + name);
  }
  function showVisitToast(msg) {
    var host = document.getElementById("neSheetBack");
    if (!host) { toast(msg, 4000); return; }
    var old = document.getElementById("neVisitToast");
    if (old) old.remove();
    var el = document.createElement("div");
    el.id = "neVisitToast";
    el.className = "ne-visit-toast";
    el.setAttribute("role", "status");
    el.innerHTML = '<span>' + esc(msg) + '</span><button type="button" data-ne-undoadd>Annuler</button>';
    var sh0 = host.querySelector(".ne-sheet");
    var bar0 = sh0.querySelector(".ne-visitbar");
    if (bar0) sh0.insertBefore(el, bar0); else sh0.appendChild(el);
    if (visitToastTimer) clearTimeout(visitToastTimer);
    visitToastTimer = setTimeout(function () { var t = document.getElementById("neVisitToast"); if (t) t.remove(); }, 4000);
  }
  function undoVisitAdd() {
    var v = visitOf();
    if (!v || !v.adds.length) return;
    var last = v.adds.pop();
    var n = dayData(last.date);
    var arr = slotArray(n, last.slot);
    last.items.forEach(function (it) {
      var i = arr.lastIndexOf(it);
      if (i < 0) {
        for (var j = arr.length - 1; j >= 0; j--) if (arr[j].name === it.name && arr[j].qty === it.qty && arr[j].calories === it.calories) { i = j; break; }
      }
      if (i >= 0) arr.splice(i, 1);
    });
    var b = bridge(); if (b && b.state) b.state.nutrition.days[last.date] = n;
    quietDayToast = true;
    try { commit(last.date); } finally { quietDayToast = false; }
    var t = document.getElementById("neVisitToast"); if (t) t.remove();
    if (sheet && sheet.kind === "add") renderAdd();
  }
  function visitBarHtml() {
    var v = sheet && sheet.kind === "add" ? sheet.visit : null;
    if (!v || !v.adds.length || (sheet.view && sheet.view !== "main")) return "";
    var kcal = v.adds.reduce(function (a, x) { return a + (x.kcal || 0); }, 0);
    var n = v.adds.length;
    return '<div class="ne-foot ne-visitbar"><span>' + n + " ajout" + (n > 1 ? "s" : "") + " · " + frNum(kcal, 0) + ' kcal</span><button type="button" class="ne-visit-done" data-ne-close>Terminé</button></div>';
  }
  function visitAdded(key) {
    var v = sheet && sheet.kind === "add" ? sheet.visit : null;
    return !!(v && v.adds.some(function (a) { return a.key === key; }));
  }
  function markAddedRows(sh) {
    if (!sheet || sheet.kind !== "add" || !sheet.visit) return;
    (sh || document).querySelectorAll("[data-ne-food]").forEach(function (row) {
      var on = visitAdded("food:" + row.getAttribute("data-ne-food"));
      row.classList.toggle("ne-added", on);
      var plus = row.querySelector("[data-ne-quickadd]");
      if (plus && on) { plus.classList.add("ne-added-check"); plus.textContent = "✓"; }
    });
    (sh || document).querySelectorAll("[data-ne-addmeal]").forEach(function (btn) {
      var on = visitAdded("meal:" + btn.getAttribute("data-ne-addmeal"));
      var row = btn.closest(".ne-row");
      if (row) row.classList.toggle("ne-added", on);
      if (on) { btn.classList.add("ne-added-check"); btn.textContent = "✓"; }
    });
  }
  function attachVisitBar(sh, keptToast) {
    if (!sh) sh = document.querySelector("#neSheetBack .ne-sheet");
    if (!sh) return;
    var old = sh.querySelector(".ne-visitbar");
    if (old) old.remove();
    var html = visitBarHtml();
    if (html) sh.insertAdjacentHTML("beforeend", html);
    markAddedRows(sh);
    var toastEl = keptToast || document.getElementById("neVisitToast");
    if (toastEl) {
      var bar = sh.querySelector(".ne-visitbar");
      if (bar) sh.insertBefore(toastEl, bar);
      else sh.appendChild(toastEl);
    }
  }

  function openAdd(slot, tab) {
    if (catalog) refreshCatalog();
    sheet = { kind: "add", view: "main", slot: slot, tab: tab || "fav", q: "", results: null, searching: false, ai: { text: "", result: null, busy: false, error: "" }, custom: null, date: currentDate() };
    renderAdd();
  }
  function foodRow(food, slot, opts) {
    opts = opts || {};
    var amount = food.defaultAmount != null ? food.defaultAmount : (food.kind === "weight" ? 100 : 1);
    var m = computeMacros(food, amount);
    var fav = isFavFood(slot, food.id);
    var badge = opts.badge ? '<span class="ne-badge ' + (opts.badge === "Ciqual" || opts.badge === "USDA" ? "cq" : opts.badge === "Perso" ? "perso" : "off") + '">' + esc(opts.badge) + "</span>" : "";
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
  /* Noms des aliments estimés : majuscule initiale, en conservant sigles et marques */
  function aiFoodName(value) {
    var s = String(value || "").replace(/\s+/g, " ").trim();
    if (!s) return s;
    var proper = {
      "nutripure":"Nutripure", "gerblé":"Gerblé", "charlie":"Charlie", "alice":"Alice",
      "lindt":"Lindt", "coca":"Coca", "cola":"Cola", "danone":"Danone", "nutella":"Nutella",
      "nestlé":"Nestlé", "mcdonald":"McDonald", "oreo":"Oreo", "kitkat":"KitKat",
      "normandie":"Normandie", "bretagne":"Bretagne", "france":"France", "paris":"Paris",
      "dijon":"Dijon", "nantes":"Nantes", "lyon":"Lyon", "camembert":"camembert"
    };
    var letters = /[A-Za-zÀ-ÖØ-öø-ÿŒœ]+/g;
    var words = s.match(letters) || [];
    var allUpper = s === s.toLocaleUpperCase("fr") && s !== s.toLocaleLowerCase("fr");
    var connectors = /^(de|du|des|la|le|les|au|aux|à|a|en|et|ou|d|l|avec|sans|sur|sous|dans|pour|un|une)$/i;
    var isCap = function (w) { return w.charAt(0) !== w.charAt(0).toLocaleLowerCase("fr") && w.charAt(0) === w.charAt(0).toLocaleUpperCase("fr"); };
    var rest = words.slice(1).filter(function (w) { return !connectors.test(w); });
    var caps = rest.filter(isCap).length;
    var titleCase = rest.length > 0 && caps / rest.length >= .5;
    var index = 0;
    if (allUpper || titleCase || words.length === 1) {
      s = s.replace(letters, function (w, offset) {
        var i = index++;
        var lower = w.toLocaleLowerCase("fr");
        if (Object.prototype.hasOwnProperty.call(proper, lower)) return proper[lower];
        if (/^(BBQ|USDA|AOP|AOC|IGP|UHT|IG|AB|MSG|DHA|EPA|BCAA|KFC)$/.test(w)) return w;
        if (!allUpper && /[A-ZÀ-Ý].*[A-ZÀ-Ý]/.test(w)) return w; // sigles et marques à casse interne
        if (!allUpper && i > 0 && w.length === 1 && isCap(w)) return w; // vitamine C, etc.
        if (i === 0) return lower.charAt(0).toLocaleUpperCase("fr") + lower.slice(1);
        return lower;
      });
    } else {
      // Précisions entre parenthèses, par ex. « (à partir de Frais) ».
      s = s.replace(/\([^)]*\)/g, function (part) {
        return part.replace(letters, function (w) {
          var lower = w.toLocaleLowerCase("fr");
          if (Object.prototype.hasOwnProperty.call(proper, lower)) return proper[lower];
          var generic = /^(frais|fraîche|fraîches|cuit|cuite|cuits|cuites|cru|crue|crus|crues|bouilli|bouillie|grillé|grillée|estimé|estimée|surgelé|surgelée|surgelés|nature|entier|entière|maison|conserves?|environ)$/i;
          return generic.test(w) && isCap(w) ? lower : w;
        });
      });
      s = s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);
    }
    return s;
  }
  function aiMealTarget() {
    var targets = {
      breakfast: "au petit-déjeuner", lunch: "au déjeuner", day: "à l’encas journée",
      dinner: "au dîner", evening: "à l’encas du soir"
    };
    return targets[sheet.slot] || ("au " + slotOf(sheet.slot).add);
  }
  function aiQtyWidth(value) {
    var txt = String(value == null ? "" : value), n = 0;
    for (var k = 0; k < txt.length; k++) n += /[,.]/.test(txt.charAt(k)) ? .5 : 1;
    return "calc(" + Math.max(1, Math.min(12, n || 1)) + "ch + 2px)";
  }

  function aiCard(compact) {
    var ai = sheet.ai;
    var res = ai.result;
    var busy = !!ai.busy;
    var voiceBusy = !!voiceFor(ai);
    var locked = busy || voiceBusy;
    var html = '<div class="ne-ai"><div class="ne-ai-head"><span>✨ Estimer par IA</span><small>Plat, resto, recette</small></div>' +
      '<div class="ne-ai-input ne-ai-compose"><textarea id="neAiText" rows="1" placeholder="' + (ai.image ? "Contexte (facultatif)" : "Décris ton plat…") + '" aria-label="Description du plat ou contexte de la photo" enterkeyhint="go"' + (busy ? " disabled" : "") + '>' + esc(ai.text) + '</textarea>' +
      '<button type="button" class="ne-ai-camera" data-ne-aiphoto aria-label="' + (ai.image ? "Remplacer la photo du plat" : "Ajouter une photo du plat") + '" title="Prendre ou choisir une photo"' + (locked || ai.photoLoading ? " disabled" : "") + '>' +
      '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7.8 6.5H5A2.5 2.5 0 0 0 2.5 9v8.5A2.5 2.5 0 0 0 5 20h14a2.5 2.5 0 0 0 2.5-2.5V9A2.5 2.5 0 0 0 19 6.5h-2.8L14.5 4Z"/><circle cx="12" cy="13" r="3.5"/></svg></button>' +
      voiceButton(ai, locked) +
      '<button type="button" class="ne-ai-go" data-ne-ai' + (locked || ai.photoLoading ? " disabled" : "") + '>' + (busy ? "…" : "Estimer") + "</button></div>";
    var dictation = voicePanel(ai);
    html += dictation;
    if (ai.image) {
      html += '<div class="ne-ai-photo' + (!busy && ai.items && ai.items.length ? ' is-compact' : '') + '"><img src="' + esc(ai.image) + '" alt="Photo du plat sélectionné"><div class="ne-ai-photo-copy"><b>Photo du plat</b><span>' + (busy ? "Analyse en cours…" : (ai.items && ai.items.length) || res ? "Analyse terminée" : ai.error ? "Choisis une autre photo ou réessaie" : "Prête pour l’analyse par l’IA") + '</span></div>' +
        '<button type="button" class="ne-ai-photo-remove" data-ne-aiphotoremove aria-label="Retirer la photo" title="Retirer la photo"' + (locked ? " disabled" : "") + '><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>';
    } else if (ai.photoLoading) {
      html += '<div class="ne-ai-photo-hint" role="status">Préparation de la photo…</div>';
    } else if (!busy && !dictation && !(ai.items && ai.items.length) && !res) {
      html += '<div class="ne-ai-photo-hint">Ajoute une photo ou dicte ta description (60 s max).</div>';
    }
    if (busy) {
      html += '<div class="ne-ai-wait" role="status" aria-live="polite"><span class="ne-spin" aria-hidden="true"></span><span>' + (ai.fallback ? "L’estimation prend un peu plus de temps, patiente un instant…" : (ai.image ? "L’IA analyse ta photo…" : "L’IA estime ton plat…")) + '</span></div>' +
        '<button type="button" class="ne-ai-cancel" data-ne-aicancel>Annuler</button>';
    }
    if (ai.error) html += '<div class="ne-note warn" role="alert">' + esc(ai.error) + "</div>";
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
    return '<div class="ne-ai-total-head"><span>Total</span><b>' + frNum(t.calories, 0) + ' kcal</b></div>' +
      '<div class="ne-ai-macros"><span class="p">P ' + frNum(t.protein, 1) + ' g</span><span class="g">G ' + frNum(t.carbs, 1) + ' g</span><span class="l">L ' + frNum(t.fat, 1) + ' g</span></div>';
  }
  function aiMacroLine(i, m) {
    return '<b class="k" data-ne-aik="' + i + '">' + frNum(m.calories, 0) + ' kcal</b><span class="p" data-ne-aip="' + i + '">P ' + frNum(m.protein, 1) + ' g</span><span class="g" data-ne-aig="' + i + '">G ' + frNum(m.carbs, 1) + ' g</span><span class="l" data-ne-ail="' + i + '">L ' + frNum(m.fat, 1) + ' g</span>';
  }
  function aiItemsHtml() {
    var ai = sheet.ai;
    var html = '<div class="ne-ai-res ne-ai-items"><div class="ne-eyebrow">Estimation IA</div>';
    if (ai.note) html += '<div class="ne-ai-note">' + esc(ai.note) + "</div>";
    ai.items.forEach(function (it, i) {
      var m = aiItemMacros(it);
      html += '<div class="ne-ai-item" data-ne-aiitem="' + i + '"><div class="ne-ai-item-name" data-ne-aiopen="' + i + '" role="button" tabindex="0">' + esc(it.name) + (it.qty && it.grams == null ? ' <small>' + esc(it.qty) + "</small>" : "") + "</div>" +
        (it.note ? '<div class="ne-ai-item-note">' + esc(it.note) + "</div>" : "") +
        '<div class="ne-ai-grams"><button type="button" data-ne-aistep="-1" data-i="' + i + '" aria-label="Moins 10 g"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg></button>' +
        '<label><input type="text" inputmode="decimal" id="neAiG' + i + '" data-ne-aigrams="' + i + '" value="' + esc(it.grams != null ? fmtAmount(it.grams) : "") + '" placeholder="—" style="width:' + aiQtyWidth(it.grams != null ? fmtAmount(it.grams) : "") + '" aria-label="Poids en grammes de ' + esc(it.name) + '"><span>g</span></label>' +
        '<button type="button" data-ne-aistep="1" data-i="' + i + '" aria-label="Plus 10 g"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg></button></div>' +
        '<div class="ne-ai-macros">' + aiMacroLine(i, m) + "</div></div>";
    });
    html += '<div class="ne-ai-total" id="neAiTotal">' + aiTotalsHtml() + "</div>" +
      '<button type="button" class="ne-cta" data-ne-aiitemsadd>' + (inTemplate() ? "Ajouter au repas type" : "Ajouter " + esc(aiMealTarget())) + "</button></div>";
    return html;
  }
  function refreshAiItem(i) {
    var it = sheet.ai && sheet.ai.items && sheet.ai.items[i];
    if (!it) return;
    var qtyInput = document.getElementById("neAiG" + i);
    if (qtyInput) qtyInput.style.width = aiQtyWidth(qtyInput.value);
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
      '</div><button type="button" class="ne-cta" data-ne-customadd>Ajouter ' + esc(mealToPhrase(sheet.slot)) + "</button></div>";
  }
  function unifiedResultsHtml(forTemplate) {
    var q = norm(sheet.q);
    var html = "";
    var perso = q ? catalog.foods.filter(function (f) { return norm(f.name).indexOf(q) >= 0 || (f.aliases || []).some(function (al) { return norm(al).indexOf(q) >= 0; }); }) : [];
    var ext = sheet.barcodeResult ? [sheet.barcodeResult] : (sheet.results || []);
    var cq = [], off = [], usda = [], seen = {};
    perso.forEach(function (f) { seen[norm(f.name)] = true; });
    ext.forEach(function (f) {
      if (f.source === "perso") { if (!seen[norm(f.name)]) { perso.push(f); seen[norm(f.name)] = true; } return; }
      if (f.source === "ciqual") cq.push(f); else if (f.source === "usda") usda.push(f); else off.push(f);
    });
    if (sheet.barcodeResult) html += '<div class="ne-sec"><span>Code-barres</span></div>';
    if (perso.length) {
      if (!sheet.barcodeResult) html += '<div class="ne-sec"><span>Tes aliments</span><small>' + perso.length + "</small></div>";
      html += perso.map(function (f) { return foodRow(f, sheet.slot, { shortName: shortName(f), badge: "Perso" }); }).join("");
    }
    if (cq.length) {
      if (!sheet.barcodeResult) html += '<div class="ne-sec"><span>Ciqual</span><small>' + cq.length + "</small></div>";
      html += cq.map(function (f) { return foodRow(f, sheet.slot, { badge: "Ciqual", brand: f.brand }); }).join("");
    }
    if (off.length) {
      if (!sheet.barcodeResult) html += '<div class="ne-sec"><span>Open Food Facts</span><small>' + off.length + "</small></div>";
      html += off.map(function (f) { return foodRow(f, sheet.slot, { badge: "Open Food Facts", brand: f.brand }); }).join("");
    }
    if (usda.length) {
      if (!sheet.barcodeResult) html += '<div class="ne-sec"><span>USDA</span><small>' + usda.length + "</small></div>";
      html += usda.map(function (f) { return foodRow(f, sheet.slot, { badge: "USDA", brand: f.brand }); }).join("");
    }
    if (sheet.searching) html += '<div class="ne-empty ne-searching"><span class="ne-spin" aria-hidden="true"></span> Recherche Ciqual, Open Food Facts &amp; USDA…</div>';
    if (sheet.searchError) html += '<div class="ne-note warn">' + esc(sheet.searchError) + "</div>";
    if (!sheet.searching && !perso.length && !cq.length && !off.length && !usda.length && !sheet.searchError) html += '<div class="ne-empty">Aucun résultat. Essaie un autre mot, scanne un code-barres ou utilise ✨ IA.</div>';
    if (forTemplate) html += '<div class="ne-cap center">Touche + pour ajouter l’aliment au repas type</div>';
    return html;
  }
  function renderAdd() {
    if (!sheet || sheet.kind !== "add") return;
    var s = slotOf(sheet.slot);
    var active = document.activeElement;
    var focusId = active && active.id ? active.id : null;
    var focusAttr = null, focusVal = null;
    if (active && active.getAttribute && active.hasAttribute("data-ne-tqty")) { focusAttr = active.getAttribute("data-ne-tqty"); focusVal = "data-ne-tqty"; }
    if (active && active.getAttribute && active.hasAttribute("data-ne-aigrams")) { focusAttr = active.getAttribute("data-ne-aigrams"); focusVal = "data-ne-aigrams"; }
    var selStart = null;
    try { selStart = active && active.selectionStart; } catch (e) {}
    if (sheet.view === "template" || sheet.view === "new") {
      readTemplateName();
      openBack(templateHtml(), "ne-tpl");
    } else {
      var tabs = [["fav", "★ Favoris " + s.fav], ["types", "Repas types"], ["ia", "✨ IA"]];
      if (sheet.tab === "ext") sheet.tab = "fav";
      var html = '<div class="ne-top"><h3>Ajouter ' + esc(aiMealTarget()) + '</h3><button type="button" class="ne-x" data-ne-close aria-label="Fermer">×</button></div>' +
        mealPills(sheet.slot) +
        
        '<div class="ne-search">' + (sheet.tab === "ia" ? '<span class="ne-mag" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg></span>' : '<span class="ne-mag" aria-hidden="true">⌕</span>') + '<input type="search" id="neSearch" placeholder="Rechercher un aliment…" value="' + esc(sheet.q) + '" autocomplete="off" enterkeyhint="search">' +
        '<button type="button" class="ne-barcode" data-ne-barcode aria-label="Scanner un code-barres">' + BARCODE_SVG + "</button></div>";
      var q = norm(sheet.q);
      var searching = !!(q || sheet.barcodeResult);
      html += '<div class="ne-tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" class="ne-tab' + (sheet.tab === t[0] ? " on" : "") + (t[0] === "ia" ? " ia" : "") + '" data-ne-tab="' + t[0] + '">' + esc(t[1]) + "</button>"; }).join("") + "</div>";
      html += '<div class="ne-body">';
      html += catalogSyncNotice();
      if (searching) {
        html += unifiedResultsHtml(false);
      } else if (sheet.tab === "types") {
        var all = templates();
        var current = all.filter(function (t) { return pinnedTo(t, sheet.slot); });
        var unpinned = all.filter(function (t) {
          return !(t.slots || []).some(function (k) { return SLOTS.some(function (sl) { return sl.key === aliasSlot(k); }); });
        });
        html += '<button type="button" class="ne-newtpl" data-ne-newtpl>＋ Nouveau repas type</button>';
        html += '<div class="ne-sec"><span>Repas types · ' + esc(s.add) + '</span><small class="ne-legend">' + starSvg(false, 12) + ' favori ' + boltSvg(false, 12) + ' Raccourci quand le repas est vide</small></div>';
        html += current.length ? current.map(function (t) { return templateCard(t); }).join("") :
          '<div class="ne-empty">Aucun repas type épinglé pour ' + esc(s.add) + '.</div>';
        if (unpinned.length) {
          html += '<details class="ne-other-tpl" data-ne-othertpl' + (sheet.otherTemplatesOpen ? ' open' : '') + '><summary><span>Autres repas types <small>(' + unpinned.length + ')</small></span><span class="ne-chevron" aria-hidden="true">›</span></summary>' +
            '<div class="ne-other-list">' + unpinned.map(function (t) { return templateCard(t); }).join("") + '</div></details>';
        }
        html += '<div class="ne-sec"><span>Tous tes aliments habituels</span><small>' + catalog.foods.length + " aliments</small></div>";
        html += catalog.foods.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "fr"); }).map(function (f) { return foodRow(f, sheet.slot, { shortName: shortName(f) }); }).join("");
      } else if (sheet.tab === "ia") {
        html += aiCard(false);
      } else {
        var meals = (catalog.favoriteMeals[sheet.slot] || []);
        html += '<div class="ne-sec"><span>Repas favoris · ' + esc(s.add) + "</span></div>" + '<div class="ne-cap ne-quick-legend">L’éclair définit le raccourci du repas.</div>';
        html += meals.length ? meals.map(function (fm) { var t = templateById(fm.id); return templateCard(t || fm); }).join("") : '<div class="ne-empty">Aucun repas favori pour ce créneau. Touche ☆ sur un repas rempli pour l’enregistrer, ou choisis les créneaux dans un repas type.</div>';
        var favIds = catalog.mealFavorites[sheet.slot] || [];
        html += '<div class="ne-sec"><span>Aliments favoris · ' + esc(s.add) + "</span></div>";
        var favFoods = favIds.map(foodById).filter(Boolean);
        html += favFoods.length ? favFoods.map(function (f) { return foodRow(f, sheet.slot, { shortName: shortName(f) }); }).join("") : '<div class="ne-empty">Aucun aliment favori. Touche ☆ sur un aliment pour l’épingler ici.</div>';
      }
      html += "</div>";
      openBack(html);
    }
    var f = null;
    if (focusId) f = document.getElementById(focusId);
    else if (focusVal) f = document.querySelector('#neSheetBack [' + focusVal + '="' + focusAttr + '"]');
    if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } try { if (selStart != null) f.setSelectionRange(selStart, selStart); } catch (e) {} }
  }
  function templateToggles(isFav, isQuick, slot, starAttr, quickAttr, name) {
    var label = slotOf(slot).label;
    return '<div class="ne-tpl-toggles">' +
      '<button type="button" class="ne-star sm' + (isFav ? ' on' : '') + '" ' + starAttr + ' aria-pressed="' + (isFav ? 'true' : 'false') + '" aria-label="' + esc((isFav ? 'Retirer des favoris : ' : 'Épingler aux favoris : ') + name + ' · ' + label) + '" title="Favori · ' + esc(label) + '">' + starSvg(isFav, 16) + '</button>' +
      '<button type="button" class="ne-star ne-bolt sm' + (isQuick ? ' on' : '') + '" ' + quickAttr + ' aria-pressed="' + (isQuick ? 'true' : 'false') + '" aria-label="' + esc((isQuick ? 'Retirer le raccourci : ' : 'Définir comme raccourci : ') + name + ' · ' + label) + '" title="Raccourci · ' + esc(label) + '">' + boltSvg(isQuick, 16) + '</button>' +
      '</div>';
  }
  function templateCard(t) {
    var items = t.items || [];
    var tot = totalsOf(items);
    var names = items.map(function (it) { return (it.qty ? it.qty + " " : "") + it.name; }).join(" · ");
    var slots = (t.slots || []).map(function (k) { return SLOT_CHIP[aliasSlot(k)] || k; });
    var slot = sheet && sheet.slot ? sheet.slot : "lunch";
    var fav = pinnedTo(t, slot);
    var quick = quickMap(catalog.quickMeal)[SLOT_TO_API[slot]] === t.id && fav;
    return '<div class="ne-row ne-mealrow ne-tplcard" data-ne-tplopen="' + esc(t.id) + '" role="button" tabindex="0">' +
      '<div class="ne-row-name">' + esc(t.name) + '</div>' +
      '<b class="ne-meal-kcal">' + frNum(tot.calories, 0) + " kcal</b>" +
      '<div class="ne-row-sub">' + esc(names) + '</div>' +
      '<div class="ne-tplcard-actions">' +
      templateToggles(fav, quick, slot, 'data-ne-tplfav="' + esc(t.id) + '"', 'data-ne-tplquick="' + esc(t.id) + '"', t.name || "Repas") +
      '<div class="ne-row-slots">' + (slots.length ? esc(slots.join(" · ")) : 'Non épinglé') + '</div>' +
      '</div>' +
      '<div class="ne-tplcard-btns">' +
      (coachMode() ? '' : '<button type="button" class="ne-tpledit" data-ne-tpledit="' + esc(t.id) + '" aria-label="Modifier ' + esc(t.name) + '" title="Modifier"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>') +
      '<button type="button" class="ne-plus sm" data-ne-addmeal="' + esc(t.id) + '" aria-label="Ajouter ' + esc(t.name) + '">+</button></div></div>';
  }

  /* ---------------- r4 : appui long sur un repas type — Modifier / Dupliquer / Supprimer ---------------- */
  var tplPress = null, tplLongFired = false, tplMenuId = null;
  function closeTplMenu() { var m = document.getElementById("neTplMenu"); if (m) m.remove(); tplMenuId = null; }
  function openTplMenu(id, x, y) {
    if (coachMode()) return;
    var t = templateById(id); if (!t) return;
    closeTplMenu();
    tplMenuId = id;
    var m = document.createElement("div");
    m.id = "neTplMenu"; m.className = "ne-tplmenu-back";
    m.innerHTML = '<div class="ne-tplmenu" role="menu" aria-label="' + esc(t.name) + '"><div class="ne-tplmenu-title">' + esc(t.name) + '</div>' +
      '<button type="button" role="menuitem" data-ne-tplmenu="edit">Modifier</button>' +
      '<button type="button" role="menuitem" data-ne-tplmenu="dup">Dupliquer</button>' +
      '<button type="button" role="menuitem" class="danger" data-ne-tplmenu="del">Supprimer</button>' +
      '<button type="button" role="menuitem" class="cancel" data-ne-tplmenu="cancel">Annuler</button></div>';
    document.body.appendChild(m);
  }
  function duplicateTemplate(id) {
    var t = templateById(id); if (!t || coachMode()) return;
    var copy = clone(t);
    copy.id = "tpl_copy_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    copy.name = (t.name || "Repas type") + " (copie)";
    delete copy.preset;
    templates().push(copy);
    syncFavoriteMealsFromTemplates(true);
    persistCatalog();
    toast("Repas type dupliqué ✓", 2200);
    renderAdd();
  }
  function deleteTemplateById(id) {
    if (!id || coachMode()) return;
    catalog.templates = templates().filter(function (t) { return t.id !== id; });
    catalog.deletedTemplates = catalog.deletedTemplates || [];
    if (catalog.deletedTemplates.indexOf(id) < 0) catalog.deletedTemplates.push(id);
    catalog.quickMeal = quickMap(catalog.quickMeal);
    Object.keys(catalog.quickMeal).forEach(function (k) { if (catalog.quickMeal[k] === id) catalog.quickMeal[k] = null; });
    syncFavoriteMealsFromTemplates(true);
    persistCatalog();
    toast("Repas type supprimé", 2000);
    renderAdd();
    rerender();
  }
  document.addEventListener("pointerdown", function (ev) {
    var card = ev.target.closest && ev.target.closest("#neSheetBack .ne-tplcard[data-ne-tplopen]");
    if (!card || coachMode()) return;
    if (ev.target.closest("button")) return;
    var id = card.getAttribute("data-ne-tplopen"), x0 = ev.clientX, y0 = ev.clientY;
    tplLongFired = false;
    clearTimeout(tplPress);
    tplPress = setTimeout(function () { tplLongFired = true; openTplMenu(id, x0, y0); }, 520);
  }, true);
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (n) { document.addEventListener(n, function () { clearTimeout(tplPress); }, true); });
  document.addEventListener("pointermove", function (ev) {
    if (tplPress && ev.movementX !== undefined && (Math.abs(ev.movementX) > 8 || Math.abs(ev.movementY) > 8)) clearTimeout(tplPress);
  }, true);
  document.addEventListener("contextmenu", function (ev) {
    var card = ev.target.closest && ev.target.closest("#neSheetBack .ne-tplcard[data-ne-tplopen]");
    if (!card || coachMode()) return;
    ev.preventDefault(); clearTimeout(tplPress); tplLongFired = true;
    openTplMenu(card.getAttribute("data-ne-tplopen"));
  });
  document.addEventListener("click", function (ev) {
    var m = ev.target.closest && ev.target.closest("#neTplMenu");
    if (m) {
      ev.preventDefault(); ev.stopPropagation();
      var b = ev.target.closest("[data-ne-tplmenu]");
      var id = tplMenuId;
      if (!b || b.getAttribute("data-ne-tplmenu") === "cancel" || ev.target === m) { closeTplMenu(); return; }
      var act = b.getAttribute("data-ne-tplmenu");
      closeTplMenu();
      if (act === "edit") openTemplate(id);
      else if (act === "dup") duplicateTemplate(id);
      else if (act === "del") { if (window.confirm("Supprimer ce repas type ?")) deleteTemplateById(id); }
      return;
    }
    if (tplLongFired) { tplLongFired = false; ev.preventDefault(); ev.stopPropagation(); }
  }, true);

  function toggleTemplateChoice(id, kind) {
    var t = templateById(id);
    if (!t || !sheet) return;
    var slot = sheet.slot, api = SLOT_TO_API[slot];
    t.slots = (t.slots || []).map(aliasSlot);
    catalog.quickMeal = quickMap(catalog.quickMeal);
    if (kind === "fav") {
      if (pinnedTo(t, slot)) {
        t.slots = t.slots.filter(function (k) { return k !== slot; });
        if (catalog.quickMeal[api] === t.id) catalog.quickMeal[api] = null;
      } else t.slots.push(slot);
    } else {
      if (catalog.quickMeal[api] === t.id) catalog.quickMeal[api] = null;
      else {
        catalog.quickMeal[api] = t.id;
        if (!pinnedTo(t, slot)) t.slots.push(slot);
      }
    }
    syncFavoriteMealsFromTemplates(true);
    persistCatalog();
    renderAdd();
    rerender();
  }

  function loadCiqual() {
    if (ciqualReady) return ciqualReady;
    ciqualReady = fetch("./nutrition-ciqual.json?v=1.4.26", { cache: "force-cache" }).then(function (r) { return r.ok ? r.json() : []; }).then(function (d) { ciqual = Array.isArray(d) ? d : []; return ciqual; }).catch(function () { ciqual = []; return ciqual; });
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
    var offFood = { id: "off_" + (p.code || slug(name)), name: name + (brand && norm(name).indexOf(norm(brand)) < 0 ? " (" + brand + ")" : ""), brand: "", source: "off", kind: "weight", unit: unit, perAmount: 100, per: { calories: kcal, protein: num(n["proteins_100g"]) || 0, carbs: num(n["carbohydrates_100g"]) || 0, fat: num(n["fat_100g"]) || 0 }, defaultAmount: 100, defaultQty: "100 " + unit, typical: {}, historyAmounts: [100], aliases: [], barcode: p.code || null };
    var offSv = offServing(p);
    if (offSv && unit !== "ml") applyServingFields(offFood, offSv);
    applyServingFields(offFood, p);
    return offFood;
  }
  function offSearch(q, ctrl) {
    var url = "https://search.openfoodfacts.org/search?q=" + encodeURIComponent(q) + "&page_size=8&langs=fr";
    var opts = { cache: "no-store" };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts)
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) { return (d.hits || []).map(offProduct).filter(Boolean).slice(0, 6); });
  }
  function apiSearch(params, ctrl) {
    var t = token();
    var opts = { cache: "no-store", headers: t ? { "Authorization": "Bearer " + t } : {} };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(API_BASE + "/api/nutrition/search?" + params, opts)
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
    src = src.indexOf("usda") >= 0 ? "usda" : src.indexOf("ciqual") >= 0 ? "ciqual" : src.indexOf("perso") >= 0 || src.indexOf("catalog") >= 0 ? "perso" : "off";
    var per = r.per100 || r.per || r;
    var unit = r.unit === "ml" ? "ml" : "g";
    var apiFood = { id: (src + "_" + (r.id || r.code || slug(r.name))), name: r.name, brand: r.brand || "", source: src, kind: "weight", unit: unit, perAmount: 100, per: { calories: num(per.calories != null ? per.calories : per.kcal) || 0, protein: num(per.protein) || 0, carbs: num(per.carbs) || 0, fat: num(per.fat) || 0 }, defaultAmount: 100, defaultQty: "100 " + unit, typical: {}, historyAmounts: [100], aliases: [] };
    applyServingFields(apiFood, r);
    if (!(num(apiFood.servingGrams) > 0) && src !== "ciqual") { var apiOff = offServing(r); if (apiOff) applyServingFields(apiFood, apiOff); }
    if (r.catalogId) apiFood.catalogId = r.catalogId;
    return apiFood;
  }
  var searchSeq = 0, searchDebounce = null;
  var mainSearchControllers = [];
  function trackMainSearch() {
    if (inTemplate()) return null;
    var ctrl = { aborted: false, controller: typeof AbortController !== "undefined" ? new AbortController() : null };
    ctrl.signal = ctrl.controller ? ctrl.controller.signal : undefined;
    mainSearchControllers.push(ctrl);
    return ctrl;
  }
  function untrackMainSearch(ctrl) {
    var i = mainSearchControllers.indexOf(ctrl);
    if (i >= 0) mainSearchControllers.splice(i, 1);
  }
  function cancelled(ctrl) { return !!(ctrl && ctrl.aborted); }
  function searchApi(params, ctrl) { return ctrl ? apiSearch(params, ctrl) : apiSearch(params); }

  function selectAddTab(tab) {
    if (inTemplate()) { sheet.tab = tab; renderAdd(); return; }
    var query = String(sheet.q || "").trim();
    if (tab === "ia" && query && sheet.ai) {
      var ai = sheet.ai;
      var current = String(ai.text || "");
      var pending = ai.busy || ai.photoLoading || voiceFor(ai) || ai.result || (ai.items && ai.items.length) || ai.manual;
      var copied = typeof ai.copiedSearch === "string" && current === ai.copiedSearch;
      if (!pending && (current === "" || copied)) {
        ai.text = query;
        ai.copiedSearch = query;
      }
    }
    clearTimeout(searchDebounce);
    searchDebounce = null;
    ++searchSeq;
    mainSearchControllers.splice(0).forEach(function (ctrl) {
      ctrl.aborted = true;
      if (ctrl.controller) ctrl.controller.abort();
    });
    sheet.q = ""; sheet.lastQ = "";
    sheet.results = null;
    sheet.barcodeResult = null;
    sheet.barcodeMode = false;
    sheet.searchError = "";
    sheet.searching = false;
    sheet.tab = tab;
    renderAdd();
  }

  function runSearch() {
    if (!sheet || sheet.kind !== "add") return;
    var q = sheet.q.trim();
    sheet.barcodeResult = null;
    if (!q) { sheet.results = null; sheet.searching = false; renderAdd(); return; }
    var seq = ++searchSeq;
    var ctrl = trackMainSearch();
    sheet.searching = true; sheet.searchError = "";
    renderAdd();
    var request = searchApi("q=" + encodeURIComponent(q), ctrl).then(function (apiRes) {
      if (cancelled(ctrl)) return [];
      if (apiRes && apiRes.length) return apiRes;
      var fallback = ctrl ? offSearch(q, ctrl) : offSearch(q);
      return Promise.all([loadCiqual(), fallback.catch(function () { return null; })]).then(function (r) {
        if (cancelled(ctrl)) return [];
        var off = r[1];
        if (off === null && !ciqualSearch(q).length) sheet.searchError = "Open Food Facts indisponible pour l’instant.";
        return ciqualSearch(q).concat(off || []);
      });
    }).then(function (list) {
      if (cancelled(ctrl)) return;
      if (!sheet || seq !== searchSeq) return;
      sheet.results = list; sheet.searching = false;
      renderAdd();
    });
    if (ctrl) request.then(function () { untrackMainSearch(ctrl); }, function () { untrackMainSearch(ctrl); });
  }
  function lookupBarcode(code) {
    code = String(code || "").replace(/\D/g, "");
    if (code.length < 6) { toast("Code-barres invalide."); return; }
    if (sheet && sheet.kind === "scan") sheet = sheet.returnTo || sheet;
    if (!sheet || sheet.kind !== "add") return;
    var ctrl = trackMainSearch();
    sheet.searching = true; sheet.searchError = ""; sheet.results = []; sheet.barcodeResult = null; sheet.q = ""; sheet.barcodeMode = true;
    renderAdd();
    var request = searchApi("barcode=" + encodeURIComponent(code), ctrl).then(function (apiRes) {
      if (cancelled(ctrl)) return null;
      if (apiRes && apiRes.length) return apiRes[0];
      var opts = { cache: "no-store" };
      if (ctrl && ctrl.signal) opts.signal = ctrl.signal;
      return fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(code) + ".json?fields=code,product_name,product_name_fr,brands,nutriments,nutrition_data_per,serving_size,serving_quantity,serving_quantity_unit", opts)
        .then(function (r) { return r.json(); })
        .then(function (d) { return d && d.product ? offProduct(d.product) : null; });
    }).then(function (p) {
      if (cancelled(ctrl)) return;
      if (!sheet) return;
      sheet.searching = false;
      if (p) { sheet.barcodeResult = p; rememberExternal(p); }
      else sheet.searchError = "Produit " + code + " introuvable.";
      renderAdd();
    }).catch(function () { if (cancelled(ctrl)) return; if (!sheet) return; sheet.searching = false; sheet.searchError = "Recherche du code-barres impossible."; renderAdd(); });
    if (ctrl) request.then(function () { untrackMainSearch(ctrl); }, function () { untrackMainSearch(ctrl); });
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
    var existingFood = foodById(food.id) || foodByName(food.name);
    if (existingFood) {
      if (num(food.servingGrams) > 0 && !(num(existingFood.servingGrams) > 0)) {
        existingFood.servingGrams = num(food.servingGrams);
        if (food.servingLabel) existingFood.servingLabel = food.servingLabel;
        persistCatalog();
      }
      return existingFood;
    }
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
    var v = document.getElementById("neVideo");
    if (v && v.srcObject) { try { v.srcObject.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} v.srcObject = null; }
  }
  function scanHtml() {
    var supported = "BarcodeDetector" in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    return '<div class="ne-top"><button type="button" class="ne-backbtn" data-ne-scanclose aria-label="Retour">‹</button><h3>Code-barres</h3><button type="button" class="ne-x" data-ne-close aria-label="Fermer">×</button></div>' +
      '<div class="ne-body ne-scanbody">' +
      (supported ? '<video id="neVideo" playsinline muted></video><div class="ne-cap center" id="neScanHint">Place le code-barres dans le cadre.</div>' : '<div class="ne-note">Le scan caméra n’est pas disponible sur ce navigateur. Saisis le code-barres (EAN) à la main.</div>') +
      '<div class="ne-ai-input"><input type="text" id="neEan" inputmode="numeric" pattern="[0-9]*" placeholder="Ex. 3017620422003" aria-label="Code-barres EAN"><button type="button" class="ne-ai-go" data-ne-ean>Chercher</button></div></div>';
  }
  function renderScan() {
    if (!sheet || sheet.kind !== "scan") return;
    openBack(scanHtml(), "ne-scan-sheet");
  }
  function openBarcode() {
    stopScan();
    var supported = "BarcodeDetector" in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    var prev = sheet;
    sheet = { kind: "scan", returnTo: prev, slot: prev && prev.slot };
    renderScan();
    if (!supported) return;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then(function (stream) {
      if (!sheet || sheet.kind !== "scan") { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} return; }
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
    // v1.4.21 : le poids affiché est celui renvoyé (grams), 100 g seulement s'il manque.
    // Base de calcul = per100g si fourni, sinon valeurs de l'aliment ÷ poids renvoyé.
    it = it && typeof it === "object" ? it : { name: String(it || "") };
    var grams = parseGrams(it);
    var per = it.per100g || it.per100 || it.per_100g || it.per100G || null;
    var kcal = num(it.calories != null ? it.calories : it.kcal);
    var tot = { calories: kcal, protein: num(it.protein != null ? it.protein : it.proteines), carbs: num(it.carbs != null ? it.carbs : (it.glucides != null ? it.glucides : it.carbohydrates)), fat: num(it.fat != null ? it.fat : it.lipides) };
    var base;
    if (per && typeof per === "object" && (num(per.calories != null ? per.calories : per.kcal) != null)) {
      base = { calories: num(per.calories != null ? per.calories : per.kcal) || 0, protein: num(per.protein) || 0, carbs: num(per.carbs) || 0, fat: num(per.fat) || 0 };
    } else if (grams != null && grams > 0) {
      var f = 100 / grams;
      base = { calories: (tot.calories || 0) * f, protein: (tot.protein || 0) * f, carbs: (tot.carbs || 0) * f, fat: (tot.fat || 0) * f };
    } else {
      base = { calories: tot.calories || 0, protein: tot.protein || 0, carbs: tot.carbs || 0, fat: tot.fat || 0 };
    }
    var baseGrams = (per && typeof per === "object") || (grams != null && grams > 0) ? 100 : null;
    if (grams == null && baseGrams == null && tot.calories != null) { grams = null; }
    if (grams == null) grams = 100;
    var aiOut = { name: aiFoodName(String(it.name || it.label || fallbackName || "Aliment")), grams: grams, baseGrams: baseGrams, base: base, qty: typeof (it.qty != null ? it.qty : it.quantity) === "string" ? (it.qty != null ? it.qty : it.quantity) : "", note: it.note ? String(it.note) : "" };
    if (num(it.servingGrams) > 0) { aiOut.servingGrams = num(it.servingGrams); if (it.servingLabel) aiOut.servingLabel = capFirst(it.servingLabel); }
    return aiOut;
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
      var note = d.note || (typeof d.notes === "string" ? d.notes : Array.isArray(d.notes) ? d.notes.join(" ") : "") || (d.result && d.result.note) || (d.estimate && d.estimate.note) || "";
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
  /* Photo du plat : conservée uniquement en mémoire, redimensionnée avant envoi. */
  var aiPhotoInput = null, aiPhotoTarget = null;
  function compressAiPhoto(file) {
    return new Promise(function (resolve, reject) {
      if (!file || (file.type && file.type.indexOf("image/") !== 0)) { reject(new Error("format")); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error("dimensions");
          var scale = Math.min(1, 1280 / Math.max(w, h));
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          var ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("canvas");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          var data = canvas.toDataURL("image/jpeg", 0.8);
          canvas.width = 0; canvas.height = 0;
          if (!data || data.indexOf("data:image/jpeg;base64,") !== 0) throw new Error("jpeg");
          URL.revokeObjectURL(url);
          resolve(data);
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("decode")); };
      img.src = url;
    });
  }
  function clearAiPhotoResult(ai) {
    ai.items = null; ai.result = null; ai.note = ""; ai.error = ""; ai.fallback = false;
    if (ai.manual) ai.manual = false;
  }
  function saveAiManualDraft() {
    if (sheet && sheet.ai && sheet.ai.manual && document.querySelector("#neSheetBack [data-ne-cf]")) {
      sheet.custom = sheet.custom || {};
      readCustomFields();
    }
  }
  function pickAiPhoto() {
    if (!sheet || !sheet.ai || sheet.ai.busy || sheet.ai.photoLoading || voiceFor(sheet.ai)) return;
    saveAiManualDraft();
    if (!aiPhotoInput) {
      // Hors de la feuille : une nouvelle vue de la feuille ne perd pas le fichier choisi.
      aiPhotoInput = document.createElement("input");
      aiPhotoInput.type = "file";
      aiPhotoInput.id = "neAiPhoto";
      aiPhotoInput.accept = "image/*";
      aiPhotoInput.hidden = true;
      document.body.appendChild(aiPhotoInput);
      aiPhotoInput.addEventListener("change", function () {
        var file = aiPhotoInput.files && aiPhotoInput.files[0];
        var target = aiPhotoTarget;
        aiPhotoInput.value = "";
        if (!file || !target || !sheet || sheet.ai !== target || target.busy) return;
        target.photoLoading = true;
        renderAdd();
        compressAiPhoto(file).then(function (data) {
          target.photoLoading = false;
          if (!sheet || sheet.ai !== target) return;
          saveAiManualDraft();
          clearAiPhotoResult(target);
          target.image = data;
          renderAdd();
        }).catch(function () {
          target.photoLoading = false;
          if (!sheet || sheet.ai !== target) return;
          aiFail("Impossible de lire cette photo. Choisis une autre image (JPEG ou PNG), ou saisis les valeurs toi-même.");
        });
      });
    }
    aiPhotoTarget = sheet.ai;
    aiPhotoInput.value = "";
    aiPhotoInput.click();
  }
  function removeAiPhoto() {
    if (!sheet || !sheet.ai || sheet.ai.busy || voiceFor(sheet.ai)) return;
    saveAiManualDraft();
    clearAiPhotoResult(sheet.ai);
    sheet.ai.image = null;
    renderAdd();
  }
  function photoAiFail(res) {
    if (!sheet || !sheet.ai || !sheet.ai.image) { aiFail(AI_ERR_GENERIC); return; }
    if (res && res.status === 413) { aiFail("Cette photo est trop volumineuse pour être envoyée. Choisis une autre photo, ou saisis les valeurs toi-même."); return; }
    if (res && (res.status === 401 || res.status === 403)) { aiFail("Impossible d’envoyer la photo : la connexion au serveur a été refusée. Tu peux saisir les valeurs toi-même."); return; }
    aiFail("Impossible d’estimer ce plat à partir de la photo. Réessaie avec une autre photo, décris ton plat, ou saisis les valeurs toi-même.");
  }

  /* Dictée vocale : enregistrement local, transcription par le serveur. */
  var voiceSession = null;
  var VOICE_MAX_MS = 60000;
  var VOICE_CLOSE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  var VOICE_MIC = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v3.5M8.5 21.5h7"/></svg>';
  var VOICE_STOP = '<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>';

  function voiceFor(ai) { return voiceSession && voiceSession.ai === ai ? voiceSession : null; }
  function voiceCurrent(s) { return !!s && voiceSession === s && !!sheet && sheet.kind === "add" && sheet.ai === s.ai; }
  function voiceTime(sec) { sec = Math.max(0, Math.min(60, Math.floor(sec))); return "0:" + (sec < 10 ? "0" : "") + sec; }
  function resizeAiText() {
    var el = document.getElementById("neAiText");
    if (!el || el.tagName !== "TEXTAREA") return;
    el.style.height = "44px";
    var h = el.scrollHeight + 2;
    el.style.height = Math.max(44, Math.min(132, h)) + "px";
    el.style.overflowY = h > 132 ? "auto" : "hidden";
  }
  function voiceButton(ai, locked) {
    var s = voiceFor(ai), rec = s && s.state === "recording";
    var label = rec ? "Arrêter l’enregistrement et transcrire" : "Dicter la description du plat";
    var disabled = ai.busy || ai.photoLoading || (s && !rec);
    return '<button type="button" class="ne-ai-camera ne-ai-mic' + (rec ? ' is-recording' : '') + '" data-ne-aimic aria-label="' + label + '" title="' + label + '" aria-pressed="' + (rec ? "true" : "false") + '"' + (disabled ? " disabled" : "") + '>' + (rec ? VOICE_STOP : VOICE_MIC) + '</button>';
  }
  function voicePanel(ai) {
    var s = voiceFor(ai);
    var cancel = '<button type="button" class="ne-voice-cancel" data-ne-aivoicecancel aria-label="Annuler la dictée" title="Annuler la dictée"><span>' + VOICE_CLOSE + '</span></button>';
    if (s && s.state === "recording") {
      var secs = (Date.now() - s.started) / 1000;
      return '<div class="ne-voice is-recording"><div class="ne-voice-row"><span class="ne-voice-dot" aria-hidden="true"></span><b>Enregistrement</b>' +
        '<span class="ne-voice-timer" role="timer" aria-label="Durée de l’enregistrement"><b id="neVoiceTime">' + voiceTime(secs) + '</b> / 0:60</span>' + cancel + '</div>' +
        '<div class="ne-voice-bottom"><span class="ne-voice-level" id="neVoiceLevel" role="img" aria-label="Niveau sonore du micro"><i></i><i></i><i></i><i></i><i></i><i></i></span>' +
        '<span id="neVoiceHint">' + (secs >= 50 ? "Arrêt automatique imminent" : "Touche encore pour terminer") + '</span></div></div>';
    }
    if (s && s.state === "requesting") {
      return '<div class="ne-voice is-single"><div class="ne-voice-row" role="status"><span class="ne-spin" aria-hidden="true"></span><b class="ne-voice-grow">Autorisation du micro…</b>' + cancel + '</div></div>';
    }
    if (s) {
      return '<div class="ne-voice' + (s.auto ? '' : ' is-single') + '"><div class="ne-voice-row"><span class="ne-spin" aria-hidden="true"></span><b class="ne-voice-grow" role="status">Transcription…</b>' + cancel + '</div>' +
        (s.auto ? '<div class="ne-voice-bottom"><span>Limite de 60 s atteinte.</span></div>' : '') + '</div>';
    }
    if (ai.voiceError) return '<div class="ne-voice-error" role="alert">' + esc(ai.voiceError) + '</div>';
    if (ai.voiceDone && !ai.busy && !(ai.items && ai.items.length) && !ai.result) return '<div class="ne-ai-photo-hint" role="status">Texte transcrit. Corrige-le si besoin, puis touche Estimer.</div>';
    return "";
  }
  function refreshVoice() {
    if (!sheet || sheet.kind !== "add") return;
    var card = document.querySelector("#neSheetBack .ne-ai");
    if (!card) return;
    saveAiManualDraft();
    if (sheet.ai.result) readAiFields();
    var field = document.getElementById("neAiText");
    if (field) sheet.ai.text = field.value;
    var active = document.activeElement;
    var activeId = active && active.id;
    var activeAttr = null;
    ["data-ne-aimic", "data-ne-aivoicecancel", "data-ne-aiphoto", "data-ne-ai", "data-ne-aigrams", "data-ne-aif", "data-ne-cf"].some(function (a) {
      if (active && active.hasAttribute && active.hasAttribute(a)) { activeAttr = a; return true; }
      return false;
    });
    var activeVal = activeAttr ? active.getAttribute(activeAttr) : "";
    var start = null, end = null, fieldScroll = field ? field.scrollTop : 0;
    if (active && card.contains(active)) { try { start = active.selectionStart; end = active.selectionEnd; } catch (e) {} }
    var body = card.closest(".ne-body"), scroll = body ? body.scrollTop : 0;
    card.outerHTML = aiCard(false);
    resizeAiText();
    var next = document.querySelector("#neSheetBack .ne-ai");
    var f = null;
    if (active && card.contains(active) && next) {
      if (activeId) f = document.getElementById(activeId);
      else if (activeAttr) {
        Array.prototype.some.call(next.querySelectorAll("[" + activeAttr + "]"), function (el) {
          if (el.getAttribute(activeAttr) === activeVal) { f = el; return true; }
          return false;
        });
      }
    }
    if (f && !f.disabled) {
      try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }
      try { if (start != null) f.setSelectionRange(start, end == null ? start : end); } catch (e) {}
      if (f.id === "neAiText") f.scrollTop = fieldScroll;
    }
    if (body) body.scrollTop = scroll;
    if (voiceSession) updateVoiceMeter(voiceSession);
  }
  function voiceRelease(s) {
    clearTimeout(s.limitTimer); clearInterval(s.timer);
    s.limitTimer = null; s.timer = null;
    if (s.frame) { cancelAnimationFrame(s.frame); s.frame = null; }
    if (s.stream) {
      s.stream.getTracks().forEach(function (tr) { tr.onended = null; try { tr.stop(); } catch (e) {} });
      s.stream = null;
    }
    try { if (s.source) s.source.disconnect(); } catch (e) {}
    s.source = null; s.analyser = null;
    if (s.ctx) { try { var p = s.ctx.close(); if (p && p.catch) p.catch(function () {}); } catch (e) {} s.ctx = null; }
  }
  function cancelVoice(silent) {
    var s = voiceSession;
    if (!s) return;
    voiceSession = null;
    if (s.recorder) {
      s.recorder.ondataavailable = null; s.recorder.onstop = null; s.recorder.onerror = null;
      try { if (s.recorder.state !== "inactive") s.recorder.stop(); } catch (e) {}
    }
    clearTimeout(s.timeout);
    if (s.ctl) { try { s.ctl.abort(); } catch (e) {} }
    voiceRelease(s);
    s.chunks = [];
    if (!silent && sheet && sheet.ai === s.ai) refreshVoice();
  }
  function voiceFail(s, message) {
    if (!voiceCurrent(s)) { if (voiceSession === s) cancelVoice(true); return; }
    cancelVoice(true);
    s.ai.voiceError = message;
    s.ai.voiceDone = false;
    refreshVoice();
  }
  function voiceMime() {
    var MR = window.MediaRecorder;
    var ios = /iPad|iPhone|iPod/i.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var types = ios ? ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"] : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
    if (MR && MR.isTypeSupported) {
      for (var i = 0; i < types.length; i++) {
        try { if (MR.isTypeSupported(types[i])) return types[i]; } catch (e) {}
      }
    }
    return "";
  }
  function updateVoiceMeter(s) {
    if (!s || s.state !== "recording") return;
    var level = document.getElementById("neVoiceLevel");
    if (!level) return;
    var weights = [.55, .8, 1, .7, .9, .6];
    Array.prototype.forEach.call(level.children, function (bar, i) {
      bar.style.height = Math.round(4 + 18 * Math.min(1, (s.level || 0) * weights[i] * 1.25)) + "px";
    });
  }
  function tickVoice(s) {
    if (!voiceCurrent(s) || s.state !== "recording") return;
    var elapsed = Date.now() - s.started;
    if (elapsed >= VOICE_MAX_MS) { stopVoice(true); return; }
    var t = document.getElementById("neVoiceTime");
    if (t) t.textContent = voiceTime(elapsed / 1000);
    var h = document.getElementById("neVoiceHint");
    if (h && elapsed >= 50000) h.textContent = "Arrêt automatique imminent";
  }
  function startVoice() {
    if (!sheet || !sheet.ai || sheet.ai.busy || sheet.ai.photoLoading || voiceSession) return;
    var ai = sheet.ai;
    ai.voiceError = ""; ai.voiceDone = false;
    var s = { ai: ai, state: "requesting", chunks: [], level: 0 };
    voiceSession = s;
    if (window.isSecureContext === false || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      voiceFail(s, "L’enregistrement audio n’est pas disponible dans ce navigateur. Tu peux écrire ta description dans le champ.");
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try {
        s.ctx = new AC();
        if (s.ctx.state === "suspended" && s.ctx.resume) { var resumed = s.ctx.resume(); if (resumed && resumed.catch) resumed.catch(function () {}); }
      } catch (e) { s.ctx = null; }
    }
    refreshVoice();
    var request;
    try {
      request = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) { request = Promise.reject(e); }
    Promise.resolve(request).then(function (stream) {
      if (!voiceCurrent(s)) { stream.getTracks().forEach(function (tr) { tr.stop(); }); return; }
      s.stream = stream;
      try {
        var mime = voiceMime();
        var opts = mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : { audioBitsPerSecond: 64000 };
        try { s.recorder = new window.MediaRecorder(stream, opts); }
        catch (e) { s.recorder = mime ? new window.MediaRecorder(stream, { mimeType: mime }) : new window.MediaRecorder(stream); }
        s.mime = s.recorder.mimeType || mime || "";
        s.recorder.ondataavailable = function (ev) { if (voiceSession === s && ev.data && ev.data.size) s.chunks.push(ev.data); };
        s.recorder.onerror = function () { voiceFail(s, "L’enregistrement a été interrompu. Réessaie ou écris ta description."); };
        s.recorder.onstop = function () { finishVoice(s); };
        s.recorder.start();
      } catch (e) {
        voiceFail(s, "Impossible de démarrer l’enregistrement. Réessaie ou écris ta description.");
        return;
      }
      s.state = "recording";
      s.started = Date.now();
      s.limitTimer = setTimeout(function () { if (voiceCurrent(s)) stopVoice(true); }, VOICE_MAX_MS);
      s.timer = setInterval(function () { tickVoice(s); }, 200);
      stream.getAudioTracks().forEach(function (tr) {
        tr.onended = function () { if (voiceCurrent(s) && s.state === "recording") stopVoice(false); };
      });
      if (s.ctx) {
        try {
          s.source = s.ctx.createMediaStreamSource(stream);
          s.analyser = s.ctx.createAnalyser();
          s.analyser.fftSize = 512;
          s.source.connect(s.analyser);
          var data = new Uint8Array(s.analyser.fftSize), last = 0;
          var draw = function (now) {
            if (!voiceCurrent(s) || s.state !== "recording" || !s.analyser) return;
            if (now - last >= 60) {
              last = now;
              s.analyser.getByteTimeDomainData(data);
              var sum = 0;
              for (var i = 0; i < data.length; i++) { var v = (data[i] - 128) / 128; sum += v * v; }
              s.level = Math.min(1, Math.sqrt(sum / data.length) * 5);
              updateVoiceMeter(s);
            }
            s.frame = requestAnimationFrame(draw);
          };
          s.frame = requestAnimationFrame(draw);
        } catch (e) { /* L’enregistrement reste possible sans indicateur de niveau. */ }
      }
      refreshVoice();
    }).catch(function (err) {
      if (!voiceCurrent(s)) return;
      var name = err && err.name;
      var msg;
      if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
        msg = "Accès au micro refusé. Autorise le micro dans les réglages de ton navigateur, ou écris ta description.";
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        msg = "Aucun micro détecté. Tu peux écrire ta description dans le champ.";
      } else {
        msg = "Impossible d’accéder au micro. Réessaie ou écris ta description.";
      }
      voiceFail(s, msg);
    });
  }
  function stopVoice(auto) {
    var s = voiceSession;
    if (!voiceCurrent(s) || s.state !== "recording") return;
    s.state = "transcribing";
    s.auto = !!auto;
    clearTimeout(s.limitTimer); clearInterval(s.timer);
    s.timeout = setTimeout(function () {
      voiceFail(s, "La transcription prend trop de temps. Réessaie ou écris ta description.");
    }, 30000);
    try {
      if (s.recorder.state === "inactive") finishVoice(s);
      else s.recorder.stop();
    } catch (e) {
      voiceFail(s, "Impossible de terminer l’enregistrement. Réessaie ou écris ta description.");
      return;
    }
    refreshVoice();
  }
  function finishVoice(s) {
    if (!voiceCurrent(s) || s.finished) return;
    s.finished = true;
    var type = (s.recorder && s.recorder.mimeType) || (s.chunks[0] && s.chunks[0].type) || s.mime || "audio/webm";
    voiceRelease(s);
    if (s.state === "recording") {
      s.state = "transcribing";
      s.timeout = setTimeout(function () { voiceFail(s, "La transcription prend trop de temps. Réessaie ou écris ta description."); }, 30000);
    }
    var blob = new Blob(s.chunks, { type: type });
    s.chunks = [];
    if (!blob.size) {
      voiceFail(s, "Aucun son enregistré. Touche le micro pour réessayer, ou écris ta description.");
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () { voiceFail(s, "Impossible de lire l’enregistrement. Réessaie ou écris ta description."); };
    reader.onload = function () {
      if (!voiceCurrent(s)) return;
      var audio = reader.result;
      if (typeof audio !== "string" || !audio) {
        voiceFail(s, "Impossible de lire l’enregistrement. Réessaie ou écris ta description.");
        return;
      }
      s.ctl = window.AbortController ? new AbortController() : null;
      var opts = { method: "POST", cache: "no-store", headers: authHeaders(token(), true), body: JSON.stringify({ audio: audio }) };
      if (s.ctl) opts.signal = s.ctl.signal;
      fetch(API_BASE + "/api/nutrition/transcribe", opts).then(readJson).then(function (res) {
        if (!voiceCurrent(s)) return;
        var d = res.d;
        if (!res.ok || d.ok !== true || typeof d.text !== "string") {
          var msg = "La transcription a échoué. Réessaie ou écris ta description.";
          if (res.status === 401 || res.status === 403) msg = "L’envoi de la dictée a été refusé par le serveur. Tu peux écrire ta description dans le champ.";
          if (res.status === 413) msg = "L’enregistrement est trop volumineux. Fais une dictée plus courte, ou écris ta description.";
          voiceFail(s, msg);
          return;
        }
        var added = d.text.replace(/\s+/g, " ").trim();
        if (!added) {
          voiceFail(s, "Aucune parole reconnue. Touche le micro pour réessayer, ou écris ta description.");
          return;
        }
        var field = document.getElementById("neAiText");
        var previous = field ? field.value : String(s.ai.text || "");
        var base = previous.replace(/\s+$/, "");
        var separator = /[,;:.!?…]$/.test(base) ? " " : ", ";
        s.ai.text = previous.trim() ? base + separator + added : added;
        if (field) field.value = s.ai.text;
        clearTimeout(s.timeout);
        voiceSession = null;
        s.ai.voiceError = "";
        s.ai.voiceDone = true;
        refreshVoice();
        field = document.getElementById("neAiText");
        if (field) {
          try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); }
          try { field.setSelectionRange(field.value.length, field.value.length); } catch (e) {}
          field.scrollTop = field.scrollHeight;
          resizeAiText();
        }
      }).catch(function () {
        if (voiceCurrent(s)) voiceFail(s, "La transcription a échoué. Vérifie ta connexion et réessaie, ou écris ta description.");
      });
    };
    try { reader.readAsDataURL(blob); }
    catch (e) { voiceFail(s, "Impossible de lire l’enregistrement. Réessaie ou écris ta description."); }
  }
  function toggleVoice() {
    if (!sheet || !sheet.ai) return;
    var s = voiceFor(sheet.ai);
    if (s) { if (s.state === "recording") stopVoice(false); return; }
    startVoice();
  }
  window.addEventListener("pagehide", function () { cancelVoice(true); });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" && voiceSession && voiceSession.state === "recording") stopVoice(false);
  });
  window.addEventListener("resize", resizeAiText);

  function estimateAI() {
    if (!sheet || !sheet.ai) return;
    if (sheet.ai.busy || voiceFor(sheet.ai)) return; // pas de double envoi pendant l’attente
    var input = document.getElementById("neAiText");
    var text = input ? input.value.trim() : sheet.ai.text;
    sheet.ai.text = text;
    if (sheet.ai.photoLoading) return;
    if (!text && !sheet.ai.image) { toast("Décris le plat à estimer ou ajoute une photo."); return; }
    saveAiManualDraft();
    stopAiPoll();
    var seq = aiSeq;
    var payload = { text: text, description: text, meal: sheet.slot, date: sheet.date || currentDate() };
    if (sheet.ai.image) payload.image = sheet.ai.image;
    sheet.ai.voiceError = ""; sheet.ai.voiceDone = false;
    sheet.ai.fallback = false;
    sheet.ai.busy = true; sheet.ai.error = ""; sheet.ai.manual = false; sheet.ai.result = null; sheet.ai.items = null; sheet.ai.note = "";
    renderAdd();
    var t = token();
    var date = sheet.date || currentDate();
    fetch(API_BASE + "/api/nutrition/estimate", { method: "POST", cache: "no-store", headers: authHeaders(t, true), body: JSON.stringify(payload) })
      .then(readJson)
      .then(function (res) {
        if (seq !== aiSeq) return;
        var d = res.d;
        if ((res.status === 202 && d.status !== "done") || d.status === "pending" || d.status === "queued" || d.status === "running") {
          var id = d.requestId || d.id;
          if (!id) { photoAiFail(res); return; }
          if (sheet && sheet.ai) { sheet.ai.fallback = true; if (sheet.kind === "add") renderAdd(); }
          aiTimer = setTimeout(function () { pollAi(String(id), seq, 1, Date.now()); }, AI_POLL_MS);
          return;
        }
        if (sheet && sheet.ai && sheet.ai.image && (d.status === "error" || d.ok === false || !res.ok)) { photoAiFail(res); return; }
        if (d.status === "error") { var sm = serverMsg(d); aiFail(sm ? "L’IA n’a pas pu estimer ce plat : " + sm + " Tu peux saisir les valeurs toi-même." : AI_ERR_GENERIC); return; }
        if (!res.ok) { aiFail(AI_ERR_GENERIC); return; }
        if (!applyAiPayload(d, text || "Photo du plat")) {
          if (sheet && sheet.ai && sheet.ai.image) aiFail("Aucun aliment reconnu sur cette photo. Essaie une photo plus nette, décris ton plat, ou saisis les valeurs toi-même.");
          else aiFail(AI_ERR_GENERIC);
        }
      })
      .catch(function () {
        if (seq !== aiSeq) return;
        if (sheet && sheet.ai && sheet.ai.image) aiFail("Envoi de la photo impossible. Vérifie ta connexion et réessaie, ou saisis les valeurs toi-même.");
        else aiFail(AI_ERR_GENERIC);
      });
  }
  function pollAi(id, seq, attempt, started) {
    if (seq !== aiSeq) return;
    if (attempt > AI_MAX_ATTEMPTS || Date.now() - started > AI_MAX_MS + AI_POLL_MS) {
      aiFail("L’IA n’a pas répondu à temps (plus d’une minute). Réessaie, ou saisis les valeurs toi-même.");
      return;
    }
    var t = token();
    fetch(API_BASE + "/api/nutrition/estimate?id=" + encodeURIComponent(id), { method: "GET", cache: "no-store", headers: authHeaders(t, false) })
      .then(readJson)
      .then(function (res) {
        if (seq !== aiSeq) return;
        var d = res.d;
        if (d.status === "error") { var sm = serverMsg(d); aiFail(sm ? "L’IA n’a pas pu estimer ce plat : " + sm + " Tu peux saisir les valeurs toi-même." : "L’estimation IA a échoué. Réessaie, ou saisis les valeurs toi-même."); return; }
        if (res.status === 401 || res.status === 403) { aiFail(AI_ERR_GENERIC); return; }
        var items = aiItemsOf(d);
        if (d.status === "done" || (items && d.status !== "pending" && res.ok && res.status !== 202)) {
          if (!applyAiPayload(d, sheet.ai.text)) aiFail("L’IA n’a renvoyé aucune estimation exploitable. Réessaie, ou saisis les valeurs toi-même.");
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
  function openAiDetail(i) {
    var it = sheet.ai && sheet.ai.items && sheet.ai.items[i];
    if (!it) return;
    var g = num(it.grams);
    if (g == null || !(g > 0)) g = 100;
    var bg = num(it.baseGrams) > 0 ? num(it.baseGrams) : 100;
    var b = it.base || {};
    var food = { id: "ia_" + slug(it.name), name: it.name, aliases: [], source: "ia", kind: "weight", unit: "g", perAmount: bg,
      per: { calories: num(b.calories) || 0, protein: num(b.protein) || 0, carbs: num(b.carbs) || 0, fat: num(b.fat) || 0 },
      defaultAmount: g, defaultQty: null, typical: {}, historyAmounts: [] };
    if (num(it.servingGrams) > 0) { food.servingGrams = num(it.servingGrams); if (it.servingLabel) food.servingLabel = capFirst(it.servingLabel); }
    var snap = clone(sheet);
    openWeight({ food: food, slot: sheet.slot, date: sheet.date || currentDate(), amount: g, mode: "add", returnTo: snap });
    sheet.aiIndex = i;
  }
  function addAiItems() {
    var items = (sheet.ai && sheet.ai.items) || [];
    if (!items.length) return;
    if (inTemplate()) {
      items.forEach(function (it) { templateAddDraft(draftFromAi(it)); });
      sheet.ai = { text: "", result: null, busy: false, error: "" };
      sheet.tpl.tool = "search";
      renderAdd();
      toast(items.length + " aliment" + (items.length > 1 ? "s" : "") + " ajouté" + (items.length > 1 ? "s" : "") + " au repas type", 2000);
      return;
    }
    var out = items.map(function (it) {
      var m = aiItemMacros(it);
      var qtyTxt = it.qty && !/\s*(g|ml)$/.test(String(it.qty)) ? it.qty : (it.grams != null ? fmtAmount(it.grams) + " g" : (it.qty || ""));
      return { name: it.name, qty: qtyTxt, calories: Math.round(m.calories), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) };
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
    var mode = servingOf(food) ? (isPieceFood(food) ? "piece" : "g") : null;
    if (opts.qtyMode && servingOf(food)) mode = opts.qtyMode;
    sheet = { kind: "weight", food: food, slot: opts.slot, date: opts.date || currentDate(), amount: amount, mode: opts.mode || "add", index: opts.index, returnTo: opts.returnTo || null, qtyMode: mode, askServing: piecePromptNeeded(food) };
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
  function baseLineHtml(food, mode) {
    var sv = servingOf(food);
    var badge = food.source === "ciqual" ? ' · <span class="ne-badge cq">Ciqual</span>' : food.source === "off" ? ' · <span class="ne-badge off">Open Food Facts</span>' : food.source === "usda" ? ' · <span class="ne-badge cq">USDA</span>' : "";
    var txt;
    if (sv && isPieceFood(food) && mode === "g") {
      var per = food.per || {};
      txt = "Base : " + frNum((num(per.calories) || 0) * 100 / sv.grams, 0) + " kcal / 100 g";
    } else if (sv && !isPieceFood(food) && mode === "piece") {
      var pw = computeMacros(food, sv.grams);
      txt = "Base : " + frNum(pw.calories, 0) + " kcal / " + pieceWord(sv.label, 1);
    } else if (sv && isPieceFood(food)) {
      txt = "Base : " + frNum((food.per || {}).calories, 0) + " kcal / " + pieceWord(sv.label, 1);
    } else {
      txt = (food.kind === "weight" ? "Base historique : " : "Base : ") + baseLabel(food);
    }
    return esc(txt) + badge;
  }
  function legendText(food, mode) {
    var sv = servingOf(food);
    var def = food.defaultAmount;
    if (sv) {
      var eq = "1 " + pieceWord(sv.label, 1) + " = " + fmtAmount(sv.grams) + " g";
      if (def == null) return eq;
      return eq + " · Portion par défaut : " + displayQtyLabel(food, def, mode);
    }
    if (def == null) return "";
    var diff = sheet.amount - def;
    if (Math.abs(diff) < 1e-9) return "Portion par défaut : " + qtyLabel(food, def);
    var unitTxt = food.kind === "weight" ? (food.unit || "g") : "";
    return (diff > 0 ? "+" : "−") + fmtAmount(Math.abs(diff)) + (unitTxt ? " " + unitTxt : "") + " par rapport au défaut de " + qtyLabel(food, def);
  }
  function historyChips(food, mode) {
    var hist = (food.historyAmounts || []).map(num).filter(function (h) { return h > 0; });
    if (hist.indexOf(sheet.amount) < 0 && sheet.mode === "edit") hist.push(sheet.amount);
    hist = hist.filter(function (h, i) { return hist.findIndex(function (x) { return Math.abs(x - h) < 1e-9; }) === i; }).sort(function (a, b) { return a - b; });
    var def = food.defaultAmount;
    if (hist.length <= 1 && (hist.length === 0 || def == null || Math.abs(hist[0] - def) < 1e-9)) return { html: "", count: hist.length };
    return { count: hist.length, html: '<div class="ne-hist">' + hist.map(function (h) { return '<button type="button" class="' + (Math.abs(h - sheet.amount) < 1e-9 ? "on" : "") + '" data-ne-hist="' + h + '">' + esc(displayQtyLabel(food, h, mode)) + "</button>"; }).join("") + '</div><div class="ne-cap center">Poids déjà enregistrés dans ton historique</div>' };
  }
  function impactHtml(p) {
    var total = Math.round(p.cur) === Math.round(p.next) ? frNum(p.cur, 0) + " kcal" : frNum(p.cur, 0) + " → " + frNum(p.next, 0) + " kcal";
    var solde = "";
    if (p.burned != null) {
      var v = Math.round(p.next - p.burned);
      solde = '<span class="ne-impact-solde">Solde <b>' + (v > 0 ? "+" : "") + frNum(v, 0) + " kcal</b></span>";
    }
    return '<span class="ne-impact-total">Total journée <b>' + total + "</b></span>" + solde;
  }
  function servingPromptHtml(food) {
    if (!sheet.askServing) return "";
    var label = pieceWord(pieceLabelOf(food), 1);
    var ask = "Poids " + pieceDe(label) + " " + label;
    return '<div class="ne-serving-ask"><label for="neServingG">' + esc(ask) + '</label><span class="ne-serving-in"><input type="text" inputmode="decimal" id="neServingG" placeholder="g" aria-label="' + esc(ask) + ' en grammes"><span>g</span></span>' +
      '<button type="button" class="ne-serving-ok" data-ne-serving-save>Enregistrer</button><button type="button" class="ne-serving-skip" data-ne-serving-skip>Plus tard</button></div>';
  }
  function renderWeight() {
    if (!sheet || sheet.kind !== "weight") return;
    var food = sheet.food, s = slotOf(sheet.slot);
    var mode = sheet.qtyMode;
    var p = dayTotalsPreview();
    var m = p.m;
    var fav = isFavFood(sheet.slot, food.id);
    var sv = servingOf(food);
    var disp = toDisplay(food, sheet.amount, mode);
    var chips = historyChips(food, mode);
    var html = '<div class="ne-top ne-wtop ne-detailtop">' +
      (sheet.returnTo ? '<button type="button" class="ne-backbtn" data-ne-wclose aria-label="Retour">‹</button>' : '<span class="ne-detail-spacer" aria-hidden="true"></span>') +
      '<h3 class="ne-detail-title">Détail de l’aliment</h3><div class="ne-wactions">' +
      '<button type="button" class="ne-star lg' + (fav ? " on" : "") + '" data-ne-favfood="' + esc(food.id) + '" aria-pressed="' + (fav ? "true" : "false") + '" aria-label="' + (fav ? "Retirer des favoris" : "Épingler aux favoris") + '">' + starSvg(fav, 20) + "</button>" +
      '<button type="button" class="ne-x" data-ne-wclose aria-label="Fermer">×</button></div></div>' +
      '<div class="ne-wname">' + esc(food.name) + "</div>" +
      '<div class="ne-wsub" id="neBase">' + baseLineHtml(food, mode) + "</div>" +
      '<div class="ne-fav-hint">' + (fav ? "<span>★ Favori " + esc(s.fav) + "</span> · épinglé aux favoris " + esc(favOfPhrase(sheet.slot)) : "☆ Touche l’étoile pour l’épingler aux favoris " + esc(favOfPhrase(sheet.slot))) + "</div>" +
      '<div class="ne-qtycard"><div class="ne-qtytitle">Quantité</div>' +
      (sv ? '<div class="ne-unitseg" role="group" aria-label="Unité"><button type="button" data-ne-unit="piece" class="' + (mode === "piece" ? "on" : "") + '" aria-pressed="' + (mode === "piece" ? "true" : "false") + '">' + esc(sv.label) + '</button><button type="button" data-ne-unit="g" class="' + (mode !== "piece" ? "on" : "") + '" aria-pressed="' + (mode !== "piece" ? "true" : "false") + '">Grammes</button></div>' : "") +
      servingPromptHtml(food) +
      '<div class="ne-wrow ne-stepper"><button type="button" class="ne-wbtn ne-round" data-ne-step="-1" aria-label="Moins">−</button>' +
      '<label class="ne-wbox ne-qtyval"><input type="text" inputmode="decimal" id="neAmount" value="' + esc(fmtAmount(Math.round(disp * 10) / 10)) + '" aria-label="Quantité"><span id="neUnit">' + esc(displayUnitText(food, mode, disp)) + "</span></label>" +
      '<button type="button" class="ne-wbtn ne-round" data-ne-step="1" aria-label="Plus">+</button></div>' +
      '<div class="ne-nudge" id="neNudge">' + esc(legendText(food, mode)) + "</div>" +
      chips.html + "</div>" +
      '<div class="ne-live"><div class="ne-live-head"><span>Valeurs en direct</span><div class="ne-big" id="neKcal">' + frNum(m.calories, 0) + "<small>kcal</small></div></div>" +
      '<div class="ne-mpills"><div class="ne-mp p"><span>Protéines</span><b id="neP">' + frNum(m.protein, 0) + ' g</b></div><div class="ne-mp g"><span>Glucides</span><b id="neG">' + frNum(m.carbs, 0) + ' g</b></div><div class="ne-mp l"><span>Lipides</span><b id="neL">' + frNum(m.fat, 0) + " g</b></div></div>" +
      '<div class="ne-impact" id="neImpact">' + impactHtml(p) + "</div></div>" +
      (sheet.mode === "edit"
        ? '<div class="ne-edit-cta"><button type="button" class="ne-cta danger" data-ne-delete>Supprimer</button><button type="button" class="ne-cta" data-ne-save>Mettre à jour</button></div>'
        : '<button type="button" class="ne-cta ne-cta-wide" data-ne-save>Ajouter ' + esc(mealToPhrase(sheet.slot)) + "</button>");
    openBack(html, "ne-weight");
  }
  function refreshWeightLive() {
    if (!sheet || sheet.kind !== "weight") return;
    var food = sheet.food, mode = sheet.qtyMode;
    var p = dayTotalsPreview(), m = p.m;
    var set = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
    var k = document.getElementById("neKcal"); if (k) k.innerHTML = frNum(m.calories, 0) + "<small>kcal</small>";
    set("neP", frNum(m.protein, 0) + " g"); set("neG", frNum(m.carbs, 0) + " g"); set("neL", frNum(m.fat, 0) + " g");
    var imp = document.getElementById("neImpact");
    if (imp) imp.innerHTML = impactHtml(p);
    set("neNudge", legendText(food, mode));
    document.querySelectorAll("#neSheetBack [data-ne-hist]").forEach(function (b) { b.classList.toggle("on", Math.abs(Number(b.getAttribute("data-ne-hist")) - sheet.amount) < 1e-9); });
    var disp = toDisplay(food, sheet.amount, mode);
    set("neUnit", displayUnitText(food, mode, disp));
  }
  function setAmount(a, updateInput) {
    if (!(a > 0)) a = toNative(sheet.food, displayStep(sheet.food, sheet.qtyMode), sheet.qtyMode);
    sheet.amount = Math.round(a * 1000) / 1000;
    if (updateInput) { var inp = document.getElementById("neAmount"); if (inp) inp.value = fmtAmount(Math.round(toDisplay(sheet.food, sheet.amount, sheet.qtyMode) * 10) / 10); }
    refreshWeightLive();
  }
  function savedQtyLabel(food, nativeAmount, mode) {
    if (servingOf(food) && mode) return displayQtyLabel(food, nativeAmount, mode);
    return qtyLabel(food, nativeAmount);
  }
  function makeEntryInMode(food, amount, slot, mode) {
    var it = makeEntry(food, amount, slot);
    it.qty = savedQtyLabel(food, amount, mode);
    return it;
  }
  function rememberServing(food, grams, label) {
    var target = foodById(food.id) || foodByName(food.name);
    if (!target) target = saveToCatalog(food);
    target.servingGrams = grams;
    target.servingLabel = capFirst(label || pieceLabelOf(food));
    target.servingPromptDone = true;
    food.servingGrams = target.servingGrams; food.servingLabel = target.servingLabel; food.servingPromptDone = true;
    persistCatalog();
    return target;
  }
  function saveServingPrompt() {
    var inp = document.getElementById("neServingG");
    var g = inp ? num(inp.value) : null;
    if (!(g > 0)) { toast("Indique le poids en grammes.", 2400); return; }
    rememberServing(sheet.food, Math.round(g * 100) / 100, pieceLabelOf(sheet.food));
    sheet.askServing = false;
    sheet.qtyMode = "piece";
    renderWeight();
  }
  function saveWeight() {
    var food = sheet.food, slot = sheet.slot, date = sheet.date;
    if (sheet.mode !== "edit" && sheet.returnTo && sheet.returnTo.kind === "add" && sheet.returnTo.tpl && (sheet.returnTo.view === "template" || sheet.returnTo.view === "new")) {
      var backTpl = sheet.returnTo;
      if (food.source && food.source !== "perso") food = saveToCatalog(food);
      backTpl.tpl.items.push(draftFromFood(food, sheet.amount, sheet.qtyMode));
      backTpl.tpl.dirty = true;
      backTpl.q = ""; backTpl.results = null; backTpl.barcodeResult = null; backTpl.searchError = "";
      sheet = backTpl;
      renderAdd();
      toast("Ajouté au repas type : " + shortName(food), 1600);
      return;
    }
    var entry = makeEntryInMode(food, sheet.amount, slot, sheet.qtyMode);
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
    if (sheet.returnTo && sheet.returnTo.kind === "add") {
      var backAdd = sheet.returnTo;
      if (sheet.aiIndex != null && backAdd.ai && backAdd.ai.items && backAdd.ai.items[sheet.aiIndex]) {
        var aiIt = backAdd.ai.items[sheet.aiIndex];
        aiIt.grams = Math.round(sheet.amount * 10) / 10;
        aiIt.qty = entry.qty;
        if (num(food.servingGrams) > 0) { aiIt.servingGrams = num(food.servingGrams); if (food.servingLabel) aiIt.servingLabel = food.servingLabel; }
        sheet = backAdd;
        renderAdd();
        return;
      }
      sheet = backAdd;
      recordVisitAdd(date, slot, [entry], food.name, "food:" + food.id);
      renderAdd();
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
    var qtyMode = loggedMode(food, it.qty);
    var amount = q.amount != null ? q.amount : (food.kind === "portion" ? 1 : food.defaultAmount);
    if (qtyMode && altMode(food, qtyMode) && q.amount != null) amount = toNative(food, q.amount, qtyMode);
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
    openWeight({ food: food, slot: slot, date: date, amount: amount, mode: "edit", index: index, qtyMode: qtyMode });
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
    openBack('<div class="ne-top ne-detailtop"><span class="ne-detail-spacer" aria-hidden="true"></span><h3 class="ne-detail-title">Enregistrer en favori</h3><button type="button" class="ne-x" data-ne-close aria-label="Fermer">×</button></div>' +
      '<p class="ne-note">' + items.length + " aliment" + (items.length > 1 ? "s" : "") + " · " + frNum(t.calories, 0) + " kcal. Ce repas sera proposé en un geste dans ★ Favoris " + esc(s.fav) + ".</p>" +
      '<div class="ne-ai-input"><input type="text" id="neMealName" value="' + esc(defaultMealName(items)) + '" aria-label="Nom du repas favori"><button type="button" class="ne-ai-go" data-ne-savestar>Enregistrer</button></div>');
  }
  function defaultMealName(items) {
    return items.slice(0, 3).map(function (it) { return shortName({ id: "", name: it.name }).split("(")[0].trim(); }).join(" · ") + (items.length > 3 ? " · …" : "");
  }
  function findMeal(id) {
    var tp = templateById(id);
    if (tp) return { id: tp.id, name: tp.name, items: tp.items || [], totals: totalsOf(tp.items || []) };
    var found = null;
    SLOTS.forEach(function (sl) { (catalog.favoriteMeals[sl.key] || []).forEach(function (fm) { if (fm.id === id) found = fm; }); });
    if (!found && id.indexOf("preset_") === 0) { var p = catalog.presets[id.slice(7)]; if (p) found = { id: id, name: p.label, items: p.items, totals: p.totals }; }
    return found;
  }

  /* ---------------- événements ---------------- */
  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!(t instanceof Element)) return;
    if (t.closest("[data-ne-scanclose]")) { stopScan(); if (sheet && sheet.kind === "scan") { sheet = sheet.returnTo || null; if (sheet) renderCurrent(); else closeSheet(); } return; }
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
    if (t.closest("[data-ne-catsync]")) { refreshCatalog(); return; }
    if ((el = t.closest("[data-ne-preset]"))) {
      var qslot = el.getAttribute("data-ne-qslot");
      var quickAdd = quickTemplate(qslot);
      if (quickAdd && quickAdd.id === el.getAttribute("data-ne-preset")) addItems(currentDate(), qslot, quickAdd.items);
      return;
    }
    if ((el = t.closest("[data-ne-customize]"))) {
      var cslot = el.getAttribute("data-ne-customize");
      var customSlot = el.getAttribute("data-ne-qslot");
      var customTpl = quickTemplate(customSlot);
      if (customTpl && customTpl.id === cslot) {
        sheet = null;
        openTemplate(customTpl.id, customSlot);
        sheet.tpl.fromNutrition = true;
      }
      return;
    }
    if (!sheet) return;
    if (t.closest("[data-ne-undoadd]")) { undoVisitAdd(); return; }
    if (t.closest("[data-ne-close]")) { closeSheet(); return; }
    if (t.closest("[data-ne-wclose]")) {
      var back = sheet.returnTo;
      if (back) { sheet = back; renderCurrent(); } else closeSheet();
      return;
    }
    if (sheet.kind === "add") {
      if (t.closest("[data-ne-tplback]")) { leaveTemplateView(); return; }
      if (t.closest("[data-ne-newtpl]")) { openNewTemplate(); return; }
      if ((el = t.closest("[data-ne-tplfav], [data-ne-tplquick]"))) {
        ev.preventDefault(); ev.stopPropagation();
        var favToggle = el.hasAttribute("data-ne-tplfav");
        toggleTemplateChoice(el.getAttribute(favToggle ? "data-ne-tplfav" : "data-ne-tplquick"), favToggle ? "fav" : "quick");
        return;
      }
      if (inTemplate() && t.closest("[data-ne-editorfav], [data-ne-editorquick]")) {
        readTemplateName();
        var ed = sheet.tpl, edSlot = sheet.slot;
        ed.slots = ed.slots.map(aliasSlot);
        if (t.closest("[data-ne-editorfav]")) {
          if (ed.slots.indexOf(edSlot) >= 0) {
            ed.slots = ed.slots.filter(function (k) { return k !== edSlot; });
            if (ed.quick) { ed.quick = false; ed.quickChanged = true; }
          } else ed.slots.push(edSlot);
        } else {
          ed.quick = !ed.quick; ed.quickChanged = true;
          if (ed.quick && ed.slots.indexOf(edSlot) < 0) ed.slots.push(edSlot);
        }
        ed.dirty = true;
        renderAdd(); return;
      }
      if ((el = t.closest("[data-ne-tpledit]"))) {
        ev.preventDefault(); ev.stopPropagation();
        openTemplate(el.getAttribute("data-ne-tpledit")); return;
      }
      if ((el = t.closest("[data-ne-tplopen]"))) {
        if (t.closest("[data-ne-addmeal]")) { /* + : ajout direct, traité plus bas */ }
        else { openTemplate(el.getAttribute("data-ne-tplopen")); return; }
      }
      if (inTemplate()) {
        if ((el = t.closest("[data-ne-tpltool]"))) { readTemplateName(); sheet.tpl.tool = el.getAttribute("data-ne-tpltool"); renderAdd(); return; }
        if ((el = t.closest("[data-ne-tslot]"))) {
          readTemplateName();
          var sk = el.getAttribute("data-ne-tslot");
          var si = sheet.tpl.slots.indexOf(sk);
          if (si >= 0) {
            sheet.tpl.slots.splice(si, 1);
            if (sk === sheet.slot && sheet.tpl.quick) { sheet.tpl.quick = false; sheet.tpl.quickChanged = true; }
          } else sheet.tpl.slots.push(sk);
          sheet.tpl.dirty = true;
          renderAdd(); return;
        }
        if ((el = t.closest("[data-ne-tremove]"))) {
          readTemplateName();
          sheet.tpl.items.splice(Number(el.getAttribute("data-ne-tremove")), 1);
          sheet.tpl.dirty = true;
          renderAdd(); return;
        }
        if ((el = t.closest("[data-ne-tstep]"))) {
          var ti = Number(el.getAttribute("data-i")); var td = sheet.tpl.items[ti];
          if (td) setTplAmount(ti, Math.max(draftStep(td) >= 1 ? 1 : 0.5, td.amount + draftStep(td) * Number(el.getAttribute("data-ne-tstep"))), true);
          return;
        }
        if (t.closest("[data-ne-tplsave]")) { saveTemplate(); return; }
        if (t.closest("[data-ne-tpladd]")) { addTemplateToMeal(); return; }
        if (t.closest("[data-ne-tpldel]")) { readTemplateName(); sheet.tpl.confirmDelete = true; renderAdd(); return; }
        if (t.closest("[data-ne-tpldelcancel]")) { sheet.tpl.confirmDelete = false; renderAdd(); return; }
        if (t.closest("[data-ne-tpldelok]")) { deleteTemplate(); return; }
      }
      if ((el = t.closest("[data-ne-slotpick]"))) {
        sheet.slot = el.getAttribute("data-ne-slotpick");
        sheet.otherTemplatesOpen = false;
        renderAdd();
        var switchedBody = document.querySelector("#neSheetBack .ne-body");
        if (switchedBody) switchedBody.scrollTop = 0;
        return;
      }
      if ((el = t.closest("[data-ne-tab]"))) { selectAddTab(el.getAttribute("data-ne-tab")); return; }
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
        if (inTemplate()) {
          readTemplateName();
          rememberExternal(fq);
          if (fq.source && fq.source !== "perso") fq = saveToCatalog(fq);
          templateAddDraft(draftFromFood(fq));
          sheet.q = ""; sheet.results = null; sheet.barcodeResult = null; sheet.searchError = "";
          renderAdd();
          toast("Ajouté au repas type : " + shortName(fq), 1600);
          return;
        }
        if (tooSoon("food:" + fq.id)) return;
        var amount = fq.defaultAmount != null ? fq.defaultAmount : (fq.kind === "weight" ? 100 : 1);
        var slot2 = sheet.slot;
        if (fq.source && fq.source !== "perso") fq = saveToCatalog(fq);
        recordVisitAdd(currentDate(), slot2, [makeEntry(fq, amount, slot2)], fq.name, "food:" + el.getAttribute("data-ne-quickadd"));
        renderAdd();
        return;
      }
      if ((el = t.closest("[data-ne-addmeal]"))) {
        ev.stopPropagation();
        var fm = findMeal(el.getAttribute("data-ne-addmeal"));
        if (!fm) return;
        if (tooSoon("meal:" + fm.id)) return;
        var slot3 = sheet.slot;
        recordVisitAdd(currentDate(), slot3, fm.items || [], fm.name, "meal:" + fm.id);
        renderAdd();
        return;
      }
      if ((el = t.closest("[data-ne-food]"))) {
        var fr = resolveFood(el.getAttribute("data-ne-food"));
        if (!fr) return;
        rememberExternal(fr);
        if (inTemplate()) readTemplateName();
        var snapshot = clone(sheet);
        openWeight({ food: fr, slot: sheet.slot, date: currentDate(), mode: "add", returnTo: snapshot });
        return;
      }
      if (t.closest("[data-ne-aimic]")) { toggleVoice(); return; }
      if (t.closest("[data-ne-aivoicecancel]")) { cancelVoice(false); return; }
      if (t.closest("[data-ne-aiphoto]")) { pickAiPhoto(); return; }
      if (t.closest("[data-ne-aiphotoremove]")) { removeAiPhoto(); return; }
      if (t.closest("[data-ne-ai]")) { estimateAI(); return; }
      if (t.closest("[data-ne-aicancel]")) { cancelAI(); return; }
      if ((el = t.closest("[data-ne-aistep]"))) { var gi = Number(el.getAttribute("data-i")); var git = sheet.ai.items && sheet.ai.items[gi]; if (git) { var cur = num(git.grams) || 0; setAiGrams(gi, Math.max(1, cur + 10 * Number(el.getAttribute("data-ne-aistep"))), true); } return; }
      if ((el = t.closest("[data-ne-aiopen]"))) { openAiDetail(Number(el.getAttribute("data-ne-aiopen"))); return; }
      if (t.closest("[data-ne-aiitemsadd]")) { addAiItems(); return; }
      if (t.closest("[data-ne-aiadd]")) { readAiFields(); addCustom(sheet.ai.result, "ia"); return; }
      if (t.closest("[data-ne-customadd]")) { readCustomFields(); addCustom(sheet.custom, "libre"); return; }
    }
    if (sheet.kind === "weight") {
      if ((el = t.closest("[data-ne-step]"))) {
        var stepNative = toNative(sheet.food, displayStep(sheet.food, sheet.qtyMode), sheet.qtyMode);
        setAmount(sheet.amount + Number(el.getAttribute("data-ne-step")) * stepNative, true); return;
      }
      if ((el = t.closest("[data-ne-unit]"))) {
        sheet.qtyMode = el.getAttribute("data-ne-unit") === "g" ? "g" : "piece";
        renderWeight(); return;
      }
      if (t.closest("[data-ne-serving-save]")) { saveServingPrompt(); return; }
      if (t.closest("[data-ne-serving-skip]")) { sheet.askServing = false; renderWeight(); return; }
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
        var nid = "fav_" + slug(name) + "_" + Date.now().toString(36);
        var nitems = items.map(function (it) { var c = clone(it); delete c.time; return c; });
        catalog.favoriteMeals[sheet.slot].push({ id: nid, name: name, items: nitems, totals: totalsOf(items) });
        templates().push({ id: nid, name: name, items: clone(nitems), slots: [sheet.slot] });
        syncFavoriteMealsFromTemplates(true);
        persistCatalog(); closeSheet(); rerender(); toast("Repas favori enregistré ★", 2200); return;
      }
      if (t.closest("[data-ne-unstar]")) {
        var favId = sheet.fav && sheet.fav.id;
        var tplU = favId ? templateById(favId) : null;
        if (tplU) { tplU.slots = (tplU.slots || []).filter(function (k) { return aliasSlot(k) !== sheet.slot; }); syncFavoriteMealsFromTemplates(true); }
        else {
          var list = catalog.favoriteMeals[sheet.slot];
          var idx = list.indexOf(sheet.fav);
          if (idx >= 0) list.splice(idx, 1);
        }
        persistCatalog(); closeSheet(); rerender(); toast("Repas retiré des favoris", 2000); return;
      }
    }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target;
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
      sheet.barcodeMode = false;
      if (sheet.q.trim()) {
        searchDebounce = setTimeout(runSearch, 450);
      } else {
        sheet.results = null; sheet.barcodeResult = null; sheet.searchError = ""; sheet.searching = false;
        renderAdd();
      }
      return;
    }
    if (t.id === "neAiText" && sheet.kind === "add") { sheet.ai.text = t.value; resizeAiText(); return; }
    if (t.id === "neTplName" && inTemplate()) { sheet.tpl.name = t.value; sheet.tpl.dirty = true; return; }
    if (t.matches && t.matches("[data-ne-tqty]") && inTemplate()) { setTplAmount(Number(t.getAttribute("data-ne-tqty")), num(t.value), false); return; }
    if (t.matches && t.matches("[data-ne-aigrams]") && sheet.kind === "add") { t.style.width = aiQtyWidth(t.value); setAiGrams(Number(t.getAttribute("data-ne-aigrams")), num(t.value), false); return; }
    if (t.id === "neAmount" && sheet.kind === "weight") {
      var v = num(t.value);
      if (v != null && v > 0) { sheet.amount = toNative(sheet.food, v, sheet.qtyMode); refreshWeightLive(); }
      return;
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { if (sheet && sheet.kind === "scan") { stopScan(); sheet = sheet.returnTo || null; if (sheet) renderCurrent(); else closeSheet(); } else if (sheet) { if (!subViewBack()) closeSheet(); } return; }
    if (ev.key === "Enter" && ev.target && ev.target.id === "neEan") { var c = ev.target.value; stopScan(); lookupBarcode(c); return; }
    if (ev.key === "Enter" && ev.target && ev.target.id === "neAiText") { ev.preventDefault(); estimateAI(); return; }
    if ((ev.key === "Enter" || ev.key === " ") && ev.target instanceof Element && ev.target.matches("[data-ne-edit]")) { ev.preventDefault(); ev.target.click(); }
  });

  /* swipe droite → gauche pour révéler la suppression */
  (function () {
    var startX = 0, startY = 0, row = null, dx = 0;
    document.addEventListener("pointerdown", function (ev) {
      var r = ev.target instanceof Element ? ev.target.closest(".ne-food, .ne-titem") : null;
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

  document.addEventListener("toggle", function (ev) {
    if (ev.target instanceof Element && ev.target.matches("[data-ne-othertpl]") && sheet) sheet.otherTemplatesOpen = ev.target.open;
  }, true);
  window.addEventListener("storage", function (ev) {
    if (coachMode() || !catalog) return;
    if (ev.key === "vfc_botty_api_token_v1") {
      if (token()) refreshCatalog();
      return;
    }
    if (ev.key === LS_CATALOG || ev.key === LS_CAT_MIGRATION) {
      var stored = loadLocalCatalog();
      try { if (localStorage.getItem(LS_CAT_MIGRATION) === "1") catMigrated = true; } catch (e) {}
      if (stored && catMigrated) {
        catalog = ensureFavMaps(stored);
        preMigrationCatalog = null;
        var storedBase = readCat(LS_CAT_BASE);
        if (storedBase) { catBase = storedBase; catBaseKnown = true; }
        catPending = !!readCat(LS_CAT_PENDING);
        refreshCatalogViews();
      }
    }
  });
  function resumeCatalog() {
    if (!coachMode() && document.visibilityState !== "hidden" && token()) refreshCatalog();
  }
  window.addEventListener("online", resumeCatalog);
  window.addEventListener("pageshow", function (ev) { if (ev.persisted) resumeCatalog(); });
  document.addEventListener("visibilitychange", resumeCatalog);
  // Navigateur mobile : tirer vers le bas en haut de la page recharge aussi le catalogue.
  var pullStart = null;
  document.addEventListener("touchstart", function (ev) {
    var pageTop = (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
    pullStart = pageTop && ev.touches.length === 1 && !(ev.target.closest && ev.target.closest("#neSheetBack")) ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY } : null;
  }, { passive: true });
  document.addEventListener("touchend", function (ev) {
    if (!pullStart || !ev.changedTouches.length) return;
    var t = ev.changedTouches[0], dx = t.clientX - pullStart.x, dy = t.clientY - pullStart.y;
    pullStart = null;
    if (dy > 80 && Math.abs(dy) > Math.abs(dx) && (window.scrollY || document.documentElement.scrollTop || 0) <= 0) resumeCatalog();
  }, { passive: true });

  function boot() {
    if (coachMode()) { enhance(); return; }
    initCatalog().then(function () { applyLocalDays(); enhance(); });
  }
  window.VFCNutritionEntry = { enhance: enhance, applyLocalDays: applyLocalDays, boot: boot, refreshCatalog: refreshCatalog, catalog: function () { return catalog; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
