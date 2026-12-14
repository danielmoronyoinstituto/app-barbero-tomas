/* La Navaja – app de reservas para barbería (PWA)
   - Con firebase-config.js rellenado: cuentas reales (Firebase Auth) y reservas
     compartidas entre todos los clientes (Firestore).
   - Sin configurar: MODO DEMO, todo se guarda en este dispositivo. */

// ================= CONFIGURACIÓN DE LA BARBERÍA =================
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
    { id: "corte", nombre: "Corte de pelo",    min: 30, precio: 14, ico: "✂" },
    { id: "barba", nombre: "Arreglo de barba", min: 20, precio: 9,  ico: "🧔" },
    { id: "combo", nombre: "Corte + barba",    min: 45, precio: 20, ico: "💈" },
    { id: "fade",  nombre: "Degradado (fade)", min: 40, precio: 16, ico: "🪒" },
    { id: "nino",  nombre: "Corte infantil",   min: 25, precio: 11, ico: "👦" },
  ],
  barberos: [
    { id: "cualquiera", nombre: "Cualquiera", rol: "Primer hueco libre" },
    { id: "alex",  nombre: "Álex",  rol: "Degradados y diseño" },
    { id: "marco", nombre: "Marco", rol: "Barba clásica" },
    { id: "sara",  nombre: "Sara",  rol: "Cortes con tijera" },
  ],
  // Solo para el MODO DEMO: cuenta de la barbería para ver la agenda
  adminDemo: { email: "admin@lanavaja.es", pass: "admin123" },
};
const FIREBASE_VERSION = "10.12.2";

// ================= UTILIDADES =================
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toTime = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const fmtDate = s => new Date(s + "T00:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
const svc = id => CONFIG.servicios.find(s => s.id === id) || { nombre: id, min: CONFIG.intervalo, precio: 0, ico: "✂" };
const barber = id => CONFIG.barberos.find(b => b.id === id) || { nombre: id };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const blocksFor = (inicio, dur) => { const out = []; for (let m = inicio; m < inicio + dur; m += CONFIG.intervalo) out.push(m); return out; };
const fail = code => { const e = new Error(code); e.code = code; throw e; };
const loading = `<div class="empty"><div class="spinner"></div></div>`;

function loadScript(src) {
  return new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s);
  });
}

function toast(msg, tipo = "ok") {
  const t = document.getElementById("toast");
  t.textContent = msg; t.className = `toast show ${tipo}`;
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600);
}

function authMsg(e) {
  const c = (e && e.code) || "";
  return ({
    "auth/invalid-credential": "Email o contraseña incorrectos",
    "auth/invalid-login-credentials": "Email o contraseña incorrectos",
    "auth/wrong-password": "Email o contraseña incorrectos",
    "auth/user-not-found": "Email o contraseña incorrectos",
    "auth/email-already-in-use": "Ya existe una cuenta con ese email",
    "auth/weak-password": "La contraseña es demasiado débil",
    "auth/invalid-email": "El email no es válido",
    "auth/too-many-requests": "Demasiados intentos. Espera unos minutos",
    "auth/network-request-failed": "Sin conexión. Revisa tu internet",
    "ocupado": "Ese hueco se acaba de ocupar. Elige otra hora",
  })[c] || "No se pudo completar. Inténtalo de nuevo";
}

