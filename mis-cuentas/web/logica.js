// Lógica de Mis Cuentas (misma que logica.py). Sin DOM, para poder probarla en Node.
// Las fechas son textos "AAAA-MM-DD" en hora local; nunca se mezclan con zonas horarias.

export const TIPOS = ["Suscripción", "Servicio"];
export const FRECUENCIAS = { Mensual: 1, Bimestral: 2, Trimestral: 3, Anual: 12 };
export const AVISOS = { "3 días antes": 3, "1 día antes": 1, "El mismo día": 0, "Sin aviso": null };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
  "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// ---------- fechas ----------

const dos = (n) => String(n).padStart(2, "0");

export function aISO(anio, mes, dia) {
  return `${anio}-${dos(mes)}-${dos(dia)}`;
}

export function partes(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return { anio: a, mes: m, dia: d };
}

export function hoyISO(ahora = new Date()) {
  return aISO(ahora.getFullYear(), ahora.getMonth() + 1, ahora.getDate());
}

function diasDelMes(anio, mes) {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

/** Suma meses sin salirse del mes (31 ene + 1 mes = 28/29 feb). */
export function sumarMeses(iso, meses) {
  const { anio, mes, dia } = partes(iso);
  const indice = anio * 12 + (mes - 1) + meses;
  const a = Math.floor(indice / 12);
  const m = (indice % 12) + 1;
  return aISO(a, m, Math.min(dia, diasDelMes(a, m)));
}

export function diasEntre(desdeISO, hastaISO) {
  const f = (iso) => {
    const p = partes(iso);
    return Date.UTC(p.anio, p.mes - 1, p.dia);
  };
  return Math.round((f(hastaISO) - f(desdeISO)) / 86400000);
}

export function sumarDias(iso, dias) {
  const p = partes(iso);
  const d = new Date(Date.UTC(p.anio, p.mes - 1, p.dia + dias));
  return aISO(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export const mismoMes = (a, b) => a.slice(0, 7) === b.slice(0, 7);

export function fechaCorta(iso) {
  const { anio, mes, dia } = partes(iso);
  return `${dia} ${MESES[mes - 1].slice(0, 3)} ${anio}`;
}

export function nombreMes(iso) {
  const { anio, mes } = partes(iso);
  const n = MESES[mes - 1];
  return `${n[0].toUpperCase()}${n.slice(1)} ${anio}`;
}

export function clp(monto) {
  return "$" + Math.round(monto).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// ---------- pagos ----------

function nuevoId() {
  const c = globalThis.crypto;
  if (c && c.randomUUID) return c.randomUUID().slice(0, 8);
  return Math.random().toString(16).slice(2, 10);
}

export function nuevoPago({ nombre, tipo, monto, frecuencia, vencimiento, aviso = "3 días antes", notas = "" }) {
  nombre = String(nombre ?? "").trim();
  if (!nombre) throw new Error("El nombre es obligatorio.");
  if (!TIPOS.includes(tipo)) throw new Error(`Tipo inválido: ${tipo}`);
  if (!(frecuencia in FRECUENCIAS)) throw new Error(`Frecuencia inválida: ${frecuencia}`);
  if (!(aviso in AVISOS)) throw new Error(`Aviso inválido: ${aviso}`);
  monto = Math.round(Number(monto));
  if (!Number.isFinite(monto) || monto <= 0) throw new Error("El monto debe ser mayor que 0.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimiento ?? "")) throw new Error("Falta la fecha de vencimiento.");
  return {
    id: nuevoId(),
    nombre,
    tipo,
    monto,
    frecuencia,
    vencimiento,
    aviso,
    notas: String(notas ?? "").trim(),
    historial: [], // { periodo, pagadoEn, monto }
  };
}

export function estado(pago, hoy) {
  const dias = diasEntre(hoy, pago.vencimiento);
  if (dias < 0) return { etiqueta: "Vencido", dias };
  if (dias === 0) return { etiqueta: "Vence hoy", dias };
  return { etiqueta: `En ${dias} ${dias === 1 ? "día" : "días"}`, dias };
}

/** Registra el pago del período actual y avanza el vencimiento. */
export function marcarPagado(pago, hoy, monto) {
  pago.historial.push({ periodo: pago.vencimiento, pagadoEn: hoy, monto: Math.round(monto ?? pago.monto) });
  pago.vencimiento = sumarMeses(pago.vencimiento, FRECUENCIAS[pago.frecuencia]);
}

export function deshacerPago(pago) {
  const ultimo = pago.historial.pop();
  if (!ultimo) return false;
  pago.vencimiento = ultimo.periodo;
  return true;
}

export function cambiarMonto(pago, monto) {
  monto = Math.round(Number(monto));
  if (!Number.isFinite(monto) || monto <= 0) throw new Error("El monto debe ser mayor que 0.");
  pago.monto = monto;
}

export const ordenarPorVencimiento = (pagos) =>
  [...pagos].sort((a, b) =>
    a.vencimiento < b.vencimiento ? -1 : a.vencimiento > b.vencimiento ? 1 : a.nombre.localeCompare(b.nombre, "es"));

// ---------- resumen ----------

export function resumenMes(pagos, mesISO) {
  let pagado = 0, porPagar = 0, nPagados = 0, nPendientes = 0;
  const porNombre = {};
  for (const p of pagos) {
    for (const h of p.historial) {
      if (mismoMes(h.periodo, mesISO)) {
        pagado += h.monto;
        nPagados++;
        porNombre[p.nombre] = (porNombre[p.nombre] ?? 0) + h.monto;
      }
    }
    if (mismoMes(p.vencimiento, mesISO)) {
      porPagar += p.monto;
      nPendientes++;
      porNombre[p.nombre] = (porNombre[p.nombre] ?? 0) + p.monto;
    }
  }
  const total = pagado + porPagar;
  return {
    total, pagado, porPagar, nPagados, nPendientes,
    nTotal: nPagados + nPendientes,
    porcentajePagado: total ? Math.round((100 * pagado) / total) : 0,
    porNombre: Object.entries(porNombre).sort((a, b) => b[1] - a[1]),
  };
}

export function suscripcionesAnual(pagos) {
  const subs = pagos.filter((p) => p.tipo === "Suscripción");
  const anual = subs.reduce((s, p) => s + Math.floor((p.monto * 12) / FRECUENCIAS[p.frecuencia]), 0);
  return { anual, mensual: Math.floor(anual / 12), cantidad: subs.length };
}

export function alertas(pagos, hoy) {
  return {
    vencidos: ordenarPorVencimiento(pagos.filter((p) => p.vencimiento < hoy)),
    hoy: ordenarPorVencimiento(pagos.filter((p) => p.vencimiento === hoy)),
  };
}

/** Vencidos + los que vencen dentro de `dias` días. */
export function proximos(pagos, hoy, dias = 7) {
  const limite = sumarDias(hoy, dias);
  return ordenarPorVencimiento(pagos.filter((p) => p.vencimiento <= limite));
}

/** Pagos cuyo aviso ya corresponde (faltan <= N días) y aún no están vencidos. */
export function porAvisar(pagos, hoy) {
  return ordenarPorVencimiento(
    pagos.filter((p) => {
      const antes = AVISOS[p.aviso];
      const dias = diasEntre(hoy, p.vencimiento);
      return antes !== null && antes !== undefined && dias >= 0 && dias <= antes;
    }),
  );
}

// ---------- datos ----------

/** Los mismos pagos del diseño, relativos al mes de `hoy`. */
export function datosDeEjemplo(hoy) {
  const { anio, mes } = partes(hoy);
  const mk = (nombre, tipo, monto, dia, pagado) => {
    const v = aISO(anio, mes, Math.min(dia, diasDelMes(anio, mes)));
    const p = nuevoPago({ nombre, tipo, monto, frecuencia: "Mensual", vencimiento: v });
    if (pagado) marcarPagado(p, v);
    return p;
  };
  return [
    mk("Netflix", "Suscripción", 9990, 5, true),
    mk("Spotify", "Suscripción", 5990, 12, true),
    mk("iCloud", "Suscripción", 2990, 18, true),
    mk("Internet", "Servicio", 24990, 15, true),
    mk("Agua", "Servicio", 21300, 20, true),
    mk("Luz", "Servicio", 38450, 25, false),
    mk("Gas", "Servicio", 17800, 28, false),
  ];
}

/** Valida un respaldo importado; lanza Error si no sirve. Devuelve la lista limpia. */
export function validarRespaldo(datos) {
  if (!Array.isArray(datos)) throw new Error("El archivo no es un respaldo de Mis Cuentas.");
  return datos.map((p, i) => {
    const base = nuevoPago({ ...p, vencimiento: p?.vencimiento });
    base.id = typeof p.id === "string" && p.id ? p.id : base.id;
    const hist = Array.isArray(p.historial) ? p.historial : [];
    base.historial = hist.map((h) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(h?.periodo ?? "")) throw new Error(`Pago ${i + 1}: historial inválido.`);
      return { periodo: h.periodo, pagadoEn: h.pagadoEn ?? h.periodo, monto: Math.round(Number(h.monto)) || base.monto };
    });
    return base;
  });
}
