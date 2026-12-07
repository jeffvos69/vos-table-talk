(() => {
  "use strict";
  const KEY = "vos-table-talk.v1";
  const DEFAULT_PLAYERS = ["Morgan", "Tyler", "Jamie", "Jeff"];
  const $ = (id) => document.getElementById(id);
  const el = {
    card: $("card"), wrap: $("card-wrap"), q: $("question"), cat: $("card-cat"), player: $("player-text"),
    counter: $("counter"), back: $("btn-back"), star: $("btn-star"), hint: $("hint"), app: $("app"),
    toast: $("toast"), backdrop: $("backdrop"), chips: $("chips"),
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let questions = [];
  let byId = new Map();
  let st = {
    seen: [], history: [], pos: -1, filter: "all", players: DEFAULT_PLAYERS.slice(),
    bag: [], last: -1, favs: [], showPlayer: true, hintDone: false,
  };
  let busy = false;

  // ---------- storage ----------
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && typeof s === "object") st = { ...st, ...s };
    } catch (e) { /* ignore */ }
    if (!Array.isArray(st.players) || st.players.length !== 4) st.players = DEFAULT_PLAYERS.slice();
    st.players = st.players.map((n, i) => (String(n || "").trim() || DEFAULT_PLAYERS[i]).slice(0, 16));
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage full or blocked */ }
  }
  function clean() {
    st.seen = [...new Set(st.seen.filter((id) => byId.has(id)))];
    st.favs = [...new Set(st.favs.filter((id) => byId.has(id)))];
    st.history = st.history.filter((h) => byId.has(h.id) && h.player >= 0 && h.player < 4);
    if (st.pos >= st.history.length) st.pos = st.history.length - 1;
    if (st.history.length === 0) st.pos = -1;
    st.bag = (st.bag || []).filter((p, i, a) => p >= 0 && p < 4 && a.indexOf(p) === i);
    if (st.filter !== "all" && st.filter !== "favs" && !questions.some((q) => q.category === st.filter)) st.filter = "all";
  }

  // ---------- helpers ----------
  const rand = (n) => Math.floor(Math.random() * n);
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function pretty(t) {
    return t.replace(/"([^"]*)"/g, "\u201C$1\u201D").replace(/'/g, "\u2019");
  }
  function pool(filter = st.filter) {
    if (filter === "all") return questions;
    if (filter === "favs") return questions.filter((q) => st.favs.includes(q.id));
    return questions.filter((q) => q.category === filter);
  }
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.toast.classList.remove("show"), 2200);
  }

  // ---------- fair player rotation ----------
  // Shuffled rounds of all four players. Nobody repeats until everyone has gone,
  // and the first player of a new round is never the last player of the old one.
  function takePlayer() {
    if (st.bag.length === 0) {
      st.bag = shuffle([0, 1, 2, 3]);
      if (st.bag[0] === st.last) {
        const j = 1 + rand(3);
        [st.bag[0], st.bag[j]] = [st.bag[j], st.bag[0]];
      }
    }
    const p = st.bag.shift();
    st.last = p;
    return p;
  }
  // Pass: same player keeps the turn, but the current question goes back into
  // the unused deck and a new unused question is drawn for them.
  function passForSamePlayer() {
    const entry = st.history[st.pos];
    if (!entry) return false;
    const p = pool();
    const curId = entry.id;
    // Return this card to the unused deck so someone else can draw it later.
    st.seen = st.seen.filter((id) => id !== curId);
    let unseen = p.filter((q) => !st.seen.includes(q.id) && q.id !== curId);
    let wrapped = false;
    if (unseen.length === 0) {
      const ids = new Set(p.map((q) => q.id));
      st.seen = st.seen.filter((id) => !ids.has(id));
      unseen = p.filter((q) => q.id !== curId);
      if (unseen.length === 0) unseen = p;
      wrapped = true;
    }
    const q = unseen[rand(unseen.length)];
    st.seen.push(q.id);
    // Keep the same player; replace this history entry so Back still works.
    entry.id = q.id;
    if (wrapped) toast("That was every card. Deck reshuffled!");
    return true;
  }

  // ---------- deck ----------
  function drawNew() {
    const p = pool();
    if (p.length === 0) return false;
    let unseen = p.filter((q) => !st.seen.includes(q.id));
    let wrapped = false;
    if (unseen.length === 0) {
      const ids = new Set(p.map((q) => q.id));
      st.seen = st.seen.filter((id) => !ids.has(id));
      const curId = st.history[st.pos] && st.history[st.pos].id;
      unseen = p.filter((q) => q.id !== curId);
      if (unseen.length === 0) unseen = p;
      wrapped = true;
    }
    const q = unseen[rand(unseen.length)];
    st.seen.push(q.id);
    st.history.push({ id: q.id, player: takePlayer() });
    if (st.history.length > 400) st.history.shift();
    st.pos = st.history.length - 1;
    if (wrapped) toast("That was every card. Deck reshuffled!");
    return true;
  }

  function render() {
    const h = st.history[st.pos];
    const q = h && byId.get(h.id);
    if (!q) return;
    const text = pretty(q.text);
    el.q.textContent = text;
    el.q.className = "question" + (text.length > 125 ? " xlong" : text.length > 88 ? " long" : "");
    el.cat.textContent = q.category;
    el.player.textContent = st.players[h.player] + ", you\u2019re up";
    el.app.classList.toggle("no-player", !st.showPlayer);
    const fav = st.favs.includes(q.id);
    el.star.classList.toggle("on", fav);
    el.star.setAttribute("aria-pressed", String(fav));
    el.back.disabled = st.pos <= 0;
    renderCounter();
  }
  function renderCounter() {
    const p = pool();
    const ids = new Set(p.map((q) => q.id));
    const n = st.seen.filter((id) => ids.has(id)).length;
    const label = st.filter === "all" ? "" : st.filter === "favs" ? "Favorites" : st.filter;
    el.counter.innerHTML = "";
    el.counter.append(`${n} / ${p.length}`);
    if (label) { const s = document.createElement("small"); s.textContent = label; el.counter.append(s); }
  }

  // ---------- animation ----------
  function anim(keyframes, ms, easing) {
    if (reduceMotion) return Promise.resolve();
    return el.card.animate(keyframes, { duration: ms, easing, fill: "both" }).finished.catch(() => {});
  }
  function clearAnim() { el.card.getAnimations().forEach((a) => a.cancel()); el.card.style.transform = ""; el.card.style.transition = ""; }

  async function go(kind, dir, mutate) {
    // kind: "flip" (tap) or "slide" (swipe); dir: -1 left (next) / +1 right (back)
    if (busy) return;
    busy = true;
    try {
      if (kind === "slide") {
        const from = el.card.style.transform || "none";
        await anim([{ transform: from, opacity: 1 }, { transform: `translateX(${dir * 115}%) rotate(${dir * 14}deg)`, opacity: 0 }], 200, "ease-in");
        clearAnim();
        if (mutate() === false) { await anim([{ transform: `translateX(${dir * 115}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], 220, "ease-out"); clearAnim(); return; }
        render();
        await anim([{ transform: `translateX(${-dir * 60}%) rotate(${-dir * 6}deg)`, opacity: 0 }, { transform: "none", opacity: 1 }], 260, "cubic-bezier(.2,.8,.2,1)");
      } else {
        await anim([{ transform: "rotateY(0deg)" }, { transform: `rotateY(${-dir * 90}deg)` }], 170, "ease-in");
        if (mutate() !== false) render();
        await anim([{ transform: `rotateY(${dir * 90}deg)` }, { transform: "rotateY(0deg)" }], 230, "ease-out");
      }
    } finally {
      clearAnim();
      busy = false;
    }
  }

  function nextMutate() {
    if (st.pos < st.history.length - 1) { st.pos++; save(); return true; }
    const ok = drawNew();
    if (!ok) { toast(st.filter === "favs" ? "No favorites yet. Tap the star on a card." : "No cards here."); return false; }
    save();
    return true;
  }
  function backMutate() {
    if (st.pos <= 0) return false;
    st.pos--; save(); return true;
  }
  function next(kind = "flip") {
    if (!el.hint.classList.contains("gone")) { el.hint.classList.add("gone"); st.hintDone = true; }
    go(kind, -1, nextMutate);
  }
  function back(kind = "flip") { if (st.pos > 0) go(kind, 1, backMutate); }

  // ---------- gestures ----------
  let drag = null;
  el.wrap.addEventListener("pointerdown", (e) => {
    if (busy || e.target.closest("button")) return;
    drag = { x: e.clientX, y: e.clientY, dx: 0, moved: false, id: e.pointerId };
  });
  el.wrap.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      drag.moved = true;
      try { el.wrap.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    }
    if (drag.moved) {
      drag.dx = dx;
      el.card.style.transform = `translateX(${dx}px) rotate(${dx / 28}deg)`;
    }
  });
  function endDrag(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.moved) {
      if (!cancelled && d.dx < -70) next("slide");
      else if (!cancelled && d.dx > 70 && st.pos > 0) back("slide");
      else {
        el.card.style.transition = "transform .25s cubic-bezier(.2,.8,.2,1)";
        el.card.style.transform = "none";
        setTimeout(() => { el.card.style.transition = ""; }, 260);
      }
    } else if (!cancelled && Math.abs(e.clientX - d.x) < 10 && Math.abs(e.clientY - d.y) < 10) {
      next("flip");
    }
  }
  el.wrap.addEventListener("pointerup", (e) => endDrag(e, false));
  el.wrap.addEventListener("pointercancel", (e) => endDrag(e, true));
  document.addEventListener("keydown", (e) => {
    if (document.querySelector(".sheet:not([hidden])")) return;
    if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); next("slide"); }
    else if (e.key === "ArrowLeft") back("slide");
  });

  // ---------- buttons ----------
  $("btn-next").addEventListener("click", () => next("flip"));
  $("btn-back").addEventListener("click", () => back("flip"));
  $("btn-star").addEventListener("click", () => {
    const h = st.history[st.pos]; if (!h) return;
    const i = st.favs.indexOf(h.id);
    if (i >= 0) { st.favs.splice(i, 1); toast("Removed from favorites"); }
    else { st.favs.push(h.id); toast("Saved to favorites"); }
    save(); render();
  });
  $("btn-pass").addEventListener("click", (e) => {
    e.stopPropagation();
    if (busy) return;
    go("flip", -1, () => {
      const ok = passForSamePlayer();
      save();
      return ok;
    });
  });
  $("btn-shuffle").addEventListener("click", () => {
    if (!confirm("Reshuffle the deck? Every card goes back in and your count starts over. Favorites are kept.")) return;
    st.seen = []; st.history = []; st.pos = -1; st.bag = [];
    go("flip", -1, () => { const ok = drawNew(); save(); if (ok) toast("Deck reshuffled"); return ok; });
  });

  // ---------- sheets ----------
  const sheets = [$("sheet-filter"), $("sheet-settings")];
  function openSheet(s) { el.backdrop.hidden = false; s.hidden = false; }
  function closeSheets() { sheets.forEach((s) => (s.hidden = true)); el.backdrop.hidden = true; }
  el.backdrop.addEventListener("click", closeSheets);
  document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeSheets));

  $("btn-filter").addEventListener("click", () => { buildChips(); openSheet($("sheet-filter")); });
  function buildChips() {
    el.chips.innerHTML = "";
    const cats = [...new Set(questions.map((q) => q.category))];
    const items = [{ k: "all", label: "All", n: questions.length }, { k: "favs", label: "\u2605 Favorites", n: st.favs.length },
      ...cats.map((c) => ({ k: c, label: c, n: questions.filter((q) => q.category === c).length }))];
    for (const it of items) {
      const b = document.createElement("button");
      b.className = "chip" + (st.filter === it.k ? " active" : "");
      b.append(it.label);
      const s = document.createElement("small"); s.textContent = it.n; b.append(s);
      b.addEventListener("click", () => setFilter(it.k));
      el.chips.append(b);
    }
  }
  function setFilter(k) {
    if (k === "favs" && st.favs.length === 0) { toast("No favorites yet. Tap the star on a card."); return; }
    closeSheets();
    const prev = st.filter;
    if (k === prev) return;
    st.filter = k;
    go("flip", -1, () => { const ok = drawNew(); if (!ok) st.filter = prev; save(); return ok; });
  }

  const form = $("players-form");
  $("btn-settings").addEventListener("click", () => {
    st.players.forEach((n, i) => (form.elements["p" + i].value = n));
    form.elements.showPlayer.checked = st.showPlayer;
    openSheet($("sheet-settings"));
  });
  $("btn-reset-names").addEventListener("click", () => DEFAULT_PLAYERS.forEach((n, i) => (form.elements["p" + i].value = n)));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    st.players = st.players.map((old, i) => form.elements["p" + i].value.trim().slice(0, 16) || DEFAULT_PLAYERS[i]);
    st.showPlayer = form.elements.showPlayer.checked;
    save(); render(); closeSheets(); toast("Players saved");
  });

  // ---------- boot ----------
  async function boot() {
    load();
    try {
      const res = await fetch("/questions.json", { cache: "no-cache" });
      const data = await res.json();
      questions = data.questions;
    } catch (e) {
      el.q.textContent = "Couldn\u2019t load the questions. Open the app once with a connection and it will work offline.";
      return;
    }
    byId = new Map(questions.map((q) => [q.id, q]));
    clean();
    document.getElementById("wordmark").textContent = "VOS TABLE TALK";
    if (st.hintDone) el.hint.classList.add("gone");
    if (st.pos < 0) drawNew();
    save();
    render();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  boot();
})();