// ================= BACKEND: MODO DEMO (local) =================
function crearApiLocal() {
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const hash = async s => {
    try {
      const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("navaja:" + s));
      return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
    } catch { return "h" + [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); }
  };
  const users = () => get("demo_usuarios", {});
  const toUser = u => u && { uid: u.uid, email: u.email, nombre: u.nombre, telefono: u.telefono,
    verificado: true, admin: u.email === CONFIG.adminDemo.email };
  const sesion = () => { try { return localStorage.getItem("demo_sesion") || sessionStorage.getItem("demo_sesion"); } catch { return null; } };
  const guardarSesion = (email, recordar) => {
    try { (recordar ? localStorage : sessionStorage).setItem("demo_sesion", email); } catch {}
  };
  const borrarSesion = () => { try { localStorage.removeItem("demo_sesion"); sessionStorage.removeItem("demo_sesion"); } catch {} };
  let listener = null, current = null;
  const emit = () => listener && listener(current);

  return {
    modo: "demo",
    async init() {
      const us = users();
      if (!us[CONFIG.adminDemo.email]) {
        us[CONFIG.adminDemo.email] = { uid: "admin", email: CONFIG.adminDemo.email, nombre: CONFIG.nombre,
          telefono: CONFIG.telefono, hash: await hash(CONFIG.adminDemo.pass) };
        set("demo_usuarios", us);
      }
      const s = sesion();
      current = s && users()[s] ? toUser(users()[s]) : null;
    },
    onAuthChange(cb) { listener = cb; emit(); },
    async login(email, pass, recordar) {
      const u = users()[email];
      if (!u || u.hash !== await hash(pass)) fail("auth/invalid-credential");
      guardarSesion(email, recordar); current = toUser(u); emit();
    },
    async register({ nombre, telefono, email, pass }) {
      const us = users();
      if (us[email]) fail("auth/email-already-in-use");
      us[email] = { uid: "u" + Date.now().toString(36), email, nombre, telefono, hash: await hash(pass) };
      set("demo_usuarios", us); guardarSesion(email, true); current = toUser(us[email]); emit();
    },
    async reset() { /* En modo demo no se envían emails */ },
    async resendVerification() {},
    async reloadUser() { emit(); },
    async logout() { borrarSesion(); current = null; emit(); },
    async takenBlocks(fecha) { return get("demo_huecos", []).filter(h => h.fecha === fecha); },
    async createBooking(b) {
      const hs = get("demo_huecos", []);
      const blocks = blocksFor(toMin(b.hora), svc(b.servicio).min);
      if (blocks.some(m => hs.some(h => h.fecha === b.fecha && h.barbero === b.barbero && h.min === m))) fail("ocupado");
      const id = "r" + Date.now().toString(36);
      blocks.forEach(m => hs.push({ fecha: b.fecha, barbero: b.barbero, min: m, reserva: id, uid: current.uid }));
      set("demo_huecos", hs);
      const rs = get("demo_reservas", []);
      rs.push({ ...b, id, uid: current.uid, email: current.email, estado: "confirmada", creada: new Date().toISOString() });
      set("demo_reservas", rs);
    },
    async myBookings() { return get("demo_reservas", []).filter(r => r.uid === current.uid); },
    async dayBookings(fecha) { return get("demo_reservas", []).filter(r => r.fecha === fecha); },
    async setEstado(r, estado) {
      set("demo_reservas", get("demo_reservas", []).map(x => x.id === r.id ? { ...x, estado } : x));
      if (estado === "cancelada") set("demo_huecos", get("demo_huecos", []).filter(h => h.reserva !== r.id));
    },
  };
}

