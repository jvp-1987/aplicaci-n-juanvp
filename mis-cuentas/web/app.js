import * as L from "./logica.js";

const CLAVE = "mis-cuentas:v1";
const CLAVE_TIP = "mis-cuentas:tip-instalar";

// ---------- estado y almacenamiento ----------

function leer(clave) {
  try { return localStorage.getItem(clave); } catch { return null; }
}
function escribir(clave, valor) {
  try { localStorage.setItem(clave, valor); return true; } catch { return false; }
}

function cargar() {
  const crudo = leer(CLAVE);
  if (!crudo) return [];
  try {
    return L.validarRespaldo(JSON.parse(crudo));
  } catch {
    escribir(CLAVE + ":corrupto", crudo); // no perder lo que había
    return [];
  }
}

let pagos = cargar();
let vista = "resumen";
let filtro = "Todos";
let busqueda = "";
let temporizadorAviso = 0;

function persistir() {
  if (!escribir(CLAVE, JSON.stringify(pagos))) {
    avisar("No se pudo guardar en este navegador. Exporta un respaldo.");
  }
}

// ---------- utilidades ----------

const $ = (sel, raiz = document) => raiz.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const hoy = () => L.hoyISO();
const porId = (id) => pagos.find((p) => p.id === id);
const enModoApp = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function avisar(texto, deshacer) {
  const el = $("#aviso");
  el.innerHTML = `${esc(texto)}${deshacer ? '<button type="button" data-accion="deshacer-aviso">Deshacer</button>' : ""}`;
  el.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { el.hidden = true; deshacerPendiente = null; }, 6000);
  deshacerPendiente = deshacer ?? null;
}
let deshacerPendiente = null;

const icono = {
  alerta: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18h.01"/></svg>',
};

// ---------- piezas ----------

function chip(p, h) {
  const e = L.estado(p, h);
  const clase = e.dias < 0 ? "vencido" : e.dias === 0 ? "hoy" : "";
  return `<span class="chip ${clase}">${esc(e.etiqueta)}</span>`;
}

function fila(p, h, conOpciones) {
  const e = L.estado(p, h);
  const clase = e.dias < 0 ? "vencido" : e.dias === 0 ? "hoy" : p.tipo === "Suscripción" ? "suscripcion" : "servicio";
  const detalle = e.dias < 0
    ? `${esc(p.tipo)} · venció el ${L.fechaCorta(p.vencimiento)}`
    : `${esc(p.tipo)} · ${L.fechaCorta(p.vencimiento)}`;
  const opciones = conOpciones ? `
    <details class="mas">
      <summary>Opciones de ${esc(p.nombre)}</summary>
      <div class="cuerpo">
        ${p.notas ? `<p class="det" style="margin:0">${esc(p.notas)}</p>` : ""}
        <div class="det">${esc(p.frecuencia)} · aviso: ${esc(p.aviso)} · ${p.historial.length} pago(s) registrado(s)</div>
        <div class="linea">
          <div class="campo">
            <label for="m-${esc(p.id)}">Monto (CLP)</label>
            <input id="m-${esc(p.id)}" type="text" inputmode="numeric" value="${p.monto}">
          </div>
          <button type="button" class="btn" data-accion="monto" data-id="${esc(p.id)}">Guardar monto</button>
        </div>
        <div class="botones">
          <button type="button" class="btn" data-accion="deshacer" data-id="${esc(p.id)}" ${p.historial.length ? "" : "disabled"}>Deshacer último pago</button>
          <button type="button" class="btn peligro" data-accion="eliminar" data-id="${esc(p.id)}">Eliminar</button>
        </div>
      </div>
    </details>` : "";
  return `
    <div class="fila">
      <div class="ini ${clase}" aria-hidden="true">${esc(p.nombre.charAt(0).toUpperCase())}</div>
      <div><div class="nom">${esc(p.nombre)}</div><div class="det">${detalle}</div></div>
      <div class="monto">${L.clp(p.monto)}</div>
      <div class="accion">
        ${chip(p, h)}
        <button type="button" class="btn" data-accion="pagar" data-id="${esc(p.id)}" aria-label="Marcar ${esc(p.nombre)} como pagado">Marcar pagado</button>
      </div>
      ${opciones}
    </div>`;
}

