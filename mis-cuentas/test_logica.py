import tempfile
import unittest
from datetime import date
from pathlib import Path

import logica as L

HOY = date(2026, 11, 28)


class TestFechas(unittest.TestCase):
    def test_fin_de_mes(self):
        self.assertEqual(L.sumar_meses(date(2026, 1, 31), 1), date(2026, 2, 28))
        self.assertEqual(L.sumar_meses(date(2028, 1, 31), 1), date(2028, 2, 29))

    def test_cambio_de_anio(self):
        self.assertEqual(L.sumar_meses(date(2026, 12, 5), 1), date(2027, 1, 5))
        self.assertEqual(L.sumar_meses(date(2026, 11, 5), 12), date(2027, 11, 5))


class TestPagos(unittest.TestCase):
    def test_validaciones(self):
        with self.assertRaises(ValueError):
            L.nuevo_pago("  ", "Servicio", 1000, "Mensual", HOY)
        with self.assertRaises(ValueError):
            L.nuevo_pago("Luz", "Servicio", 0, "Mensual", HOY)

    def test_estado(self):
        mk = lambda d: L.nuevo_pago("X", "Servicio", 1000, "Mensual", d)
        self.assertEqual(L.estado(mk(date(2026, 11, 25)), HOY), ("Vencido", -3))
        self.assertEqual(L.estado(mk(HOY), HOY), ("Vence hoy", 0))
        self.assertEqual(L.estado(mk(date(2026, 11, 29)), HOY), ("En 1 día", 1))
        self.assertEqual(L.estado(mk(date(2026, 12, 5)), HOY), ("En 7 días", 7))

    def test_marcar_y_deshacer(self):
        p = L.nuevo_pago("Netflix", "Suscripción", 9990, "Mensual", date(2026, 11, 5))
        L.marcar_pagado(p, date(2026, 11, 4))
        self.assertEqual(p["vencimiento"], "2026-12-05")
        self.assertEqual(p["historial"][0]["periodo"], "2026-11-05")
        self.assertTrue(L.deshacer_pago(p))
        self.assertEqual(p["vencimiento"], "2026-11-05")
        self.assertFalse(L.deshacer_pago(p))


class TestResumen(unittest.TestCase):
    """Los números deben coincidir con los del diseño."""

    def setUp(self):
        self.pagos = L.datos_de_ejemplo(HOY)

    def test_totales_del_mes(self):
        r = L.resumen_mes(self.pagos, HOY)
        self.assertEqual(r["total"], 121510)
        self.assertEqual(r["pagado"], 65260)
        self.assertEqual(r["por_pagar"], 56250)
        self.assertEqual((r["n_pagados"], r["n_pendientes"], r["n_total"]), (5, 2, 7))
        self.assertEqual(r["porcentaje_pagado"], 54)

    def test_suscripciones_al_anio(self):
        self.assertEqual(L.suscripciones_anual(self.pagos), (227640, 18970, 3))

    def test_alertas_y_proximos(self):
        al = L.alertas(self.pagos, HOY)
        self.assertEqual([p["nombre"] for p in al["vencidos"]], ["Luz"])
        self.assertEqual([p["nombre"] for p in al["hoy"]], ["Gas"])
        self.assertEqual([p["nombre"] for p in L.proximos(self.pagos, HOY, 7)], ["Luz", "Gas", "Netflix"])

    def test_aviso(self):
        p = L.nuevo_pago("Agua", "Servicio", 1000, "Mensual", date(2026, 12, 1), aviso="3 días antes")
        self.assertEqual(L.por_avisar([p], HOY), [p])  # faltan 3 días
        p2 = L.nuevo_pago("Gas", "Servicio", 1000, "Mensual", date(2026, 12, 2), aviso="1 día antes")
        self.assertEqual(L.por_avisar([p2], HOY), [])  # faltan 4 días


class TestFormatoYDatos(unittest.TestCase):
    def test_clp(self):
        self.assertEqual(L.clp(121510), "$121.510")
        self.assertEqual(L.clp(990), "$990")

    def test_guardar_y_cargar(self):
        with tempfile.TemporaryDirectory() as d:
            ruta = Path(d) / "sub" / "pagos.json"
            self.assertEqual(L.cargar(ruta), [])
            datos = L.datos_de_ejemplo(HOY)
            L.guardar(datos, ruta)
            self.assertEqual(L.cargar(ruta), datos)


if __name__ == "__main__":
    unittest.main()