// ================= BACKEND: FIREBASE =================
function crearApiFirebase() {
  firebase.initializeApp(window.FIREBASE_CONFIG);
  const auth = firebase.auth(), db = firebase.firestore();
  auth.languageCode = "es";
  let listener = null, current = null;

  const load = async u => {
    if (!u) return null;
    const [p, a] = await Promise.all([
      db.doc(`usuarios/${u.uid}`).get().catch(() => null),
      db.doc(`admins/${u.uid}`).get().catch(() => null),
    ]);
    return { uid: u.uid, email: u.email, verificado: u.emailVerified,
      ...(p && p.exists ? p.data() : {}), admin: !!(a && a.exists) };
  };
  const emit = async () => { current = await load(auth.currentUser); listener && listener(current); };

  return {
    modo: "firebase",
    async init() {
      await new Promise(ok => { const off = auth.onAuthStateChanged(() => { off(); ok(); }); });
      current = await load(auth.currentUser);
      let first = true;
      auth.onAuthStateChanged(() => { if (first) { first = false; return; } emit(); });
    },
    onAuthChange(cb) { listener = cb; cb(current); },
    async login(email, pass, recordar) {
      const P = firebase.auth.Auth.Persistence;
      await auth.setPersistence(recordar ? P.LOCAL : P.SESSION);
      await auth.signInWithEmailAndPassword(email, pass);
    },
    async register({ nombre, telefono, email, pass }) {
      const c = await auth.createUserWithEmailAndPassword(email, pass);
      await db.doc(`usuarios/${c.user.uid}`).set({ nombre, telefono, email });
      c.user.sendEmailVerification().catch(() => {});
      await emit();
    },
    async reset(email) {
      try { await auth.sendPasswordResetEmail(email); }
      catch (e) { if (e.code !== "auth/user-not-found") throw e; } // no revelamos si la cuenta existe
    },
    resendVerification: () => auth.currentUser.sendEmailVerification(),
    async reloadUser() { await auth.currentUser.reload(); await emit(); },
    logout: () => auth.signOut(),
    async takenBlocks(fecha) {
      const s = await db.collection("huecos").where("fecha", "==", fecha).get();
      return s.docs.map(d => d.data());
    },
    async createBooking(b) {
      const ref = db.collection("reservas").doc();
      const blocks = blocksFor(toMin(b.hora), svc(b.servicio).min);
      const refs = blocks.map(m => db.doc(`huecos/${b.fecha}_${b.barbero}_${m}`));
      // Transacción: si otro cliente ha cogido el hueco a la vez, falla y no se duplica
      await db.runTransaction(async t => {
        for (const r of refs) if ((await t.get(r)).exists) fail("ocupado");
        t.set(ref, { ...b, uid: current.uid, email: current.email, estado: "confirmada",
          huecos: refs.map(r => r.id), creada: firebase.firestore.FieldValue.serverTimestamp() });
        refs.forEach((r, i) => t.set(r, { fecha: b.fecha, barbero: b.barbero, min: blocks[i], reserva: ref.id, uid: current.uid }));
      });
    },
    async myBookings() {
      const s = await db.collection("reservas").where("uid", "==", current.uid).get();
      return s.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    async dayBookings(fecha) {
      const s = await db.collection("reservas").where("fecha", "==", fecha).get();
      return s.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    async setEstado(r, estado) {
      const batch = db.batch();
      batch.update(db.doc(`reservas/${r.id}`), { estado });
      if (estado === "cancelada") (r.huecos || []).forEach(h => batch.delete(db.doc(`huecos/${h}`)));
      await batch.commit();
    },
  };
}

// ================= ESTADO =================
let api = null;
let renderToken = 0;
const state = { user: null, tab: "reservar", step: 0, booking: {}, authMode: "login",
  taken: {}, citas: [], agenda: [], agendaFecha: ymd(new Date()) };
const $view = document.getElementById("view");
const $title = document.getElementById("title");
const $step = document.getElementById("stepLabel");
const $back = document.getElementById("btnBack");
const $tabbar = document.getElementById("tabbar");

// ================= VALIDACIÓN DE FORMULARIOS =================
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const V = {
  email: v => !v ? "El email es obligatorio" : !EMAIL_RE.test(v) ? "Introduce un email válido (ej.: nombre@correo.com)" : "",
  pass: v => !v ? "La contraseña es obligatoria" : v.length < 6 ? "Mínimo 6 caracteres" : "",
  nombre: v => !v ? "El nombre es obligatorio" : v.length < 2 ? "Nombre demasiado corto" : "",
  tel: v => !v ? "El teléfono es obligatorio" : !/^\+?[0-9 ]{9,15}$/.test(v) ? "Teléfono no válido (9 cifras)" : "",
};

function setFieldState(input, errEl, msg, show) {
  show = !!show;
  errEl.textContent = show ? msg : "";
  input.classList.toggle("invalid", show && !!msg);
  input.classList.toggle("valid", !msg && !!input.value);
  input.setAttribute("aria-invalid", show && !!msg ? "true" : "false");
}

function bindForm(formId, validators, onSubmit) {
  const f = document.getElementById(formId);
  const btn = f.querySelector("[type=submit]");
  const msgEl = f.querySelector(".form-msg");
  const val = id => document.getElementById(id).value.trim();
  const touched = {};
  const errorOf = id => validators[id](val(id), val);
  const check = () => {
    let ok = true;
    for (const id in validators) {
      const msg = errorOf(id);
      setFieldState(document.getElementById(id), document.getElementById("e-" + id), msg, touched[id]);
      if (msg) ok = false;
    }
    btn.disabled = !ok; return ok;
  };
  for (const id in validators) {
    const i = document.getElementById(id);
    i.addEventListener("input", check);
    i.addEventListener("blur", () => { touched[id] = true; check(); });
  }
  f.addEventListener("submit", async e => {
    e.preventDefault();
    Object.keys(validators).forEach(id => touched[id] = true);
    if (!check()) { document.getElementById(Object.keys(validators).find(errorOf)).focus(); return; }
    msgEl.textContent = ""; msgEl.className = "form-msg";
    const txt = btn.textContent; btn.disabled = true; btn.textContent = "Un momento…";
    try { await onSubmit(val, msgEl); }
    catch (err) { msgEl.textContent = authMsg(err); msgEl.classList.add("err"); }
    finally { if (document.body.contains(btn)) { btn.textContent = txt; check(); } }
  });
  check();
}

const field = (id, label, type, ph, ac, extra = "") => `
  <div class="field">
    <label for="${id}">${label} <span class="req">*</span></label>
    ${type === "password"
      ? `<div class="pass-wrap"><input id="${id}" type="password" autocomplete="${ac}" placeholder="${ph}" required aria-describedby="e-${id}">
         <button type="button" class="eye" data-eye="${id}" aria-label="Mostrar contraseña">👁</button></div>`
      : `<input id="${id}" type="${type}" ${extra} autocomplete="${ac}" placeholder="${ph}" required aria-describedby="e-${id}">`}
    <small class="error" id="e-${id}" role="alert"></small>
  </div>`;

// ================= PANTALLAS DE ACCESO =================
function renderAuth() {
  const demo = api.modo === "demo" ? `
    <div class="banner demo">🧪 <b>Modo demo:</b> los datos se guardan solo en este dispositivo.
      Cuenta de la barbería: ${CONFIG.adminDemo.email} / ${CONFIG.adminDemo.pass}</div>` : "";
  const head = (t, s) => `<div class="logo">💈</div><h2>${t}</h2><p class="sub">${s}</p>`;

  if (state.authMode === "registro") return `
    <form class="login" id="authForm" novalidate>
      ${head("Crear cuenta", "Regístrate para reservar en segundos")}
      ${field("rNombre", "Nombre", "text", "Tu nombre", "name")}
      ${field("rTel", "Teléfono", "tel", "600 000 000", "tel", 'inputmode="tel"')}
      ${field("rEmail", "Email", "email", "nombre@correo.com", "email", 'inputmode="email"')}
      ${field("rPass", "Contraseña", "password", "Mínimo 6 caracteres", "new-password")}
      ${field("rPass2", "Repite la contraseña", "password", "Vuelve a escribirla", "new-password")}
      <p class="form-msg" role="status"></p>
      <button type="submit" class="cta-login">Crear cuenta</button>
      <p class="links">¿Ya tienes cuenta? <button type="button" data-auth="login">Inicia sesión</button></p>
      <p class="sub small">* Campos obligatorios</p>
    </form>`;

  if (state.authMode === "recuperar") return `
    <form class="login" id="authForm" novalidate>
      ${head("Recuperar contraseña", "Te enviaremos un enlace para crear una nueva")}
      ${field("pEmail", "Email", "email", "nombre@correo.com", "email", 'inputmode="email"')}
      <p class="form-msg" role="status"></p>
      <button type="submit" class="cta-login">Enviar enlace</button>
      <p class="links"><button type="button" data-auth="login">‹ Volver a iniciar sesión</button></p>
    </form>`;

  return `
    <form class="login" id="authForm" novalidate>
      ${head(`Bienvenido a ${CONFIG.nombre}`, "Inicia sesión para reservar tu cita")}
      ${demo}
      ${field("lEmail", "Email", "email", "nombre@correo.com", "email", 'inputmode="email"')}
      ${field("lPass", "Contraseña", "password", "Mínimo 6 caracteres", "current-password")}
      <div class="between">
        <label class="remember"><input type="checkbox" id="lRemember" checked> Recordarme</label>
        <button type="button" class="link" data-auth="recuperar">¿Olvidaste tu contraseña?</button>
      </div>
      <p class="form-msg" role="status"></p>
      <button type="submit" class="cta-login">Iniciar sesión</button>
      <p class="links">¿No tienes cuenta? <button type="button" data-auth="registro">Regístrate</button></p>
      <p class="sub small">* Campos obligatorios</p>
    </form>`;
}

function bindAuth() {
  if (state.authMode === "registro") {
    bindForm("authForm", {
      rNombre: V.nombre, rTel: V.tel, rEmail: V.email, rPass: V.pass,
      rPass2: (v, val) => !v ? "Repite la contraseña" : v !== val("rPass") ? "Las contraseñas no coinciden" : "",
    }, async val => {
      await api.register({ nombre: val("rNombre"), telefono: val("rTel"),
        email: val("rEmail").toLowerCase(), pass: document.getElementById("rPass").value });
      toast("¡Cuenta creada!");
    });
  } else if (state.authMode === "recuperar") {
    bindForm("authForm", { pEmail: V.email }, async (val, msg) => {
      await api.reset(val("pEmail").toLowerCase());
      msg.className = "form-msg ok";
      msg.textContent = api.modo === "demo"
        ? "En modo demo no se envían emails. Con Firebase configurado llegará un enlace al correo."
        : "Si hay una cuenta con ese email, te hemos enviado un enlace. Revisa también la carpeta de spam.";
    });
  } else {
    bindForm("authForm", { lEmail: V.email, lPass: V.pass }, async val => {
      await api.login(val("lEmail").toLowerCase(), document.getElementById("lPass").value,
        document.getElementById("lRemember").checked);
      toast("¡Hola! Sesión iniciada");
    });
  }
  const first = document.querySelector("#authForm input");
  if (first) first.focus();
}

// ================= HUECOS LIBRES =================
function freeSlots(fecha, barberId, dur) {
  const taken = new Set((state.taken[fecha] || []).map(h => `${h.barbero}_${h.min}`));
  const now = new Date(), isToday = fecha === ymd(now), nowMin = now.getHours() * 60 + now.getMinutes();
  const ids = barberId === "cualquiera" ? CONFIG.barberos.filter(b => b.id !== "cualquiera").map(b => b.id) : [barberId];
  const out = [];
  for (let m = toMin(CONFIG.apertura); m + dur <= toMin(CONFIG.cierre); m += CONFIG.intervalo) {
    if (isToday && m <= nowMin) { out.push({ t: toTime(m), free: false }); continue; }
    const libre = ids.find(id => blocksFor(m, dur).every(x => !taken.has(`${id}_${x}`)));
    out.push({ t: toTime(m), free: !!libre, barber: libre });
  }
  return out;
}

function diasVisibles() {
  const d = new Date(), out = [];
  for (let i = 0; i < CONFIG.diasVisibles; i++) { const x = new Date(d); x.setDate(d.getDate() + i); out.push(x); }
  return out;
}

const daysRow = (sel, attr) => `<div class="days">${diasVisibles().map(x => `
  <button class="day ${ymd(x) === sel ? "selected" : ""}" ${attr}="${ymd(x)}" ${CONFIG.diasCerrado.includes(x.getDay()) ? "disabled" : ""}>
    <small>${x.toLocaleDateString("es-ES", { weekday: "short" })}</small><b>${x.getDate()}</b>
  </button>`).join("")}</div>`;

// ================= PASOS DE RESERVA =================
const steps = [
  { title: "Elige servicio", render: stepService, ok: b => !!b.servicio },
  { title: "Elige barbero",  render: stepBarber,  ok: b => !!b.barbero },
  { title: "Día y hora",     render: stepDate,    ok: b => b.fecha && b.hora },
  { title: "Tus datos",      render: stepData,    ok: b => !V.nombre(b.nombre || "") && !V.tel(b.telefono || "") },
  { title: "Confirmar",      render: stepConfirm, ok: () => true },
];

function bannerVerificacion() {
  const u = state.user;
  if (api.modo !== "firebase" || u.verificado) return "";
  return `<div class="banner">📧 Confirma tu email: te enviamos un enlace a <b>${esc(u.email)}</b>.
    <div class="banner-actions"><button data-act="reenviar">Reenviar</button><button data-act="verificado">Ya lo he confirmado</button></div></div>`;
}

function stepService(b) {
  return `${bannerVerificacion()}
    <div class="hero"><h2>Hola${state.user.nombre ? ", " + esc(state.user.nombre.split(" ")[0]) : ""} 👋</h2><p>Elige servicio, barbero y hora. Sin llamadas.</p></div>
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
  const slots = freeSlots(b.fecha, b.barbero, svc(b.servicio).min);
  return `
    <div class="section-title">${new Date(b.fecha + "T00:00").toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</div>
    ${daysRow(b.fecha, "data-day")}
    <div class="section-title">Horas disponibles</div>
    ${slots.some(s => s.free)
      ? `<div class="slots">${slots.map(s => `
          <button class="slot ${b.hora === s.t ? "selected" : ""}" data-slot="${s.t}" data-barber="${s.barber || ""}" ${s.free ? "" : "disabled"}>${s.t}</button>`).join("")}</div>`
      : `<div class="empty"><div class="big">😕</div>No quedan huecos este día.</div>`}`;
}

function stepData(b) {
  b.nombre ??= state.user.nombre || "";
  b.telefono ??= state.user.telefono || "";
  return `
    <div class="field"><label for="fNombre">Nombre <span class="req">*</span></label>
      <input id="fNombre" autocomplete="name" value="${esc(b.nombre)}" placeholder="Tu nombre"></div>
    <div class="field"><label for="fTel">Teléfono <span class="req">*</span></label>
      <input id="fTel" type="tel" inputmode="tel" autocomplete="tel" value="${esc(b.telefono)}" placeholder="600 000 000"></div>
    <div class="field"><label for="fNota">Nota para el barbero (opcional)</label>
      <input id="fNota" value="${esc(b.nota || "")}" placeholder="Ej.: degradado bajo"></div>`;
}

function stepConfirm(b) {
  const s = svc(b.servicio);
  return `
    <div class="summary">
      <div class="row"><span>Servicio</span><span>${s.nombre}</span></div>
      <div class="row"><span>Barbero</span><span>${barber(b.barberoAsignado || b.barbero).nombre}</span></div>
      <div class="row"><span>Día</span><span class="cap">${fmtDate(b.fecha)}</span></div>
      <div class="row"><span>Hora</span><span>${b.hora}</span></div>
      <div class="row"><span>Duración</span><span>${s.min} min</span></div>
      <div class="row"><span>Cliente</span><span>${esc(b.nombre)}</span></div>
      <div class="row"><span>Total</span><span class="price">${s.precio} €</span></div>
    </div>
    <p class="hint">Pagas en la barbería. Puedes cancelar desde "Mis citas".</p>`;
}

// ================= MIS CITAS =================
const ESTADOS = { confirmada: "Confirmada", completada: "Completada", "no-show": "No vino", cancelada: "Cancelada" };
const badge = e => `<span class="badge ${e}">${ESTADOS[e] || e}</span>`;

function renderCitas(list) {
  if (!list) return `<div class="empty"><div class="big">📡</div>No se pudieron cargar tus citas.</div>`;
  const hoy = ymd(new Date());
  const ord = (a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora);
  const prox = list.filter(b => b.estado === "confirmada" && b.fecha >= hoy).sort(ord);
  const hist = list.filter(b => !(b.estado === "confirmada" && b.fecha >= hoy)).sort(ord).reverse().slice(0, 10);
  const card = (b, cancelable) => {
    const s = svc(b.servicio);
    return `<div class="item col">
      <div class="item-row">
        <div class="ico">${s.ico}</div>
        <div class="body"><div class="name">${s.nombre} · ${b.hora}</div>
          <div class="meta cap">${fmtDate(b.fecha)} · ${barber(b.barbero).nombre}</div></div>
        ${badge(b.estado === "confirmada" && b.fecha < hoy ? "completada" : b.estado)}
      </div>
      ${cancelable ? `<button class="btn-ghost" data-cancel="${b.id}">Cancelar cita</button>` : ""}
    </div>`;
  };
  if (!prox.length && !hist.length) return `<div class="empty"><div class="big">📅</div>Aún no tienes citas.<br><button class="link" data-tab="reservar">Reservar ahora</button></div>`;
  return `
    <div class="section-title">Próximas</div>
    ${prox.length ? `<div class="list">${prox.map(b => card(b, true)).join("")}</div>` : `<p class="hint">No tienes citas próximas.</p>`}
    ${hist.length ? `<div class="section-title">Historial</div><div class="list">${hist.map(b => card(b, false)).join("")}</div>` : ""}`;
}

// ================= AGENDA (BARBERÍA) =================
function renderAgenda(list) {
  const rows = (list || []).filter(r => r.estado !== "cancelada").sort((a, b) => a.hora.localeCompare(b.hora));
  const total = rows.filter(r => r.estado !== "no-show").reduce((t, r) => t + svc(r.servicio).precio, 0);
  return `
    ${daysRow(state.agendaFecha, "data-aday")}
    <div class="stats">
      <div><b>${rows.length}</b><small>citas</small></div>
      <div><b>${total} €</b><small>previsto</small></div>
    </div>
    ${!list ? `<div class="empty">No se pudo cargar la agenda.</div>`
      : !rows.length ? `<div class="empty"><div class="big">🪑</div>Sin citas este día.</div>`
      : `<div class="list">${rows.map(r => `
        <div class="item col">
          <div class="item-row">
            <div class="ico hour">${r.hora}</div>
            <div class="body">
              <div class="name">${esc(r.nombre)}</div>
              <div class="meta">${svc(r.servicio).nombre} · ${barber(r.barbero).nombre}</div>
              <div class="meta"><a href="tel:${esc(String(r.telefono).replace(/ /g, ""))}">📞 ${esc(r.telefono)}</a></div>
              ${r.nota ? `<div class="meta">📝 ${esc(r.nota)}</div>` : ""}
            </div>
            ${badge(r.estado)}
          </div>
          ${r.estado === "confirmada" ? `<div class="actions">
            <button data-estado="completada" data-id="${r.id}">✓ Atendido</button>
            <button data-estado="no-show" data-id="${r.id}">✗ No vino</button>
            <button class="danger" data-estado="cancelada" data-id="${r.id}">Cancelar</button>
          </div>` : ""}
        </div>`).join("")}</div>`}`;
}

// ================= INFO =================
function renderInfo() {
  const u = state.user;
  return `<div class="info">
    <div class="hero"><h2>${CONFIG.nombre}</h2><p>Barbería</p></div>
    <div class="summary">
      <div class="row"><span>Dirección</span><span>${CONFIG.direccion}</span></div>
      <div class="row"><span>Teléfono</span><span><a href="tel:${CONFIG.telefono.replace(/ /g, "")}">${CONFIG.telefono}</a></span></div>
      <div class="row"><span>Horario</span><span>${CONFIG.apertura} – ${CONFIG.cierre}</span></div>
      <div class="row"><span>Cerrado</span><span>Domingos</span></div>
    </div>
    <div class="section-title">Tu cuenta</div>
    <div class="summary">
      <div class="row"><span>Nombre</span><span>${esc(u.nombre || "—")}</span></div>
      <div class="row"><span>Email</span><span>${esc(u.email)}</span></div>
      ${u.admin ? `<div class="row"><span>Rol</span><span>Barbería (admin)</span></div>` : ""}
    </div>
    <button class="btn-ghost" id="btnLogout">Cerrar sesión</button>
    <p>Instala la app: en Android, menú ⋮ → "Instalar aplicación". En iPhone, Compartir → "Añadir a pantalla de inicio".</p>
    ${api.modo === "demo" ? `<p class="hint">🧪 Modo demo: los datos solo están en este dispositivo.</p>` : ""}
  </div>`;
}

// ================= RENDER =================
function renderTabs() {
  const tabs = [["reservar", "✂", "Reservar"], ["citas", "📅", "Mis citas"]];
  if (state.user.admin) tabs.push(["agenda", "🗓", "Agenda"]);
  tabs.push(["info", "ℹ", "Info"]);
  $tabbar.innerHTML = tabs.map(([id, i, t]) =>
    `<button class="tab ${state.tab === id ? "active" : ""}" data-tab="${id}"><span>${i}</span>${t}</button>`).join("");
}

function header(title, step = "", back = false) {
  $title.textContent = title; $step.textContent = step; $back.classList.toggle("hidden", !back);
}

async function render() {
  const token = ++renderToken;
  const logged = !!state.user;
  $tabbar.classList.toggle("hidden", !logged);
  document.querySelector(".topbar").classList.toggle("hidden", !logged);
  if (!logged) { $view.innerHTML = renderAuth(); bindAuth(); return; }
  renderTabs();
  window.scrollTo(0, 0);

  if (state.tab === "citas") {
    header("Mis citas"); $view.innerHTML = loading;
    state.citas = await api.myBookings().catch(() => null);
    if (token === renderToken) $view.innerHTML = renderCitas(state.citas);
    return;
  }
  if (state.tab === "agenda") {
    header("Agenda"); $view.innerHTML = loading;
    state.agenda = await api.dayBookings(state.agendaFecha).catch(() => null);
    if (token === renderToken) $view.innerHTML = renderAgenda(state.agenda);
    return;
  }
  if (state.tab === "info") { header("Información"); $view.innerHTML = renderInfo(); return; }

  const b = state.booking, st = steps[state.step];
  header(state.step === 0 ? CONFIG.nombre : st.title, `${state.step + 1}/${steps.length}`, state.step > 0);
  if (state.step === 2) {
    if (!b.fecha) {
      const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
      const ultimo = toMin(CONFIG.cierre) - svc(b.servicio).min;
      b.fecha = ymd(diasVisibles().find(x => !CONFIG.diasCerrado.includes(x.getDay())
        && !(ymd(x) === ymd(now) && nowMin >= ultimo)));
    }
    if (!state.taken[b.fecha]) {
      $view.innerHTML = loading;
      try { state.taken[b.fecha] = await api.takenBlocks(b.fecha); }
      catch { if (token === renderToken) $view.innerHTML = `<div class="empty"><div class="big">📡</div>No se pudieron cargar los horarios.</div>`; return; }
      if (token !== renderToken) return;
    }
  }
  const last = state.step === steps.length - 1;
  $view.innerHTML = st.render(b) +
    `<button class="cta" id="btnNext" ${st.ok(b) ? "" : "disabled"}>${last ? "Confirmar reserva" : "Continuar"}</button>`;
}

function refreshCTA() {
  const btn = document.getElementById("btnNext");
  if (btn) btn.disabled = !steps[state.step].ok(state.booking);
}

async function confirmar(btn) {
  const b = state.booking;
  btn.disabled = true; btn.textContent = "Reservando…";
  try {
    await api.createBooking({ servicio: b.servicio, barbero: b.barberoAsignado || b.barbero,
      fecha: b.fecha, hora: b.hora, nombre: b.nombre, telefono: b.telefono, nota: b.nota || "" });
    state.booking = {}; state.step = 0; state.taken = {}; state.tab = "citas";
    toast("¡Cita reservada! ✂"); render();
  } catch (e) {
    toast(authMsg(e), "err");
    if (e.code === "ocupado") { delete state.taken[b.fecha]; b.hora = null; state.step = 2; render(); }
    else { btn.disabled = false; btn.textContent = "Confirmar reserva"; }
  }
}

// ================= EVENTOS =================
document.addEventListener("click", async e => {
  const el = e.target.closest("button"); if (!el) return;
  const b = state.booking;

  if (el.dataset.eye) { const i = document.getElementById(el.dataset.eye); i.type = i.type === "password" ? "text" : "password"; return; }
  if (el.dataset.auth) { state.authMode = el.dataset.auth; render(); return; }
  if (el.closest("form")) return;

  if (el.dataset.tab) { state.tab = el.dataset.tab; render(); return; }
  if (el.id === "btnBack") { state.step = Math.max(0, state.step - 1); render(); return; }
  if (el.id === "btnLogout") { if (confirm("¿Cerrar sesión?")) { state.authMode = "login"; await api.logout(); } return; }

  if (el.dataset.act === "reenviar") {
    try { await api.resendVerification(); toast("Email reenviado"); } catch (err) { toast(authMsg(err), "err"); }
    return;
  }
  if (el.dataset.act === "verificado") {
    await api.reloadUser().catch(() => {});
    if (!state.user.verificado) toast("Aún no aparece confirmado. Abre el enlace del email.", "err");
    return;
  }

  if (el.dataset.set) { b[el.dataset.set] = el.dataset.val; b.hora = null; b.barberoAsignado = null; render(); return; }
  if (el.dataset.day) { b.fecha = el.dataset.day; b.hora = null; render(); return; }
  if (el.dataset.slot) {
    b.hora = el.dataset.slot; b.barberoAsignado = el.dataset.barber;
    document.querySelectorAll(".slot.selected").forEach(s => s.classList.remove("selected"));
    el.classList.add("selected"); refreshCTA(); return;
  }

  if (el.dataset.cancel) {
    const r = (state.citas || []).find(x => x.id === el.dataset.cancel);
    if (!r || !confirm("¿Seguro que quieres cancelar esta cita?")) return;
    try { await api.setEstado(r, "cancelada"); toast("Cita cancelada"); render(); }
    catch (err) { toast(authMsg(err), "err"); }
    return;
  }

  if (el.dataset.aday) { state.agendaFecha = el.dataset.aday; render(); return; }
  if (el.dataset.estado) {
    const r = (state.agenda || []).find(x => x.id === el.dataset.id);
    if (!r) return;
    if (el.dataset.estado === "cancelada" && !confirm(`¿Cancelar la cita de ${r.nombre} a las ${r.hora}?`)) return;
    try { await api.setEstado(r, el.dataset.estado); toast("Agenda actualizada"); render(); }
    catch (err) { toast(authMsg(err), "err"); }
    return;
  }

  if (el.id === "btnNext") {
    if (state.step < steps.length - 1) { state.step++; render(); return; }
    confirmar(el);
  }
});

document.addEventListener("input", e => {
  const map = { fNombre: "nombre", fTel: "telefono", fNota: "nota" };
  if (map[e.target.id]) { state.booking[map[e.target.id]] = e.target.value.trim(); refreshCTA(); }
});

// ================= ARRANQUE =================
(async () => {
  $view.innerHTML = loading;
  const cfg = window.FIREBASE_CONFIG;
  const configurado = cfg && cfg.apiKey && !String(cfg.apiKey).startsWith("TU_");
  try {
    if (configurado) {
      for (const m of ["app", "auth", "firestore"])
        await loadScript(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-${m}-compat.js`);
      api = crearApiFirebase();
    } else {
      api = crearApiLocal();
    }
    await api.init();
  } catch {
    $view.innerHTML = `<div class="empty"><div class="big">📡</div>No se pudo conectar con el servidor.<br>Revisa tu conexión y vuelve a abrir la app.</div>`;
    return;
  }
  api.onAuthChange(u => {
    const prev = state.user;
    state.user = u;
    if (!u || !prev || prev.uid !== u.uid) {
      Object.assign(state, { tab: "reservar", step: 0, booking: {}, taken: {} });
    }
    render();
  });
})();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
