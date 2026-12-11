/* ==========================================================================
   Ascandir - FoundryVTT Companion
   Charakter auf einen Blick: Werte, Zauber, Merkmale, Inventar.
   Läuft als Foundry-Fenster oder als eigenes Browserfenster (2. Monitor,
   Xeneon Edge). Alle Daten kommen live aus den Foundry-Dokumenten, also auch
   alles, was per Plutonium importiert wurde.
   ========================================================================== */

const ID = "ascandir-foundryvtt-companion";
const POPOUT_NAME = `${ID}-popout`;

const L = (k) => game.i18n.localize(`ACOMP.${k}`);
const F = (k, data) => game.i18n.format(`ACOMP.${k}`, data);

/** Text sicher für HTML machen. */
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** Label aus einem CONFIG-Eintrag (String oder {label}) holen und übersetzen. */
function loc(v) {
  if ( v == null ) return "";
  if ( typeof v === "string" ) return game.i18n.localize(v);
  if ( v.label ) return game.i18n.localize(v.label);
  if ( v.name ) return game.i18n.localize(v.name);
  return "";
}

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function signed(n) {
  n = num(n);
  return n >= 0 ? `+${n}` : `−${Math.abs(n)}`;
}

const cfg = () => CONFIG.DND5E ?? {};

/** Bildpfad als volle Adresse (damit Bilder auch im ausgelagerten Fenster laden). */
function absUrl(path) {
  if ( !path ) return "";
  try { return new URL(path, document.baseURI).href; } catch ( e ) { return path; }
}

/** Für style="background-image:url(...)" */
function cssUrl(path) {
  return `url(&quot;${esc(absUrl(path)).replace(/\(/g, "%28").replace(/\)/g, "%29")}&quot;)`;
}

/* -------------------------------------------- */
/*  Daten aus dem Actor aufbereiten             */
/* -------------------------------------------- */

function distanceUnit(u) {
  if ( !u ) return "";
  const c = cfg();
  const def = c.movementUnits?.[u] ?? c.distanceUnits?.[u];
  if ( def?.abbreviation ) return game.i18n.localize(def.abbreviation);
  if ( typeof def === "string" ) return game.i18n.localize(def);
  return u;
}

function activationLabel(sys) {
  const a = sys?.activation;
  if ( !a?.type ) return "";
  if ( a.label ) return a.label;
  const c = cfg();
  const type = loc(c.activityActivationTypes?.[a.type] ?? c.abilityActivationTypes?.[a.type]) || a.type;
  return [a.value > 1 || (a.value && !["action", "bonus", "reaction"].includes(a.type)) ? a.value : "", type].filter(Boolean).join(" ");
}

function rangeLabel(sys) {
  const r = sys?.range;
  if ( !r ) return "";
  if ( r.label ) return r.label;
  const c = cfg();
  if ( r.special ) return r.special;
  const named = loc(c.rangeTypes?.[r.units]);
  if ( named ) return named;
  if ( r.value ) return `${r.value}${r.long ? `/${r.long}` : ""} ${distanceUnit(r.units)}`.trim();
  return loc(c.rangeTypes?.[r.units]) || loc(c.distanceUnits?.[r.units]) || "";
}

function durationLabel(sys) {
  const d = sys?.duration;
  if ( !d?.units ) return "";
  if ( d.label ) return d.label;
  const c = cfg();
  const unit = loc(c.timePeriods?.[d.units] ?? c.specialTimePeriods?.[d.units] ?? c.scalarTimePeriods?.[d.units]) || d.units;
  return [d.value, unit].filter(Boolean).join(" ");
}

function targetLabel(sys) {
  const t = sys?.target;
  if ( !t ) return "";
  if ( t.label ) return t.label;
  const tpl = t.template;
  if ( tpl?.type ) {
    const type = loc(cfg().areaTargetTypes?.[tpl.type]) || tpl.type;
    return [tpl.size ? `${tpl.size} ${distanceUnit(tpl.units)}` : "", type].filter(Boolean).join(" ");
  }
  return "";
}

function propSet(sys) {
  const p = sys?.properties;
  if ( p instanceof Set ) return p;
  if ( Array.isArray(p) ) return new Set(p);
  return new Set();
}

function componentsLabel(item) {
  const vsm = item.labels?.components?.vsm;
  if ( vsm ) return vsm;
  const props = propSet(item.system);
  const comp = cfg().spellComponents ?? {};
  return ["vocal", "somatic", "material"].filter((k) => props.has(k))
    .map((k) => loc(comp[k]?.abbreviation) || k[0].toUpperCase()).join(", ");
}

function usesInfo(sys) {
  const u = sys?.uses;
  const max = num(u?.max);
  if ( !u || max <= 0 ) return null;
  const value = u.value != null ? num(u.value) : max - num(u.spent);
  const periods = cfg().limitedUsePeriods ?? {};
  const rec = Array.isArray(u.recovery) ? u.recovery : [];
  const recovery = rec.map((r) => loc(periods[r.period]?.abbreviation) || loc(periods[r.period]) || r.period).filter(Boolean).join(", ");
  return { value, max, recovery, label: `${value}/${max}` };
}

function weightOf(item) {
  const w = item.system?.weight;
  const value = typeof w === "object" ? num(w?.value) : num(w);
  const units = typeof w === "object" ? w?.units : null;
  const abbr = units ? (loc(cfg().weightUnits?.[units]?.abbreviation) || units) : "";
  return { value, abbr };
}

function itemTypeLabel(type, plural = false) {
  if ( plural ) {
    const key = `TYPES.Item.${type}Pl`;
    const t = game.i18n.localize(key);
    if ( t !== key ) return t;
  }
  return game.i18n.localize(CONFIG.Item?.typeLabels?.[type] ?? type);
}

function spellMethod(sys) {
  return sys?.method ?? sys?.preparation?.mode ?? "spell";
}

function spellPrepared(sys) {
  if ( sys?.prepared != null ) return num(sys.prepared);
  const p = sys?.preparation;
  if ( p?.mode === "always" ) return 2;
  return p?.prepared ? 1 : 0;
}

function abilityMeta(key) {
  const a = cfg().abilities?.[key] ?? {};
  return { label: loc(a.label) || key, abbr: (loc(a.abbreviation) || key).toUpperCase() };
}

function buildOverview(actor) {
  const sys = actor.system ?? {};
  const attr = sys.attributes ?? {};
  const c = cfg();
  const prof = num(attr.prof);

  const abilities = Object.entries(sys.abilities ?? {}).map(([key, a]) => {
    const meta = abilityMeta(key);
    const saveRaw = (a.save && typeof a.save === "object") ? a.save.value : a.save;
    const saveProf = num(a.proficient) > 0 || num(a.save?.proficient) > 0;
    const save = saveRaw != null ? num(saveRaw) : num(a.mod) + (saveProf ? prof : 0);
    return { key, ...meta, value: num(a.value, 10), mod: num(a.mod), save, saveProf };
  });

  const skills = Object.entries(sys.skills ?? {}).map(([key, s]) => {
    const label = loc(c.skills?.[key]?.label) || key;
    return {
      key, label,
      ability: abilityMeta(s.ability).abbr,
      total: num(s.total ?? s.mod),
      passive: num(s.passive),
      prof: num(s.value ?? s.proficient)
    };
  }).sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));

  const hp = attr.hp ?? {};
  const hpMax = num(hp.effectiveMax ?? (num(hp.max) + num(hp.tempmax)));
  const move = attr.movement ?? {};
  const unit = distanceUnit(move.units);
  const speeds = Object.entries(move)
    .filter(([k, v]) => typeof v === "number" && v > 0 && k !== "hover")
    .map(([k, v]) => ({ key: k, label: loc(c.movementTypes?.[k]) || k, value: `${v} ${unit}`.trim() }));
  const walk = speeds.find((s) => s.key === "walk") ?? speeds[0];

  const classes = (actor.itemTypes?.class ?? []).map((cls) => {
    const ident = cls.system?.identifier;
    const sub = (actor.itemTypes?.subclass ?? []).find((s) => s.system?.classIdentifier === ident);
    return { id: cls.id, name: cls.name, levels: num(cls.system?.levels), sub: sub?.name ?? cls.subclass?.name ?? "" };
  });
  const race = sys.details?.race;
  const raceName = (typeof race === "object" ? race?.name : null) ?? actor.itemTypes?.race?.[0]?.name ?? "";
  const bg = sys.details?.background;
  const bgName = (typeof bg === "object" ? bg?.name : null) ?? actor.itemTypes?.background?.[0]?.name ?? "";

  const spellAbility = attr.spellcasting;
  let spellDC = num(attr.spell?.dc ?? attr.spelldc, 0);
  let spellAtk = null;
  if ( spellAbility && sys.abilities?.[spellAbility] ) {
    spellAtk = attr.spell?.attack ?? (num(sys.abilities[spellAbility].mod) + prof);
    if ( !spellDC ) spellDC = 8 + num(sys.abilities[spellAbility].mod) + prof;
  }

  const statusList = [];
  for ( const id of actor.statuses ?? [] ) {
    const se = CONFIG.statusEffects?.find((e) => e.id === id);
    const ct = c.conditionTypes?.[id];
    statusList.push({ id, name: loc(se?.name ?? ct?.name ?? ct?.label) || id, img: se?.img ?? se?.icon ?? ct?.img ?? ct?.icon ?? "" });
  }

  const hd = attr.hd ?? {};
  return {
    abilities, skills,
    hp: { value: num(hp.value), max: hpMax, temp: num(hp.temp) },
    ac: num(attr.ac?.value),
    init: num(attr.init?.total ?? attr.init?.mod),
    speed: walk?.value ?? "",
    speeds,
    prof,
    spellDC: spellAbility ? spellDC : null,
    spellAtk: spellAbility ? num(spellAtk) : null,
    spellAbility: spellAbility ? abilityMeta(spellAbility).label : "",
    passive: num(sys.skills?.prc?.passive),
    inspiration: !!attr.inspiration,
    exhaustion: num(attr.exhaustion),
    death: attr.death ?? { success: 0, failure: 0 },
    hitDice: hd.max ? { value: num(hd.value), max: num(hd.max) } : null,
    level: num(sys.details?.level),
    classes, raceName, bgName,
    statuses: effectList(actor).length ? effectList(actor) : statusList
  };
}

