const $ = id => document.getElementById(id);
  const fields = ["title","subtitle","blurb","slug","date","author","cover"];
  const pv = $("pv");
  let slugDirty = false, loadedSlug = "";

  // local dev is served by tools/cms.py; anything else is the hosted deploy (Cloudflare)
  const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
  const PUBLISH_URL = LOCAL ? "/cms/publish" : "/api/publish";
  const DELETE_URL  = LOCAL ? "/cms/delete"  : "/api/delete";
  const IMAGES_URL  = LOCAL ? "/cms/images"  : "/api/images";
  const UPLOAD_URL  = LOCAL ? "/cms/upload"  : "/api/upload";
  const TITLE_URL   = LOCAL ? "/cms/title"   : "/api/title";
  $("envtag").textContent = LOCAL ? "local · blog cms" : "live · blog cms";

  const esc = s => (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  async function api(url, options) {
    const response = await fetch(url, options);
    if (!(response.headers.get('content-type') || '').includes('application/json')) {
      throw new Error(LOCAL ? 'Start Studio with python3 tools/cms.py to use media and publishing.' : 'Studio is unavailable. Please reload and sign in again.');
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
    return data;
  }

  // ---- themed dialogs + toasts (no native alert/confirm/prompt anywhere) ----
  let modalResolve = null;
  function openModal({ message, withInput = false, placeholder = "", okText = "OK", cancelText = "Cancel", danger = false }){
    return new Promise(res => {
      modalResolve = res;
      $("modalMsg").textContent = message;
      const inp = $("modalInput");
      inp.hidden = !withInput; inp.value = ""; inp.placeholder = placeholder;
      $("modalOk").textContent = okText; $("modalCancel").textContent = cancelText;
      $("modalOk").classList.toggle("danger", danger);
      $("modal").classList.add("open");
      $("modal").showModal();
      setTimeout(() => (withInput ? inp : $("modalOk")).focus(), 40);
    });
  }
  function closeModal(val){
    $("modal").classList.remove("open"); $("modalOk").classList.remove("danger");
    $("modal").close();
    const r = modalResolve; modalResolve = null; if (r) r(val);
  }
  $("modalOk").addEventListener("click", () => closeModal($("modalInput").hidden ? true : $("modalInput").value));
  $("modalCancel").addEventListener("click", () => closeModal($("modalInput").hidden ? false : null));
  $("modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal($("modalInput").hidden ? false : null); });
  $("modalInput").addEventListener("keydown", e => { if (e.key === "Enter"){ e.preventDefault(); closeModal($("modalInput").value); } });
  $("modal").addEventListener('cancel', e => { e.preventDefault(); closeModal($("modalInput").hidden ? false : null); });
  const confirmT = (message, opts = {}) => openModal({ message, ...opts });
  const promptT  = (message, placeholder = "") => openModal({ message, withInput: true, placeholder });
  function toast(message, err = false){
    const el = document.createElement("div");
    el.className = "toast-item" + (err ? " err" : ""); el.textContent = message;
    $("toast").appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 250); }, 2600);
  }

  function slugify(s){
    return (s||"").trim().toLowerCase().replace(/[^\w\s-]/g,"").replace(/[\s_]+/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"");
  }
  function today(){ return new Date().toISOString().slice(0,10); }

  // assemble the .md file: frontmatter, a `# title` delimiter, then the body
  function buildMarkdown(){
    const fm = [];
    if ($("title").value) fm.push("title: " + $("title").value.trim());
    if ($("subtitle").value) fm.push("subtitle: " + $("subtitle").value.trim());
    if ($("blurb").value) fm.push("blurb: " + $("blurb").value.trim());
    if ($("cover").value) fm.push("cover: " + $("cover").value.trim());
    if ($("draft").checked) fm.push("draft: true");
    fm.push("author: " + ($("author").value.trim() || "Kaushal Choudhary"));
    fm.push("date: " + ($("date").value || today()));
    return fm.join("\n") + "\n# " + ($("title").value.trim() || "Untitled") + "\n\n" + $("body").value;
  }

  // ---- live preview: load the template once, then update it in place ----
  // never-lose-work: every edit is also mirrored to localStorage so a crash/refresh resumes it
  const AUTOSAVE = "cms_autosave_v1";
  let t, dirty = false;
  function schedule(){ dirty = true; updateWC(); clearTimeout(t); t = setTimeout(saveDraft, 550); }
  function saveDraft(){
    const saved = snapshot();
    try { sessionStorage.setItem("cms_draft", buildMarkdown()); } catch {}
    reloadPreview();
    if (!saved) $("status").textContent = 'Local autosave unavailable. Export .md to keep a copy.';
    return saved;
  }
  function snapshot(){
    const data = { loadedSlug, slugDirty, draft: $("draft").checked, body: $("body").value };
    fields.forEach(id => data[id] = $(id).value);
    try { localStorage.setItem(AUTOSAVE, JSON.stringify(data)); return true; } catch { return false; }
  }
  function clearAutosave(){ try { localStorage.removeItem(AUTOSAVE); } catch(e){} dirty = false; }
  function updateWC(){
    const words = ($("body").value.trim().match(/\S+/g) || []).length;
    $("wc").textContent = words ? `${words} words · ${Math.max(1, Math.ceil(words / 220))} min read` : "";
  }
  function reloadPreview(){
    if (!pv.getAttribute('src')) {
      pv.onload = () => { pv.dataset.ready = 'true'; reloadPreview(); };
      pv.src = "/blog-post.html?file=__draft&studio=1";
    } else if (pv.dataset.ready === 'true') {
      pv.contentWindow.postMessage({ type:'studio:draft', markdown:buildMarkdown(), theme:document.documentElement.dataset.theme }, location.origin);
    }
  }
  document.querySelector('[data-theme-toggle]').addEventListener('click', () => queueMicrotask(reloadPreview));

  fields.forEach(id => $(id).addEventListener("input", schedule));
  $("body").addEventListener("input", schedule);
  $("draft").addEventListener("change", schedule);
  $("title").addEventListener("input", () => { if (!slugDirty) $("slug").value = slugify($("title").value); });
  $("slug").addEventListener("input", () => { slugDirty = true; });
  $("previewBtn").addEventListener("click", saveDraft);

  // ---- toolbar snippets ----
  const SNIPPETS = {
    h2: "\n\n## Section heading\n\n",
    code: "\n\n```python\n# code here\n```\n\n",
    table: "\n\n| Column A | Column B |\n| --- | --- |\n| value | value |\n| value | value |\n\n",
    callout: "\n\n<aside>\n\n🔥 Something worth calling out. [Link it](https://example.com).\n\n</aside>\n\n",
    link: "[link text](https://)",
    quote: "\n\n> A line worth pulling out of the flow.\n\n",
  };
  function insertAtCursor(text){
    const ta = $("body"), s = ta.selectionStart, e = ta.selectionEnd;
    ta.value = ta.value.slice(0,s) + text + ta.value.slice(e);
    ta.focus(); ta.selectionStart = ta.selectionEnd = s + text.length;
    schedule();
  }
  document.querySelectorAll(".tool[data-snip]").forEach(b =>
    b.addEventListener("click", () => insertAtCursor(SNIPPETS[b.dataset.snip])));

  // ---- keyboard shortcuts: ⌘B bold · ⌘I italic · ⌘K link · ⌘S save draft locally ----
  function wrapSel(before, after){
    const ta = $("body"), s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e);
    ta.value = ta.value.slice(0, s) + before + sel + after + ta.value.slice(e);
    ta.focus();
    if (sel){ ta.selectionStart = s + before.length; ta.selectionEnd = e + before.length; }
    else ta.selectionStart = ta.selectionEnd = s + before.length;
    schedule();
  }
  $("body").addEventListener("keydown", e => {
    if (!(e.metaKey || e.ctrlKey)) return;
    const k = e.key.toLowerCase();
    if (k === "b"){ e.preventDefault(); wrapSel("**", "**"); }
    else if (k === "i"){ e.preventDefault(); wrapSel("*", "*"); }
    else if (k === "k"){ e.preventDefault(); wrapSel("[", "](https://)"); }
    else if (k === "s"){ e.preventDefault(); if (saveDraft()) $("status").textContent = "draft saved locally ✓"; }
  });

  // ---- media picker (shared: inline images + the cover field) ----
  let pickMode = "body";                      // "body" → insert markdown · "cover" → fill the cover field
  function useMedia(src){
    if (pickMode === "cover"){ $("cover").value = src; schedule(); }
    else {
      const name = src.split("/").pop().replace(/\.[^.]+$/,"").replace(/[-_]/g," ");
      insertAtCursor(`\n\n![${name}](${src})\n\n`);
    }
    $("picker").close();
  }
  async function openPicker(mode){
    pickMode = mode;
    const grid = $("pickGrid"); grid.innerHTML = "loading…";
    $("picker").showModal();
    let imgs = [];
    try {
      imgs = await api(IMAGES_URL);
      if (!Array.isArray(imgs) || imgs.some(src => typeof src !== 'string')) throw new Error('Couldn’t read the media library.');
    } catch(e){ grid.textContent = e.message; return; }
    grid.innerHTML = imgs.length ? "" : "no images found";
    imgs.forEach(src => {
      const isVid = /\.(mp4|webm|mov)$/i.test(src);
      const cell = document.createElement("button"); cell.className = "pick-cell"; cell.type = 'button';
      cell.innerHTML = isVid ? '<span class="thumb">▶ video</span>' : `<img class="thumb" src="${esc(src)}" alt="" loading="lazy">`;
      const name = document.createElement('span'); name.className = 'nm'; name.textContent = src.replace('/images/',''); cell.appendChild(name);
      cell.onclick = () => useMedia(src);
      grid.appendChild(cell);
    });
  }
  $("imgBtn").addEventListener("click", () => openPicker("body"));
  $("coverBtn").addEventListener("click", () => openPicker("cover"));
  $("picker").addEventListener("click", e => { if (e.target.id === "picker") e.target.close(); });
  $("pickClose").addEventListener("click", () => $("picker").close());
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if ($("modal").classList.contains("open")) return closeModal($("modalInput").hidden ? false : null);
    $("picker").close();
    $("loadDD").classList.remove("open");
  });

  // ---- upload from the Mac (native file picker → commit to /images) ----
  const fileToBase64 = file => new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(",")[1]);   // strip the data: prefix
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
  async function uploadFile(file, target){
    if (!file) return;
    if (!/^(image|video)\//.test(file.type) && !/\.(png|jpe?g|gif|webp|svg|mp4|webm|mov)$/i.test(file.name || "")){
      toast("Only images and videos.", true); return;
    }
    if (file.size > 25 * 1024 * 1024){ toast("That file is over 25 MB — compress it first.", true); return; }
    const prev = $("status").textContent;
    $("status").textContent = `uploading ${file.name || "image"}…`;
    try {
      const content = await fileToBase64(file);
      const name = file.name || `paste-${Date.now()}.png`;   // pasted screenshots often come in unnamed
      const r = await api(UPLOAD_URL, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, content }),
      });
      if (!r.ok) throw new Error(r.error || "upload failed");
      if ((target || "body") === "cover"){ $("cover").value = r.path; schedule(); }
      else {
        const alt = name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
        insertAtCursor(`\n\n![${alt}](${r.path})\n\n`);
      }
      $("picker").close();
      $("status").textContent = `added ${r.path} ✓`;
    } catch (err){ toast("Upload failed: " + err.message, true); $("status").textContent = prev; }
  }
  $("uploadBtn").addEventListener("click", () => $("fileInput").click());
  $("fileInput").addEventListener("change", async e => { await uploadFile(e.target.files[0], pickMode); e.target.value = ""; });

  // paste a screenshot (⌘V) or drag a file straight onto the editor → upload + insert
  $("body").addEventListener("paste", e => {
    const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith("image/"));
    if (item){ e.preventDefault(); uploadFile(item.getAsFile(), "body"); }
  });
  $("body").addEventListener("dragover", e => { e.preventDefault(); $("body").classList.add("drag"); });
  $("body").addEventListener("dragleave", () => $("body").classList.remove("drag"));
  $("body").addEventListener("drop", e => {
    e.preventDefault(); $("body").classList.remove("drag");
    const file = e.dataTransfer?.files?.[0]; if (file) uploadFile(file, "body");
  });

  // ---- find & replace (literal, case-sensitive) ----
  const countMatches = () => {
    const q = $("findIn").value;
    $("findCount").textContent = q ? `${$("body").value.split(q).length - 1} match(es)` : "";
  };
  $("findBtn").addEventListener("click", () => {
    const bar = $("findbar"); bar.hidden = !bar.hidden;
    if (!bar.hidden){ $("findIn").focus(); countMatches(); }
  });
  $("findClose").addEventListener("click", () => { $("findbar").hidden = true; });
  $("findIn").addEventListener("input", countMatches);
  $("replAll").addEventListener("click", () => {
    const q = $("findIn").value; if (!q) return;
    const n = $("body").value.split(q).length - 1;
    $("body").value = $("body").value.split(q).join($("replIn").value);
    countMatches(); schedule();
    $("status").textContent = `replaced ${n} occurrence(s)`;
  });

  // ---- export the current post as a .md file ----
  $("exportBtn").addEventListener("click", () => {
    const name = (slugify($("slug").value || $("title").value) || "post") + ".md";
    const url = URL.createObjectURL(new Blob([buildMarkdown()], { type: "text/markdown" }));
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  });

  // ---- insert a titled link from a pasted URL (title fetched server-side) ----
  $("urlBtn").addEventListener("click", async () => {
    const url = await promptT("Paste a URL — I'll fetch its title and insert a markdown link:", "https://…");
    if (!url) return;
    if (!/^https?:\/\//i.test(url)){ toast("Needs to start with http:// or https://", true); return; }
    $("status").textContent = "fetching title…";
    try {
      const r = await api(TITLE_URL + "?url=" + encodeURIComponent(url));
      const text = (r.ok && r.title) ? r.title : url;
      insertAtCursor(`[${text}](${url})`);
      $("status").textContent = r.title ? "link inserted ✓" : "inserted (no title found)";
    } catch (e){ insertAtCursor(`[${url}](${url})`); $("status").textContent = "inserted (title lookup failed)"; }
  });

  // ---- load existing posts (static files, works local + hosted) ----
  function splitFrontmatter(md){
    const fm = {}; const lines = md.split("\n"); let i = 0;
    for (; i < lines.length; i++){
      const m = lines[i].match(/^(title|subtitle|blurb|author|date|cover|draft)\s*:\s*(.+)$/i);
      if (m) fm[m[1].toLowerCase()] = m[2].trim();
      else break;
    }
    let body = lines.slice(i).join("\n").replace(/^\s*#\s+.*\n?/, "").replace(/^\n+/, "");
    return { fm, body };
  }
  async function loadPost(slug){
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Invalid post URL.');
    const response = await fetch("/posts/" + slug + ".md", { cache:"no-store" });
    if (!response.ok) throw new Error('Couldn’t load that post. Your draft has been kept.');
    const markdown = await response.text();
    const { fm, body } = splitFrontmatter(markdown);
    $("title").value = fm.title || ""; $("subtitle").value = fm.subtitle || "";
    $("blurb").value = fm.blurb || ""; $("author").value = fm.author || "Kaushal Choudhary";
    $("cover").value = fm.cover || "";
    $("draft").checked = /^(true|yes|1)$/i.test(fm.draft || "");
    $("date").value = fm.date || today(); $("slug").value = slug; $("body").value = body;
    slugDirty = true; loadedSlug = slug; $("deleteBtn").style.display = ""; setLoad(slug); saveDraft();
    dirty = false; updateWC();   // freshly loaded = clean
  }
  // ---- custom, themed post dropdown ----
  let POSTS = [], loadValue = "";
  function labelFor(slug){
    if (!slug) return "＋ New post";
    const p = POSTS.find(x => x.slug === slug);
    return "✎ " + (p ? p.title : slug);
  }
  function renderMenu(){
    const items = [{ slug:"", title:"＋ New post", draft:false }]
      .concat(POSTS.map(p => ({ slug:p.slug, title:"✎ " + p.title, draft:p.draft })));
    $("loadMenu").innerHTML = items.map(it =>
      `<button class="dd-item${it.slug === loadValue ? " sel" : ""}" data-slug="${esc(it.slug)}" type="button">${esc(it.title)}${it.draft ? '<span class="dtag">draft</span>' : ""}</button>`
    ).join("");
  }
  function setLoad(slug){ loadValue = slug; $("loadLabel").textContent = labelFor(slug); renderMenu(); }
  async function refreshList(){
    let files = [];
    try { files = await fetch("/posts/index.json", { cache:"no-store" }).then(r => r.json()); } catch(e){}
    if (!Array.isArray(files)) files = [];
    files = files.filter(f => typeof f === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(f));
    POSTS = await Promise.all(files.map(async f => {
      const slug = f.replace(/\.md$/, "");
      let title = slug, draft = false;
      try {
        const md = await fetch("/posts/" + f, { cache:"no-store" }).then(r => r.text());
        title = (md.match(/^title:\s*(.+)$/im) || [])[1] || slug;
        draft = /^(true|yes|1)$/i.test((md.match(/^draft:\s*(.+)$/im) || [])[1] || "");
      } catch(e){}
      return { slug, title, draft };
    }));
    setLoad(loadValue);
  }
  async function chooseLoad(slug){
    if (slug === loadValue && slug) return;                    // reselect same post → no-op
    if (dirty && !(await confirmT("You have unsaved changes.\nDiscard them and switch?", { okText:"Discard", danger:true }))) return;
    try { if (slug) await loadPost(slug); else newPost(); }
    catch(error) { $("status").textContent = error.message; toast(error.message, true); }
  }
  $("loadToggle").addEventListener("click", () => $("loadDD").classList.toggle("open"));
  $("loadMenu").addEventListener("click", e => {
    const b = e.target.closest(".dd-item"); if (!b) return;
    $("loadDD").classList.remove("open"); chooseLoad(b.dataset.slug);
  });
  document.addEventListener("click", e => { if (!$("loadDD").contains(e.target)) $("loadDD").classList.remove("open"); });
  function newPost(){
    fields.forEach(id => $(id).value = "");
    $("author").value = "Kaushal Choudhary"; $("date").value = today();
    $("body").value = ""; $("draft").checked = false; slugDirty = false; loadedSlug = "";
    $("deleteBtn").style.display = "none"; setLoad("");
    $("status").textContent = ""; clearAutosave(); saveDraft(); dirty = false; updateWC();
  }
  $("deleteBtn").addEventListener("click", async () => {
    if (!loadedSlug) return;
    if (!(await confirmT(`Delete "${$("title").value.trim() || loadedSlug}"?\nThis removes the post and its page — can't be undone.`, { okText:"Delete", danger:true }))) return;
    $("status").textContent = "deleting…";
    try {
      const res = await api(DELETE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: loadedSlug }) });
      if (res.ok) { $("status").textContent = "deleted ✓"; await refreshList(); newPost(); }
      else $("status").textContent = "error: " + (res.error || "failed");
    } catch (e) { $("status").textContent = "error: " + e.message; }
  });

  // ---- publish ----
  $("publishBtn").addEventListener("click", async () => {
    const slug = slugify($("slug").value || $("title").value);
    if (!$("title").value.trim()){ $("status").textContent = "need a title"; return; }
    if (!slug){ $("status").textContent = "need a slug"; return; }
    $("status").textContent = "publishing…";
    try {
      const res = await api(PUBLISH_URL, {
        method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ slug, markdown: buildMarkdown() })
      });
      if (res.ok){
        const tag = $("draft").checked ? " · draft (unlisted)" : "";
        $("status").innerHTML = LOCAL
          ? `saved${tag} → <a href="${esc(res.url)}" target="_blank" rel="noopener">${esc(res.url)}</a>`
          : `committed${tag} ✓ — live in ~1 min at <a href="${esc(res.url)}" target="_blank" rel="noopener">${esc(res.url)}</a>`;
        loadedSlug = slug; $("deleteBtn").style.display = ""; clearAutosave();
        await refreshList(); setLoad(slug);
      } else {
        $("status").textContent = "error: " + (res.error || "failed");
      }
    } catch(e){ $("status").textContent = "error: " + e.message; }
  });

  // resume the last editing session if the tab was closed/crashed mid-write
  function restoreAutosave(){
    let d; try { d = JSON.parse(localStorage.getItem(AUTOSAVE) || "null"); } catch(e){}
    if (!d || (!d.title && !d.body)) return;
    fields.forEach(id => { if (id in d) $(id).value = d[id]; });
    $("body").value = d.body || "";
    $("draft").checked = !!d.draft;
    slugDirty = !!d.slugDirty; loadedSlug = d.loadedSlug || "";
    if (loadedSlug) $("deleteBtn").style.display = "";
    setLoad(loadedSlug);
    dirty = true;
    updateWC();
    $("status").textContent = "↩ restored your last session";
  }
  addEventListener("beforeunload", e => { if (dirty){ e.preventDefault(); e.returnValue = ""; } });

  // ---- login gate ----
  async function boot(){ $("date").value = today(); await refreshList(); restoreAutosave(); saveDraft(); }
  async function gate(){
    if (LOCAL) return boot();                         // local dev is trusted
    let authed = false;
    try { authed = (await fetch("/api/session").then(r => r.json())).authed; } catch(e){}
    if (authed) return boot();
    $("login").classList.add("show"); $("loginPw").focus();
  }
  async function doLogin(){
    $("loginErr").textContent = "";
    try {
      const r = await fetch("/api/login", { method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ password: $("loginPw").value }) }).then(r => r.json());
      if (r.ok){ $("login").classList.remove("show"); boot(); }
      else $("loginErr").textContent = r.error || "wrong password";
    } catch(e){ $("loginErr").textContent = e.message; }
  }
  $("loginBtn").addEventListener("click", doLogin);
  $("loginPw").addEventListener("keydown", e => { if (e.key === "Enter") doLogin(); });

  gate();
