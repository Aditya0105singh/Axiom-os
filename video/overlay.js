// Recording-only overlay, injected by video/record.ts with addInitScript. It never changes the app: it draws a
// cursor that follows the real Playwright mouse, a click ring, a requirement chip, captions and a metric card.
// State lives in sessionStorage (and window.__axv) so it survives full-page navigations mid-scene.
(() => {
  if (window.top !== window) return;
  const KEY = "axv-state";
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  const write = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
  let st = Object.assign({ x: 960, y: 540, chip: "", cap: "", card: null, stage: -1, key: "" }, read());
  const STAGES = ["Understand", "Plan", "Permission", "Do the work", "Verify", "Record"];
  window.__axv = {
    set(patch) { st = Object.assign(st, patch); write(st); render(); },
    zoom(scale, ox, oy) {
      const b = document.body; if (!b) return;
      b.style.transition = "transform 900ms cubic-bezier(.4,0,.2,1)";
      b.style.transformOrigin = `${ox}px ${oy}px`;
      b.style.transform = scale === 1 ? "" : `scale(${scale})`;
    },
  };
  let root, cur, halo, ring, chip, cap, card, life, key;
  const css = `
  #axv{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:var(--font-geist-sans),Inter,"Segoe UI",system-ui,sans-serif}
  #axv .cur{position:absolute;left:0;top:0;width:27px;height:27px;transform:translate(-4px,-3px);transition:none;filter:drop-shadow(0 1px 3px rgba(0,0,0,.4))}
  #axv .halo{position:absolute;left:0;top:0;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:radial-gradient(circle,rgba(196,232,107,.34) 0%,rgba(196,232,107,.14) 45%,rgba(196,232,107,0) 70%)}
  #axv .ring{position:absolute;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:2px solid #c4e86b;box-shadow:0 0 12px rgba(196,232,107,.55);opacity:0}
  #axv .ring.go{animation:axvring 520ms ease-out}
  @keyframes axvring{0%{opacity:.95;transform:scale(.4)}100%{opacity:0;transform:scale(1.35)}}
  #axv .chip{position:absolute;z-index:3;left:24px;bottom:24px;display:flex;align-items:center;gap:8px;padding:7px 12px;border-radius:999px;background:rgba(23,23,23,.86);color:#f4f4f0;font-size:13px;font-weight:500;line-height:1;letter-spacing:.08em;text-transform:uppercase;transition:opacity .35s}
  #axv .chip i{width:6px;height:6px;border-radius:50%;background:#c4e86b;display:block}
  #axv .cap{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);max-width:780px;padding:6px 14px;z-index:3;border-radius:9px;background:rgba(17,18,16,.74);color:#f4f4f0;font-size:19.5px;font-weight:500;line-height:1.36;text-align:center;letter-spacing:-.003em;transition:opacity .2s}
  #axv .card{position:absolute;z-index:2;right:28px;bottom:110px;min-width:320px;padding:18px 22px;border-radius:16px;background:rgba(23,23,23,.92);color:#f4f4f0;transition:opacity .35s}
  #axv .card .k{font-size:12px;font-weight:500;line-height:1.2;letter-spacing:.1em;text-transform:uppercase;color:#a3a39c}
  #axv .card .row{display:flex;gap:22px;margin-top:10px}
  #axv .card .n{font-size:44px;font-weight:600;line-height:1;letter-spacing:-.02em}
  #axv .card .n.l{color:#c4e86b}
  #axv .card .s{font-size:13px;line-height:1.3;color:#a3a39c;margin-top:4px}
  #axv .card .b{font-size:19px;line-height:1.45;max-width:560px;margin-top:10px;color:#f4f4f0}
  #axv .card.wide{left:50%;right:auto;top:50%;bottom:auto;transform:translate(-50%,-50%);max-width:720px}
  #axv .card .f{font-size:15px;font-weight:500;line-height:1.3;margin-top:10px;color:#c4e86b}
  #axv .life{position:absolute;z-index:3;left:24px;bottom:62px;display:flex;gap:3px;padding:4px;border-radius:999px;background:rgba(17,18,16,.80);transition:opacity .35s}
  #axv .life span{padding:4px 9px;border-radius:999px;font-size:11px;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:#7d7f78}
  #axv .life span.done{color:#c9cbc3}
  #axv .life span.on{background:#c4e86b;color:#10130a;box-shadow:0 0 12px rgba(196,232,107,.5)}
  #axv .key{position:absolute;left:50%;top:22px;transform:translateX(-50%);display:flex;gap:6px;transition:opacity .25s}
  #axv .key b{min-width:26px;padding:6px 10px;border-radius:8px;background:rgba(17,18,16,.88);color:#f4f4f0;font-size:15px;font-weight:600;text-align:center;box-shadow:inset 0 -2px 0 rgba(255,255,255,.12),0 0 0 1px rgba(196,232,107,.35)}
  #axv .card.full{inset:0;left:0;right:0;top:0;bottom:0;transform:none;max-width:none;border-radius:0;padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(9,10,9,.985);background-image:radial-gradient(70% 60% at 100% 0%,rgba(196,232,107,.13),transparent 60%),radial-gradient(60% 50% at 0% 100%,rgba(196,232,107,.06),transparent 60%)}
  #axv .card.full .k{font-size:14px;letter-spacing:.2em;color:#c4e86b}
  #axv .card.full .t{font-size:34px;font-weight:600;letter-spacing:-.02em;margin-top:14px;max-width:1000px;text-align:center;line-height:1.2}
  #axv .card.full .cols{display:flex;gap:56px;margin-top:40px;align-items:stretch}
  #axv .card.full .col{display:flex;flex-direction:column;gap:6px;padding:0 0 0 22px;border-left:2px solid rgba(255,255,255,.1)}
  #axv .card.full .col.l{border-left-color:#c4e86b}
  #axv .card.full .h{font-size:12px;font-weight:500;letter-spacing:.16em;text-transform:uppercase;color:#8d8f88;margin-bottom:6px}
  #axv .card.full .row{gap:44px;margin-top:0}
  #axv .card.full .n{font-size:64px;letter-spacing:-.03em}
  #axv .card.full .s{font-size:15px;margin-top:8px}
  #axv .card.full .f{font-size:17px;margin-top:34px}
  #axv .card.full .steps{display:flex;gap:14px;margin-top:40px}
  #axv .card.full .step{width:230px;padding:18px 18px 20px;border-radius:16px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
  #axv .card.full .step .i{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:rgba(196,232,107,.14);color:#c4e86b;font-size:14px;font-weight:600;box-shadow:0 0 0 1px rgba(196,232,107,.3)}
  #axv .card.full .step .st{margin-top:14px;font-size:21px;font-weight:600;letter-spacing:-.01em;line-height:1.2}
  #axv .card.full .step .sd{margin-top:6px;font-size:14px;line-height:1.4;color:#a3a39c}
  #axv .card.full .q{margin-top:30px;font-size:24px;font-weight:500;color:#f4f4f0}
  #axv .card.full .q b{color:#c4e86b;font-weight:600}
  #axv .card.full .note{font-size:13px;color:#7d7f78;margin-top:12px;letter-spacing:.02em}`;
  function mount() {
    if (document.getElementById("axv") || !document.documentElement) return;
    // A closed shadow root: the overlay renders on screen but Playwright locators cannot see it, so no
    // assertion in a scene can ever be satisfied by our own captions or cards instead of the app.
    const host = document.createElement("div"); host.id = "axv"; host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
    const shadow = host.attachShadow({ mode: "closed" });
    const s = document.createElement("style"); s.textContent = css; shadow.appendChild(s);
    root = document.createElement("div"); root.id = "axv";
    root.innerHTML = `<div class="halo"></div><div class="ring"></div><svg class="cur" viewBox="0 0 22 22"><path d="M3 2 L3 18 L7.6 13.8 L10.6 20.4 L13.4 19.2 L10.5 12.7 L16.6 12.5 Z" fill="#171717" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg><div class="chip"><i></i><span></span></div><div class="cap"></div><div class="card"></div><div class="life"></div><div class="key"></div>`;
    shadow.appendChild(root);
    document.documentElement.appendChild(host);
    cur = root.querySelector(".cur"); halo = root.querySelector(".halo"); life = root.querySelector(".life"); key = root.querySelector(".key"); ring = root.querySelector(".ring"); chip = root.querySelector(".chip"); cap = root.querySelector(".cap"); card = root.querySelector(".card");
    render();
  }
  function render() {
    if (!root) return;
    cur.style.left = halo.style.left = st.x + "px"; cur.style.top = halo.style.top = st.y + "px";
    life.style.opacity = st.stage >= 0 ? "1" : "0";
    life.innerHTML = STAGES.map((n, i) => `<span class="${i === st.stage ? "on" : i < st.stage ? "done" : ""}">${n}</span>`).join("");
    key.style.opacity = st.key ? "1" : "0"; key.innerHTML = (st.key || "").split(" ").filter(Boolean).map((k) => `<b>${k}</b>`).join("");
    chip.style.opacity = st.chip ? "1" : "0"; chip.querySelector("span").textContent = st.chip;
    cap.style.opacity = st.cap ? "1" : "0"; cap.textContent = st.cap;
    if (st.card) {
      card.style.opacity = "1"; card.className = "card" + (st.card.wide ? " wide" : "") + (st.card.full ? " full" : "");
      const items = (list) => `<div class="row">${(list || []).map((i) => `<div><div class="n ${i.accent ? "l" : ""}">${i.value}</div><div class="s">${i.label}</div></div>`).join("")}</div>`;
      if (st.card.full) {
        card.innerHTML = `<div class="k">${st.card.kicker}</div>${st.card.title ? `<div class="t">${st.card.title}</div>` : ""}${st.card.steps ? `<div class="steps">${st.card.steps.map((x, i) => `<div class="step"><div class="i">${x.i ?? i + 1}</div><div class="st">${x.t}</div><div class="sd">${x.d ?? ""}</div></div>`).join("")}</div>` : ""}${st.card.quote ? `<div class="q">${st.card.quote}</div>` : ""}${st.card.steps || st.card.quote && !st.card.cols ? "" : `<div class="cols">${(st.card.cols || [{ items: st.card.items }]).map((c) => `<div class="col ${c.accent ? "l" : ""}">${c.head ? `<div class="h">${c.head}</div>` : ""}${items(c.items)}</div>`).join("")}</div>`}${st.card.foot ? `<div class="f">${st.card.foot}</div>` : ""}${st.card.note ? `<div class="note">${st.card.note}</div>` : ""}`;
        return;
      }
      card.innerHTML = `<div class="k">${st.card.kicker}</div><div class="row">${(st.card.items || []).map((i) => `<div><div class="n ${i.accent ? "l" : ""}">${i.value}</div><div class="s">${i.label}</div></div>`).join("")}</div>${st.card.body ? `<div class="b">${st.card.body}</div>` : ""}${st.card.foot ? `<div class="f">${st.card.foot}</div>` : ""}`;
    } else card.style.opacity = "0";
  }
  addEventListener("mousemove", (e) => { st.x = e.clientX; st.y = e.clientY; write(st); if (cur) { cur.style.left = halo.style.left = st.x + "px"; cur.style.top = halo.style.top = st.y + "px"; } }, true);
  addEventListener("mousedown", (e) => { if (!ring) return; ring.style.left = e.clientX + "px"; ring.style.top = e.clientY + "px"; ring.classList.remove("go"); void ring.offsetWidth; ring.classList.add("go"); }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  new MutationObserver(() => { if (!document.getElementById("axv")) mount(); }).observe(document, { childList: true, subtree: false });
})();