function buildSpells(actor) {
  const spells = actor.itemTypes?.spell ?? [];
  const slots = actor.system?.spells ?? {};
  const groups = new Map();
  const ensure = (key, label, order, slot = null) => {
    if ( !groups.has(key) ) groups.set(key, { key, label, order, slot, pact: null, items: [] });
    return groups.get(key);
  };
  const c = cfg();
  const methodLabel = (m) => loc(c.spellcasting?.[m]) || loc(c.spellPreparationModes?.[m]) || m;

  for ( const item of spells ) {
    const sys = item.system ?? {};
    const level = num(sys.level);
    const method = spellMethod(sys);
    let group;
    if ( method === "innate" ) group = ensure("innate", methodLabel("innate") || L("Innate"), 20);
    else if ( method === "atwill" ) group = ensure("atwill", methodLabel("atwill") || L("AtWill"), 21);
    else if ( level === 0 ) group = ensure("l0", L("Cantrips"), 0);
    else group = ensure(`l${level}`, F("Level", { level }), level);
    const props = propSet(sys);
    group.items.push({
      id: item.id, name: item.name, img: item.img, level, method,
      prepared: spellPrepared(sys),
      canPrepare: method === "spell" && level > 0 && spellPrepared(sys) !== 2,
      conc: props.has("concentration"),
      ritual: props.has("ritual"),
      meta: [componentsLabel(item), activationLabel(sys), rangeLabel(sys)].filter(Boolean).join(" · "),
      school: loc(c.spellSchools?.[sys.school]) || item.labels?.school || ""
    });
  }

  // Zauberplätze an die Grad-Gruppen hängen (auch leere Grade, wenn Plätze da sind)
  for ( let lvl = 1; lvl <= 9; lvl++ ) {
    const s = slots[`spell${lvl}`];
    const max = num(s?.max);
    if ( max > 0 ) ensure(`l${lvl}`, F("Level", { level: lvl }), lvl).slot = { value: num(s.value), max };
  }
  const pact = slots.pact;
  if ( num(pact?.max) > 0 && num(pact?.level) > 0 ) {
    ensure(`l${pact.level}`, F("Level", { level: pact.level }), num(pact.level)).pact = { value: num(pact.value), max: num(pact.max) };
  }

  const list = [...groups.values()].sort((a, b) => a.order - b.order);
  for ( const g of list ) g.items.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
  return list;
}

const FEATURE_ORDER = ["class", "race", "background", "feat"];

function buildFeatures(actor) {
  const c = cfg();
  const groups = new Map();
  const ensure = (key, label, order) => {
    if ( !groups.has(key) ) groups.set(key, { key, label, order, items: [] });
    return groups.get(key);
  };

  // Herkunft & Klassen selbst (Plutonium importiert dort die ganzen Texte)
  const origin = ensure("origin", L("Origin"), -1);
  for ( const type of ["race", "background", "class", "subclass"] ) {
    for ( const item of actor.itemTypes?.[type] ?? [] ) {
      const levels = type === "class" ? ` ${num(item.system?.levels)}` : "";
      origin.items.push({ id: item.id, name: item.name + levels, img: item.img, meta: itemTypeLabel(type) });
    }
  }

  for ( const item of actor.itemTypes?.feat ?? [] ) {
    const sys = item.system ?? {};
    const type = sys.type?.value || "other";
    const def = c.featureTypes?.[type];
    const order = FEATURE_ORDER.includes(type) ? FEATURE_ORDER.indexOf(type) : 10;
    const group = ensure(type, loc(def) || L("Other"), order);
    const subtype = sys.type?.subtype ? loc(def?.subtypes?.[sys.type.subtype]) : "";
    const uses = usesInfo(sys);
    group.items.push({
      id: item.id, name: item.name, img: item.img,
      meta: [subtype, sys.requirements, activationLabel(sys)].filter(Boolean).join(" · "),
      uses
    });
  }

  const list = [...groups.values()].filter((g) => g.items.length).sort((a, b) => a.order - b.order);
  for ( const g of list ) if ( g.key !== "origin" ) g.items.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
  return list;
}

const INVENTORY_ORDER = ["weapon", "equipment", "consumable", "tool", "container", "loot"];

function buildInventory(actor) {
  const sys = actor.system ?? {};
  const all = actor.items.filter((i) => "quantity" in (i.system ?? {}) && !["spell", "feat", "class", "subclass", "race", "background"].includes(i.type));
  const byContainer = new Map();
  for ( const i of all ) {
    const cid = i.system?.container;
    if ( cid && actor.items.get(cid) ) {
      if ( !byContainer.has(cid) ) byContainer.set(cid, []);
      byContainer.get(cid).push(i);
    }
  }
  const row = (i, depth = 0) => {
    const s = i.system ?? {};
    const w = weightOf(i);
    const qty = num(s.quantity, 1);
    return {
      id: i.id, name: i.name, img: i.img, depth, qty,
      parent: depth ? (actor.items.get(s.container)?.name ?? "") : "",
      weight: w.value ? `${+(w.value * qty).toFixed(2)} ${w.abbr}`.trim() : "",
      equippable: "equipped" in s,
      equipped: !!s.equipped,
      attuned: !!s.attuned,
      uses: usesInfo(s)
    };
  };
  const groups = new Map();
  for ( const i of all ) {
    if ( i.system?.container && actor.items.get(i.system.container) ) continue;
    const type = i.type;
    if ( !groups.has(type) ) {
      const order = INVENTORY_ORDER.includes(type) ? INVENTORY_ORDER.indexOf(type) : 10;
      groups.set(type, { key: type, label: itemTypeLabel(type, true), order, items: [] });
    }
    groups.get(type).items.push(i);
  }
  const list = [...groups.values()].sort((a, b) => a.order - b.order);
  const sortByName = (a, b) => a.name.localeCompare(b.name, game.i18n.lang);
  for ( const g of list ) {
    const rows = [];
    const add = (item, depth) => {
      rows.push(row(item, depth));
      const inner = (byContainer.get(item.id) ?? []).sort(sortByName);
      for ( const child of inner ) add(child, depth + 1);
    };
    for ( const item of g.items.sort(sortByName) ) add(item, 0);
    g.items = rows;
  }

  const cur = sys.currency ?? {};
  const curCfg = cfg().currencies ?? {};
  const currency = Object.keys(curCfg).length
    ? Object.entries(curCfg).map(([k, d]) => ({ key: k, abbr: loc(d.abbreviation) || k, value: num(cur[k]) }))
    : Object.entries(cur).map(([k, v]) => ({ key: k, abbr: k, value: num(v) }));
  const enc = sys.attributes?.encumbrance ?? {};
  const encMax = num(enc.max);
  return {
    groups: list,
    currency,
    encumbrance: encMax ? { value: +num(enc.value).toFixed(1), max: encMax, pct: Math.min(100, num(enc.pct, num(enc.value) / encMax * 100)) } : null
  };
}

/* -------------------------------------------- */
/*  Gruppe (nutzt Ascandir - Groupoverview)     */
/* -------------------------------------------- */

const GO = "ascandir-groupoverview";

function goSetting(key, fallback) {
  if ( !game.modules.get(GO)?.active ) return fallback;
  try { const v = game.settings.get(GO, key); return v ?? fallback; } catch ( e ) { return fallback; }
}

function partyMembers() {
  if ( game.modules.get(GO)?.active ) {
    const ids = goSetting("members", []) ?? [];
    return { source: "groupoverview", actors: ids.map((id) => game.actors.get(id)).filter(Boolean) };
  }
  try {
    const party = game.settings.get("dnd5e", "primaryParty")?.actor ?? game.actors.party;
    const members = Array.from(party?.system?.members ?? []).map((m) => m?.actor ?? m).filter((a) => a instanceof Actor);
    if ( members.length ) return { source: "dnd5e", actors: members };
  } catch ( e ) { /* egal */ }
  return { source: "owned", actors: game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner) };
}

function isPartyMember(actor) {
  if ( !actor ) return false;
  return partyMembers().actors.some((a) => a.id === actor.id);
}

/** Actor auf der Szene (bei nicht verknüpften Token der Token-Actor), wie in der Groupoverview. */
function liveActor(actor) {
  try { return actor.getActiveTokens(false, true)?.find((t) => t.actor)?.actor ?? actor; } catch ( e ) { return actor; }
}

function effectList(actor) {
  const list = [];
  const seen = new Set();
  const effects = actor.appliedEffects ?? Array.from(actor.allApplicableEffects?.() ?? actor.effects ?? []);
  for ( const effect of effects ) {
    if ( !effect || effect.disabled || effect.isSuppressed ) continue;
    const statuses = Array.from(effect.statuses ?? []);
    if ( !statuses.length && !effect.isTemporary ) continue;
    const img = effect.img ?? effect.icon;
    if ( !img || seen.has(img + effect.name) ) continue;
    statuses.forEach((s) => seen.add(`status:${s}`));
    seen.add(img + effect.name);
    list.push({ name: effect.name, img });
  }
  for ( const id of actor.statuses ?? [] ) {
    if ( seen.has(`status:${id}`) ) continue;
    const se = CONFIG.statusEffects?.find((e) => e.id === id);
    const ct = cfg().conditionTypes?.[id];
    const img = se?.img ?? se?.icon ?? ct?.img ?? ct?.icon;
    if ( img ) list.push({ name: loc(se?.name ?? ct?.name ?? ct?.label) || id, img });
  }
  return list;
}

const INJURY = {
  dead: ["Tot", "Dead"], down: ["Am Boden", "Down"], unhurt: ["Unverletzt", "Unhurt"], slight: ["Leicht verletzt", "Slightly hurt"],
  injured: ["Verletzt", "Injured"], badly: ["Schwer verletzt", "Badly hurt"], critical: ["Dem Tode nahe", "Near death"]
};

function injuryLevel(actor, value, max) {
  if ( actor.statuses?.has("dead") ) return "dead";
  if ( max <= 0 ) return "unhurt";
  if ( value <= 0 ) return "down";
  const pct = value / max;
  if ( pct >= 1 ) return "unhurt";
  if ( pct > 0.75 ) return "slight";
  if ( pct > 0.5 ) return "injured";
  if ( pct > 0.25 ) return "badly";
  return "critical";
}

function injuryLabel(lvl) {
  const key = `APO.Injury.${lvl}`;
  const t = game.i18n.localize(key);
  if ( t !== key ) return t;
  return (INJURY[lvl] ?? [lvl, lvl])[game.i18n.lang === "de" ? 0 : 1];
}

function secretDeathSaves() {
  const mod = "ascandir-dnd5e-action-economy";
  if ( !game.modules.get(mod)?.active ) return false;
  try { return !!game.settings.get(mod, "hideDeathSaves"); } catch ( e ) { return false; }
}

