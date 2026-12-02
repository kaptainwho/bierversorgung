(function () {
"use strict";
// Bewertungsschema: Gewicht je Kriterium, Freisitz ja = 5, sonst 3, geteilt durch die Summe der Gewichte (7,2)
const CRIT = [["essen","Essen",1.3],["trinken","Trinken",1.2],["service","Service",1.2],["preis","Preis",1.2],["location","Location",1],["lage","Lage",0.5]];
const W_FREISITZ = 0.8;
const DIVISOR = CRIT.reduce((s, c) => s + c[2], 0) + W_FREISITZ;
// Veggie-friendly wird erfasst und angezeigt, zählt aber nicht zu den Punkten
const VEGGIE = ["veggie", "Veggie-friendly"];
// Altbewertungen (vor Dezember 2026) zählen als ein Block mit Faktor 0,5, sobald neue Bewertungen dazukommen
const W_LEGACY = 0.5;
const CFG = window.BIER_CONFIG;
const CODE_KEY = "bierversorgung.code";

let restaurants = [];   // [{id,name,kat,freisitz,ratings:[...]}]
let code = null;
try { code = localStorage.getItem(CODE_KEY); } catch (e) {}

const $ = id => document.getElementById(id);
const fmt = n => n == null ? "–" : n.toLocaleString("de-DE", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const key = s => String(s || "").trim().toLowerCase();
function el(tag, props, kids) {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    if (k === "text") e.textContent = props[k]; else if (k === "cls") e.className = props[k]; else e.setAttribute(k, props[k]);
  }
  (kids || []).forEach(c => c && e.append(c));
  return e;
}

// ---------- Supabase REST ----------
async function api(path, opts) {
  const res = await fetch(CFG.url + "/rest/v1/" + path, Object.assign({}, opts, {
    headers: Object.assign({ apikey: CFG.key, "Content-Type": "application/json" }, (opts && opts.headers) || {})
  }));
  const text = await res.text();
  let body = null; try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
  if (!res.ok) {
    const msg = body && body.message ? body.message : ("Fehler " + res.status);
    const err = new Error(msg); err.code = body && body.code; err.status = res.status; throw err;
  }
  return body;
}
const rpc = (fn, args) => api("rpc/" + fn, { method: "POST", body: JSON.stringify(args) });

async function load() {
  const data = await api("restaurants?select=id,name,kat,freisitz,ratings(rater,essen,trinken,service,preis,location,lage,veggie,legacy,created_at)&order=name");
  restaurants = data.map(r => ({ ...r, ratings: (r.ratings || []).map(x => {
    const o = { by: x.rater, legacy: !!x.legacy, veggie: x.veggie == null ? null : Number(x.veggie) };
    for (const [c] of CRIT) o[c] = Number(x[c]); return o; }) }));
  render();
}

// ---------- Berechnung ----------
function points(vals, freisitz) {
  let s = 0; for (const [c, , w] of CRIT) { const v = vals[c]; if (typeof v !== "number" || isNaN(v)) return null; s += w * v; }
  return (s + W_FREISITZ * (freisitz === "ja" ? 5 : 3)) / DIVISOR;
}
const isNum = v => typeof v === "number" && !isNaN(v);
const mean = xs => xs.length ? xs.reduce((p, q) => p + q, 0) / xs.length : null;
// Gewichteter Schnitt: Altbewertungen als ein Block (Faktor 0,5, wenn neue da sind), jede neue Bewertung Faktor 1
function weighted(r, field) {
  const oldVals = r.ratings.filter(x => x.legacy).map(x => x[field]).filter(isNum);
  const newVals = r.ratings.filter(x => !x.legacy).map(x => x[field]).filter(isNum);
  const parts = newVals.map(v => [v, 1]);
  const om = mean(oldVals);
  if (om != null) parts.push([om, newVals.length ? W_LEGACY : 1]);
  if (!parts.length) return null;
  return parts.reduce((s, [v, w]) => s + v * w, 0) / parts.reduce((s, [, w]) => s + w, 0);
}
function averages(r) {
  if (!r.ratings || !r.ratings.length) return null;
  const a = {}; for (const [c] of CRIT) a[c] = weighted(r, c);
  return a;
}
function veggieAvg(r) { return r.ratings && r.ratings.length ? weighted(r, VEGGIE[0]) : null; }
function score(r) { const a = averages(r); return a ? points(a, r.freisitz) : null; }
function find(name) { return restaurants.find(r => key(r.name) === key(name)); }

// ---------- Darstellung ----------
function render() {
  const list = restaurants.map(r => ({ r, p: score(r) }));
  const rated = list.filter(x => x.p != null).sort((a, b) => b.p - a.p);
  $("stats").replaceChildren(
    el("div", null, [el("b", { text: String(restaurants.length) }), document.createTextNode("Restaurants")]),
    el("div", null, [el("b", { text: String(rated.length) }), document.createTextNode("bewertet")]),
    el("div", null, [el("b", { text: String(restaurants.reduce((n, r) => n + r.ratings.length, 0)) }), document.createTextNode("Bewertungen")]));
  const fill = (ol, items) => {
    ol.replaceChildren();
    if (!items.length) { ol.append(el("li", { cls: "empty", text: "Noch keine Bewertungen." })); return; }
    items.forEach((x, i) => ol.append(el("li", null, [
      el("span", { cls: "pos", text: String(i + 1) }),
      el("span", { cls: "nm" }, [document.createTextNode(x.r.name), el("span", { cls: "kt", text: x.r.kat || "ohne Kategorie" })]),
      el("span", { cls: "pt", text: fmt(x.p) })])));
  };
  fill($("top"), rated.slice(0, 3));
  fill($("flop"), rated.slice(-3).reverse());
  $("names").replaceChildren(...restaurants.map(r => el("option", { value: r.name })));
  const kats = [...new Set(restaurants.map(r => (r.kat || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));
  $("kats").replaceChildren(...kats.map(k => el("option", { value: k })));
  showAverages(); updatePreview(); renderTable();
}

function slider(c, l, note) {
  const inp = el("input", { type: "range", min: "1", max: "5", step: "0.5", value: "3", id: "r_" + c, "aria-label": l });
  const out = el("output", { id: "o_" + c, text: "3,0" });
  inp.addEventListener("input", () => { out.textContent = Number(inp.value).toLocaleString("de-DE", { minimumFractionDigits: 1 }); updatePreview(); });
  return el("div", { cls: "c" + (note ? " extra" : "") }, [el("span", { cls: "l" }, [document.createTextNode(l), el("small", { id: "a_" + c })]), inp, out]);
}
function buildCrit() {
  $("crit").replaceChildren(...CRIT.map(([c, l]) => slider(c, l)), slider(VEGGIE[0], VEGGIE[1], true));
  $("scheme").replaceChildren(el("span", { text: "Gewichtung:" }),
    ...CRIT.map(([, l, w]) => el("span", null, [document.createTextNode(l + " "), el("b", { text: "×" + String(w).replace(".", ",") })])),
    el("span", null, [document.createTextNode("Freisitz "), el("b", { text: "×0,8" }), document.createTextNode(" (ja = 5, sonst 3)")]),
    el("span", { text: "Summe ÷ 7,2 = Punkte (max. 5)" }),
    el("span", { text: "Veggie-friendly zählt nicht zu den Punkten." }),
    el("span", { text: "Bewertungen von vor Dezember 2026 zählen neben neuen Bewertungen nur mit Faktor 0,5." }));
}
function showAverages() {
  const r = find($("rateName").value); const a = r ? averages(r) : null;
  for (const [c] of CRIT) $("a_" + c).textContent = a ? "bisher Ø " + fmt(a[c]) : (r ? "noch unbewertet" : "");
  const v = r ? veggieAvg(r) : null;
  $("a_" + VEGGIE[0]).textContent = v != null ? "bisher Ø " + fmt(v) + " · zählt nicht zu den Punkten" : "zählt nicht zu den Punkten";
}
function currentVals() { const v = {}; for (const [c] of CRIT) v[c] = Number($("r_" + c).value); return v; }
function updatePreview() {
  const r = find($("rateName").value);
  const fs = $("rateFreisitz").value || (r ? r.freisitz : "");
  $("previewPts").textContent = fmt(points(currentVals(), fs));
}

function renderTable() {
  const list = restaurants.map(r => ({ r, p: score(r) }));
  const q = key($("filter").value); const mode = $("sort").value;
  const rows = list.filter(x => !q || key(x.r.name).includes(q) || key(x.r.kat).includes(q));
  const byName = (a, b) => a.r.name.localeCompare(b.r.name, "de");
  if (mode === "name") rows.sort(byName);
  else if (mode === "open") rows.sort((a, b) => ((a.p != null) - (b.p != null)) || byName(a, b));
  else rows.sort((a, b) => (b.p ?? -1) - (a.p ?? -1) || byName(a, b));
  $("listTitle").textContent = rows.length === list.length ? list.length + " Restaurants" : rows.length + " von " + list.length + " Restaurants";
  $("rows").replaceChildren(...rows.map(x => {
    const tr = el("tr", { tabindex: "0", title: "Zum Bewerten auswählen" }, [
      el("td", { cls: "nm", text: x.r.name }), el("td", { text: x.r.kat || "–" }), el("td", { cls: "num", text: fmt(x.p) }),
      el("td", { cls: "num veg", text: fmt(veggieAvg(x.r)) }),
      el("td", { cls: "num", text: String(x.r.ratings.length) }),
      el("td", null, [x.r.freisitz ? el("span", { cls: "chip" + (x.r.freisitz === "nein" ? " no" : ""), text: x.r.freisitz }) : document.createTextNode("–")]),
      el("td", { cls: "act" }, [delButton(x.r)])]);
    const pick = () => {
      $("rateName").value = x.r.name; showAverages(); updatePreview();
      $("rateForm").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    };
    tr.addEventListener("click", pick); tr.addEventListener("keydown", e => { if (e.key === "Enter") pick(); });
    return tr;
  }));
}

// Löschen: erster Klick fragt nach, zweiter Klick innerhalb von 4 s löscht
let armed = null, armT;
function delButton(r) {
  const n = r.ratings.length;
  const b = el("button", { type: "button", cls: "del", "aria-label": r.name + " löschen", text: "Löschen" });
  const disarm = () => { armed = null; b.classList.remove("armed"); b.textContent = "Löschen"; };
  b.addEventListener("keydown", e => e.stopPropagation());
  b.addEventListener("click", async e => {
    e.stopPropagation();
    if (!requireCode()) return;
    if (armed !== b) {
      if (armed) armed.dispatchEvent(new Event("disarm"));
      armed = b; b.classList.add("armed");
      b.textContent = n ? "Mit " + n + " Bewertung" + (n === 1 ? "" : "en") + " löschen?" : "Wirklich löschen?";
      clearTimeout(armT); armT = setTimeout(disarm, 4000); return;
    }
    clearTimeout(armT); armed = null;
    await write(() => rpc("delete_restaurant", { p_code: code, p_restaurant_id: r.id }), r.name + " gelöscht", b);
    if (key($("rateName").value) === key(r.name)) $("rateName").value = "";
  });
  b.addEventListener("disarm", disarm);
  return b;
}

// ---------- Gruppencode ----------
function renderCode() {
  const ok = !!code;
  $("wrap").classList.toggle("locked", !ok);
  $("codeForm").hidden = ok; $("logoutBtn").hidden = !ok;
  const s = $("codeState"); s.replaceChildren();
  if (ok) s.append(el("b", { text: "Freigeschaltet." }), document.createTextNode(" Du kannst eintragen, bewerten und löschen."));
  else s.textContent = "Ansehen kann jeder. Zum Eintragen, Bewerten und Löschen brauchst du den Gruppencode.";
}
function requireCode() {
  if (code) return true;
  toast("Bitte zuerst oben den Gruppencode eingeben.");
  $("codeInput").focus();
  return false;
}
$("codeForm").addEventListener("submit", async e => {
  e.preventDefault();
  const c = $("codeInput").value.trim(); if (!c) return;
  $("codeBtn").disabled = true;
  try {
    const ok = await rpc("check_code", { p_code: c });
    if (ok) { code = c; try { localStorage.setItem(CODE_KEY, c); } catch (x) {} $("codeInput").value = ""; renderCode(); toast("Freigeschaltet"); }
    else toast("Dieser Gruppencode stimmt nicht.");
  } catch (x) { toast("Prüfen hat nicht geklappt: " + x.message); }
  finally { $("codeBtn").disabled = false; }
});
$("logoutBtn").addEventListener("click", () => { code = null; try { localStorage.removeItem(CODE_KEY); } catch (x) {} renderCode(); });

// ---------- Schreiben ----------
let toastT;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 4500); }
function showErr(id, msg) { const e = $(id); e.textContent = msg; e.hidden = !msg; }
async function write(fn, okMsg, btn) {
  if (btn) btn.disabled = true;
  try { await fn(); toast(okMsg); }
  catch (e) {
    if (e.code === "28000") { code = null; try { localStorage.removeItem(CODE_KEY); } catch (x) {} renderCode(); toast("Der Gruppencode gilt nicht mehr. Bitte neu eingeben."); }
    else if (e.code === "23505") toast("Dieses Restaurant gibt es schon.");
    else toast("Speichern hat nicht geklappt: " + e.message);
  } finally {
    if (btn) btn.disabled = false;
    try { await load(); } catch (e) {}
  }
}

$("rateForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!requireCode()) return;
  const r = find($("rateName").value);
  if (!r) { showErr("rateErr", "Dieses Restaurant steht nicht in der Liste. Lege es rechts unter „Neues Restaurant“ an."); return; }
  showErr("rateErr", "");
  const v = currentVals();
  write(() => rpc("add_rating_v2", {
    p_code: code, p_restaurant_id: r.id, p_rater: $("rater").value.trim(),
    p_essen: v.essen, p_trinken: v.trinken, p_service: v.service, p_preis: v.preis,
    p_location: v.location, p_lage: v.lage, p_veggie: Number($("r_" + VEGGIE[0]).value), p_freisitz: $("rateFreisitz").value
  }), "Bewertung für " + r.name + " gespeichert", $("rateBtn"));
});
$("addForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!requireCode()) return;
  const name = $("newName").value.trim();
  if (!name) { showErr("addErr", "Bitte einen Namen eingeben."); return; }
  if (find(name)) { showErr("addErr", name + " steht schon in der Liste."); return; }
  showErr("addErr", "");
  const kat = $("newKat").value.trim(), fs = $("newFreisitz").value;
  write(() => rpc("add_restaurant", { p_code: code, p_name: name, p_kat: kat, p_freisitz: fs }), name + " hinzugefügt", $("addBtn"))
    .then(() => { if (find(name)) { $("rateName").value = name; $("newName").value = ""; $("newKat").value = ""; $("newFreisitz").value = ""; showAverages(); updatePreview(); } });
});
$("rateName").addEventListener("input", () => { showAverages(); updatePreview(); showErr("rateErr", ""); });
$("rateFreisitz").addEventListener("change", updatePreview);
$("filter").addEventListener("input", renderTable);
$("sort").addEventListener("change", renderTable);

// Andere Änderungen regelmäßig nachladen
document.addEventListener("visibilitychange", () => { if (!document.hidden) load().catch(() => {}); });
setInterval(() => { if (!document.hidden) load().catch(() => {}); }, 60000);

buildCrit(); renderCode();
load().catch(e => {
  const msg = "Die Daten konnten nicht geladen werden (" + e.message + ").";
  $("top").replaceChildren(el("li", { cls: "empty", text: msg })); $("flop").replaceChildren();
});
})();
