/* La Navaja – app de reservas (PWA sin dependencias)
   Los datos se guardan en el propio móvil (localStorage).
   Para usarla con varios clientes a la vez, conecta las funciones
   loadBookings/saveBookings a un backend (Firebase, Supabase, API propia...). */

// ---------- CONFIGURACIÓN (edita aquí tu barbería) ----------
const CONFIG = {
  nombre: "La Navaja",
  direccion: "C/ Mayor 12, Tu ciudad",
  telefono: "600 000 000",
  apertura: "10:00",
  cierre: "20:00",
  intervalo: 30,                // minutos entre huecos
  diasCerrado: [0],             // 0 = domingo, 1 = lunes...
  diasVisibles: 14,
  servicios: [
    { id: "corte",  nombre: "Corte de pelo",       min: 30, precio: 14, ico: "✂" },
    { id: "barba",  nombre: "Arreglo de barba",    min: 20, precio: 9,  ico: "🧔" },
    { id: "combo",  nombre: "Corte + barba",       min: 45, precio: 20, ico: "💈" },
    { id: "fade",   nombre: "Degradado (fade)",    min: 40, precio: 16, ico: "🪒" },
    { id: "nino",   nombre: "Corte infantil",      min: 25, precio: 11, ico: "👦" },
  ],
  barberos: [
    { id: "cualquiera", nombre: "Cualquiera", rol: "Primer hueco libre" },
    { id: "alex",  nombre: "Álex",  rol: "Degradados y diseño" },
    { id: "marco", nombre: "Marco", rol: "Barba clásica" },
    { id: "sara",  nombre: "Sara",  rol: "Cortes con tijera" },
  ],
};

// ---------- ESTADO ----------
const state = { tab: "reservar", step: 0, booking: {} };
const $view = document.getElementById("view");
const $title = document.getElementById("title");
const $step = document.getElementById("stepLabel");
const $back = document.getElementById("btnBack");

// ---------- ALMACENAMIENTO ----------
function loadBookings() {
  try { return JSON.parse(localStorage.getItem("citas") || "[]"); } catch { return []; }
}
function saveBookings(list) {
  try { localStorage.setItem("citas", JSON.stringify(list)); } catch {}
}
function loadUser() {
  try { return JSON.parse(localStorage.getItem("cliente") || "{}"); } catch { return {}; }
}
function saveUser(u) { try { localStorage.setItem("cliente", JSON.stringify(u)); } catch {} }