function buildParty() {
  const { source, actors } = partyMembers();
  const hpMode = goSetting("hpMode", "exact");
  const showSlots = goSetting("showSlots", true);
  const showDeath = goSetting("showDeathSaves", source !== "groupoverview");
  const portraitSrc = goSetting("portrait", "actor");
  const activeId = game.combat?.started ? game.combat.combatant?.actor?.id : null;
  const members = actors.map((base) => {
    const actor = liveActor(base);
    const sys = actor.system ?? {};
    const hp = sys.attributes?.hp ?? {};
    const max = num(hp.effectiveMax ?? hp.max);
    const value = num(hp.value);
    const temp = num(hp.temp);
    const own = game.user.isGM || actor.isOwner;
    const exact = own || hpMode === "exact";
    const mode = exact ? "exact" : hpMode;
    const slots = [];
    if ( showSlots ) {
      const sp = sys.spells ?? {};
      for ( let lvl = 1; lvl <= 9; lvl++ ) {
        const s = sp[`spell${lvl}`];
        if ( num(s?.max) > 0 ) slots.push({ level: lvl, value: num(s.value), max: num(s.max), pact: false });
      }
      if ( num(sp.pact?.max) > 0 ) slots.push({ level: num(sp.pact.level), value: num(sp.pact.value), max: num(sp.pact.max), pact: true });
    }
    let death = null;
    const ds = sys.attributes?.death;
    const canDeath = showDeath && (game.user.isGM || (actor.isOwner && !secretDeathSaves()));
    if ( value <= 0 && max > 0 && ds && actor.type === "character" && canDeath ) death = { success: num(ds.success), failure: num(ds.failure) };
    const portrait = portraitSrc === "token" ? (actor.prototypeToken?.texture?.src || actor.img) : (actor.img || actor.prototypeToken?.texture?.src);
    return {
      id: base.id,
      name: actor.name,
      img: portrait,
      ac: sys.attributes?.ac?.value ?? "–",
      mode,
      hp: mode === "status" ? null : { value: mode === "exact" ? value : null, max: mode === "exact" ? max : null, temp: mode === "exact" ? temp : 0, pct: max > 0 ? Math.max(0, Math.min(100, value / max * 100)) : 0, tempPct: max > 0 ? Math.min(100, temp / max * 100) : 0 },
      injury: mode === "status" ? { level: injuryLevel(actor, value, max), label: injuryLabel(injuryLevel(actor, value, max)) } : null,
      hpClass: max <= 0 ? "ok" : value <= 0 ? "down" : value / max <= 0.25 ? "crit" : value / max <= 0.5 ? "hurt" : "ok",
      effects: effectList(actor),
      slots,
      death,
      active: base.id === activeId,
      owned: base.isOwner && base.type === "character"
    };
  });
  return { source, members };
}

/** Kennzahlen eines Items für die Detailansicht. */
function itemFacts(item) {
  const s = item.system ?? {};
  const c = cfg();
  const facts = [];
  const add = (label, value) => { if ( value !== "" && value != null && value !== false ) facts.push({ label, value: String(value) }); };
  if ( item.type === "spell" ) {
    const level = num(s.level);
    const school = loc(c.spellSchools?.[s.school]) || item.labels?.school || "";
    add(L("Type"), [level === 0 ? L("Cantrips") : F("Level", { level }), school].filter(Boolean).join(" · "));
    add(L("Activation"), activationLabel(s));
    add(L("Range"), rangeLabel(s));
    add(L("Target"), targetLabel(s));
    const comps = componentsLabel(item);
    const mats = s.materials?.value;
    add(L("Components"), [comps, mats ? `(${mats})` : ""].filter(Boolean).join(" "));
    const props = propSet(s);
    add(L("Duration"), [props.has("concentration") ? L("Concentration") : "", durationLabel(s)].filter(Boolean).join(", "));
    if ( props.has("ritual") ) add(L("Ritual"), "✓");
  } else if ( item.type === "feat" ) {
    const def = c.featureTypes?.[s.type?.value];
    add(L("Type"), [loc(def), s.type?.subtype ? loc(def?.subtypes?.[s.type.subtype]) : ""].filter(Boolean).join(" · "));
    add(L("Requirements"), s.requirements);
    add(L("Activation"), activationLabel(s));
    const u = usesInfo(s);
    if ( u ) add(L("Uses"), u.recovery ? `${u.label} (${u.recovery})` : u.label);
  } else if ( ["class", "subclass", "race", "background"].includes(item.type) ) {
    add(L("Type"), itemTypeLabel(item.type));
    if ( item.type === "class" && s.hitDice ) add(L("HitDice"), s.hitDice);
  } else {
    const typeDef = c.weaponTypes?.[s.type?.value] ?? c.equipmentTypes?.[s.type?.value] ?? c.consumableTypes?.[s.type?.value] ?? c.lootTypes?.[s.type?.value];
    add(L("Type"), [itemTypeLabel(item.type), loc(typeDef)].filter(Boolean).join(" · "));
    if ( item.type === "weapon" ) {
      const dmg = item.labels?.damages?.map((d) => d.label ?? d.formula).filter(Boolean).join(" + ") || item.labels?.damage || "";
      add(L("Damage"), dmg);
      add(L("Range"), rangeLabel(s));
    }
    if ( s.armor?.value ) add(L("AC"), s.armor.value);
    add(L("Quantity"), num(s.quantity, 1));
    const w = weightOf(item);
    if ( w.value ) add(L("Weight"), `${w.value} ${w.abbr}`.trim());
    if ( s.price?.value ) add(L("Price"), `${s.price.value} ${loc(c.currencies?.[s.price.denomination]?.abbreviation) || s.price.denomination || ""}`.trim());
    if ( s.rarity ) add(L("Rarity"), loc(c.itemRarity?.[s.rarity]) || s.rarity);
    if ( s.attunement ) add(L("Attunement"), s.attuned ? L("Attuned") : "✗");
    const u = usesInfo(s);
    if ( u ) add(L("Uses"), u.recovery ? `${u.label} (${u.recovery})` : u.label);
  }
  return facts;
}

/* -------------------------------------------- */
/*  Beschreibungen anreichern (mit Cache)       */
/* -------------------------------------------- */

const enrichCache = new Map();

async function enrichedDescription(item) {
  const raw = item.system?.description?.value ?? "";
  const key = `${item.uuid}|${item._stats?.modifiedTime ?? ""}|${raw.length}`;
  if ( enrichCache.has(key) ) return enrichCache.get(key);
  let html = raw;
  try {
    const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
    if ( TE?.enrichHTML ) {
      html = await TE.enrichHTML(raw, {
        secrets: item.isOwner,
        rollData: item.getRollData?.() ?? {},
        relativeTo: item
      });
    }
  } catch ( err ) {
    console.warn(`${ID} | Beschreibung konnte nicht aufbereitet werden`, err);
  }
  if ( enrichCache.size > 300 ) enrichCache.clear();
  enrichCache.set(key, html);
  return html;
}

/* -------------------------------------------- */
/*  Design vom Ascandir Combat HUD übernehmen   */
/* -------------------------------------------- */

const THEME_VARS = [
  "--ach-font-head", "--ach-font-body", "--ach-wood", "--ach-wood-2", "--ach-wood-hi",
  "--ach-frame", "--ach-frame-hi", "--ach-frame-dark", "--ach-parchment", "--ach-parchment-2",
  "--ach-text", "--ach-text-dim", "--ach-banner", "--ach-banner-text", "--ach-hp", "--ach-hp-temp",
  "--ach-highlight", "--ach-tex-grain", "--ach-bg-panel"
];

function readTheme() {
  const out = {};
  if ( !game.modules.get("ascandir-combat-hud")?.active ) return out;
  let source = document.querySelector(".ach-hud");
  let temp = null;
  if ( !source ) {
    let theme = "rustic";
    try { theme = game.settings.get("ascandir-combat-hud", "theme") || "rustic"; } catch ( e ) { /* egal */ }
    temp = document.createElement("div");
    temp.className = `ach-hud ach-theme-${String(theme).replace(/[^a-z0-9_-]/gi, "-")}`;
    temp.style.cssText = "position:fixed;left:-9999px;top:-9999px;visibility:hidden;";
    document.body.appendChild(temp);
    source = temp;
  }
  const cs = getComputedStyle(source);
  for ( const v of THEME_VARS ) {
    const val = cs.getPropertyValue(v).trim();
    if ( val ) out[v] = val;
  }
  temp?.remove();
  return out;
}

/* -------------------------------------------- */
/*  Würfeln                                     */
/* -------------------------------------------- */

async function rollFor(actor, kind, key, event, forceFast = false) {
  if ( !actor?.isOwner ) return;
  const fast = forceFast || game.settings.get(ID, "fastRolls");
  const advantage = !!event?.shiftKey;
  const disadvantage = !!(event?.ctrlKey || event?.metaKey);
  const dialog = { configure: !fast };
  const base = { advantage, disadvantage };
  try {
    switch ( kind ) {
      case "skill":
        return await actor.rollSkill?.({ ...base, skill: key }, dialog);
      case "save":
        if ( actor.rollSavingThrow ) return await actor.rollSavingThrow({ ...base, ability: key }, dialog);
        return await actor.rollAbilitySave?.(key, { ...base, fastForward: fast });
      case "check":
        if ( actor.rollAbilityCheck ) return await actor.rollAbilityCheck({ ...base, ability: key }, dialog);
        return await actor.rollAbilityTest?.(key, { ...base, fastForward: fast });
      case "death":
        return await actor.rollDeathSave?.({ ...base }, dialog);
    }
  } catch ( err ) {
    console.error(`${ID} | Wurf fehlgeschlagen`, err);
    ui.notifications.error(String(err?.message ?? err));
  }
}

async function togglePrepared(item) {
  if ( !item?.isOwner ) return;
  const sys = item.system;
  if ( sys.prepared != null ) {
    if ( num(sys.prepared) === 2 ) return;
    await item.update({ "system.prepared": num(sys.prepared) ? 0 : 1 });
  }
  else await item.update({ "system.preparation.prepared": !sys.preparation?.prepared });
}

async function toggleEquipped(item) {
  if ( item?.isOwner && "equipped" in (item.system ?? {}) ) await item.update({ "system.equipped": !item.system.equipped });
}

/* -------------------------------------------- */
/*  Ansicht                                     */
/* -------------------------------------------- */

const views = new Set();