function consejoInstalar() {
  if (enModoApp() || leer(CLAVE_TIP) === "no") return "";
  return `
    <div class="tarjeta pad" style="display:flex;flex-direction:column;gap:8px">
      <strong>Instálala en tu celular</strong>
      <span class="det">Así abre como una app y tus datos no se borran. En iPhone: Compartir → Agregar a pantalla de inicio. En Android: menú ⋮ → Instalar app.</span>
      <div><button type="button" class="link" data-accion="cerrar-tip">Entendido</button></div>
    </div>`;
}

function vacio() {
  return `
    <div class="tarjeta vacio">
      <strong>Aún no tienes pagos registrados</strong>
      <span>Agrega tu primera suscripción o cuenta, o carga datos de ejemplo para ver cómo funciona.</span>
      <button type="button" class="btn primario ancho" data-ir="agregar">Agregar mi primer pago</button>
      <button type="button" class="btn ancho" data-accion="ejemplo">Cargar datos de ejemplo</button>
    </div>`;
}

// ---------- vistas ----------

function vistaResumen() {
  const h = hoy();
  if (!pagos.length) {
    return `<div><h1>Resumen</h1><p class="sub">${L.nombreMes(h)}</p></div>${vacio()}${consejoInstalar()}`;
  }
  const r = L.resumenMes(pagos, h);
  const al = L.alertas(pagos, h);
  const sus = L.suscripcionesAnual(pagos);
  const prox = L.proximos(pagos, h, 7);
  const avisar_ = L.porAvisar(pagos, h).filter((p) => p.vencimiento !== h);

  const partes = [];
  if (al.vencidos.length) partes.push(`${al.vencidos.length} vencida(s): ${al.vencidos.map((p) => esc(p.nombre)).join(", ")}`);
  if (al.hoy.length) partes.push(`${al.hoy.length} vence(n) hoy: ${al.hoy.map((p) => esc(p.nombre)).join(", ")}`);
  const banner = partes.length
    ? `<div class="alerta" role="status">${icono.alerta}<span><strong>Atención:</strong> ${partes.join(" · ")}</span></div>` : "";
  const proximos = avisar_.length
    ? `<div class="alerta" role="status" style="background:var(--acento-suave);border-color:var(--acento);color:var(--acento-oscuro)"><span><strong>Se acerca:</strong> ${avisar_.map((p) => `${esc(p.nombre)} (${esc(L.estado(p, h).etiqueta.toLowerCase())})`).join(", ")}</span></div>` : "";

  const maximo = r.porNombre.length ? r.porNombre[0][1] : 1;
  const barras = r.porNombre.length
    ? r.porNombre.map(([n, m]) => `
        <div><div class="cab"><span>${esc(n)}</span><strong>${L.clp(m)}</strong></div>
        <div class="barra"><i style="width:${Math.round((100 * m) / maximo)}%"></i></div></div>`).join("")
    : '<span class="det">Sin movimientos este mes.</span>';

  return `
    <div><h1>Resumen</h1><p class="sub">${L.nombreMes(h)}</p></div>
    ${banner}${proximos}
    <section class="kpis" aria-label="Totales del mes">
      <div class="tarjeta kpi"><span class="et">Total del mes</span><span class="val">${L.clp(r.total)}</span><span class="nota">${r.nTotal} pagos</span></div>
      <div class="tarjeta kpi"><span class="et">Pagado</span><span class="val verde">${L.clp(r.pagado)}</span><span class="nota">${r.porcentajePagado}% · ${r.nPagados} de ${r.nTotal}</span></div>
      <div class="tarjeta kpi"><span class="et">Por pagar</span><span class="val rojo">${L.clp(r.porPagar)}</span><span class="nota">${r.nPendientes} pendiente(s)</span></div>
      <div class="tarjeta kpi"><span class="et">Suscripciones al año</span><span class="val">${L.clp(sus.anual)}</span><span class="nota">${L.clp(sus.mensual)} al mes en ${sus.cantidad}</span></div>
    </section>
    <div class="barra" role="progressbar" aria-label="Pagado del mes" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.porcentajePagado}"><i style="width:${r.porcentajePagado}%"></i></div>
    <section class="tarjeta" aria-labelledby="t-prox">
      <div class="seccion-cab"><h2 id="t-prox">Próximos vencimientos</h2><button type="button" class="link" data-ir="pagos">Ver todos</button></div>
      ${prox.length ? prox.map((p) => fila(p, h, false)).join("") : '<div class="vacio">Nada vence en los próximos 7 días.</div>'}
    </section>
    <section class="tarjeta" aria-labelledby="t-gasto">
      <div class="seccion-cab"><h2 id="t-gasto">Gasto del mes</h2></div>
      <div class="barras">${barras}</div>
    </section>
    ${consejoInstalar()}`;
}

