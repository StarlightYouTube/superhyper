// admin-panel.js
// Requires: style.css + admin-panel.html

/* -------- storage keys & helpers -------- */
const APPS_KEY = "superhyper_apps";
const USER_KEY = "superhyper_user";
const BOT_ENDPOINT = "http://127.0.0.1:3000/status-update";

function loadApps(){ return JSON.parse(localStorage.getItem(APPS_KEY) || "[]"); }
function saveApps(v){ localStorage.setItem(APPS_KEY, JSON.stringify(v)); }

function getUser(){
  return JSON.parse(localStorage.getItem(USER_KEY) || '{"name":"Guest","role":"member","discordId":null,"email":null}');
}
function setUser(u){ localStorage.setItem(USER_KEY, JSON.stringify(u)); }

/* -------------- profile card & admin button -------------- */
function renderProfile(){
  const u = getUser();
  const roleLabel = u.role === "kingcat" ? "👑 King Cat" : (u.role === "staff" ? "🛡️ Staff Member" : "Member");
  document.getElementById("profile-card").innerHTML = `<strong>${u.name}</strong><br><span style="font-size:12px;color:#bcd">${roleLabel}</span>`;
  if(u.role === "staff" || u.role === "kingcat"){
    document.getElementById("admin-hidden-btn").style.display = "inline-block";
  }
}
renderProfile();
// ------------------------------
// EXPAND / COLLAPSE LOGIC
// ------------------------------
document.addEventListener("click", (e) => {
    const card = e.target.closest(".app-card");
    if (!card) return;

    // Don't toggle when clicking buttons
    if (e.target.closest(".app-actions")) return;

    const body = card.querySelector(".app-body");

    // toggle open state
    body.classList.toggle("open");

    if (body.classList.contains("open")) {
        body.style.maxHeight = body.scrollHeight + "px";
    } else {
        body.style.maxHeight = "0px";
    }
});

/* -------------- rendering apps -------------- */
const PAGE_SIZE = 6;
let currentPage = 1;
let currentSort = { field: "submitted", dir: "desc" };

function byFilter(apps, q, role, status){
  return apps.filter(a => {
    if(role && a.role !== role) return false;
    if(status && a.status !== status) return false;
    if(q){
      q = q.toLowerCase();
      if((a.name||"").toLowerCase().includes(q)) return true;
      if((a.discord||"").toLowerCase().includes(q)) return true;
      if((a.email||"").toLowerCase().includes(q)) return true;
      if((a.reason||"").toLowerCase().includes(q)) return true;
      return false;
    }
    return true;
  });
}

function sortApps(apps, sort){
  return apps.sort((a,b) => {
    let A = a[sort.field] || "";
    let B = b[sort.field] || "";
    if(sort.field === "submitted"){ A = new Date(A).getTime(); B = new Date(B).getTime(); }
    if(A === B) return 0;
    return (A > B ? 1 : -1) * (sort.dir === "asc" ? 1 : -1);
  });
}

function render(){
  const raw = loadApps();
  const q = document.getElementById("searchInput").value.trim();
  const role = document.getElementById("roleFilter").value;
  const status = document.getElementById("statusFilter").value;
  let apps = byFilter(raw, q, role, status);
  apps = sortApps(apps, currentSort);

  const total = apps.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if(currentPage > pages) currentPage = pages;

  const from = (currentPage - 1) * PAGE_SIZE;
  const pageItems = apps.slice(from, from + PAGE_SIZE);

  const area = document.getElementById("tableArea");
  area.innerHTML = "";
  const tpl = document.getElementById("card-template");

  pageItems.forEach(app => {
    const el = tpl.content.cloneNode(true);
    const card = el.querySelector(".app-card");
    el.querySelector(".title").textContent = `${app.name} — ${app.role}`;
    el.querySelector(".meta").textContent = `${app.discord || app.email || "No contact"} • ${new Date(app.submitted).toLocaleString()} • ${app.status}`;

    const answers = el.querySelector(".answers");
    answers.innerHTML = `
      <div><strong>Discord:</strong> ${app.discord || "—"}</div>
      <div><strong>Email:</strong> ${app.email || "—"}</div>
      <div><strong>Reason:</strong><br>${escapeHtml(app.reason || "")}</div>
    `;

    // actions
    const acceptBtn = el.querySelector(".accept");
    const denyBtn = el.querySelector(".deny");
    const delBtn = el.querySelector(".del");
    const copyBtn = el.querySelector(".copy");

    acceptBtn.onclick = () => updateStatus(app.id, "Approved");
    denyBtn.onclick = () => updateStatus(app.id, "Denied");
    delBtn.onclick = () => { if(confirm("Delete app?")) deleteApp(app.id); };
    copyBtn.onclick = () => { navigator.clipboard.writeText(app.discord || ""); showTinyNotice("Discord copied"); };

    // toggle open
    card.querySelector(".app-top").addEventListener("click", () => {
      card.classList.toggle("open");
    });

    area.appendChild(el);
  });

  renderPagination(pages);
}