function ownedCharacters() {
  return game.actors.filter((a) => a.type === "character" && (game.user.isGM || a.isOwner))
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

function defaultActorId() {
  const last = game.settings.get(ID, "lastActor");
  const list = ownedCharacters();
  if ( last && list.some((a) => a.id === last) ) return last;
  if ( game.user.character ) return game.user.character.id;
  const controlled = canvas?.tokens?.controlled?.[0]?.actor;
  if ( controlled?.type === "character" && controlled.isOwner ) return controlled.id;
  return list[0]?.id ?? null;
}

const TABS = ["overview", "spells", "features", "inventory", "party"];
const TAB_ICONS = {
  overview: "fa-solid fa-user-shield",
  spells: "fa-solid fa-wand-sparkles",
  features: "fa-solid fa-star",
  inventory: "fa-solid fa-sack-dollar",
  party: "fa-solid fa-users"
};
/* Farbe der Banner wie die Bereiche im Combat HUD */
const TAB_TINT = { overview: "action", spells: "special", features: "bonus", inventory: "mount", party: "reaction" };

class CompanionView {
  constructor(root, { popout = false, actorId = null } = {}) {
    this.root = root;
    this.doc = root.ownerDocument;
    this.win = this.doc.defaultView;
    this.popout = popout;
    this.actorId = actorId ?? defaultActorId();
    this.tab = "overview";
    this.selected = null; // { id, uuid? }
    this.search = { spells: "", features: "", inventory: "" };
    this.preparedOnly = false;
    this.scroll = {};
    this._timer = null;
    this._descToken = 0;

    root.classList.add("acomp", "ach-hud-like");
    this._onClick = this.#onClick.bind(this);
    this._onInput = this.#onInput.bind(this);
    this._onChange = this.#onChange.bind(this);
    root.addEventListener("click", this._onClick);
    root.addEventListener("input", this._onInput);
    root.addEventListener("change", this._onChange);

    const RO = this.win.ResizeObserver ?? ResizeObserver;
    this._ro = new RO(() => this.#updateLayout());
    this._ro.observe(root);
    views.add(this);
  }

  destroy() {
    views.delete(this);
    this._ro?.disconnect();
    clearTimeout(this._timer);
    this.root.removeEventListener("click", this._onClick);
    this.root.removeEventListener("input", this._onInput);
    this.root.removeEventListener("change", this._onChange);
  }

  get actor() {
    return this.actorId ? game.actors.get(this.actorId) : null;
  }

  setActor(id) {
    if ( !id || id === this.actorId ) return;
    this.actorId = id;
    this.selected = null;
    this.scroll = {};
    game.settings.set(ID, "lastActor", id);
    this.render();
  }

  schedule() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.render(), 60);
  }

  #updateLayout() {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    this.root.classList.toggle("acomp-split", w >= 760);
    this.root.classList.toggle("acomp-wide", w >= 1100);
    this.root.classList.toggle("acomp-short", h > 0 && h < 560);
  }

  applyTheme() {
    const theme = readTheme();
    for ( const v of THEME_VARS ) {
      if ( theme[v] ) this.root.style.setProperty(v, theme[v]);
      else this.root.style.removeProperty(v);
    }
    let themeId = "rustic";
    try { if ( game.modules.get("ascandir-combat-hud")?.active ) themeId = game.settings.get("ascandir-combat-hud", "theme") || "rustic"; } catch ( e ) { /* egal */ }
    this.root.dataset.theme = themeId;
    const scale = num(game.settings.get(ID, "scale"), 100);
    this.root.style.setProperty("--acomp-scale", String(scale / 100));
  }

  render() {
    if ( !this.root.isConnected ) return;
    const body = this.root.querySelector(".acomp-body");
    if ( body ) this.scroll[this.tab] = body.scrollTop;

    this.applyTheme();
    this.#updateLayout();
    const actor = this.actor;
    if ( !actor ) {
      this.root.innerHTML = `<div class="acomp-empty-state"><i class="fa-solid fa-user-slash"></i><p>${esc(L("NoActor"))}</p></div>`;
      return;
    }

    const ov = buildOverview(actor);
    const spells = buildSpells(actor);
    const hasSpells = spells.some((g) => g.items.length || g.slot || g.pact);
    if ( this.tab === "spells" && !hasSpells ) this.tab = "overview";

    let content = "";
    switch ( this.tab ) {
      case "spells": content = this.#renderSpells(spells, ov); break;
      case "features": content = this.#renderFeatures(buildFeatures(actor)); break;
      case "inventory": content = this.#renderInventory(buildInventory(actor)); break;
      case "party": content = this.#renderParty(buildParty()); break;
      default: content = this.#renderOverview(ov);
    }

    const hasDetail = !!this.selected && this.tab !== "party";
    this.root.classList.toggle("acomp-has-detail", hasDetail);
    for ( const t of TABS ) this.root.classList.toggle(`acomp-tab-${t}`, t === this.tab);
    this.root.innerHTML = `
      <div class="acomp-shell">
        ${this.#renderHeader(actor, ov)}
        ${this.#renderVitals(ov)}
        <nav class="acomp-tabs">
          ${TABS.filter((t) => t !== "spells" || hasSpells).map((t) => `
            <button type="button" class="acomp-tab ${t === this.tab ? "active" : ""}" data-action="tab" data-tab="${t}" data-tooltip="${esc(L(`Tabs.${t}`))}">
              <i class="${TAB_ICONS[t]}"></i><span>${esc(L(`Tabs.${t}`))}</span>
            </button>`).join("")}
        </nav>
        <div class="acomp-main">
          <section class="acomp-body" data-tab="${this.tab}">${content}</section>
          <aside class="acomp-detail">${hasDetail ? `<div class="acomp-loading"><i class="fa-solid fa-spinner fa-spin"></i></div>` : this.#detailHint()}</aside>
        </div>
      </div>`;

    const newBody = this.root.querySelector(".acomp-body");
    if ( newBody ) newBody.scrollTop = this.scroll[this.tab] ?? 0;
    this.#applySearch();
    if ( hasDetail ) this.#renderDetail();
  }

  #detailHint() {
    return `<div class="acomp-tip acomp-tip-hint"><i class="fa-solid fa-scroll"></i><p>${esc(L("ClickHint"))}</p></div>`;
  }

  /* ---------- Kopf: kleines Porträt, Name, Klasse ---------- */
  #renderHeader(actor, ov) {
    const chars = ownedCharacters();
    const options = chars.map((a) => `<option value="${a.id}" ${a.id === actor.id ? "selected" : ""}>${esc(a.name)}</option>`).join("");
    const cls = ov.classes.map((c) => `${esc(c.name)} ${c.levels}${c.sub ? ` <span class="acomp-dim">(${esc(c.sub)})</span>` : ""}`).join(" / ");
    const sub = [ov.raceName ? esc(ov.raceName) : "", cls, ov.bgName ? esc(ov.bgName) : ""].filter(Boolean).join(" · ");
    return `
      <header class="acomp-head">
        <div class="acomp-portrait" data-action="sheet" data-tooltip="${esc(L("OpenSheet"))}"><img src="${esc(absUrl(actor.img))}" alt=""></div>
        <div class="acomp-ident">
          ${chars.length > 1
            ? `<select class="acomp-name acomp-actor-select" data-action="actor">${options}</select>`
            : `<div class="acomp-name">${esc(actor.name)}</div>`}
          <div class="acomp-sub">${sub}</div>
        </div>
        <div class="acomp-head-btns">
          ${ov.level ? `<span class="acomp-level" data-tooltip="${esc(L("LevelShort"))}">${ov.level}</span>` : ""}
          ${this.popout ? "" : `<button type="button" class="acomp-icon-btn" data-action="popout" data-tooltip="${esc(L("Popout"))}"><i class="fa-solid fa-up-right-from-square"></i></button>`}
        </div>
      </header>`;
  }

  /* ---------- TP-Balken und Werte ---------- */
  #renderVitals(ov) {
    const hp = ov.hp;
    const pct = hp.max ? Math.max(0, Math.min(100, hp.value / hp.max * 100)) : 0;
    const tempPct = hp.max ? Math.min(100 - pct, hp.temp / hp.max * 100) : 0;
    const state = pct <= 25 ? "crit" : pct <= 50 ? "hurt" : "";
    const chip = (icon, value, label, tip) =>
      `<div class="acomp-chip" data-tooltip="${esc(tip)}"><i class="${icon}"></i><b>${esc(value)}</b><small>${esc(label)}</small></div>`;
    const flags = [];
    if ( ov.inspiration ) flags.push(`<span class="acomp-flag insp" data-tooltip="${esc(L("Inspiration"))}"><i class="fa-solid fa-sun"></i></span>`);
    if ( ov.exhaustion ) flags.push(`<span class="acomp-flag exh" data-tooltip="${esc(F("Exhaustion", { level: ov.exhaustion }))}"><i class="fa-solid fa-bed"></i>${ov.exhaustion}</span>`);
    for ( const s of ov.statuses ) flags.push(`<span class="acomp-flag" data-tooltip="${esc(s.name)}"><img src="${esc(absUrl(s.img))}" alt=""></span>`);
    let death = "";
    if ( hp.value <= 0 && hp.max > 0 ) {
      const pips = (n) => [0, 1, 2].map((i) => `<span class="pip ${i < n ? "on" : ""}"></span>`).join("");
      death = `<button type="button" class="acomp-death" data-action="roll" data-kind="death" data-tooltip="${esc(L("DeathSaves"))}">
        <i class="fa-solid fa-skull"></i><span class="ok">${pips(num(ov.death.success))}</span><span class="bad">${pips(num(ov.death.failure))}</span></button>`;
    }
    return `
      <div class="acomp-vitals">
        <div class="acomp-hp ${state}" data-tooltip="${esc(L("HPLong"))}">
          <div class="acomp-hp-txt"><small>${esc(L("HP"))}</small><b>${hp.value}</b><span>/ ${hp.max}</span>${hp.temp ? `<em>+${hp.temp}</em>` : ""}</div>
          <div class="acomp-hp-bar"><span class="fill" style="width:${pct}%"></span><span class="temp" style="left:${pct}%;width:${tempPct}%"></span></div>
        </div>
        <div class="acomp-chips">
          ${chip("fa-solid fa-shield-halved", ov.ac, L("AC"), L("ACLong"))}
          ${chip("fa-solid fa-bolt", signed(ov.init), L("Init"), L("InitLong"))}
          ${chip("fa-solid fa-person-running", ov.speed || "–", L("Speed"), ov.speeds.map((s) => `${s.label}: ${s.value}`).join(" · ") || L("SpeedLong"))}
          ${chip("fa-solid fa-graduation-cap", signed(ov.prof), L("Prof"), L("ProfLong"))}
          ${chip("fa-solid fa-eye", ov.passive, L("Passive"), L("PassiveLong"))}
          ${ov.spellDC ? chip("fa-solid fa-hat-wizard", ov.spellDC, L("SpellDC"), `${L("SpellDCLong")} (${ov.spellAbility}) · ${L("SpellAttack")} ${signed(ov.spellAtk)}`) : ""}
        </div>
        ${flags.length || death ? `<div class="acomp-flags">${death}${flags.join("")}</div>` : ""}
      </div>`;
  }

  /* ---------- Übersicht: Attribute und Fertigkeiten auf Pergament ---------- */
  #renderOverview(ov) {
    const rollTitle = esc(L("RollHint"));
    const abilities = ov.abilities.map((a) => `
      <div class="acomp-ability">
        <button type="button" class="acomp-ab-main" data-action="roll" data-kind="check" data-key="${a.key}" data-tooltip="${esc(a.label)} – ${rollTitle}">
          <span class="abbr">${esc(a.abbr)}</span><span class="mod">${signed(a.mod)}</span><span class="score">${a.value}</span>
        </button>
        <button type="button" class="acomp-ab-save ${a.saveProf ? "prof" : ""}" data-action="roll" data-kind="save" data-key="${a.key}" data-tooltip="${esc(L("SaveLong"))} ${esc(a.label)} – ${rollTitle}">
          <span class="dot"></span>${esc(L("Save"))} ${signed(a.save)}
        </button>
      </div>`).join("");
    const profIcon = (p) => p >= 2 ? "fa-solid fa-circle-check" : p >= 1 ? "fa-solid fa-circle" : p > 0 ? "fa-solid fa-circle-half-stroke" : "fa-regular fa-circle";
    const skills = ov.skills.map((s) => `
      <button type="button" class="acomp-skill ${s.prof > 0 ? "prof" : ""}" data-action="roll" data-kind="skill" data-key="${s.key}" data-tooltip="${esc(s.label)} · ${esc(L("Passive"))} ${s.passive} – ${rollTitle}">
        <i class="${profIcon(s.prof)}"></i><span class="name">${esc(s.label)}</span><span class="abil">${esc(s.ability)}</span><span class="total">${signed(s.total)}</span>
      </button>`).join("");
    const extra = ov.hitDice ? `<div class="acomp-extra-line">${esc(L("HitDice"))} <b>${ov.hitDice.value}/${ov.hitDice.max}</b></div>` : "";
    return `
      <div class="acomp-overview">
        <section class="acomp-sheet"><h3>${esc(L("Abilities"))}</h3><div class="acomp-abilities">${abilities}</div>${extra}</section>
        <section class="acomp-sheet"><h3>${esc(L("Skills"))}</h3><div class="acomp-skills">${skills}</div></section>
      </div>`;
  }

  #searchBox(tab, extra = "") {
    return `
      <div class="acomp-toolbar">
        <label class="acomp-search"><i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" data-search="${tab}" value="${esc(this.search[tab])}" placeholder="${esc(L("Search"))}">
        </label>
        ${extra}
      </div>`;
  }

  /* ---------- Listenzeile (für Zauber, Merkmale, Inventar) ---------- */
  #row(item, { left = "", right = "", meta = "", cls = "", depth = 0 } = {}) {
    const sel = this.selected?.id === item.id && !this.selected?.uuid ? "selected" : "";
    return `
      <div class="acomp-row ${cls} ${sel}" data-action="select" data-id="${item.id}" data-name="${esc(item.name.toLowerCase())}" style="--depth:${depth}">
        ${left}
        <img class="acomp-row-img" src="${esc(absUrl(item.img))}" alt="" loading="lazy">
        <div class="acomp-row-text"><span class="acomp-row-name">${esc(item.name)}</span>${meta ? `<span class="acomp-row-meta">${esc(meta)}</span>` : ""}</div>
        ${right}
      </div>`;
  }

  #group(label, rows, extra = "") {
    return `
      <section class="acomp-group" data-group>
        <h4 class="acomp-group-head"><span>${esc(label)}</span>${extra ? `<span class="acomp-group-extra">${extra}</span>` : ""}</h4>
        ${rows || `<div class="acomp-none">${esc(L("Empty"))}</div>`}
      </section>`;
  }

  #gems(s, cls = "spell") {
    if ( !s ) return "";
    return `<span class="acomp-pips" data-tooltip="${s.value}/${s.max}">${Array.from({ length: s.max }, (_, i) => `<i class="acomp-gem ${cls} ${i < s.value ? "on" : ""}"></i>`).join("")}</span>`;
  }

  #renderSpells(groups, ov) {
    const owner = this.actor?.isOwner;
    const toggle = `<label class="acomp-toggle"><input type="checkbox" data-action="preparedOnly" ${this.preparedOnly ? "checked" : ""}> ${esc(L("PreparedOnly"))}</label>`;
    const info = ov.spellDC ? `<div class="acomp-spellinfo"><span>${esc(ov.spellAbility)}</span><span>${esc(L("SpellDC"))} <b>${ov.spellDC}</b></span><span>${esc(L("SpellAttack"))} <b>${signed(ov.spellAtk)}</b></span></div>` : "";
    const html = groups.map((g) => {
      const items = g.items.filter((s) => !this.preparedOnly || s.level === 0 || s.method !== "spell" || s.prepared > 0);
      if ( !items.length && !g.slot && !g.pact ) return "";
      const rows = items.map((s) => {
        let left = `<span class="acomp-prep-sp"></span>`;
        if ( s.method === "spell" && s.level > 0 ) {
          const icon = s.prepared === 2 ? "fa-thumbtack" : s.prepared ? "fa-book-open" : "fa-book";
          const tip = s.prepared === 2 ? L("AlwaysPrepared") : L("TogglePrepared");
          left = `<button type="button" class="acomp-prep ${s.prepared ? "on" : ""}" ${s.canPrepare && owner ? `data-action="prepare" data-id="${s.id}"` : "disabled"} data-tooltip="${esc(tip)}"><i class="fa-solid ${icon}"></i></button>`;
        }
        const badges = `${s.conc ? `<span class="acomp-badge" data-tooltip="${esc(L("Concentration"))}">K</span>` : ""}${s.ritual ? `<span class="acomp-badge" data-tooltip="${esc(L("Ritual"))}">R</span>` : ""}`;
        const dim = !(s.prepared || s.level === 0 || s.method !== "spell");
        return this.#row(s, { left, meta: s.meta, right: badges ? `<span class="acomp-badges">${badges}</span>` : "", cls: dim ? "dim" : "" });
      }).join("");
      const gems = this.#gems(g.slot) + (g.pact ? `<span class="acomp-pact">${esc(L("Pact"))}</span>${this.#gems(g.pact, "pact")}` : "");
      return this.#group(g.label, rows, gems);
    }).join("");
    return `${this.#searchBox("spells", toggle)}<div class="acomp-sheet acomp-list">${info}${html || `<p class="acomp-none">${esc(L("Empty"))}</p>`}<p class="acomp-nomatch hidden">${esc(L("NoMatch"))}</p></div>`;
  }

  #renderFeatures(groups) {
    const html = groups.map((g) => this.#group(g.label, g.items.map((f) => this.#row(f, {
      meta: f.meta,
      right: f.uses ? `<span class="acomp-uses" data-tooltip="${esc(L("Uses"))}${f.uses.recovery ? ` (${esc(f.uses.recovery)})` : ""}">${f.uses.label}</span>` : ""
    })).join(""))).join("");
    return `${this.#searchBox("features")}<div class="acomp-sheet acomp-list">${html || `<p class="acomp-none">${esc(L("Empty"))}</p>`}<p class="acomp-nomatch hidden">${esc(L("NoMatch"))}</p></div>`;
  }

  #renderInventory(inv) {
    const owner = this.actor?.isOwner;
    const currency = inv.currency.filter((c) => c.value || ["gp", "sp", "cp"].includes(c.key))
      .map((c) => `<span class="acomp-coin coin-${esc(c.key)}"><b>${c.value}</b>${esc(c.abbr)}</span>`).join("");
    const enc = inv.encumbrance
      ? `<div class="acomp-enc" data-tooltip="${esc(L("Encumbrance"))}"><i class="fa-solid fa-weight-hanging"></i><div class="bar"><span style="width:${inv.encumbrance.pct}%"></span></div><small>${inv.encumbrance.value}/${inv.encumbrance.max}</small></div>`
      : "";
    const html = inv.groups.map((g) => this.#group(g.label, g.items.map((i) => {
      const right = [
        i.uses ? `<span class="acomp-uses" data-tooltip="${esc(L("Uses"))}">${i.uses.label}</span>` : "",
        i.qty !== 1 ? `<span class="acomp-qty" data-tooltip="${esc(L("Quantity"))}">×${i.qty}</span>` : "",
        i.attuned ? `<span class="acomp-attuned" data-tooltip="${esc(L("Attuned"))}"><i class="fa-solid fa-sun"></i></span>` : "",
        i.equippable ? `<button type="button" class="acomp-equip ${i.equipped ? "on" : ""}" ${owner ? `data-action="equip" data-id="${i.id}"` : "disabled"} data-tooltip="${esc(i.equipped ? L("Equipped") : L("ToggleEquip"))}"><i class="fa-solid fa-shield-halved"></i></button>` : `<span class="acomp-prep-sp"></span>`
      ].join("");
      return this.#row(i, { meta: i.weight, right, depth: i.depth, cls: i.depth ? "nested" : "" });
    }).join(""))).join("");
    return `
      <div class="acomp-purse">${currency}${enc}</div>
      ${this.#searchBox("inventory")}
      <div class="acomp-sheet acomp-list">${html || `<p class="acomp-none">${esc(L("Empty"))}</p>`}<p class="acomp-nomatch hidden">${esc(L("NoMatch"))}</p></div>`;
  }

  /* ---------- Gruppe (Einstellungen aus Ascandir - Groupoverview), untereinander ---------- */
  #renderParty(party) {
    if ( !party.members.length ) {
      return `<div class="acomp-sheet"><p class="acomp-none">${esc(L(party.source === "groupoverview" ? "PartyEmptyGO" : "PartyEmpty"))}</p></div>`;
    }
    const rows = party.members.map((m) => {
      let hp;
      if ( m.mode === "status" ) hp = `<div class="acomp-injury injury-${m.injury.level}">${esc(m.injury.label)}</div>`;
      else {
        const txt = m.mode === "exact" ? `<span class="acomp-member-hp-txt"><b>${m.hp.value}</b> / ${m.hp.max}${m.hp.temp ? ` <em>+${m.hp.temp}</em>` : ""}</span>` : "";
        hp = `<div class="acomp-member-hp hp-${m.hpClass}"><div class="acomp-hp-bar"><span class="fill" style="width:${m.hp.pct}%"></span><span class="temp" style="left:${m.hp.pct}%;width:${Math.min(100 - m.hp.pct, m.hp.tempPct)}%"></span></div>${txt}</div>`;
      }
      const slots = m.slots.length ? `<div class="acomp-member-slots">${m.slots.map((s) => `<span class="acomp-slot" data-tooltip="${esc(s.pact ? L("Pact") : F("Level", { level: s.level }))}: ${s.value}/${s.max}"><b>${s.pact ? "P" : s.level}</b>${this.#gems(s, s.pact ? "pact" : "spell")}</span>`).join("")}</div>` : "";
      const effects = m.effects.length ? `<div class="acomp-member-effects">${m.effects.map((e) => `<img src="${esc(absUrl(e.img))}" data-tooltip="${esc(e.name)}" alt="">`).join("")}</div>` : "";
      const death = m.death ? `<div class="acomp-member-death"><i class="fa-solid fa-skull"></i><span class="ok">${[0, 1, 2].map((i) => `<span class="pip ${i < m.death.success ? "on" : ""}"></span>`).join("")}</span><span class="bad">${[0, 1, 2].map((i) => `<span class="pip ${i < m.death.failure ? "on" : ""}"></span>`).join("")}</span></div>` : "";
      return `
        <div class="acomp-member ${m.active ? "active" : ""} ${m.id === this.actorId ? "self" : ""} hp-${m.hpClass}" ${m.owned ? `data-action="member" data-id="${m.id}"` : ""}>
          <img class="acomp-member-img" src="${esc(absUrl(m.img))}" alt="">
          <div class="acomp-member-body">
            <div class="acomp-member-head"><span class="acomp-member-name">${esc(m.name)}</span>${effects}<span class="acomp-member-ac" data-tooltip="${esc(L("ACLong"))}"><i class="fa-solid fa-shield-halved"></i>${esc(m.ac)}</span></div>
            ${hp}${death}${slots}
          </div>
        </div>`;
    }).join("");
    return `<div class="acomp-sheet acomp-party">${rows}</div>`;
  }

  /** Suche filtert nur die vorhandenen Kacheln, damit der Fokus im Feld bleibt. */
  #applySearch() {
    const term = (this.search[this.tab] ?? "").trim().toLowerCase();
    const body = this.root.querySelector(".acomp-body");
    if ( !body ) return;
    let any = false;
    for ( const group of body.querySelectorAll("[data-group]") ) {
      let visible = 0;
      for ( const tile of group.querySelectorAll(".acomp-row") ) {
        const hit = !term || tile.dataset.name.includes(term);
        tile.classList.toggle("hidden", !hit);
        if ( hit ) visible++;
      }
      const hasTiles = group.querySelector(".acomp-row");
      group.classList.toggle("hidden", !!term && !!hasTiles && !visible);
      if ( visible ) any = true;
    }
    body.querySelector(".acomp-nomatch")?.classList.toggle("hidden", !term || any);
  }

  /* ---------- Beschreibung = Pergament-Tooltip aus dem HUD ---------- */
  async #renderDetail() {
    const aside = this.root.querySelector(".acomp-detail");
    if ( !aside || !this.selected ) return;
    const token = ++this._descToken;
    const item = this.selected.uuid ? await fromUuid(this.selected.uuid) : this.actor?.items.get(this.selected.id);
    if ( token !== this._descToken ) return;
    if ( !item ) {
      this.selected = null;
      this.root.classList.remove("acomp-has-detail");
      aside.innerHTML = this.#detailHint();
      return;
    }
    const facts = itemFacts(item);
    const own = item.parent?.id === this.actorId;
    const canUse = own && item.isOwner && typeof item.use === "function" && !["class", "subclass", "race", "background", "loot", "container"].includes(item.type);
    const useLabel = item.type === "spell" ? L("Cast") : L("Use");
    const tint = item.type === "spell" ? "special" : item.type === "feat" ? "bonus" : "action";
    aside.innerHTML = `
      <div class="acomp-detail-top">
        <button type="button" class="acomp-back" data-action="back"><i class="fa-solid fa-arrow-left"></i> ${esc(L("Back"))}</button>
      </div>
      <div class="acomp-tip">
        <div class="acomp-tip-head">
          <img src="${esc(absUrl(item.img))}" alt="">
          <div><div class="acomp-tip-title">${esc(item.name)}</div><div class="acomp-tip-sub">${esc(facts[0]?.value ?? itemTypeLabel(item.type))}</div></div>
        </div>
        <div class="acomp-tip-desc"><div class="acomp-loading"><i class="fa-solid fa-spinner fa-spin"></i></div></div>
        ${facts.length > 1 ? `<dl class="acomp-tip-details">${facts.slice(1).map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd>`).join("")}</dl>` : ""}
        <div class="acomp-seal"></div>
      </div>
      <div class="acomp-detail-foot">
        ${canUse ? `<button type="button" class="acomp-banner-btn tint-${tint}" data-action="use"><i class="fa-solid ${item.type === "spell" ? "fa-wand-sparkles" : "fa-hand-sparkles"}"></i><span>${esc(useLabel)}</span></button>` : ""}
        <button type="button" class="acomp-corner static" data-action="itemSheet" data-tooltip="${esc(L("OpenSheet"))}"><i class="fa-solid fa-book"></i></button>
      </div>`;
    const html = await enrichedDescription(item);
    if ( token !== this._descToken ) return;
    const desc = aside.querySelector(".acomp-tip-desc");
    if ( desc ) desc.innerHTML = html?.trim() ? html : `<p class="acomp-none">${esc(L("NoDescription"))}</p>`;
  }

  async #currentItem() {
    if ( !this.selected ) return null;
    return this.selected.uuid ? fromUuid(this.selected.uuid) : this.actor?.items.get(this.selected.id);
  }

  #notifyElsewhere() {
    if ( this.popout ) ui.notifications.info(L("DialogElsewhere"));
  }

  async #onClick(event) {
    // Verweise in Beschreibungen (@UUID): Items direkt in der Detailansicht zeigen
    const link = event.target.closest("a.content-link[data-uuid]");
    if ( link ) {
      event.preventDefault();
      event.stopPropagation();
      const doc = await fromUuid(link.dataset.uuid);
      if ( doc?.documentName === "Item" ) {
        this.selected = doc.parent?.id === this.actorId ? { id: doc.id } : { id: doc.id, uuid: doc.uuid };
        this.root.classList.add("acomp-has-detail");
        this.#renderDetail();
      } else if ( doc?.sheet ) {
        doc.sheet.render(true);
        this.#notifyElsewhere();
      }
      return;
    }
    // Inline-Würfe im ausgelagerten Fenster selbst ausführen
    const inline = event.target.closest("a.inline-roll[data-formula]");
    if ( inline && this.popout ) {
      event.preventDefault();
      try {
        const roll = new Roll(inline.dataset.formula, this.actor?.getRollData?.() ?? {});
        await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), flavor: inline.dataset.flavor ?? "" });
      } catch ( err ) { console.warn(err); }
      return;
    }

    const target = event.target.closest("[data-action]");
    if ( !target || !this.root.contains(target) ) return;
    const action = target.dataset.action;
    if ( ["actor", "preparedOnly"].includes(action) ) return; // über "change"
    event.preventDefault();
    const actor = this.actor;

    switch ( action ) {
      case "tab":
        if ( this.tab !== target.dataset.tab ) {
          const body = this.root.querySelector(".acomp-body");
          if ( body ) this.scroll[this.tab] = body.scrollTop;
          this.tab = target.dataset.tab;
          if ( this.tab === "party" ) this.selected = null;
          this.render();
        }
        break;
      case "select": {
        const id = target.dataset.id;
        if ( this.selected?.id === id && !this.selected.uuid && this.root.classList.contains("acomp-split") ) return;
        this.selected = { id };
        for ( const r of this.root.querySelectorAll("[data-action='select'].selected") ) r.classList.remove("selected");
        target.classList.add("selected");
        this.root.classList.add("acomp-has-detail");
        this.#renderDetail();
        break;
      }
      case "member":
        this.setActor(target.dataset.id);
        break;
      case "back":
        this.selected = null;
        this._descToken++;
        this.render();
        break;
      case "roll":
        await rollFor(actor, target.dataset.kind, target.dataset.key, event);
        if ( !game.settings.get(ID, "fastRolls") ) this.#notifyElsewhere();
        break;
      case "prepare":
        event.stopPropagation();
        await togglePrepared(actor?.items.get(target.dataset.id));
        break;
      case "equip":
        event.stopPropagation();
        await toggleEquipped(actor?.items.get(target.dataset.id));
        break;
      case "use": {
        const item = await this.#currentItem();
        if ( !item?.use ) break;
        this.#notifyElsewhere();
        try { await item.use({ event }); } catch ( err ) { console.error(err); ui.notifications.error(String(err?.message ?? err)); }
        break;
      }
      case "itemSheet": {
        const item = await this.#currentItem();
        item?.sheet?.render(true);
        this.#notifyElsewhere();
        break;
      }
      case "sheet":
        actor?.sheet?.render(true);
        this.#notifyElsewhere();
        break;
      case "popout":
        openPopout(this.actorId);
        break;
    }
  }

  #onInput(event) {
    const input = event.target.closest("input[data-search]");
    if ( !input ) return;
    this.search[input.dataset.search] = input.value;
    this.#applySearch();
  }

  #onChange(event) {
    const t = event.target;
    if ( t.matches("select[data-action='actor']") ) this.setActor(t.value);
    else if ( t.matches("input[data-action='preparedOnly']") ) {
      this.preparedOnly = t.checked;
      this.render();
    }
  }
}

/* -------------------------------------------- */
/*  Foundry-Fenster                             */
/* -------------------------------------------- */

const { ApplicationV2 } = foundry.applications.api;

class CompanionApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "ascandir-companion",
    classes: ["acomp-app"],
    window: { title: "ACOMP.Title", icon: "fa-solid fa-book-open-reader", resizable: true },
    position: { width: 460, height: 780 },
    actions: {
      acompPopout: CompanionApp.#onPopout
    }
  };

  static instance = null;

  static toggle() {
    if ( this.instance?.rendered ) return this.instance.close();
    return this.open();
  }

  static open(actorId = null) {
    this.instance ??= new this();
    this.instance._pendingActor = actorId;
    return this.instance.render({ force: true });
  }

  _getHeaderControls() {
    const controls = super._getHeaderControls();
    controls.unshift({ icon: "fa-solid fa-up-right-from-square", label: "ACOMP.Popout", action: "acompPopout" });
    return controls;
  }

  async _renderHTML() {
    return null;
  }

  _replaceHTML(result, content) {
    if ( !this.view ) {
      content.classList.add("acomp-host");
      this.view = new CompanionView(content, { actorId: this._pendingActor });
    } else if ( this._pendingActor ) {
      this.view.setActor(this._pendingActor);
    }
    this._pendingActor = null;
    this.view.render();
  }

  _onClose(options) {
    super._onClose?.(options);
    this.view?.destroy();
    this.view = null;
  }

  static #onPopout() {
    openPopout(this.view?.actorId);
    this.close();
  }
}

/* -------------------------------------------- */
/*  Eigenes Browserfenster (2. Monitor / Edge)  */
/* -------------------------------------------- */

let popout = null; // { win, view }
let unloading = false;

function stylesheetLinks() {
  return [...document.querySelectorAll("link[rel='stylesheet']")]
    .map((l) => l.href)
    .filter((h) => /font-?awesome/i.test(h) || h.includes(`/modules/${ID}/`));
}

/** Schriften aus Foundry ins neue Fenster mitnehmen (Signika, Modesto usw.). */
function fontFaceCSS() {
  const out = [];
  const fixUrls = (text, base) => text.replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => {
    if ( /^(data:|blob:)/.test(u) ) return m;
    try { return `url("${new URL(u, base).href}")`; } catch ( e ) { return m; }
  });
  const collect = (rules, base) => {
    for ( const r of rules ) {
      if ( r.type === 5 ) out.push(fixUrls(r.cssText, base)); // CSSFontFaceRule
      else if ( r.cssRules ) collect(r.cssRules, base);
      if ( r.styleSheet ) {
        try { collect(r.styleSheet.cssRules, r.styleSheet.href ?? base); } catch ( e ) { /* fremde Herkunft */ }
      }
    }
  };
  for ( const sheet of document.styleSheets ) {
    let rules;
    try { rules = sheet.cssRules; } catch ( e ) { continue; }
    if ( rules ) collect(rules, sheet.href ?? document.baseURI);
  }
  for ( const [family, def] of Object.entries(CONFIG.fontDefinitions ?? {}) ) {
    for ( const f of def?.fonts ?? [] ) {
      const urls = (f.urls ?? []).map((u) => {
        const path = /^https?:/i.test(u) ? u : new URL(foundry.utils.getRoute(u), window.location.href).href;
        return `url("${path}")`;
      }).join(", ");
      if ( urls ) out.push(`@font-face { font-family: "${family}"; src: ${urls}; font-weight: ${f.weight ?? 400}; font-style: ${f.style ?? "normal"}; }`);
    }
  }
  return out.join("\n");
}

function preparePopoutDocument(win) {
  const d = win.document;
  d.title = `${L("Title")} – Foundry`;
  d.documentElement.lang = game.i18n.lang;
  d.head.innerHTML = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`;
  for ( const href of stylesheetLinks() ) {
    const l = d.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    d.head.append(l);
  }
  const style = d.createElement("style");
  style.textContent = fontFaceCSS();
  d.head.append(style);
  d.body.className = "acomp-popout-body";
  d.body.innerHTML = `<div id="acomp-root"></div>`;
  return d.getElementById("acomp-root");
}

