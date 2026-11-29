const escapeText = value => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
async function loadBlog(){
    const list=document.getElementById('post-list');
    let files=[];
    try{
      const response = await fetch('/posts/index.json',{cache:'no-store'});
      if (!response.ok) throw new Error('Unavailable');
      files=await response.json();
      if (!Array.isArray(files)) throw new Error('Invalid index');
      files=files.filter(file => typeof file === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(file));
    }
    catch(e){ list.innerHTML='<div class="tx-empty" role="alert">Couldn’t load the articles. Please refresh to try again.</div>'; return; }
    list.innerHTML='';
    let totalWords=0, totalMins=0; const dates=[];
    for(let idx=0;idx<files.length;idx++){
      const file=files[idx]; let md;
      try{
        const response = await fetch('/posts/'+file,{cache:'no-store'});
        if(!response.ok) continue;
        md=await response.text();
      }catch{ continue; }
      if (/^draft:\s*(true|yes|1)\s*$/mi.test(md)) continue;
      const title=md.match(/^title:\s*(.+)$/mi)?.[1]?.trim()||'Untitled';
      const subtitle=md.match(/^subtitle:\s*(.+)$/mi)?.[1]?.trim()||'';
      const date=md.match(/^date:\s*(.+)$/mi)?.[1]?.trim()||'';
      const body=md.replace(/^(title:.*\n|subtitle:.*\n|author:.*\n|date:.*\n)+/i,'');
      const words=body.split(/\s+/).filter(Boolean).length, mins=Math.max(1,Math.round(words/220));
      totalWords+=words; totalMins+=mins; if(date)dates.push(date);
      const id=String(list.children.length+1).padStart(2,'0');
      const card=document.createElement('a');
      card.className='tx-card';
      card.href=`/blog/${file.replace(/\.md$/,'')}/`;
      card.dataset.search=(title+' '+subtitle).toLowerCase();
      card.innerHTML=`
        <div class="tx-meta"><span class="id">${id}</span><span>${escapeText(date)||'—'}</span><span class="pill">${mins} min read</span></div>
        <h2 class="tx-title">${escapeText(title)}</h2>
        ${subtitle?`<p class="tx-sub">${escapeText(subtitle)}</p>`:''}
        <div class="tx-cta">read post</div>`;
      list.appendChild(card);
    }
    const lastDate=dates.sort().reverse()[0]||'—';
    document.getElementById('dt-count').textContent=list.children.length;
    document.getElementById('dt-words').textContent=totalWords.toLocaleString();
    document.getElementById('dt-mins').textContent=totalMins;
    document.getElementById('dt-last').textContent=lastDate;
    if (!list.children.length) list.innerHTML='<div class="tx-empty">No articles available yet.</div>';
    const input=document.getElementById('grep');
    input.addEventListener('input',e=>{ const q=e.target.value.trim().toLowerCase(); let visible=0;
      document.querySelectorAll('.tx-card').forEach(c=>{ const m=!q||c.dataset.search.includes(q); c.classList.toggle('tx-hidden',!m); if(m)visible++; });
      let empty=list.querySelector('.tx-empty');
      if(visible===0){ if(!empty){ empty=document.createElement('div'); empty.className='tx-empty'; empty.textContent='no posts match'; list.appendChild(empty); } }
      else if(empty) empty.remove(); });
    input.addEventListener('keydown',e=>{ if(e.key==='Escape'){ input.value=''; input.dispatchEvent(new Event('input')); input.blur(); } });
    document.addEventListener('keydown',e=>{ if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!document.activeElement.isContentEditable){ e.preventDefault(); input.focus(); } });
  }
  loadBlog();