function renderPagination(pages){
  const p = document.getElementById("pagination");
  p.innerHTML = "";
  for(let i=1;i<=pages;i++){
    const btn = document.createElement("button");
    btn.textContent = i;
    if(i===currentPage) btn.classList.add("active");
    btn.onclick = () => { currentPage = i; render(); };
    p.appendChild(btn);
  }
}

/* ---------- helpers ---------- */
function escapeHtml(s){ return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }

function deleteApp(id){
  let apps = loadApps();
  apps = apps.filter(a=>a.id !== id);
  saveApps(apps);
  render();
  showTinyNotice("Deleted");
}

async function updateStatus(id, status){
  // update locally
  const apps = loadApps();
  const idx = apps.findIndex(a=>a.id===id);
  if(idx === -1) return alert("Not found");
  apps[idx].status = status;
  apps[idx].reviewedAt = new Date().toISOString();
  saveApps(apps);
  render();

  // notify the bot server so it can DM/email the applicant
  const payload = {
    id: apps[idx].id,
    status,
    app: apps[idx],
    notify: {
      discordId: apps[idx].discordId || null,  // optional: store discord user id
      discordTag: apps[idx].discord || null,
      email: apps[idx].email || null
    },
    webhook: localStorage.getItem("superhyper_notify_webhook") || null
  };

  try {
    await fetch(BOT_ENDPOINT, {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify(payload)
    });
    showTinyNotice("Notified applicant");
  } catch (e){
    console.error(e);
    showTinyNotice("Notify failed (check bot)", true);
  }
}

/* small notification in bottom-right */
function showTinyNotice(text, isError=false){
  const n = document.createElement("div");
  n.className = "tiny-notice";
  n.style.position = "fixed";
  n.style.right = "18px";
  n.style.bottom = "18px";
  n.style.padding = "10px 14px";
  n.style.borderRadius = "10px";
  n.style.background = isError ? "rgba(200,40,40,0.95)" : "rgba(10,10,10,0.9)";
  n.style.color = "#fff"; n.style.zIndex = 9999; n.style.boxShadow = "0 8px 30px rgba(0,0,0,0.6)";
  n.textContent = text;
  document.body.appendChild(n);
  setTimeout(()=> n.style.opacity = "0", 2500);
  setTimeout(()=> n.remove(), 3000);
}

/* ---------- initial wiring ---------- */
document.getElementById("refreshBtn").onclick = ()=>render();
document.getElementById("searchInput").oninput = ()=>{ currentPage=1; render(); };
document.getElementById("roleFilter").onchange = ()=>{ currentPage=1; render(); };
document.getElementById("statusFilter").onchange = ()=>{ currentPage=1; render(); };

render();

/* Helper to allow admin-panel to receive webhook url from admin console (optional) */
(function loadWebhookSetting(){
  const w = localStorage.getItem("superhyper_notify_webhook");
  if(!w){
    // you can set via console: localStorage.setItem('superhyper_notify_webhook','https://discord.com/api/webhooks/...')
  }
})();

/* tiny util to create demo data if none exists for testing */
if(!loadApps().length){
  saveApps([
    { id: 1, name: "Star", discord: "Star#0001", discordId: null, email: "star@example.com", role: "Staff", reason: "I moderate daily", submitted: new Date().toISOString(), status:"Pending" },
    { id: 2, name: "Alice", discord: "Alice#1234", discordId: null, email: "alice@mail.com", role: "GiveawayManager", reason: "I help new players", submitted: new Date().toISOString(), status:"Pending" }
  ]);
  render();
}
