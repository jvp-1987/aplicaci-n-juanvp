import { test } from "node:test";
import assert from "node:assert/strict";
import * as L from "./logica.js";

const HOY = "2026-11-28";
const mk = (venc, extra = {}) =>
  L.nuevoPago({ nombre: "X", tipo: "Servicio", monto: 1000, frecuencia: "Mensual", vencimiento: venc, ...extra });

test("sumarMeses respeta fin de mes y cambio de año", () => {
  assert.equal(L.sumarMeses("2026-01-31", 1), "2026-02-28");
  assert.equal(L.sumarMeses("2028-01-31", 1), "2028-02-29");
  assert.equal(L.sumarMeses("2026-12-05", 1), "2027-01-05");
  assert.equal(L.sumarMeses("2026-11-05", 12), "2027-11-05");
});

test("diasEntre y sumarDias", () => {
  assert.equal(L.diasEntre("2026-11-28", "2026-12-05"), 7);
  assert.equal(L.diasEntre("2026-11-28", "2026-11-25"), -3);
  assert.equal(L.sumarDias("2026-11-28", 7), "2026-12-05");
});

test("validaciones", () => {
  assert.throws(() => mk(HOY, { nombre: "  " }));
  assert.throws(() => mk(HOY, { monto: 0 }));
  assert.throws(() => mk(HOY, { monto: "abc" }));
  assert.throws(() => mk(undefined));
});

test("estado", () => {
  assert.deepEqual(L.estado(mk("2026-11-25"), HOY), { etiqueta: "Vencido", dias: -3 });
  assert.deepEqual(L.estado(mk(HOY), HOY), { etiqueta: "Vence hoy", dias: 0 });
  assert.deepEqual(L.estado(mk("2026-11-29"), HOY), { etiqueta: "En 1 día", dias: 1 });
  assert.deepEqual(L.estado(mk("2026-12-05"), HOY), { etiqueta: "En 7 días", dias: 7 });
});

test("marcar pagado y deshacer", () => {
  const p = mk("2026-11-05", { nombre: "Netflix", tipo: "Suscripción", monto: 9990 });
  L.marcarPagado(p, "2026-11-04");
  assert.equal(p.vencimiento, "2026-12-05");
  assert.equal(p.historial[0].periodo, "2026-11-05");
  assert.equal(L.deshacerPago(p), true);
  assert.equal(p.vencimiento, "2026-11-05");
  assert.equal(L.deshacerPago(p), false);
});

test("los totales coinciden con el diseño", () => {
  const pagos = L.datosDeEjemplo(HOY);
  const r = L.resumenMes(pagos, HOY);
  assert.equal(r.total, 121510);
  assert.equal(r.pagado, 65260);
  assert.equal(r.porPagar, 56250);
  assert.deepEqual([r.nPagados, r.nPendientes, r.nTotal], [5, 2, 7]);
  assert.equal(r.porcentajePagado, 54);
  assert.deepEqual(L.suscripcionesAnual(pagos), { anual: 227640, mensual: 18970, cantidad: 3 });
});

test("alertas y próximos", () => {
  const pagos = L.datosDeEjemplo(HOY);
  const al = L.alertas(pagos, HOY);
  assert.deepEqual(al.vencidos.map((p) => p.nombre), ["Luz"]);
  assert.deepEqual(al.hoy.map((p) => p.nombre), ["Gas"]);
  assert.deepEqual(L.proximos(pagos, HOY, 7).map((p) => p.nombre), ["Luz", "Gas", "Netflix"]);
});

test("aviso", () => {
  const a = mk("2026-12-01", { aviso: "3 días antes" });
  assert.deepEqual(L.porAvisar([a], HOY), [a]);
  const b = mk("2026-12-02", { aviso: "1 día antes" });
  assert.deepEqual(L.porAvisar([b], HOY), []);
  const c = mk("2026-12-01", { aviso: "Sin aviso" });
  assert.deepEqual(L.porAvisar([c], HOY), []);
});

test("formato", () => {
  assert.equal(L.clp(121510), "$121.510");
  assert.equal(L.clp(990), "$990");
  assert.equal(L.clp(1234567), "$1.234.567");
  assert.equal(L.fechaCorta("2026-12-05"), "5 dic 2026");
  assert.equal(L.nombreMes("2026-11-28"), "Noviembre 2026");
});

test("respaldo: ida y vuelta, y rechaza basura", () => {
  const pagos = L.datosDeEjemplo(HOY);
  const vuelta = L.validarRespaldo(JSON.parse(JSON.stringify(pagos)));
  assert.deepEqual(vuelta, pagos);
  assert.throws(() => L.validarRespaldo({ hola: 1 }));
  assert.throws(() => L.validarRespaldo([{ nombre: "", tipo: "Servicio" }]));
});