function attachPopout(win, actorId) {
  if ( popout?.view ) popout.view.destroy();
  const root = preparePopoutDocument(win);
  const view = new CompanionView(root, { popout: true, actorId });
  popout = { win, view };
  win.addEventListener("pagehide", () => {
    if ( popout?.win !== win ) return;
    view.destroy();
    popout = null;
    if ( !unloading ) game.settings.set(ID, "popoutOpen", false);
  });
  view.render();
  return view;
}

function openPopout(actorId = null) {
  const width = 480;
  const height = Math.min(940, (window.screen?.availHeight ?? 1000) - 60);
  let win = popout?.win && !popout.win.closed ? popout.win : null;
  if ( !win ) win = window.open("", POPOUT_NAME, `popup=yes,width=${width},height=${height}`);
  if ( !win ) {
    ui.notifications.warn(L("PopoutBlocked"));
    return false;
  }
  if ( popout?.win === win && popout.view ) {
    if ( actorId ) popout.view.setActor(actorId);
  } else {
    attachPopout(win, actorId ?? defaultActorId());
  }
  try { win.focus(); } catch ( e ) { /* egal */ }
  game.settings.set(ID, "popoutOpen", true);
  return true;
}

/** Nach dem Neuladen von Foundry: offenes Fenster wieder übernehmen. */
function reconnectPopout() {
  if ( !game.settings.get(ID, "popoutOpen") || !game.settings.get(ID, "reopen") ) return;
  let win = null;
  try { win = window.open("", POPOUT_NAME, "popup=yes,width=480,height=900"); } catch ( e ) { win = null; }
  if ( !win ) {
    ui.notifications.info(L("PopoutReconnect"));
    return;
  }
  attachPopout(win, defaultActorId());
}