function listaPagosHTML() {
  const h = hoy();
  let lista = L.ordenarPorVencimiento(pagos);
  if (filtro === "Suscripciones") lista = lista.filter((p) => p.tipo === "Suscripción");
  if (filtro === "Servicios") lista = lista.filter((p) => p.tipo === "Servicio");
  const q = busqueda.trim().toLowerCase();
  if (q) lista = lista.filter((p) => p.nombre.toLowerCase().includes(q));
  if (!lista.length) return '<div class="vacio">No hay pagos que coincidan.</div>';
  return lista.map((p) => fila(p, h, true)).join("");
}

function vistaPagos() {
  if (!pagos.length) return `<div><h1>Todos los pagos</h1></div>${vacio()}${respaldo()}`;
  const nSus = pagos.filter((p) => p.tipo === "Suscripción").length;
  const cuenta = { Todos: pagos.length, Suscripciones: nSus, Servicios: pagos.length - nSus };
  const seg = Object.keys(cuenta).map((k) =>
    `<button type="button" role="tab" data-accion="filtro" data-valor="${k}" aria-selected="${k === filtro}"><span>${k}</span><small>${cuenta[k]}</small></button>`).join("");
  return `
    <div><h1>Todos los pagos</h1><p class="sub">${pagos.length} pagos recurrentes</p></div>
    <div class="segmentos" role="tablist" aria-label="Filtrar por tipo">${seg}</div>
    <div class="campo"><label for="busqueda" class="sr">Buscar por nombre</label>
      <input id="busqueda" type="search" placeholder="Buscar por nombre" value="${esc(busqueda)}" autocomplete="off"></div>
    <section id="lista" class="tarjeta" aria-label="Lista de pagos">${listaPagosHTML()}</section>
    ${respaldo()}`;
}

function respaldo() {
  return `
    <section class="tarjeta pad" style="display:flex;flex-direction:column;gap:10px" aria-labelledby="t-resp">
      <h2 id="t-resp">Respaldo de tus datos</h2>
      <span class="det">Tus datos viven solo en este celular. Guarda una copia de vez en cuando, por ejemplo antes de cambiar de teléfono.</span>
      <div class="botones">
        <button type="button" class="btn" data-accion="exportar" ${pagos.length ? "" : "disabled"}>Exportar copia</button>
        <button type="button" class="btn" data-accion="importar">Importar copia</button>
        <button type="button" class="btn peligro" data-accion="borrar-todo" ${pagos.length ? "" : "disabled"}>Borrar todo</button>
      </div>
      <input id="archivo" class="sr" type="file" accept=".json,application/json" tabindex="-1" aria-label="Archivo de respaldo">
    </section>`;
}

