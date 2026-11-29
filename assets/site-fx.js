/* site-fx — shared motion layer. Safe to load on any page.
   - scroll reveal for .reveal / .fx-rise         (window.fxObserve)
   - link hover preview for a[data-preview]        (window.fxPreview)
   - custom trailing cursor (fine pointers only) */
(function () {
  const fine   = window.matchMedia("(hover:hover) and (pointer:fine)");
  const reduce = window.matchMedia("(prefers-reduced-motion:reduce)");

  // ---------- scroll reveal ----------
  const obs = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); obs.unobserve(e.target); }
  }), { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
  window.fxObserve = function (root) {
    (root || document).querySelectorAll(".reveal:not(.in), .fx-rise:not(.in)").forEach((el) => obs.observe(el));
  };
  window.fxObserve();

  // ---------- link hover preview (local artwork; no screenshot-service wait) ----------
  (function () {
    let card = document.getElementById("linkcard");
    if (!card) { card = document.createElement("div"); card.id = "linkcard"; document.body.appendChild(card); }
    const snapshots = {
      "wiredleap.ai": "wiredleap", "smallest.ai": "smallest", "lancedb.com": "lancedb", "fisclouds.com": "fisclouds",
      "iiit.ac.in": "iiit", "grenerobotics.com": "grene", "uohyd.ac.in": "uoh", "technocolabs.com": "technocolabs"
    };
    const companyNames = {
      "wiredleap.ai": "WiredLeap", "smallest.ai": "smallest.ai", "lancedb.com": "LanceDB", "fisclouds.com": "FISClouds",
      "iiit.ac.in": "IIIT Hyderabad", "grenerobotics.com": "Grene Robotics", "uohyd.ac.in": "University of Hyderabad", "technocolabs.com": "Technocolabs"
    };
    const companyLogos = { "smallest.ai": "/assets/companies/smallest.webp", "lancedb.com": "/assets/companies/lancedb.webp" };
    const profiles = {
      "github.com/kaushal07wick": { image: "/assets/link-previews/social/github.webp", name: "Kaushal on GitHub" },
      "twitter.com/ofcboogeyman": { image: "/assets/link-previews/social/x.webp", name: "Kaushal on X" },
      "x.com/ofcboogeyman": { image: "/assets/link-previews/social/x.webp", name: "Kaushal on X" }
    };
    let openT, previewId = 0;
    card.setAttribute("aria-hidden", "true");
    function hide() { clearTimeout(openT); previewId++; card.classList.remove("show"); }
    addEventListener("scroll", hide, { passive: true });
    addEventListener("resize", hide);
    addEventListener("keydown", e => { if (e.key === "Escape") hide(); });

    function render(a, url) {
      const target = new URL(url, location.href);
      const host = target.hostname.replace(/^www\./, "");
      const profile = profiles[host + target.pathname.replace(/\/$/, "")];
      const project = a.closest(".project-card");
      const src = a.dataset.previewImage || (project && (project.dataset.poster || project.dataset.img)) ||
        (profile && profile.image) || (snapshots[host] ? `/assets/link-previews/${snapshots[host]}.webp` : "");
      if (!src) { hide(); return; }
      const id = ++previewId;
      card.classList.remove("show");
      card.replaceChildren();
      card.dataset.site = host;
      const meta = document.createElement("span"); meta.className = "lc-meta"; meta.textContent = host;
      const name = a.dataset.previewTitle || (profile && profile.name) || companyNames[host];
      if (name) {
        const title = document.createElement("span"); title.className = "lc-title"; title.textContent = name;
        card.append(title);
      }
      card.append(meta);
      if (companyLogos[host]) {
        const logo = document.createElement("img"); logo.className = "lc-logo"; logo.alt = "";
        logo.addEventListener("error", () => logo.remove(), { once: true });
        logo.src = companyLogos[host]; card.prepend(logo);
      }
      if (src) {
        const img = document.createElement("img"); img.className = "lc-img"; img.alt = "";
        img.addEventListener("load", () => { if (id === previewId) card.classList.add("show"); }, { once: true });
        img.addEventListener("error", () => { img.remove(); if (id === previewId) hide(); }, { once: true });
        img.src = src; card.prepend(img);
        if (img.complete && img.naturalWidth > 0) card.classList.add("show");
      }
      const r = a.getBoundingClientRect(), W = 300, CH = 190, gap = 12;
      const left = Math.max(12, Math.min(r.left, document.documentElement.clientWidth - W - 12));
      const top = Math.max(12, Math.min(r.top > CH + gap ? r.top - CH - gap : r.bottom + gap, innerHeight - CH - 12));
      card.style.left = left + "px"; card.style.top = top + "px";
    }
    function attach(a) {
      if (a.__fxPrev) return; a.__fxPrev = true;
      const url = a.getAttribute("href");
      try { if (!/^https?:$/.test(new URL(url, location.href).protocol)) return; } catch (e) { return; }
      a.addEventListener("mouseenter", () => { hide(); openT = setTimeout(() => render(a, url), 60); });
      a.addEventListener("mouseleave", hide);
      a.addEventListener("focus", () => { hide(); render(a, url); });
      a.addEventListener("blur", hide);
    }
    function isExternal(a) {                  // any link that leaves this site
      const href = a.getAttribute("href") || "";
      if (!/^https?:\/\//i.test(href)) return false;   // skip #anchors, /internal, mailto:
      try { return new URL(href, location.href).host !== location.host; } catch (e) { return false; }
    }
    const targets = (root) => [...(root || document).querySelectorAll("a[href]")]
      .filter(a => !a.hasAttribute("data-preview-skip") && (a.hasAttribute("data-preview") || isExternal(a)));

    window.fxPreview = function (root) {
      targets(root).forEach(attach);
    };
    window.fxPreview();
  })();

  // ---------- easter eggs ----------
  try {
    console.log("%c◆ kc", "color:#ff5a3c;font:700 22px monospace");
    console.log("%cpoking around the source? good instinct.  → github.com/kaushal07wick", "color:#8a7c5e;font:13px monospace");
  } catch (e) {}
  (function () {
    const seq = ["ArrowUp","ArrowUp","ArrowDown","ArrowDown","ArrowLeft","ArrowRight","ArrowLeft","ArrowRight","b","a"];
    let i = 0;
    addEventListener("keydown", e => {
      i = (e.key === seq[i]) ? i + 1 : (e.key === seq[0] ? 1 : 0);
      if (i === seq.length){ i = 0; rain(); }
    });
    function rain(){
      if (document.getElementById("__rain")) return;
      const cv = document.createElement("canvas"); cv.id = "__rain";
      cv.style.cssText = "position:fixed;inset:0;z-index:9999;pointer-events:none";
      document.body.appendChild(cv);
      let W, H; const size = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; }; size();
      const x = cv.getContext("2d"), cols = Math.floor(W/14), y = Array(cols).fill(0), G = "◆01アイウエ<>/#*+kc";
      let t0 = null;
      (function d(t){
        if (t0 === null) t0 = t;
        x.fillStyle = "rgba(22,19,13,.08)"; x.fillRect(0, 0, W, H);
        x.font = "14px monospace";
        for (let i = 0; i < cols; i++){
          x.fillStyle = Math.random() < 0.03 ? "#efe7d6" : "#ff5a3c";
          x.fillText(G[Math.floor(Math.random()*G.length)], i*14, y[i]*14);
          y[i] = (y[i]*14 > H && Math.random() > 0.975) ? 0 : y[i] + 1;
        }
        if (t - t0 < 5200) requestAnimationFrame(d);
        else { cv.style.transition = "opacity .6s"; cv.style.opacity = "0"; setTimeout(() => cv.remove(), 700); }
      })();
    }
  })();

  // ---------- fade the nav as the hero leaves; other pages use a solid backdrop ----------
  (function () {
    const nav = document.querySelector("nav"); if (!nav) return;
    const cover = document.querySelector(".cover");
    const onScroll = () => {
      if (cover) {
        const opacity = Math.max(0, Math.min(1, (nav.offsetHeight + 240 - cover.getBoundingClientRect().bottom) / 240));
        nav.style.setProperty("--nav-opacity", opacity.toFixed(3));
      } else {
        nav.classList.toggle("scrolled", scrollY > 20);
      }
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
  })();

  if (!fine.matches || reduce.matches) return;   // cursor only on fine pointers

  // ---------- custom cursor ----------
  const root = document.documentElement;
  root.classList.add("fx-on");
  const dot  = document.createElement("div"); dot.className  = "fx-dot";
  const ring = document.createElement("div"); ring.className = "fx-ring";
  document.body.append(ring, dot);

  let mx = innerWidth / 2, my = innerHeight / 2;
  let dx = mx, dy = my, rx = mx, ry = my;

  addEventListener("mousemove", (e) => { mx = e.clientX; my = e.clientY; root.classList.remove("fx-hidden"); }, { passive: true });
  document.addEventListener("mouseleave", () => root.classList.add("fx-hidden"));
  document.addEventListener("mouseenter", () => root.classList.remove("fx-hidden"));
  addEventListener("mousedown", () => root.classList.add("fx-down"));
  addEventListener("mouseup",   () => root.classList.remove("fx-down"));
  addEventListener("blur",      () => root.classList.add("fx-hidden"));

  const HOVER = "a,button,select,summary,.os-item,.prow,.col,.role,.erow,.cap,.tool,.btn,.copy-btn,[data-cursor]";
  const TEXT  = "input,textarea,[contenteditable=''],[contenteditable=true]";
  document.addEventListener("mouseover", (e) => {
    root.classList.toggle("fx-hover", !!(e.target.closest && e.target.closest(HOVER)));
    root.classList.toggle("fx-text",  !!(e.target.closest && e.target.closest(TEXT)));
  });

  (function loop() {
    dx += (mx - dx) * 0.38; dy += (my - dy) * 0.38;   // dot: snappy
    rx += (mx - rx) * 0.17; ry += (my - ry) * 0.17;   // ring: trails
    dot.style.transform  = `translate(${dx}px,${dy}px)`;
    ring.style.transform = `translate(${rx}px,${ry}px)`;
    requestAnimationFrame(loop);
  })();
})();