window.addEventListener("beforeunload", () => {
  unloading = true;
  const win = popout?.win;
  if ( !win || win.closed ) return;
  try {
    win.document.body.innerHTML = `<div class="acomp acomp-reloading"><div class="acomp-empty-state"><i class="fa-solid fa-rotate"></i><p>${esc(L("Reloading"))}</p></div></div>`;
  } catch ( e ) { /* egal */ }
});


/* -------------------------------------------- */
/*  Brücke zur Ascandir Xeneon Toolsuite        */
/*  (Widget auf der Corsair Xeneon Edge)        */
/* -------------------------------------------- */

/** Komplette Daten für das Widget. */
function bridgeState(actor) {
  return {
    v: 1,
    world: game.world?.title ?? "",
    user: game.user?.name ?? "",
    actorId: actor?.id ?? null,
    name: actor?.name ?? "",
    img: actor?.img ?? "",
    owner: !!actor?.isOwner,
    characters: ownedCharacters().map((a) => ({ id: a.id, name: a.name, img: a.img })),
    overview: actor ? buildOverview(actor) : null,
    spells: actor ? buildSpells(actor) : [],
    features: actor ? buildFeatures(actor) : [],
    inventory: actor ? buildInventory(actor) : null,
    party: buildParty(),
    theme: readTheme(),
    fonts: fontUrls(),
    time: Date.now()
  };
}