function vistaAgregar(error = "", v = {}) {
  const tipo = v.tipo ?? "Suscripción";
  const opts = (obj, sel) => Object.keys(obj).map((k) => `<option ${k === sel ? "selected" : ""}>${esc(k)}</option>`).join("");
  return `
    <div><h1>Agregar pago</h1><p class="sub">Una suscripción o cuenta de servicio que se repite.</p></div>
    <form id="form-nuevo" class="tarjeta pad" style="display:flex;flex-direction:column;gap:18px" novalidate>
      <fieldset class="campo">
        <legend>Tipo de pago</legend>
        <div class="tipos" style="margin-top:8px">
          <label class="tipo"><input type="radio" name="tipo" value="Suscripción" ${tipo === "Suscripción" ? "checked" : ""}><span><b>Suscripción</b><small>Netflix, Spotify…</small></span></label>
          <label class="tipo"><input type="radio" name="tipo" value="Servicio" ${tipo === "Servicio" ? "checked" : ""}><span><b>Cuenta de servicio</b><small>Luz, agua, gas…</small></span></label>
        </div>
      </fieldset>
      <div class="campo"><label for="f-nombre">Nombre</label><input id="f-nombre" name="nombre" type="text" placeholder="Ej: Netflix" autocomplete="off" value="${esc(v.nombre ?? "")}"></div>
      <div class="dos">
        <div class="campo"><label for="f-monto">Monto (CLP)</label><input id="f-monto" name="monto" type="text" inputmode="numeric" placeholder="$ 0" autocomplete="off" value="${esc(v.monto ?? "")}"></div>
        <div class="campo"><label for="f-frec">Frecuencia</label><select id="f-frec" name="frecuencia">${opts(L.FRECUENCIAS, v.frecuencia ?? "Mensual")}</select></div>
      </div>
      <span class="ayuda" style="margin-top:-10px">En cuentas variables pon el último monto; lo ajustas desde “Opciones” cuando llegue la boleta.</span>
      <div class="dos">
        <div class="campo"><label for="f-venc">Próximo vencimiento</label><input id="f-venc" name="vencimiento" type="date" value="${esc(v.vencimiento ?? hoy())}"></div>
        <div class="campo"><label for="f-aviso">Avisarme</label><select id="f-aviso" name="aviso">${opts(L.AVISOS, v.aviso ?? "3 días antes")}</select></div>
      </div>
      <div class="campo"><label for="f-notas">Notas <span class="det">(opcional)</span></label><textarea id="f-notas" name="notas" placeholder="N.º de cliente, medio de pago, link para pagar">${esc(v.notas ?? "")}</textarea></div>
      <p class="error" role="alert" ${error ? "" : "hidden"}>${esc(error)}</p>
      <div class="botones"><button type="submit" class="btn primario" style="flex:1">Guardar pago</button><button type="button" class="btn" data-ir="resumen">Cancelar</button></div>
    </form>`;
}

// ---------- render ----------

