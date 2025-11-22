// apply.js - Shared site logic for Staff Application + Admin
(() => {
  // --- Config / defaults ---
  const STORAGE_KEY = "superhyper_apps";
  const CONFIG_KEY  = "superhyper_config"; // webhook url, ranks etc
  const PAGE_SIZE = 6;

  function loadConfig(){
    return JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
  }
  function saveConfig(c){ localStorage.setItem(CONFIG_KEY, JSON.stringify(c)); }

  // --- persistence ---
  function loadApps(){ return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  function saveApps(a){ localStorage.setItem(STORAGE_KEY, JSON.stringify(a)); }

  // --- helper show toast ---
  function toast(text, time=2500){
    let t = document.getElementById("__sh_toast");
    if(!t){
      t = document.createElement("div"); t.id="__sh_toast"; t.className="toast"; document.body.appendChild(t);
    }
    t.textContent = text; t.classList.add("show");
    clearTimeout(t._to); t._to = setTimeout(()=> t.classList.remove("show"), time);
  }

  // --- Webhook posting (if configured) ---
  async function postWebhook(payload){
    const cfg = loadConfig();
    const url = cfg.discord_webhook;
    if(!url) return false;
    try{
      // simple embed format
      await fetch(url, {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify(payload)
      });
      return true;
    }catch(e){
      console.warn("Webhook fail", e);
      return false;
    }
  }

  // --- create new application (from staff-apply.html) ---
  const form = document.getElementById("staffForm");
  if(form){
    form.addEventListener("submit", async (ev)=>{
      ev.preventDefault();
      const apps = loadApps();
      const isDiscord = !!form.discord && form.discord.value.includes("#"); // naive
      const app = {
        id: Date.now(),
        name: form.name.value || "Unknown",
        discord: form.discord.value || "",
        role: form.role.value || "Member",
        rank: form.rank ? form.rank.value : "Member",
        answer: form.answer.value || "",
        status: "Pending",
        origin: isDiscord ? "discord" : "website",
        submitted: new Date().toISOString()
      };
      apps.unshift(app);
      saveApps(apps);

      // send webhook (embed)
      const webhookPayload = {
        username: "SuperHyper Apps",
        embeds: [{
          title: "New Staff Application",
          color: 3447003,
          fields: [
            {name:"Name", value: app.name, inline:true},
            {name:"Discord", value: app.discord || "—", inline:true},
            {name:"Role", value: app.role, inline:true},
            {name:"Origin", value: app.origin, inline:true},
            {name:"Answer", value: app.answer.substring(0,1024)}
          ],
          timestamp: app.submitted
        }]
      };
      await postWebhook(webhookPayload);

      form.reset();
      const msg = document.getElementById("submittedMessage");
      if(msg) msg.style.display = "block";
      toast("Application submitted — thank you!");
    });
  }

  // --- Admin page rendering / search / pagination / sort ---
  const adminList = document.getElementById("applications");
  if(adminList){
    // UI elements that may exist
    const searchEl = document.createElement("input");
    searchEl.type="search"; searchEl.placeholder="Search name / discord…";
    searchEl.style.minWidth="220px";

    const sortSel = document.createElement("select");
    ["Newest","Oldest","Status"].forEach(o=>{
      const opt=document.createElement("option"); opt.value=o; opt.textContent=o; sortSel.appendChild(opt);
    });

    const pageInfo = document.createElement("div");
    pageInfo.style.color="white";

    const cfgButton = document.createElement("button");
    cfgButton.textContent="Webhook / Config";
    cfgButton.className="btn";
    cfgButton.onclick = ()=> openConfigModal();

    const controlsWrap = document.createElement("div"); controlsWrap.className="controls";
    controlsWrap.appendChild(searchEl); controlsWrap.appendChild(sortSel); controlsWrap.appendChild(cfgButton); controlsWrap.appendChild(pageInfo);

    adminList.parentNode.insertBefore(controlsWrap, adminList);

    // hidden admin navbar button (only visible for staff/kingcat)
    const nav = document.querySelector("header.nav nav");
    if(nav){
      const adminBtn = document.createElement("a");
      adminBtn.href="#";
      adminBtn.textContent="Admin Panel (hidden)";
      adminBtn.className="nav-admin-hidden";
      adminBtn.id="__nav_admin_hidden";
      adminBtn.onclick = (e)=>{ e.preventDefault(); window.location.href="admin.html"; };
      nav.appendChild(adminBtn);
      // check currentUser role (from localStorage) to show
      const cur = JSON.parse(localStorage.getItem("superhyper_user") || '{}');
      if(cur && (cur.role==="staff" || cur.name==="king cat" || cur.role==="king cat")) adminBtn.classList.add("show");
    }

    // pagination state
    let page = 1;
    function renderAdmin(){
      const all = loadApps();
      // search
      const q = (searchEl.value||"").toLowerCase().trim();
      let filtered = all.filter(a=>{
        if(!q) return true;
        return (a.name||"").toLowerCase().includes(q) || (a.discord||"").toLowerCase().includes(q) || (a.role||"").toLowerCase().includes(q)
      });
      // sort
      const sortv = sortSel.value;
      if(sortv==="Newest") filtered.sort((a,b)=>b.id - a.id);
      if(sortv==="Oldest") filtered.sort((a,b)=>a.id - b.id);
      if(sortv==="Status") filtered.sort((a,b)=> (a.status||"").localeCompare(b.status||""));

      const total = filtered.length;
      const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if(page>pages) page = pages;

      const start = (page-1)*PAGE_SIZE, end = start + PAGE_SIZE;
      const chunk = filtered.slice(start,end);

      adminList.innerHTML = "";
      if(!chunk.length){
        adminList.innerHTML = `<div class="card"><p>No applications found.</p></div>`;
      } else {
        chunk.forEach(app => {
          const div = document.createElement("div"); div.className="card";
          div.innerHTML = `
            <h3>${escapeHtml(app.name||"—")} <span style="font-size:12px;color:var(--muted)">• ${escapeHtml(app.discord||"—")}</span></h3>
            <p><strong>Role:</strong> ${escapeHtml(app.role||"—")} • <strong>Rank:</strong> ${escapeHtml(app.rank||"—")}</p>
            <p>${escapeHtml(app.answer||"—")}</p>
            <p><strong>Submitted:</strong> ${new Date(app.submitted).toLocaleString()}</p>
            <p>Status: <span class="status ${app.status.toLowerCase()}">${app.status}</span></p>
          `;
          // actions container
          const actions = document.createElement("div"); actions.className="actions";
          const approve = document.createElement("button"); approve.textContent="Approve";
          approve.onclick = ()=> updateStatus(app.id,"Approved");
          const deny = document.createElement("button"); deny.textContent="Deny";
          deny.onclick = ()=> updateStatus(app.id,"Denied");
          const del = document.createElement("button"); del.textContent="Delete"; del.className="danger";
          del.onclick = ()=> { if(confirm("Delete this application?")) { deleteApp(app.id); } };

          // send DM (for discord origin) / email (for website origin)
          const sendDM = document.createElement("button"); sendDM.textContent="Send DM (Webhook)";
          sendDM.onclick = ()=> sendDMOrEmail(app);
          const emailBtn = document.createElement("button"); emailBtn.textContent="Email Applicant";
          emailBtn.onclick = ()=> {
            const subject = encodeURIComponent(`Application update — ${app.status}`);
            const body = encodeURIComponent(`Hello ${app.name},\n\nYour application status: ${app.status}\n\nRegards,\nSuperHyper`);
            window.location.href = `mailto:${app.email||""}?subject=${subject}&body=${body}`;
          };

          actions.appendChild(approve); actions.appendChild(deny); actions.appendChild(del);
          actions.appendChild(sendDM); actions.appendChild(emailBtn);

          div.appendChild(actions);
          adminList.appendChild(div);
        });
      }

      // paginator UI
      const pag = document.querySelector(".paginator");
      if(pag) pag.remove();

      const paginator = document.createElement("div"); paginator.className="paginator";
      const prev = document.createElement("button"); prev.textContent="◀ Prev"; prev.onclick = ()=>{ if(page>1){ page--; renderAdmin(); } };
      const next = document.createElement("button"); next.textContent="Next ▶"; next.onclick = ()=>{ if(page<pages){ page++; renderAdmin(); } };
      const info = document.createElement("div"); info.textContent = `Page ${page} / ${pages} • ${total} apps`;
      paginator.appendChild(prev); paginator.appendChild(info); paginator.appendChild(next);
      adminList.appendChild(paginator);
      pageInfo.textContent = `Showing ${start+1}-${Math.min(end,total)} of ${total}`;

    } // renderAdmin end

    // wire up search/sort to render
    searchEl.addEventListener("input", ()=>{ page=1; renderAdmin(); });
    sortSel.addEventListener("change", ()=>{ page=1; renderAdmin(); });

    // initial render
    renderAdmin();

    // expose some functions globally for inline buttons
    window.setStatus = function(id, st){ updateStatus(id,st); }
    window.deleteApp = function(id){ deleteApp(id); }

    // update status (approve/deny)
    async function updateStatus(id, status){
      const apps = loadApps();
      const idx = apps.findIndex(a=>a.id===id);
      if(idx===-1) return;
      apps[idx].status = status;
      saveApps(apps);
      renderAdmin();
      toast("Status updated");

      // post webhook about update
      await postWebhook({
        username:"SuperHyper Apps",
        embeds:[{title:`Application ${status}`,color: status==="Approved"?3066993:15158332,
          fields:[
            {name:"Name",value:apps[idx].name,inline:true},
            {name:"Discord",value:apps[idx].discord||"—",inline:true},
            {name:"Status",value:status,inline:true},
            {name:"Origin",value:apps[idx].origin||"website",inline:true},
            {name:"ID",value:String(apps[idx].id),inline:true}
          ],
          timestamp:new Date().toISOString()
        }]
      });

      // attempt automatic DM: since static site cannot DM directly, attach a small note for admins:
      // we provide webhook post; you can create a bot that listens in the webhook channel and DMs the discord user by username#discrim or ID.
    }

    // delete
    function deleteApp(id){
      let apps = loadApps(); apps = apps.filter(a=>a.id!==id); saveApps(apps); renderAdmin(); toast("Deleted.");
    }

    // send DM or email helper
    async function sendDMOrEmail(app){
      const cfg = loadConfig();
      // If webhook exists, post a message instructing staff (can be processed by bot)
      const ok = await postWebhook({
        username:"SuperHyper Apps",
        content: `Action required: update for applicant **${app.name}** (${app.discord||"—"})\nStatus: ${app.status}\nID: ${app.id}`
      });
      if(ok){
        toast("Webhook posted (bot can DM from there)");
      } else {
        // fallback to mailto
        const subject = encodeURIComponent(`Application update — ${app.status}`);
        const body = encodeURIComponent(`Hello ${app.name},\n\nYour application status: ${app.status}\n\nRegards,\nSuperHyper`);
        window.location.href = `mailto:${app.email||""}?subject=${subject}&body=${body}`;
      }
    }

    // escape helper
    function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]); }

    // config modal (basic)
    function openConfigModal(){
      const cfg = loadConfig();
      const current = cfg.discord_webhook || "";
      const url = prompt("Discord webhook URL (posts new apps/updates). Leave blank to disable.", current);
      if(url !== null){
        cfg.discord_webhook = url.trim() || "";
        saveConfig(cfg);
        toast("Saved webhook config");
      }
    }
  } // adminList block end

  // --- small: expose user-badge builder for pages ---
  window.renderUserBadge = function mountUserBadge(elSelector){
    const root = document.querySelector(elSelector);
    if(!root) return;
    // user info stored in localStorage key 'superhyper_user'
    const u = JSON.parse(localStorage.getItem('superhyper_user') || '{}');
    // default (if not set)
    if(!u.name){
      u.name = "Guest"; u.role = "member";
      localStorage.setItem('superhyper_user', JSON.stringify(u));
    }
    const badge = document.createElement("div"); badge.className="user-badge";
    const left = document.createElement("div"); left.innerHTML = `<div style="font-weight:800">${escapeHtml(u.name)}</div><div class="role">${escapeHtml(u.role)}</div>`;
    badge.appendChild(left);
    root.appendChild(badge);
  };

  // --- expose signup / quick set user (dev) ---
  window.setLocalUser = function(name, role){
    localStorage.setItem('superhyper_user', JSON.stringify({name, role}));
    toast("Local user set");
    location.reload();
  };

})();