/** Schrift-Dateien von Modesto Condensed und Signika (für das Widget, das sie über die Toolsuite lädt). */
let fontCache = null;
function fontUrls() {
  if ( fontCache ) return fontCache;
  const want = { "modesto condensed": "head", "signika": "body" };
  const out = { head: [], body: [] };
  const origin = window.location.origin + (foundry.utils.getRoute("/") || "/");
  const toPath = (u) => u.startsWith(origin) ? u.slice(origin.length) : u;
  const add = (family, url, weight, style) => {
    const slot = want[String(family).replace(/["']/g, "").trim().toLowerCase()];
    if ( !slot || !url || out[slot].some((f) => f.url === url) ) return;
    out[slot].push({ url: toPath(url), weight: String(weight ?? "400"), style: style ?? "normal" });
  };
  const collect = (rules, base) => {
    for ( const r of rules ) {
      if ( r.type === 5 ) {
        const m = /url\((['"]?)([^'")]+)\1\)/.exec(r.style.getPropertyValue("src"));
        if ( m ) { try { add(r.style.getPropertyValue("font-family"), new URL(m[2], base).href, r.style.getPropertyValue("font-weight") || "400", r.style.getPropertyValue("font-style") || "normal"); } catch ( e ) { /* egal */ } }
      } else if ( r.cssRules ) collect(r.cssRules, base);
    }
  };
  for ( const sheet of document.styleSheets ) {
    try { collect(sheet.cssRules, sheet.href ?? document.baseURI); } catch ( e ) { /* fremd */ }
  }
  for ( const [family, def] of Object.entries(CONFIG.fontDefinitions ?? {}) ) {
    for ( const f of def?.fonts ?? [] ) {
      const u = f.urls?.[0];
      if ( u ) add(family, /^https?:/i.test(u) ? u : new URL(foundry.utils.getRoute(u), window.location.href).href, f.weight, f.style);
    }
  }
  fontCache = out;
  return out;
}

async function describeItem(item, actor) {
  const own = item.parent?.id === actor?.id;
  const canUse = own && item.isOwner && typeof item.use === "function" && !["class", "subclass", "race", "background", "loot", "container"].includes(item.type);
  return {
    id: item.id,
    uuid: item.uuid,
    name: item.name,
    img: item.img,
    type: item.type,
    facts: itemFacts(item),
    html: await enrichedDescription(item),
    canUse,
    useLabel: item.type === "spell" ? L("Cast") : L("Use")
  };
}

/** Bild über Foundry laden (der Server liegt hinter dem Cloudflare-Login, die Toolsuite kommt da nicht ran). */
async function fetchImageData(path) {
  if ( !path ) throw new Error("Kein Pfad");
  let url = path;
  if ( !/^(https?:|data:|blob:)/i.test(path) ) url = foundry.utils.getRoute(path.replace(/^\/+/, ""));
  const res = await fetch(url, { credentials: "include" });
  if ( !res.ok ) throw new Error(`Bild nicht gefunden (${res.status})`);
  const blob = await res.blob();
  if ( blob.size > 4 * 1024 * 1024 ) throw new Error("Bild zu groß");
  const dataUrl = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  return { dataUrl };
}

class ToolsuiteBridge {
  active = false;
  connected = false;
  actorId = null;
  #loop = 0;
  #timer = null;
  #keepAlive = null;
  #abort = null;
  #announced = false;

  get base() {
    return `http://localhost:${num(game.settings.get(ID, "toolsuitePort"), 47803)}`;
  }

  start() {
    if ( this.active ) return;
    this.active = true;
    const saved = game.settings.get(ID, "bridgeActor");
    this.actorId = (saved && game.actors.get(saved)?.isOwner) ? saved : defaultActorId();
    const loop = ++this.#loop;
    this.#poll(loop);
    this.pushSoon();
    this.#keepAlive = setInterval(() => this.pushSoon(), 30000);
  }

  stop() {
    this.active = false;
    this.#loop++;
    clearInterval(this.#keepAlive);
    clearTimeout(this.#timer);
    try { this.#abort?.abort(); } catch ( e ) { /* egal */ }
    this.connected = false;
  }

  restart() {
    this.stop();
    if ( game.settings.get(ID, "toolsuite") ) this.start();
  }

  pushSoon() {
    if ( !this.active ) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.push(), 200);
  }

  async push() {
    if ( !this.active ) return;
    const actor = this.actorId ? game.actors.get(this.actorId) : null;
    try {
      await fetch(`${this.base}/foundry/state`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bridgeState(actor))
      });
      this.#setConnected(true);
    } catch ( e ) {
      this.#setConnected(false);
    }
  }

  #setConnected(on) {
    if ( on && !this.connected && !this.#announced ) {
      this.#announced = true;
      ui.notifications.info("Companion: mit der Xeneon Toolsuite verbunden.");
    }
    this.connected = on;
  }

  async #poll(loop) {
    let failures = 0;
    while ( this.active && loop === this.#loop ) {
      try {
        this.#abort = new AbortController();
        const res = await fetch(`${this.base}/foundry/poll?wait=15`, { cache: "no-store", signal: this.#abort.signal });
        const json = await res.json();
        if ( !this.connected ) { this.#setConnected(true); this.pushSoon(); }
        failures = 0;
        for ( const cmd of json.commands ?? [] ) this.#handle(cmd);
      } catch ( e ) {
        if ( !this.active || loop !== this.#loop ) return;
        this.connected = false;
        failures++;
        await new Promise((r) => setTimeout(r, Math.min(30000, 3000 * failures)));
      }
    }
  }

  #done = new Map();

  async #handle(cmd) {
    // Doppelt zugestellte Befehle (Toolsuite schickt nach 3 s ohne Antwort erneut) nur einmal ausführen
    if ( this.#done.has(cmd.id) ) {
      const prev = await this.#done.get(cmd.id);
      try { await fetch(`${this.base}/foundry/result`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: cmd.id, ...prev }) }); } catch ( e ) { /* egal */ }
      return;
    }
    let resolveDone;
    this.#done.set(cmd.id, new Promise((r) => { resolveDone = r; }));
    if ( this.#done.size > 200 ) this.#done.delete(this.#done.keys().next().value);
    let result;
    try {
      result = { ok: true, data: await this.#exec(cmd) };
    } catch ( err ) {
      result = { ok: false, error: String(err?.message ?? err) };
    }
    resolveDone(result);
    try {
      await fetch(`${this.base}/foundry/result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cmd.id, ...result })
      });
    } catch ( e ) { /* Toolsuite weg */ }
  }

  async #exec(cmd) {
    const actor = this.actorId ? game.actors.get(this.actorId) : null;
    const item = () => {
      const it = actor?.items.get(cmd.itemId);
      if ( !it ) throw new Error("Eintrag nicht gefunden");
      return it;
    };
    switch ( cmd.type ) {
      case "hello":
        return { world: game.world?.title ?? "", user: game.user?.name ?? "" };
      case "actor": {
        const a = game.actors.get(cmd.actorId);
        if ( !a || !(a.isOwner || game.user.isGM) ) throw new Error("Kein Zugriff auf diesen Charakter");
        this.actorId = a.id;
        game.settings.set(ID, "bridgeActor", a.id);
        await this.push();
        return true;
      }
      case "refresh":
        await this.push();
        return true;
      case "roll":
        await rollFor(actor, cmd.kind, cmd.key, { shiftKey: !!cmd.advantage, ctrlKey: !!cmd.disadvantage }, true);
        return true;
      case "describe": {
        const it = cmd.uuid ? await fromUuid(cmd.uuid) : item();
        if ( !it || it.documentName !== "Item" ) throw new Error("Eintrag nicht gefunden");
        return describeItem(it, actor);
      }
      case "use": {
        const it = item();
        if ( !it.isOwner || typeof it.use !== "function" ) throw new Error("Kann nicht benutzt werden");
        // Nicht warten: eventuelle Dialoge erscheinen im Foundry-Fenster
        Promise.resolve(it.use({})).catch((err) => console.error(`${ID} |`, err));
        return true;
      }
      case "prepare":
        await togglePrepared(item());
        return true;
      case "equip":
        await toggleEquipped(item());
        return true;
      case "sheet":
        actor?.sheet?.render(true);
        return true;
      case "formula": {
        if ( !actor?.isOwner ) throw new Error("Kein Zugriff");
        const roll = new Roll(String(cmd.formula ?? ""), actor.getRollData?.() ?? {});
        await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: cmd.flavor ?? "" });
        return true;
      }
      case "image":
        return fetchImageData(cmd.path);
      default:
        throw new Error(`Unbekannter Befehl: ${cmd.type}`);
    }
  }
}

const bridge = new ToolsuiteBridge();

/* -------------------------------------------- */
/*  Live-Aktualisierung                         */
/* -------------------------------------------- */

function refreshFor(actor) {
  if ( !actor ) return;
  const member = isPartyMember(actor) || isPartyMember(actor.token?.baseActor) ;
  for ( const v of views ) if ( v.actorId === actor.id || (member && v.tab === "party") ) v.schedule();
  if ( bridge.active && (bridge.actorId === actor.id || member) ) bridge.pushSoon();
}

function refreshParty() {
  for ( const v of views ) if ( v.tab === "party" ) v.schedule();
  bridge.pushSoon();
}
Hooks.on("updateSetting", (setting) => { if ( String(setting.key).startsWith(`${GO}.`) ) refreshParty(); });
Hooks.on("updateToken", (token) => { if ( isPartyMember(token.actor) || isPartyMember(game.actors.get(token.actorId)) ) refreshParty(); });
for ( const h of ["updateCombat", "deleteCombat", "combatStart"] ) Hooks.on(h, refreshParty);

Hooks.on("updateActor", (actor) => refreshFor(actor));
for ( const h of ["createItem", "updateItem", "deleteItem"] ) Hooks.on(h, (item) => refreshFor(item.parent));
for ( const h of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"] ) {
  Hooks.on(h, (effect) => refreshFor(effect.parent?.documentName === "Item" ? effect.parent.parent : effect.parent));
}
Hooks.on("createActor", () => { for ( const v of views ) v.schedule(); bridge.pushSoon(); });
Hooks.on("deleteActor", (actor) => {
  for ( const v of views ) {
    if ( v.actorId === actor.id ) v.actorId = defaultActorId();
    v.schedule();
  }
});
Hooks.on("clientSettingChanged", (key) => {
  if ( key === "ascandir-combat-hud.theme" || key === `${ID}.scale` ) for ( const v of views ) v.schedule();
});

/* -------------------------------------------- */
/*  Knöpfe, Tastenkürzel, Einstellungen         */
/* -------------------------------------------- */

Hooks.on("getSceneControlButtons", (controls) => {
  const tokens = controls.tokens ?? controls.token;
  if ( !tokens?.tools ) return;
  const order = Object.keys(tokens.tools).length;
  tokens.tools.acompOpen = {
    name: "acompOpen",
    order: order + 1,
    title: "ACOMP.Tool.Open",
    icon: "fa-solid fa-book-open-reader",
    button: true,
    onChange: () => CompanionApp.toggle()
  };
  tokens.tools.acompPopout = {
    name: "acompPopout",
    order: order + 2,
    title: "ACOMP.Tool.Popout",
    icon: "fa-solid fa-up-right-from-square",
    button: true,
    onChange: () => openPopout()
  };
});

// Ascandir Manager: Knöpfe im Ascandir-Menü
Hooks.on("ascandirManager.register", (manager) => {
  manager.registerTools?.(ID, [
    { name: "open", title: L("Tool.Open"), icon: "fa-solid fa-book-open-reader", onClick: () => CompanionApp.toggle() },
    { name: "popout", title: L("Tool.Popout"), icon: "fa-solid fa-up-right-from-square", onClick: () => openPopout() }
  ]);
});

// Knopf im Kopf des Charakterbogens
Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const doc = app.document;
  if ( doc?.documentName !== "Actor" || doc.type !== "character" || !doc.isOwner ) return;
  const action = "acompOpenFromSheet";
  try {
    app.options.actions ??= {};
    app.options.actions[action] ??= function() { CompanionApp.open(this.document?.id); };
  } catch ( e ) { /* egal */ }
  controls.push({
    icon: "fa-solid fa-book-open-reader",
    label: "ACOMP.Tool.Open",
    action,
    onClick: () => CompanionApp.open(doc.id)
  });
});

Hooks.once("init", () => {
  game.settings.register(ID, "fastRolls", {
    name: "ACOMP.Settings.FastRolls.Name",
    hint: "ACOMP.Settings.FastRolls.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(ID, "reopen", {
    name: "ACOMP.Settings.Reopen.Name",
    hint: "ACOMP.Settings.Reopen.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(ID, "scale", {
    name: "ACOMP.Settings.Scale.Name",
    hint: "ACOMP.Settings.Scale.Hint",
    scope: "client",
    config: true,
    type: Number,
    range: { min: 70, max: 200, step: 5 },
    default: 100
  });
  game.settings.register(ID, "toolsuite", {
    name: "ACOMP.Settings.Toolsuite.Name",
    hint: "ACOMP.Settings.Toolsuite.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => bridge.restart()
  });
  game.settings.register(ID, "toolsuitePort", {
    name: "ACOMP.Settings.ToolsuitePort.Name",
    hint: "ACOMP.Settings.ToolsuitePort.Hint",
    scope: "client",
    config: true,
    type: Number,
    default: 47803,
    onChange: () => bridge.restart()
  });
  game.settings.register(ID, "bridgeActor", { scope: "client", config: false, type: String, default: "" });
  game.settings.register(ID, "lastActor", { scope: "client", config: false, type: String, default: "" });
  game.settings.register(ID, "popoutOpen", { scope: "client", config: false, type: Boolean, default: false });

  game.keybindings.register(ID, "open", {
    name: "ACOMP.Keybind.Open",
    editable: [{ key: "KeyC", modifiers: ["Shift"] }],
    onDown: () => { CompanionApp.toggle(); return true; }
  });
  game.keybindings.register(ID, "popout", {
    name: "ACOMP.Keybind.Popout",
    editable: [],
    onDown: () => { openPopout(); return true; }
  });
});

Hooks.once("ready", () => {
  const mod = game.modules.get(ID);
  if ( mod ) mod.api = { open: (actorId) => CompanionApp.open(actorId), toggle: () => CompanionApp.toggle(), popout: (actorId) => openPopout(actorId), bridge };
  setTimeout(reconnectPopout, 500);
  if ( game.settings.get(ID, "toolsuite") ) bridge.start();
});

// Für Makros und Tests
globalThis.AscandirCompanion = { CompanionView, CompanionApp, openPopout, buildOverview, buildSpells, buildFeatures, buildInventory, itemFacts };
