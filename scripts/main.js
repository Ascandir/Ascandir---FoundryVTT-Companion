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
    statuses: statusList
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

const TABS = ["overview", "spells", "features", "inventory"];
const TAB_ICONS = {
  overview: "fa-solid fa-user-shield",
  spells: "fa-solid fa-wand-sparkles",
  features: "fa-solid fa-star",
  inventory: "fa-solid fa-sack-dollar"
};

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

    root.classList.add("acomp");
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
      default: content = this.#renderOverview(ov);
    }

    const hasDetail = !!this.selected;
    this.root.classList.toggle("acomp-has-detail", hasDetail);
    this.root.innerHTML = `
      <div class="acomp-shell">
        ${this.#renderHeader(actor, ov)}
        ${this.#renderVitals(ov)}
        <nav class="acomp-tabs">
          ${TABS.filter((t) => t !== "spells" || hasSpells).map((t) => `
            <button type="button" class="acomp-tab ${t === this.tab ? "active" : ""}" data-action="tab" data-tab="${t}">
              <i class="${TAB_ICONS[t]}"></i><span>${esc(L(`Tabs.${t}`))}</span>
            </button>`).join("")}
        </nav>
        <div class="acomp-main">
          <section class="acomp-body" data-tab="${this.tab}">${content}</section>
          <aside class="acomp-detail">${hasDetail ? `<div class="acomp-loading"><i class="fa-solid fa-spinner fa-spin"></i></div>` : `<div class="acomp-hint"><i class="fa-solid fa-hand-pointer"></i><p>${esc(L("ClickHint"))}</p></div>`}</aside>
        </div>
      </div>`;

    const newBody = this.root.querySelector(".acomp-body");
    if ( newBody ) newBody.scrollTop = this.scroll[this.tab] ?? 0;
    this.#applySearch();
    if ( hasDetail ) this.#renderDetail();
  }

  #renderHeader(actor, ov) {
    const chars = ownedCharacters();
    const options = chars.map((a) => `<option value="${a.id}" ${a.id === actor.id ? "selected" : ""}>${esc(a.name)}</option>`).join("");
    const cls = ov.classes.map((c) => `${esc(c.name)} ${c.levels}${c.sub ? ` <span class="acomp-dim">(${esc(c.sub)})</span>` : ""}`).join(" / ");
    const sub = [ov.raceName ? esc(ov.raceName) : "", cls, ov.bgName ? esc(ov.bgName) : ""].filter(Boolean).join(" · ");
    return `
      <header class="acomp-head">
        <div class="acomp-portrait"><img src="${esc(actor.img)}" alt=""></div>
        <div class="acomp-ident">
          ${chars.length > 1
            ? `<select class="acomp-actor-select" data-action="actor">${options}</select>`
            : `<h1 class="acomp-name">${esc(actor.name)}</h1>`}
          <div class="acomp-sub">${sub}</div>
        </div>
        <div class="acomp-head-btns">
          ${ov.level ? `<span class="acomp-level" title="Level">${ov.level}</span>` : ""}
          ${this.popout ? "" : `<button type="button" class="acomp-icon-btn" data-action="popout" title="${esc(L("Popout"))}"><i class="fa-solid fa-up-right-from-square"></i></button>`}
          <button type="button" class="acomp-icon-btn" data-action="sheet" title="${esc(L("OpenSheet"))}"><i class="fa-solid fa-id-card"></i></button>
        </div>
      </header>`;
  }

  #renderVitals(ov) {
    const hp = ov.hp;
    const pct = hp.max ? Math.max(0, Math.min(100, hp.value / hp.max * 100)) : 0;
    const tempPct = hp.max ? Math.min(100 - pct, hp.temp / hp.max * 100) : 0;
    const hpState = pct <= 25 ? "crit" : pct <= 50 ? "hurt" : "";
    const chip = (icon, value, label, title, extra = "") =>
      `<div class="acomp-chip ${extra}" title="${esc(title)}"><i class="${icon}"></i><b>${esc(value)}</b><small>${esc(label)}</small></div>`;
    const flags = [];
    if ( ov.inspiration ) flags.push(`<span class="acomp-flag insp" title="${esc(L("Inspiration"))}"><i class="fa-solid fa-sun"></i></span>`);
    if ( ov.exhaustion ) flags.push(`<span class="acomp-flag exh" title="${esc(F("Exhaustion", { level: ov.exhaustion }))}"><i class="fa-solid fa-bed"></i>${ov.exhaustion}</span>`);
    for ( const s of ov.statuses ) {
      flags.push(`<span class="acomp-flag status" title="${esc(s.name)}">${s.img ? `<img src="${esc(s.img)}" alt="">` : esc(s.name)}</span>`);
    }
    let death = "";
    if ( hp.value <= 0 && hp.max > 0 ) {
      const pips = (n, cls) => [0, 1, 2].map((i) => `<span class="pip ${i < n ? cls : ""}"></span>`).join("");
      death = `<button type="button" class="acomp-death" data-action="roll" data-kind="death" title="${esc(L("DeathSaves"))}">
        <i class="fa-solid fa-skull"></i><span class="ok">${pips(num(ov.death.success), "on")}</span><span class="bad">${pips(num(ov.death.failure), "on")}</span></button>`;
    }
    return `
      <div class="acomp-vitals">
        <div class="acomp-hp ${hpState}" title="${esc(L("HPLong"))}">
          <div class="acomp-hp-bar"><span class="fill" style="width:${pct}%"></span><span class="temp" style="left:${pct}%;width:${tempPct}%"></span></div>
          <div class="acomp-hp-txt"><small>${esc(L("HP"))}</small><b>${hp.value}</b><span>/ ${hp.max}</span>${hp.temp ? `<em>+${hp.temp}</em>` : ""}</div>
        </div>
        <div class="acomp-chips">
          ${chip("fa-solid fa-shield-halved", ov.ac, L("AC"), L("ACLong"))}
          ${chip("fa-solid fa-bolt", signed(ov.init), L("Init"), L("InitLong"))}
          ${chip("fa-solid fa-person-running", ov.speed || "–", L("Speed"), ov.speeds.map((s) => `${s.label}: ${s.value}`).join("\n") || L("SpeedLong"))}
          ${chip("fa-solid fa-graduation-cap", signed(ov.prof), L("Prof"), L("ProfLong"))}
          ${chip("fa-solid fa-eye", ov.passive, L("Passive"), L("PassiveLong"))}
          ${ov.spellDC ? chip("fa-solid fa-hat-wizard", ov.spellDC, L("SpellDC"), `${L("SpellDCLong")} (${ov.spellAbility}) · ${L("SpellAttack")} ${signed(ov.spellAtk)}`) : ""}
        </div>
        ${flags.length || death ? `<div class="acomp-flags">${death}${flags.join("")}</div>` : ""}
      </div>`;
  }

  #renderOverview(ov) {
    const rollTitle = esc(L("RollHint"));
    const abilities = ov.abilities.map((a) => `
      <div class="acomp-ability">
        <button type="button" class="acomp-ab-main" data-action="roll" data-kind="check" data-key="${a.key}" title="${esc(a.label)} – ${rollTitle}">
          <span class="abbr">${esc(a.abbr)}</span>
          <span class="mod">${signed(a.mod)}</span>
          <span class="score">${a.value}</span>
        </button>
        <button type="button" class="acomp-ab-save ${a.saveProf ? "prof" : ""}" data-action="roll" data-kind="save" data-key="${a.key}" title="${esc(L("SaveLong"))} ${esc(a.label)} – ${rollTitle}">
          <span class="dot"></span>${esc(L("Save"))} ${signed(a.save)}
        </button>
      </div>`).join("");

    const profIcon = (p) => p >= 2 ? "fa-solid fa-circle-check" : p >= 1 ? "fa-solid fa-circle" : p > 0 ? "fa-solid fa-circle-half-stroke" : "fa-regular fa-circle";
    const skills = ov.skills.map((s) => `
      <button type="button" class="acomp-skill ${s.prof > 0 ? "prof" : ""}" data-action="roll" data-kind="skill" data-key="${s.key}" title="${esc(s.label)} · ${esc(L("Passive"))} ${s.passive} – ${rollTitle}">
        <i class="${profIcon(s.prof)}"></i>
        <span class="name">${esc(s.label)}</span>
        <span class="abil">${esc(s.ability)}</span>
        <span class="total">${signed(s.total)}</span>
      </button>`).join("");

    const extra = [];
    if ( ov.hitDice ) extra.push(`<div><span>${esc(L("HitDice"))}</span><b>${ov.hitDice.value}/${ov.hitDice.max}</b></div>`);
    if ( ov.speeds.length > 1 ) for ( const s of ov.speeds ) extra.push(`<div><span>${esc(s.label)}</span><b>${esc(s.value)}</b></div>`);

    return `
      <div class="acomp-overview">
        <section class="acomp-card acomp-abilities-card">
          <h3>${esc(L("Abilities"))}</h3>
          <div class="acomp-abilities">${abilities}</div>
          ${extra.length ? `<div class="acomp-extra">${extra.join("")}</div>` : ""}
        </section>
        <section class="acomp-card acomp-skills-card">
          <h3>${esc(L("Skills"))}</h3>
          <div class="acomp-skills">${skills}</div>
        </section>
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

  #row(item, { left = "", right = "", meta = "", cls = "", depth = 0 } = {}) {
    const sel = this.selected?.id === item.id ? "selected" : "";
    return `
      <li class="acomp-row ${cls} ${sel}" data-action="select" data-id="${item.id}" data-name="${esc(item.name.toLowerCase())}" style="--depth:${depth}">
        ${left}
        <img class="acomp-row-img" src="${esc(item.img)}" alt="" loading="lazy">
        <div class="acomp-row-text">
          <span class="acomp-row-name">${esc(item.name)}</span>
          ${meta ? `<span class="acomp-row-meta">${esc(meta)}</span>` : ""}
        </div>
        ${right}
      </li>`;
  }

  #renderSpells(groups, ov) {
    const owner = this.actor?.isOwner;
    const toggle = `<label class="acomp-toggle"><input type="checkbox" data-action="preparedOnly" ${this.preparedOnly ? "checked" : ""}> ${esc(L("PreparedOnly"))}</label>`;
    const info = ov.spellDC ? `<div class="acomp-spellinfo"><span>${esc(ov.spellAbility)}</span><span>${esc(L("SpellDC"))} <b>${ov.spellDC}</b></span><span>${esc(L("SpellAttack"))} <b>${signed(ov.spellAtk)}</b></span></div>` : "";
    const pips = (s, cls = "") => s ? `<span class="acomp-slots ${cls}" title="${s.value}/${s.max}">${Array.from({ length: s.max }, (_, i) => `<span class="pip ${i < s.value ? "on" : ""}"></span>`).join("")}</span>` : "";

    const html = groups.map((g) => {
      const items = g.items.filter((s) => !this.preparedOnly || s.level === 0 || s.method !== "spell" || s.prepared > 0);
      if ( !items.length && !g.slot && !g.pact ) return "";
      const rows = items.map((s) => {
        const prepIcon = s.prepared === 2 ? "fa-solid fa-thumbtack" : s.prepared ? "fa-solid fa-book-open" : "fa-solid fa-book";
        const prepTitle = s.prepared === 2 ? L("AlwaysPrepared") : `${L("TogglePrepared")}`;
        const left = (s.method === "spell" && s.level > 0)
          ? `<button type="button" class="acomp-prep ${s.prepared ? "on" : ""}" ${s.canPrepare && owner ? `data-action="prepare" data-id="${s.id}"` : "disabled"} title="${esc(prepTitle)}"><i class="${prepIcon}"></i></button>`
          : `<span class="acomp-prep-spacer"></span>`;
        const badges = `${s.conc ? `<span class="acomp-badge" title="${esc(L("Concentration"))}">K</span>` : ""}${s.ritual ? `<span class="acomp-badge" title="${esc(L("Ritual"))}">R</span>` : ""}`;
        return this.#row(s, { left, meta: s.meta, right: badges ? `<span class="acomp-badges">${badges}</span>` : "", cls: s.prepared || s.level === 0 || s.method !== "spell" ? "" : "dim" });
      }).join("");
      return `
        <section class="acomp-group" data-group>
          <h4><span>${esc(g.label)}</span>${pips(g.slot)}${g.pact ? `<span class="acomp-pact" title="${esc(L("Pact"))}">${esc(L("Pact"))}</span>${pips(g.pact, "pact")}` : ""}</h4>
          <ul class="acomp-list">${rows || `<li class="acomp-none">${esc(L("Empty"))}</li>`}</ul>
        </section>`;
    }).join("");
    return `${info}${this.#searchBox("spells", toggle)}${html || `<p class="acomp-none">${esc(L("Empty"))}</p>`}<p class="acomp-nomatch hidden">${esc(L("NoMatch"))}</p>`;
  }

  #renderFeatures(groups) {
    const html = groups.map((g) => `
      <section class="acomp-group" data-group>
        <h4><span>${esc(g.label)}</span></h4>
        <ul class="acomp-list">
          ${g.items.map((f) => this.#row(f, {
            meta: f.meta,
            right: f.uses ? `<span class="acomp-uses" title="${esc(L("Uses"))}${f.uses.recovery ? ` (${esc(f.uses.recovery)})` : ""}">${f.uses.label}</span>` : ""
          })).join("")}
        </ul>
      </section>`).join("");
    return `${this.#searchBox("features")}${html || `<p class="acomp-none">${esc(L("Empty"))}</p>`}<p class="acomp-nomatch hidden">${esc(L("NoMatch"))}</p>`;
  }

  #renderInventory(inv) {
    const owner = this.actor?.isOwner;
    const currency = inv.currency.filter((c) => c.value || ["gp", "sp", "cp"].includes(c.key))
      .map((c) => `<span class="acomp-coin coin-${esc(c.key)}"><b>${c.value}</b>${esc(c.abbr)}</span>`).join("");
    const enc = inv.encumbrance
      ? `<div class="acomp-enc" title="${esc(L("Encumbrance"))}"><i class="fa-solid fa-weight-hanging"></i><div class="bar"><span style="width:${inv.encumbrance.pct}%"></span></div><small>${inv.encumbrance.value}/${inv.encumbrance.max}</small></div>`
      : "";
    const html = inv.groups.map((g) => `
      <section class="acomp-group" data-group>
        <h4><span>${esc(g.label)}</span></h4>
        <ul class="acomp-list">
          ${g.items.map((i) => {
            const right = [
              i.uses ? `<span class="acomp-uses" title="${esc(L("Uses"))}">${i.uses.label}</span>` : "",
              i.qty !== 1 ? `<span class="acomp-qty" title="${esc(L("Quantity"))}">×${i.qty}</span>` : "",
              i.attuned ? `<span class="acomp-attuned" title="${esc(L("Attuned"))}"><i class="fa-solid fa-sun"></i></span>` : "",
              i.equippable ? `<button type="button" class="acomp-equip ${i.equipped ? "on" : ""}" ${owner ? `data-action="equip" data-id="${i.id}"` : "disabled"} title="${esc(i.equipped ? L("Equipped") : L("ToggleEquip"))}"><i class="fa-solid fa-shield-halved"></i></button>` : `<span class="acomp-equip-spacer"></span>`
            ].join("");
            return this.#row(i, { meta: i.weight, right, depth: i.depth, cls: i.depth ? "nested" : "" });
          }).join("")}
        </ul>
      </section>`).join("");
    return `
      <div class="acomp-purse">${currency}${enc}</div>
      ${this.#searchBox("inventory")}
      ${html || `<p class="acomp-none">${esc(L("Empty"))}</p>`}
      <p class="acomp-nomatch hidden">${esc(L("NoMatch"))}</p>`;
  }

  /** Suche filtert nur die vorhandenen Zeilen, damit der Fokus im Feld bleibt. */
  #applySearch() {
    const term = (this.search[this.tab] ?? "").trim().toLowerCase();
    const body = this.root.querySelector(".acomp-body");
    if ( !body ) return;
    let any = false;
    for ( const group of body.querySelectorAll("[data-group]") ) {
      let visible = 0;
      for ( const row of group.querySelectorAll(".acomp-row") ) {
        const hit = !term || row.dataset.name.includes(term);
        row.classList.toggle("hidden", !hit);
        if ( hit ) visible++;
      }
      const hasRows = group.querySelector(".acomp-row");
      group.classList.toggle("hidden", !!term && !!hasRows && !visible);
      if ( visible ) any = true;
    }
    body.querySelector(".acomp-nomatch")?.classList.toggle("hidden", !term || any);
  }

  async #renderDetail() {
    const aside = this.root.querySelector(".acomp-detail");
    if ( !aside || !this.selected ) return;
    const token = ++this._descToken;
    const item = this.selected.uuid ? await fromUuid(this.selected.uuid) : this.actor?.items.get(this.selected.id);
    if ( token !== this._descToken ) return;
    if ( !item ) {
      this.selected = null;
      this.root.classList.remove("acomp-has-detail");
      aside.innerHTML = `<div class="acomp-hint"><i class="fa-solid fa-hand-pointer"></i><p>${esc(L("ClickHint"))}</p></div>`;
      return;
    }
    const facts = itemFacts(item);
    const own = item.parent?.id === this.actorId;
    const canUse = own && item.isOwner && typeof item.use === "function" && !["class", "subclass", "race", "background", "loot", "container"].includes(item.type);
    const useLabel = item.type === "spell" ? L("Cast") : L("Use");
    aside.innerHTML = `
      <div class="acomp-detail-inner">
        <div class="acomp-detail-top">
          <button type="button" class="acomp-back" data-action="back"><i class="fa-solid fa-arrow-left"></i> ${esc(L("Back"))}</button>
        </div>
        <header class="acomp-detail-head">
          <img src="${esc(item.img)}" alt="">
          <div><h2>${esc(item.name)}</h2><div class="acomp-sub">${esc(facts[0]?.value ?? itemTypeLabel(item.type))}</div></div>
        </header>
        ${facts.length > 1 ? `<dl class="acomp-facts">${facts.slice(1).map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join("")}</dl>` : ""}
        <div class="acomp-desc"><div class="acomp-loading"><i class="fa-solid fa-spinner fa-spin"></i></div></div>
        <footer class="acomp-detail-foot">
          ${canUse ? `<button type="button" class="acomp-btn primary" data-action="use"><i class="fa-solid ${item.type === "spell" ? "fa-wand-sparkles" : "fa-hand-sparkles"}"></i> ${esc(useLabel)}</button>` : ""}
          <button type="button" class="acomp-btn" data-action="itemSheet"><i class="fa-solid fa-book"></i></button>
        </footer>
      </div>`;
    const html = await enrichedDescription(item);
    if ( token !== this._descToken ) return;
    const desc = aside.querySelector(".acomp-desc");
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
          this.render();
        }
        break;
      case "select": {
        const id = target.dataset.id;
        if ( this.selected?.id === id && !this.selected.uuid && this.root.classList.contains("acomp-split") ) return;
        this.selected = { id };
        for ( const r of this.root.querySelectorAll(".acomp-row.selected") ) r.classList.remove("selected");
        target.classList.add("selected");
        this.root.classList.add("acomp-has-detail");
        this.#renderDetail();
        break;
      }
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
    time: Date.now()
  };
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
        const res = await fetch(`${this.base}/foundry/poll?wait=25`, { cache: "no-store", signal: this.#abort.signal });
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

  async #handle(cmd) {
    let result;
    try {
      result = { ok: true, data: await this.#exec(cmd) };
    } catch ( err ) {
      result = { ok: false, error: String(err?.message ?? err) };
    }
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
  for ( const v of views ) if ( v.actorId === actor.id ) v.schedule();
  if ( bridge.active && bridge.actorId === actor.id ) bridge.pushSoon();
}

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
