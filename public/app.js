(() => {
  "use strict";
  const KEY = "vos-table-talk.v1";
  const SPLASH_MS = 1700;
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 10;
  const $ = (id) => document.getElementById(id);
  const el = {
    card: $("card"), wrap: $("card-wrap"), q: $("question"), cat: $("card-cat"), player: $("player-text"),
    counter: $("counter"), back: $("btn-back"), star: $("btn-star"), hint: $("hint"), app: $("app"),
    toast: $("toast"), backdrop: $("backdrop"), chips: $("chips"), splash: $("splash"), setup: $("setup"),
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let questions = [];
  let byId = new Map();
  let st = {
    seen: [], history: [], pos: -1, filter: "all", players: [],
    bag: [], last: -1, favs: [], removed: [], showPlayer: true,
    hintDone: false, setupDone: false, anonymous: false,
  };
  let busy = false;
  let setupN = 4;
  let bootReady = false;
  let splashSkipped = false;
  const splashStarted = Date.now();

  // ---------- storage ----------
  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { /* ignore */ }
    if (!raw || typeof raw !== "object") return;
    st = { ...st, ...raw };
    if (Array.isArray(st.players)) {
      st.players = st.players.map((n) => String(n || "").trim().slice(0, 20)).filter(Boolean).slice(0, MAX_PLAYERS);
    } else {
      st.players = [];
    }
    // Existing installs (including Jeff's family phones with Morgan, Tyler, Jamie, Jeff)
    // already have a saved player list — keep it and skip setup.
    if (!st.setupDone && st.players.length >= MIN_PLAYERS) {
      st.setupDone = true;
      if (typeof st.anonymous !== "boolean") st.anonymous = false;
    }
    if (st.setupDone && !st.anonymous && st.players.length < MIN_PLAYERS) st.setupDone = false;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage full or blocked */ }
  }
  function clean() {
    if (!Array.isArray(st.removed)) st.removed = [];
    st.removed = [...new Set(st.removed.filter((id) => byId.has(id)))];
    const alive = (id) => byId.has(id) && !st.removed.includes(id);
    st.seen = [...new Set(st.seen.filter(alive))];
    st.favs = [...new Set(st.favs.filter(alive))];
    const n = st.players.length;
    st.history = st.history.filter((h) => {
      if (!alive(h.id)) return false;
      if (st.anonymous) return true;
      return h.player >= 0 && h.player < n;
    });
    if (st.pos >= st.history.length) st.pos = st.history.length - 1;
    if (st.history.length === 0) st.pos = -1;
    st.bag = (st.bag || []).filter((p, i, a) => p >= 0 && p < n && a.indexOf(p) === i);
    if (st.filter !== "all" && st.filter !== "favs" && !activeAll().some((q) => q.category === st.filter)) st.filter = "all";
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
  function listNames(names) {
    if (names.length <= 1) return names[0] || "";
    if (names.length === 2) return names[0] + " and " + names[1];
    return names.slice(0, -1).join(", ") + ", and " + names[names.length - 1];
  }
  function activeAll() {
    return questions.filter((q) => !st.removed.includes(q.id));
  }
  function pool(filter = st.filter) {
    const base = activeAll();
    if (filter === "all") return base;
    if (filter === "favs") return base.filter((q) => st.favs.includes(q.id));
    return base.filter((q) => q.category === filter);
  }
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.toast.classList.remove("show"), 2200);
  }

  // ---------- fair player rotation (N players) ----------
  // Shuffled rounds of everyone. Nobody repeats until all have gone,
  // and the first player of a new round is never the last player of the old one.
  function takePlayer() {
    if (st.anonymous) return -1;
    const n = st.players.length;
    if (n < 1) return -1;
    st.bag = (st.bag || []).filter((p) => p >= 0 && p < n);
    if (st.bag.length === 0) {
      st.bag = shuffle([...Array(n).keys()]);
      if (n > 1 && st.bag[0] === st.last) {
        const j = 1 + rand(n - 1);
        [st.bag[0], st.bag[j]] = [st.bag[j], st.bag[0]];
      }
    }
    const p = st.bag.shift();
    st.last = p;
    return p;
  }
  // Pass: same player keeps the turn (or no named player), but the current
  // question goes back into the unused deck and a new unused question is drawn.
  function passForSamePlayer() {
    const entry = st.history[st.pos];
    if (!entry) return false;
    const p = pool();
    const curId = entry.id;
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
    entry.id = q.id;
    if (wrapped) toast("That was every card. Deck reshuffled!");
    return true;
  }

  // Remove: drop this question from the deck on this device, then draw a
  // replacement for the same player (the removed id stays out until restored).
  function removeCurrent() {
    const entry = st.history[st.pos];
    if (!entry) return false;
    const curId = entry.id;
    const player = entry.player;
    if (!st.removed.includes(curId)) st.removed.push(curId);
    st.seen = st.seen.filter((id) => id !== curId);
    st.favs = st.favs.filter((id) => id !== curId);
    const kept = [];
    let newPos = 0;
    for (let i = 0; i < st.history.length; i++) {
      if (st.history[i].id === curId) continue;
      if (i === st.pos) continue;
      kept.push(st.history[i]);
      if (i < st.pos) newPos = kept.length;
    }
    if (pool().length === 0 && st.filter !== "all" && activeAll().length > 0) {
      st.filter = "all";
    }
    const p = pool();
    if (p.length === 0) {
      st.history = kept;
      st.pos = kept.length - 1;
      return "empty";
    }
    let unseen = p.filter((q) => !st.seen.includes(q.id));
    let wrapped = false;
    if (unseen.length === 0) {
      const ids = new Set(p.map((q) => q.id));
      st.seen = st.seen.filter((id) => !ids.has(id));
      unseen = p;
      wrapped = true;
    }
    const q = unseen[rand(unseen.length)];
    st.seen.push(q.id);
    kept.splice(newPos, 0, { id: q.id, player });
    st.history = kept;
    st.pos = newPos;
    if (!st.anonymous) st.last = player;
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
    const q = h && !st.removed.includes(h.id) && byId.get(h.id);
    el.card.classList.toggle("empty", !q);
    el.app.classList.toggle("no-player", st.anonymous);
    el.hint.textContent = st.anonymous ? "Answered? Tap for the next card" : "Answered? Tap for the next player";
    if (!q) {
      el.q.className = "question";
      el.q.textContent = !st.setupDone
        ? ""
        : activeAll().length === 0
          ? "No cards left in the deck. Restore some from Settings."
          : "No cards in this category. Pick another, or restore cards from Settings.";
      el.cat.textContent = "";
      el.player.textContent = "";
      el.star.classList.remove("on");
      el.star.setAttribute("aria-pressed", "false");
      el.back.disabled = st.pos <= 0;
      renderCounter();
      return;
    }
    const text = pretty(q.text);
    el.q.textContent = text;
    el.q.className = "question" + (text.length > 125 ? " xlong" : text.length > 88 ? " long" : "");
    el.cat.textContent = q.category;
    if (!st.anonymous && st.players[h.player]) {
      el.player.textContent = st.players[h.player] + ", you\u2019re up";
    } else {
      el.player.textContent = "";
    }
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

  function overlayOpen() {
    return (el.splash && !el.splash.hidden) || (el.setup && !el.setup.hidden) || !!document.querySelector(".sheet:not([hidden])");
  }

  // ---------- gestures ----------
  let drag = null;
  el.wrap.addEventListener("pointerdown", (e) => {
    if (busy || overlayOpen() || e.target.closest("button")) return;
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
    if (overlayOpen()) return;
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
  $("btn-remove").addEventListener("click", (e) => {
    e.stopPropagation();
    if (busy) return;
    const h = st.history[st.pos];
    if (!h) return;
    if (!confirm("Remove this card from the deck on this phone? You can bring it back later under Removed cards in Settings.")) return;
    go("flip", -1, () => {
      const ok = removeCurrent();
      save();
      if (ok === "empty") {
        render();
        toast("Card removed. The deck is empty.");
        return false;
      }
      if (ok) toast("Card removed");
      return ok;
    });
  });
  $("btn-shuffle").addEventListener("click", () => {
    if (!confirm("Reshuffle the deck? Every card goes back in and your count starts over. Favorites and removed cards are kept.")) return;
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
    const base = activeAll();
    const cats = [...new Set(questions.map((q) => q.category))];
    const items = [{ k: "all", label: "All", n: base.length }, { k: "favs", label: "\u2605 Favorites", n: st.favs.length },
      ...cats.map((c) => ({ k: c, label: c, n: base.filter((q) => q.category === c).length }))];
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

  $("btn-settings").addEventListener("click", () => {
    const note = $("settings-players");
    if (st.anonymous) {
      note.textContent = "Playing without names. Pass and Next just draw a new card.";
    } else if (st.players.length) {
      note.textContent = "Now playing: " + listNames(st.players) + ". Each card is for one person. Pass keeps their turn.";
    } else {
      note.textContent = "Set up who is playing.";
    }
    renderRemoved();
    openSheet($("sheet-settings"));
  });
  function renderRemoved() {
    const list = $("removed-list");
    const note = $("removed-note");
    const allBtn = $("btn-restore-all");
    const foot = $("sheet-foot");
    list.innerHTML = "";
    const ids = st.removed.filter((id) => byId.has(id));
    if (foot) foot.textContent = "Table Talk \u00b7 " + activeAll().length + " questions \u00b7 works offline";
    allBtn.hidden = ids.length === 0;
    if (ids.length === 0) {
      note.textContent = "No removed cards. Use Remove card on a question to take it out of the deck on this phone.";
      return;
    }
    note.textContent = ids.length + " card" + (ids.length === 1 ? "" : "s") + " hidden on this phone. Restore one, or restore all.";
    for (const id of ids) {
      const q = byId.get(id);
      const li = document.createElement("li");
      const info = document.createElement("div");
      info.className = "rq";
      const cat = document.createElement("span");
      cat.className = "rcat";
      cat.textContent = q.category;
      info.append(cat, pretty(q.text));
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "restore";
      btn.textContent = "Restore";
      btn.addEventListener("click", () => restoreIds([id]));
      li.append(info, btn);
      list.append(li);
    }
  }
  function restoreIds(ids) {
    const set = new Set(ids);
    const n = st.removed.filter((id) => set.has(id)).length;
    st.removed = st.removed.filter((id) => !set.has(id));
    save();
    renderRemoved();
    const empty = !st.history[st.pos] || st.removed.includes(st.history[st.pos].id) || !byId.has(st.history[st.pos].id);
    if (empty && activeAll().length > 0 && st.setupDone) {
      drawNew();
      save();
    }
    render();
    toast(n === 1 ? "Card restored to the deck" : n + " cards restored to the deck");
  }
  $("btn-restore-all").addEventListener("click", () => {
    if (st.removed.length === 0) return;
    if (!confirm("Restore all removed cards to the deck?")) return;
    restoreIds(st.removed.slice());
  });
  $("btn-change-players").addEventListener("click", () => {
    closeSheets();
    openSetup({ allowCancel: true });
  });

  // ---------- setup ----------
  function renderSetupFields(prefill) {
    const box = $("setup-names");
    const prev = [...box.querySelectorAll("input")].map((i) => i.value);
    box.innerHTML = "";
    for (let i = 0; i < setupN; i++) {
      const label = document.createElement("label");
      label.append("Player " + (i + 1));
      const input = document.createElement("input");
      input.type = "text";
      input.name = "name" + i;
      input.maxLength = 20;
      input.autocomplete = "off";
      input.enterKeyHint = i === setupN - 1 ? "done" : "next";
      const fromPrefill = prefill && prefill[i];
      input.value = fromPrefill != null ? fromPrefill : (prev[i] || "");
      input.addEventListener("input", () => {
        input.classList.remove("invalid");
        $("setup-error").hidden = true;
      });
      label.append(input);
      box.append(label);
    }
  }
  function updateStepper() {
    $("setup-count").textContent = String(setupN);
    $("setup-minus").disabled = setupN <= MIN_PLAYERS;
    $("setup-plus").disabled = setupN >= MAX_PLAYERS;
  }
  function openSetup({ allowCancel }) {
    const have = !st.anonymous && st.players.length >= MIN_PLAYERS ? st.players : [];
    setupN = have.length || 4;
    updateStepper();
    renderSetupFields(have);
    $("setup-error").hidden = true;
    $("setup-cancel").hidden = !allowCancel;
    el.setup.hidden = false;
  }
  function hideSetup() { el.setup.hidden = true; }
  function applyPlayers(names, anonymous) {
    st.anonymous = !!anonymous;
    st.setupDone = true;
    if (!anonymous) st.players = names;
    st.bag = [];
    st.last = -1;
    st.history = [];
    st.pos = -1;
    if (activeAll().length > 0) drawNew();
    save();
    hideSetup();
    render();
  }
  $("setup-minus").addEventListener("click", () => {
    if (setupN <= MIN_PLAYERS) return;
    setupN -= 1;
    updateStepper();
    renderSetupFields();
  });
  $("setup-plus").addEventListener("click", () => {
    if (setupN >= MAX_PLAYERS) return;
    setupN += 1;
    updateStepper();
    renderSetupFields();
  });
  $("setup-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const inputs = [...$("setup-names").querySelectorAll("input")];
    const names = [];
    let firstEmpty = null;
    for (const input of inputs) {
      const v = input.value.trim();
      if (!v) {
        input.classList.add("invalid");
        if (!firstEmpty) firstEmpty = input;
      } else {
        input.classList.remove("invalid");
        names.push(v.slice(0, 20));
      }
    }
    if (firstEmpty) {
      $("setup-error").hidden = false;
      firstEmpty.focus();
      return;
    }
    applyPlayers(names, false);
  });
  $("setup-anon").addEventListener("click", () => applyPlayers(st.players, true));
  $("setup-cancel").addEventListener("click", hideSetup);

  // ---------- splash ----------
  function dismissSplash() {
    const splash = el.splash;
    if (!splash || splash.hidden) return;
    if (reduceMotion) { splash.hidden = true; return; }
    splash.classList.add("fade");
    const done = () => { splash.hidden = true; };
    splash.addEventListener("transitionend", done, { once: true });
    setTimeout(done, 600);
  }
  function tryDismissSplash() {
    if (!bootReady) return;
    if (splashSkipped || Date.now() - splashStarted >= SPLASH_MS) dismissSplash();
  }
  el.splash.addEventListener("click", () => { splashSkipped = true; tryDismissSplash(); });
  setTimeout(tryDismissSplash, SPLASH_MS);

  // ---------- boot ----------
  async function boot() {
    load();
    try {
      const res = await fetch("/questions.json", { cache: "no-cache" });
      const data = await res.json();
      questions = data.questions;
    } catch (e) {
      el.q.textContent = "Couldn\u2019t load the questions. Open the app once with a connection and it will work offline.";
      bootReady = true;
      tryDismissSplash();
      return;
    }
    byId = new Map(questions.map((q) => [q.id, q]));
    clean();
    document.getElementById("wordmark").textContent = "TABLE TALK";
    if (st.hintDone) el.hint.classList.add("gone");
    if (!st.setupDone) {
      openSetup({ allowCancel: false });
    } else if (st.pos < 0 && activeAll().length > 0) {
      drawNew();
    }
    save();
    if (st.setupDone) render();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    bootReady = true;
    tryDismissSplash();
  }
  boot();
})();