// ---------- UTILIDADES ----------
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toTime = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const fmtDate = s => new Date(s + "T00:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
const svc = id => CONFIG.servicios.find(s => s.id === id);
const barber = id => CONFIG.barberos.find(b => b.id === id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

function freeSlots(date, barberId, duration) {
  const taken = loadBookings().filter(b => b.fecha === date && b.estado !== "cancelada");
  const now = new Date();
  const isToday = date === ymd(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const barbers = barberId === "cualquiera" ? CONFIG.barberos.filter(b => b.id !== "cualquiera").map(b => b.id) : [barberId];
  const out = [];
  for (let m = toMin(CONFIG.apertura); m + duration <= toMin(CONFIG.cierre); m += CONFIG.intervalo) {
    if (isToday && m <= nowMin) { out.push({ t: toTime(m), free: false }); continue; }
    const free = barbers.find(bid => !taken.some(b => {
      if (b.barbero !== bid) return false;
      const s = toMin(b.hora), e = s + svc(b.servicio).min;
      return m < e && m + duration > s;
    }));
    out.push({ t: toTime(m), free: !!free, barber: free });
  }
  return out;
}

// ---------- PANTALLAS DE RESERVA ----------
const steps = [
  { title: "Elige servicio", render: stepService, ok: b => !!b.servicio },
  { title: "Elige barbero",  render: stepBarber,  ok: b => !!b.barbero },
  { title: "Día y hora",     render: stepDate,    ok: b => b.fecha && b.hora },
  { title: "Tus datos",      render: stepData,    ok: b => b.nombre && /^[0-9 +]{9,}$/.test(b.telefono || "") },
  { title: "Confirmar",      render: stepConfirm, ok: () => true },
];

function stepService(b) {
  return `
    <div class="hero"><h2>Reserva en 1 minuto</h2><p>Elige servicio, barbero y hora. Sin llamadas.</p></div>
    <div class="list">${CONFIG.servicios.map(s => `
      <button class="item ${b.servicio === s.id ? "selected" : ""}" data-set="servicio" data-val="${s.id}">
        <div class="ico">${s.ico}</div>
        <div class="body"><div class="name">${s.nombre}</div><div class="meta">${s.min} min</div></div>
        <div class="price">${s.precio} €</div>
      </button>`).join("")}</div>`;
}

function stepBarber(b) {
  return `<div class="list">${CONFIG.barberos.map(x => `
    <button class="item ${b.barbero === x.id ? "selected" : ""}" data-set="barbero" data-val="${x.id}">
      <div class="ico avatar">${x.id === "cualquiera" ? "★" : x.nombre[0]}</div>
      <div class="body"><div class="name">${x.nombre}</div><div class="meta">${x.rol}</div></div>
    </button>`).join("")}</div>`;
}

function stepDate(b) {
  const days = [];
  const d = new Date();
  for (let i = 0; i < CONFIG.diasVisibles; i++) {
    const x = new Date(d); x.setDate(d.getDate() + i);
    days.push(x);
  }
  if (!b.fecha) { const first = days.find(x => !CONFIG.diasCerrado.includes(x.getDay())); b.fecha = ymd(first); }
  const slots = freeSlots(b.fecha, b.barbero, svc(b.servicio).min);
  return `
    <div class="section-title">${new Date(b.fecha + "T00:00").toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</div>
    <div class="days">${days.map(x => `
      <button class="day ${ymd(x) === b.fecha ? "selected" : ""}" data-day="${ymd(x)}" ${CONFIG.diasCerrado.includes(x.getDay()) ? "disabled" : ""}>
        <small>${x.toLocaleDateString("es-ES", { weekday: "short" })}</small><b>${x.getDate()}</b>
      </button>`).join("")}</div>
    <div class="section-title">Horas disponibles</div>
    ${slots.some(s => s.free)
      ? `<div class="slots">${slots.map(s => `
          <button class="slot ${b.hora === s.t ? "selected" : ""}" data-slot="${s.t}" data-barber="${s.barber || ""}" ${s.free ? "" : "disabled"}>${s.t}</button>`).join("")}</div>`
      : `<div class="empty"><div class="big">😕</div>No quedan huecos este día.</div>`}`;
}

function stepData(b) {
  const u = loadUser();
  b.nombre ??= u.nombre || ""; b.telefono ??= u.telefono || "";
  return `
    <div class="field"><label for="fNombre">Nombre</label>
      <input id="fNombre" autocomplete="name" value="${esc(b.nombre)}" placeholder="Tu nombre"></div>
    <div class="field"><label for="fTel">Teléfono</label>
      <input id="fTel" type="tel" inputmode="tel" autocomplete="tel" value="${esc(b.telefono)}" placeholder="600 000 000"></div>
    <div class="field"><label for="fNota">Nota para el barbero (opcional)</label>
      <input id="fNota" value="${esc(b.nota || "")}" placeholder="Ej.: degradado bajo"></div>`;
}

function stepConfirm(b) {
  const s = svc(b.servicio);
  const asignado = b.barberoAsignado || b.barbero;
  return `
    <div class="summary">
      <div class="row"><span>Servicio</span><span>${s.nombre}</span></div>
      <div class="row"><span>Barbero</span><span>${barber(asignado).nombre}</span></div>
      <div class="row"><span>Día</span><span style="text-transform:capitalize">${fmtDate(b.fecha)}</span></div>
      <div class="row"><span>Hora</span><span>${b.hora}</span></div>
      <div class="row"><span>Duración</span><span>${s.min} min</span></div>
      <div class="row"><span>Cliente</span><span>${esc(b.nombre)}</span></div>
      <div class="row"><span>Total</span><span class="price">${s.precio} €</span></div>
    </div>
    <p style="color:var(--muted);font-size:13px;margin-top:14px">Pagas en la barbería. Puedes cancelar desde "Mis citas".</p>`;
}

// ---------- OTRAS PESTAÑAS ----------
function renderCitas() {
  const list = loadBookings().filter(b => b.estado !== "cancelada")
    .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const hoy = ymd(new Date());
  if (!list.length) return `<div class="empty"><div class="big">📅</div>Aún no tienes citas.</div>`;
  return `<div class="list">${list.map(b => {
    const s = svc(b.servicio); const pasada = b.fecha < hoy;
    return `<div class="item" style="flex-direction:column;align-items:stretch">
      <div style="display:flex;gap:14px;align-items:center">
        <div class="ico">${s.ico}</div>
        <div class="body"><div class="name">${s.nombre} · ${b.hora}</div>
          <div class="meta" style="text-transform:capitalize">${fmtDate(b.fecha)} · ${barber(b.barbero).nombre}</div></div>
        ${pasada ? "" : `<span class="badge">Confirmada</span>`}
      </div>
      ${pasada ? "" : `<button class="btn-ghost" data-cancel="${b.id}">Cancelar cita</button>`}
    </div>`;
  }).join("")}</div>`;
}

function renderInfo() {
  return `<div class="info">
    <div class="hero"><h2>${CONFIG.nombre}</h2><p>Barbería</p></div>
    <div class="summary">
      <div class="row"><span>Dirección</span><span>${CONFIG.direccion}</span></div>
      <div class="row"><span>Teléfono</span><span><a href="tel:${CONFIG.telefono.replace(/ /g, "")}">${CONFIG.telefono}</a></span></div>
      <div class="row"><span>Horario</span><span>${CONFIG.apertura} – ${CONFIG.cierre}</span></div>
      <div class="row"><span>Cerrado</span><span>Domingos</span></div>
    </div>
    <p>Instala la app: en Android, menú ⋮ → "Instalar aplicación". En iPhone, Compartir → "Añadir a pantalla de inicio".</p>
  </div>`;
}

// ---------- RENDER ----------
function render() {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === state.tab));
  if (state.tab === "citas") { $title.textContent = "Mis citas"; $step.textContent = ""; $back.classList.add("hidden"); $view.innerHTML = renderCitas(); return; }
  if (state.tab === "info")  { $title.textContent = "Información"; $step.textContent = ""; $back.classList.add("hidden"); $view.innerHTML = renderInfo(); return; }

  const st = steps[state.step];
  $title.textContent = state.step === 0 ? CONFIG.nombre : st.title;
  $step.textContent = `${state.step + 1}/${steps.length}`;
  $back.classList.toggle("hidden", state.step === 0);
  const last = state.step === steps.length - 1;
  $view.innerHTML = st.render(state.booking) +
    `<button class="cta" id="btnNext" ${st.ok(state.booking) ? "" : "disabled"}>${last ? "Confirmar reserva" : "Continuar"}</button>`;
  window.scrollTo(0, 0);
}

function refreshCTA() {
  const btn = document.getElementById("btnNext");
  if (btn) btn.disabled = !steps[state.step].ok(state.booking);
}

// ---------- EVENTOS ----------
document.addEventListener("click", e => {
  const el = e.target.closest("button"); if (!el) return;
  const b = state.booking;

  if (el.dataset.tab) { state.tab = el.dataset.tab; render(); return; }
  if (el.id === "btnBack") { state.step = Math.max(0, state.step - 1); render(); return; }

  if (el.dataset.set) {
    b[el.dataset.set] = el.dataset.val;
    b.hora = null; b.barberoAsignado = null;
    render(); return;
  }
  if (el.dataset.day) { b.fecha = el.dataset.day; b.hora = null; render(); return; }
  if (el.dataset.slot) { b.hora = el.dataset.slot; b.barberoAsignado = el.dataset.barber; render(); return; }

  if (el.dataset.cancel) {
    if (!confirm("¿Seguro que quieres cancelar esta cita?")) return;
    const list = loadBookings().map(x => x.id === el.dataset.cancel ? { ...x, estado: "cancelada" } : x);
    saveBookings(list); toast("Cita cancelada"); render(); return;
  }

  if (el.id === "btnNext") {
    if (state.step < steps.length - 1) { state.step++; render(); return; }
    // Confirmar
    const list = loadBookings();
    list.push({
      id: Date.now().toString(36),
      servicio: b.servicio, barbero: b.barberoAsignado || b.barbero,
      fecha: b.fecha, hora: b.hora, nombre: b.nombre, telefono: b.telefono, nota: b.nota || "",
      estado: "confirmada", creada: new Date().toISOString(),
    });
    saveBookings(list);
    saveUser({ nombre: b.nombre, telefono: b.telefono });
    state.booking = {}; state.step = 0; state.tab = "citas";
    toast("¡Cita reservada! ✂"); render();
  }
});

document.addEventListener("input", e => {
  const map = { fNombre: "nombre", fTel: "telefono", fNota: "nota" };
  if (map[e.target.id]) { state.booking[map[e.target.id]] = e.target.value.trim(); refreshCTA(); }
});

// ---------- PWA ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

render();
