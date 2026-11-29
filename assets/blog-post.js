const params = new URLSearchParams(location.search);
  let slug = (params.get("file") || "").replace(/\.md$/, "");
  if (!slug) {
    const m = location.pathname.match(/\/blog\/([^/]+?)\/?$/);
    if (m) slug = decodeURIComponent(m[1]);
  }
  const file = slug ? slug + ".md" : "";

  function parseFrontmatter(md){
    const o = {};
    for (const line of md.split("\n")){
      const m = line.match(/^(title|subtitle|author|date|cover|draft)\s*:\s*(.+)$/i);
      if (m) o[m[1].toLowerCase()] = m[2].trim();
      else if (line.startsWith("# ")) break;
    }
    return o;
  }
  function esc(s){ return (s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function slugify(s){
    return (s||"").trim().toLowerCase()
      .replace(/[^\w\s-]/g,"").replace(/[\s_]+/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"");
  }
  const isVideo = s => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(s || "");

  async function loadPost(draft) {
    let md;
    if (slug === "__draft") {                       // studio live preview (no server file)
      md = draft;
      if (typeof md !== 'string') {
        try { md = sessionStorage.getItem("cms_draft") || ""; } catch { md = ""; }
      }
      if (!md.trim()) {
        document.getElementById("posthead").innerHTML = "";
        document.getElementById("content").innerHTML = '<p class="post-loading">Start writing. Your article previews here.</p>';
        return;
      }
    } else {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Article not found.');
      const response = await fetch("posts/" + file);
      if (!response.ok) throw new Error(response.status === 404 ? 'Article not found.' : 'Couldn’t load this article. Please try again.');
      md = await response.text();
    }
    const fm = parseFrontmatter(md);
    if (fm.title) document.title = fm.title + " — Kaushal";

    let body = md.replace(/^(title:.*\n|subtitle:.*\n|blurb:.*\n|author:.*\n|date:.*\n|cover:.*\n|draft:.*\n)+/i, "").trim();
    body = body.replace(/^#\s+.*\n+/, "");            // drop the duplicate leading H1
    const words = body.split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.round(words / 220));

    document.getElementById("posthead").innerHTML =
      `<div class="post-kicker">Writing / Engineering</div>
       <h1 class="post-title">${esc(fm.title)}</h1>` +
      (fm.subtitle ? `<p class="post-sub">${esc(fm.subtitle)}</p>` : "") +
      `<div class="post-meta"><span>${esc(fm.author || 'Kaushal Choudhary')}</span><span>${esc(fm.date)}</span><span>${mins} min read</span></div>` +
      (fm.cover && !isVideo(fm.cover) ? `<img class="post-cover" src="${esc(fm.cover)}" alt="${esc(fm.title)}" loading="eager" />` : "");

    marked.setOptions({ breaks: false, gfm: true });
    const content = document.getElementById("content");
    content.innerHTML = marked.parse(body);

    enhanceContent(content);

    // deep-link: ids are created by JS, so scroll after enhance if the URL carries a hash
    if (location.hash && slug !== '__draft') {
      const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (el) requestAnimationFrame(() => el.scrollIntoView());
    }
  }

  function enhanceContent(content){
    // heading anchors so in-page ToC links work
    content.querySelectorAll("h1,h2,h3").forEach(h => { if (!h.id) h.id = slugify(h.textContent); });

    // media: turn video files into <video>, wrap everything in <figure> with a caption
    content.querySelectorAll("img").forEach(img => {
      const src = img.getAttribute("src") || "";
      const alt = (img.getAttribute("alt") || "").trim();
      let media = img;
      if (isVideo(src)) {
        const v = document.createElement("video");
        v.src = src; v.autoplay = true; v.loop = true; v.muted = true; v.playsInline = true;
        v.setAttribute("muted",""); v.setAttribute("playsinline",""); v.setAttribute("loop","");
        v.controls = true;
        img.replaceWith(v); media = v;
      }
      const fig = document.createElement("figure");
      media.replaceWith(fig); fig.appendChild(media);
      if (alt.includes(" ")) {                          // only real sentences become captions
        const cap = document.createElement("figcaption"); cap.textContent = alt; fig.appendChild(cap);
      }
    });

    // scrollable table wrappers
    content.querySelectorAll("table").forEach(t => {
      const w = document.createElement("div"); w.className = "table-wrap";
      t.replaceWith(w); w.appendChild(t);
    });

    // links: internal anchors scroll in-page (base href would otherwise send them home),
    // external links open in a new tab and get a hover preview
    content.querySelectorAll("a").forEach(a => {
      const href = a.getAttribute("href") || "";
      if (href.startsWith("#")) {
        a.classList.add("anchor");
        a.addEventListener("click", e => {
          const el = document.getElementById(href.slice(1));
          if (el) { e.preventDefault(); el.scrollIntoView({ behavior:"smooth" }); history.replaceState(null,"",location.pathname + href); }
        });
      } else if (/^https?:/i.test(href)) {
        a.target = "_blank"; a.rel = "noopener noreferrer"; a.classList.add("ext");
        a.setAttribute("data-preview", "");
      }
    });

    // code blocks: language tag + copy button
    content.querySelectorAll("pre code").forEach(code => { try { hljs.highlightElement(code); } catch(e){} });
    content.querySelectorAll("pre").forEach(pre => {
      const code = pre.querySelector("code");
      const cls = (code && code.className || "").match(/language-([\w-]+)/);
      pre.dataset.lang = cls ? cls[1] : "code";
      const btn = document.createElement("button");
      btn.className = "copy-btn"; btn.textContent = "Copy";
      btn.type = 'button';
      btn.onclick = async () => {
        try { await navigator.clipboard.writeText(code ? code.textContent : pre.textContent); btn.textContent = "Copied"; }
        catch { btn.textContent = "Select to copy"; }
        setTimeout(() => btn.textContent = "Copy", 1800);
      };
      pre.appendChild(btn);
    });

    if (window.fxPreview) window.fxPreview(content);   // live hover previews on external links
  }

  // Draft updates stay inside the same-origin Studio iframe, without reloading it.
  window.addEventListener('message', event => {
    if (slug !== '__draft' || params.get('studio') !== '1' || window.parent === window ||
        event.source !== window.parent || event.origin !== location.origin ||
        event.data?.type !== 'studio:draft' || typeof event.data.markdown !== 'string') return;
    const y = window.scrollY;
    if (event.data.theme === 'light' || event.data.theme === 'dark') document.documentElement.dataset.theme = event.data.theme;
    loadPost(event.data.markdown).catch(showPostError);
    window.scrollTo(0, y);
  });
  function showPostError(error) {
    document.getElementById('posthead').innerHTML = '';
    const content = document.getElementById('content');
    content.innerHTML = '<div class="post-error" role="alert"></div>';
    content.firstElementChild.textContent = error.message || 'Couldn’t load this article.';
  }
  loadPost().catch(showPostError);
