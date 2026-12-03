// Recording-only overlay, injected by video/record.ts with addInitScript. It never changes the app: it draws a
// cursor that follows the real Playwright mouse, a click ring, a requirement chip, captions and a metric card.
// State lives in sessionStorage (and window.__axv) so it survives full-page navigations mid-scene.
(() => {
  if (window.top !== window) return;
  const KEY = "axv-state";
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  const write = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
  let st = Object.assign({ x: 960, y: 540, chip: "", cap: "", card: null }, read());
  window.__axv = {
    set(patch) { st = Object.assign(st, patch); write(st); render(); },
    zoom(scale, ox, oy) {
      const b = document.body; if (!b) return;
      b.style.transition = "transform 900ms cubic-bezier(.4,0,.2,1)";
      b.style.transformOrigin = `${ox}px ${oy}px`;
      b.style.transform = scale === 1 ? "" : `scale(${scale})`;
    },
  };
  let root, cur, ring, chip, cap, card;
  const css = `
  #axv{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:var(--font-geist-sans),Inter,"Segoe UI",system-ui,sans-serif}
  #axv .cur{position:absolute;left:0;top:0;width:22px;height:22px;transform:translate(-3px,-2px);transition:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
  #axv .ring{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2px solid #c4e86b;opacity:0}
  #axv .ring.go{animation:axvring 520ms ease-out}
  @keyframes axvring{0%{opacity:.95;transform:scale(.4)}100%{opacity:0;transform:scale(1.35)}}
  #axv .chip{position:absolute;left:24px;bottom:30px;display:flex;align-items:center;gap:8px;padding:7px 12px;border-radius:999px;background:rgba(23,23,23,.86);color:#f4f4f0;font-size:13px;font-weight:500;line-height:1;letter-spacing:.08em;text-transform:uppercase;transition:opacity .35s}
  #axv .chip i{width:6px;height:6px;border-radius:50%;background:#c4e86b;display:block}
  #axv .cap{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);max-width:1000px;padding:10px 20px;border-radius:12px;background:rgba(23,23,23,.80);color:#f4f4f0;font-size:25px;font-weight:500;line-height:1.38;text-align:center;transition:opacity .2s}
  #axv .card{position:absolute;right:28px;bottom:110px;min-width:320px;padding:18px 22px;border-radius:16px;background:rgba(23,23,23,.92);color:#f4f4f0;transition:opacity .35s}
  #axv .card .k{font-size:12px;font-weight:500;line-height:1.2;letter-spacing:.1em;text-transform:uppercase;color:#a3a39c}
  #axv .card .row{display:flex;gap:22px;margin-top:10px}
  #axv .card .n{font-size:44px;font-weight:600;line-height:1;letter-spacing:-.02em}
  #axv .card .n.l{color:#c4e86b}
  #axv .card .s{font-size:13px;line-height:1.3;color:#a3a39c;margin-top:4px}
  #axv .card .b{font-size:19px;line-height:1.45;max-width:560px;margin-top:10px;color:#f4f4f0}
  #axv .card.wide{left:50%;right:auto;top:50%;bottom:auto;transform:translate(-50%,-50%);max-width:720px}
  #axv .card .f{font-size:15px;font-weight:500;line-height:1.3;margin-top:10px;color:#c4e86b}`;
  function mount() {
    if (document.getElementById("axv") || !document.documentElement) return;
    // A closed shadow root: the overlay renders on screen but Playwright locators cannot see it, so no
    // assertion in a scene can ever be satisfied by our own captions or cards instead of the app.
    const host = document.createElement("div"); host.id = "axv"; host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
    const shadow = host.attachShadow({ mode: "closed" });
    const s = document.createElement("style"); s.textContent = css; shadow.appendChild(s);
    root = document.createElement("div"); root.id = "axv";
    root.innerHTML = `<div class="ring"></div><svg class="cur" viewBox="0 0 22 22"><path d="M3 2 L3 18 L7.6 13.8 L10.6 20.4 L13.4 19.2 L10.5 12.7 L16.6 12.5 Z" fill="#171717" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg><div class="chip"><i></i><span></span></div><div class="cap"></div><div class="card"></div>`;
    shadow.appendChild(root);
    document.documentElement.appendChild(host);
    cur = root.querySelector(".cur"); ring = root.querySelector(".ring"); chip = root.querySelector(".chip"); cap = root.querySelector(".cap"); card = root.querySelector(".card");
    render();
  }
  function render() {
    if (!root) return;
    cur.style.left = st.x + "px"; cur.style.top = st.y + "px";
    chip.style.opacity = st.chip ? "1" : "0"; chip.querySelector("span").textContent = st.chip;
    cap.style.opacity = st.cap ? "1" : "0"; cap.textContent = st.cap;
    if (st.card) {
      card.style.opacity = "1"; card.className = "card" + (st.card.wide ? " wide" : "");
      card.innerHTML = `<div class="k">${st.card.kicker}</div><div class="row">${(st.card.items || []).map((i) => `<div><div class="n ${i.accent ? "l" : ""}">${i.value}</div><div class="s">${i.label}</div></div>`).join("")}</div>${st.card.body ? `<div class="b">${st.card.body}</div>` : ""}${st.card.foot ? `<div class="f">${st.card.foot}</div>` : ""}`;
    } else card.style.opacity = "0";
  }
  addEventListener("mousemove", (e) => { st.x = e.clientX; st.y = e.clientY; write(st); if (cur) { cur.style.left = st.x + "px"; cur.style.top = st.y + "px"; } }, true);
  addEventListener("mousedown", (e) => { if (!ring) return; ring.style.left = e.clientX + "px"; ring.style.top = e.clientY + "px"; ring.classList.remove("go"); void ring.offsetWidth; ring.classList.add("go"); }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  new MutationObserver(() => { if (!document.getElementById("axv")) mount(); }).observe(document, { childList: true, subtree: false });
})();