function render(opciones = {}) {
  const cont = $("#vista");
  cont.innerHTML = vista === "resumen" ? vistaResumen() : vista === "pagos" ? vistaPagos() : vistaAgregar(opciones.error, opciones.valores);
  document.querySelectorAll(".tabbar button").forEach((b) => {
    if (b.dataset.ir === vista) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
}

function irA(destino) {
  vista = destino;
  render();
  scrollTo(0, 0);
  $("#vista").focus({ preventScroll: true });
}

// ---------- acciones ----------

function pagar(id) {
  const p = porId(id);
  if (!p) return;
  L.marcarPagado(p, hoy());
  persistir();
  render();
  avisar(`${p.nombre} pagado. Próximo: ${L.fechaCorta(p.vencimiento)}.`, () => {
    L.deshacerPago(p);
    persistir();
    render();
  });
}

function deshacer(id) {
  const p = porId(id);
  if (p && L.deshacerPago(p)) {
    persistir();
    render();
    avisar(`Se deshizo el último pago de ${p.nombre}.`);
  }
}

function eliminar(id) {
  const p = porId(id);
  if (!p || !confirm(`¿Eliminar «${p.nombre}» y su historial?`)) return;
  pagos = pagos.filter((x) => x.id !== id);
  persistir();
  render();
  avisar(`«${p.nombre}» eliminado.`);
}

function guardarMonto(id) {
  const p = porId(id);
  const campo = $(`#m-${CSS.escape(id)}`);
  if (!p || !campo) return;
  try {
    L.cambiarMonto(p, campo.value.replace(/\D/g, ""));
    persistir();
    render();
    avisar(`Monto de ${p.nombre}: ${L.clp(p.monto)}.`);
  } catch (e) {
    avisar(e.message);
  }
}

function exportar() {
  const blob = new Blob([JSON.stringify(pagos, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `mis-cuentas-${hoy()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  avisar("Copia exportada.");
}

async function importar(archivo) {
  try {
    const nuevos = L.validarRespaldo(JSON.parse(await archivo.text()));
    if (pagos.length && !confirm(`Esto reemplaza tus ${pagos.length} pagos actuales por los ${nuevos.length} de la copia. ¿Continuar?`)) return;
    pagos = nuevos;
    persistir();
    render();
    avisar(`Se importaron ${nuevos.length} pagos.`);
  } catch (e) {
    avisar(`No se pudo importar: ${e.message}`);
  }
}

function guardarNuevo(form) {
  const f = Object.fromEntries(new FormData(form));
  const valores = { ...f };
  try {
    pagos.push(L.nuevoPago({ ...f, monto: String(f.monto ?? "").replace(/\D/g, "") }));
    persistir();
    filtro = "Todos";
    busqueda = "";
    irA("pagos");
    avisar(`«${f.nombre.trim()}» guardado.`);
  } catch (e) {
    render({ error: e.message, valores });
    const campo = e.message.includes("nombre") ? "#f-nombre" : e.message.includes("monto") ? "#f-monto" : "#f-venc";
    $(campo)?.focus();
  }
}

// ---------- eventos ----------

document.addEventListener("click", (ev) => {
  const ir = ev.target.closest("[data-ir]");
  if (ir) return irA(ir.dataset.ir);
  const el = ev.target.closest("[data-accion]");
  if (!el) return;
  const id = el.dataset.id;
  switch (el.dataset.accion) {
    case "pagar": return pagar(id);
    case "deshacer": return deshacer(id);
    case "eliminar": return eliminar(id);
    case "monto": return guardarMonto(id);
    case "filtro": filtro = el.dataset.valor; return render();
    case "ejemplo": pagos = L.datosDeEjemplo(hoy()); persistir(); return render();
    case "exportar": return exportar();
    case "importar": return $("#archivo")?.click();
    case "borrar-todo":
      if (confirm("¿Borrar TODOS tus pagos de este celular? Esto no se puede deshacer. Exporta una copia antes si la necesitas.")) {
        pagos = []; persistir(); render(); avisar("Datos borrados.");
      }
      return;
    case "cerrar-tip": escribir(CLAVE_TIP, "no"); return render();
    case "deshacer-aviso": { const f = deshacerPendiente; $("#aviso").hidden = true; deshacerPendiente = null; return f?.(); }
  }
});

document.addEventListener("input", (ev) => {
  if (ev.target.id === "busqueda") {
    busqueda = ev.target.value;
    $("#lista").innerHTML = listaPagosHTML();
  }
});

document.addEventListener("change", (ev) => {
  if (ev.target.id === "archivo" && ev.target.files[0]) {
    importar(ev.target.files[0]);
    ev.target.value = "";
  }
});

document.addEventListener("submit", (ev) => {
  if (ev.target.id === "form-nuevo") {
    ev.preventDefault();
    guardarNuevo(ev.target);
  }
});

// Si la app queda abierta de un día para otro, refresca fechas al volver.
let diaMostrado = hoy();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && hoy() !== diaMostrado && vista !== "agregar") {
    diaMostrado = hoy();
    render();
  }
});

// ---------- arranque ----------

render();

try { navigator.storage?.persist?.(); } catch { /* opcional */ }
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* sin modo sin conexión */ });
}
