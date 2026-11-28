"""Lógica de Mis Cuentas: pagos recurrentes, vencimientos y totales.

Sin dependencias externas (solo biblioteca estándar) para poder probarla fácil.
"""
from __future__ import annotations

import calendar
import json
import os
import uuid
from datetime import date, timedelta
from pathlib import Path

TIPOS = ("Suscripción", "Servicio")
FRECUENCIAS = {"Mensual": 1, "Bimestral": 2, "Trimestral": 3, "Anual": 12}
AVISOS = {"3 días antes": 3, "1 día antes": 1, "El mismo día": 0, "Sin aviso": None}

RUTA_DATOS = Path(os.environ.get("MIS_CUENTAS_DATOS", Path(__file__).parent / "datos" / "pagos.json"))


# ---------- fechas ----------

def sumar_meses(fecha: date, meses: int) -> date:
    """Suma meses sin salirse del mes (31 ene + 1 mes = 28/29 feb)."""
    indice = fecha.year * 12 + (fecha.month - 1) + meses
    anio, mes = divmod(indice, 12)
    mes += 1
    dia = min(fecha.day, calendar.monthrange(anio, mes)[1])
    return date(anio, mes, dia)


def mismo_mes(a: date, b: date) -> bool:
    return (a.year, a.month) == (b.year, b.month)


# ---------- pagos ----------

def nuevo_pago(nombre, tipo, monto, frecuencia, vencimiento: date, aviso="3 días antes", notas="") -> dict:
    nombre = nombre.strip()
    if not nombre:
        raise ValueError("El nombre es obligatorio.")
    if tipo not in TIPOS:
        raise ValueError(f"Tipo inválido: {tipo}")
    if frecuencia not in FRECUENCIAS:
        raise ValueError(f"Frecuencia inválida: {frecuencia}")
    if aviso not in AVISOS:
        raise ValueError(f"Aviso inválido: {aviso}")
    monto = int(monto)
    if monto <= 0:
        raise ValueError("El monto debe ser mayor que 0.")
    return {
        "id": uuid.uuid4().hex[:8],
        "nombre": nombre,
        "tipo": tipo,
        "monto": monto,
        "frecuencia": frecuencia,
        "vencimiento": vencimiento.isoformat(),
        "aviso": aviso,
        "notas": notas.strip(),
        "historial": [],  # [{"periodo": "2026-11-05", "pagado_en": "2026-11-04", "monto": 9990}]
    }


def vencimiento_de(pago: dict) -> date:
    return date.fromisoformat(pago["vencimiento"])


def estado(pago: dict, hoy: date) -> tuple[str, int]:
    """Devuelve (etiqueta, dias) donde dias = días hasta el vencimiento (negativo si venció)."""
    dias = (vencimiento_de(pago) - hoy).days
    if dias < 0:
        return "Vencido", dias
    if dias == 0:
        return "Vence hoy", 0
    return f"En {dias} día" + ("" if dias == 1 else "s"), dias


def marcar_pagado(pago: dict, hoy: date, monto: int | None = None) -> None:
    """Registra el pago del período actual y avanza el vencimiento."""
    periodo = vencimiento_de(pago)
    pago["historial"].append(
        {
            "periodo": periodo.isoformat(),
            "pagado_en": hoy.isoformat(),
            "monto": int(monto if monto is not None else pago["monto"]),
        }
    )
    pago["vencimiento"] = sumar_meses(periodo, FRECUENCIAS[pago["frecuencia"]]).isoformat()


def deshacer_pago(pago: dict) -> bool:
    """Revierte el último pago registrado. False si no hay nada que deshacer."""
    if not pago["historial"]:
        return False
    ultimo = pago["historial"].pop()
    pago["vencimiento"] = ultimo["periodo"]
    return True


def ordenar_por_vencimiento(pagos: list[dict]) -> list[dict]:
    return sorted(pagos, key=lambda p: (p["vencimiento"], p["nombre"].lower()))


# ---------- resumen ----------

def resumen_mes(pagos: list[dict], mes: date) -> dict:
    """Totales de un mes: lo ya pagado (por período) y lo que aún vence en ese mes."""
    pagado = por_pagar = 0
    n_pagados = n_pendientes = 0
    por_nombre: dict[str, int] = {}
    for p in pagos:
        for h in p["historial"]:
            if mismo_mes(date.fromisoformat(h["periodo"]), mes):
                pagado += h["monto"]
                n_pagados += 1
                por_nombre[p["nombre"]] = por_nombre.get(p["nombre"], 0) + h["monto"]
        if mismo_mes(vencimiento_de(p), mes):
            por_pagar += p["monto"]
            n_pendientes += 1
            por_nombre[p["nombre"]] = por_nombre.get(p["nombre"], 0) + p["monto"]
    total = pagado + por_pagar
    return {
        "total": total,
        "pagado": pagado,
        "por_pagar": por_pagar,
        "n_pagados": n_pagados,
        "n_pendientes": n_pendientes,
        "n_total": n_pagados + n_pendientes,
        "porcentaje_pagado": round(100 * pagado / total) if total else 0,
        "por_nombre": dict(sorted(por_nombre.items(), key=lambda kv: -kv[1])),
    }


def suscripciones_anual(pagos: list[dict]) -> tuple[int, int, int]:
    """(gasto anual, gasto mensual equivalente, cantidad) de las suscripciones."""
    subs = [p for p in pagos if p["tipo"] == "Suscripción"]
    anual = sum(p["monto"] * 12 // FRECUENCIAS[p["frecuencia"]] for p in subs)
    return anual, anual // 12, len(subs)


def alertas(pagos: list[dict], hoy: date) -> dict[str, list[dict]]:
    vencidos = [p for p in pagos if vencimiento_de(p) < hoy]
    hoy_ = [p for p in pagos if vencimiento_de(p) == hoy]
    return {"vencidos": ordenar_por_vencimiento(vencidos), "hoy": ordenar_por_vencimiento(hoy_)}


def proximos(pagos: list[dict], hoy: date, dias: int = 7) -> list[dict]:
    """Vencidos + los que vencen dentro de `dias` días, en orden de vencimiento."""
    limite = hoy + timedelta(days=dias)
    return ordenar_por_vencimiento([p for p in pagos if vencimiento_de(p) <= limite])


def por_avisar(pagos: list[dict], hoy: date) -> list[dict]:
    """Pagos cuyo aviso ya corresponde (faltan <= N días) y aún no están vencidos."""
    salida = []
    for p in pagos:
        antes = AVISOS.get(p["aviso"])
        dias = (vencimiento_de(p) - hoy).days
        if antes is not None and 0 <= dias <= antes:
            salida.append(p)
    return ordenar_por_vencimiento(salida)


# ---------- formato ----------

def clp(monto: int) -> str:
    return "$" + f"{int(monto):,}".replace(",", ".")


MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
         "agosto", "septiembre", "octubre", "noviembre", "diciembre"]


def fecha_corta(f: date) -> str:
    return f"{f.day} {MESES[f.month - 1][:3]} {f.year}"


def nombre_mes(f: date) -> str:
    return f"{MESES[f.month - 1].capitalize()} {f.year}"


# ---------- almacenamiento ----------

def cargar(ruta: Path = RUTA_DATOS) -> list[dict]:
    try:
        return json.loads(Path(ruta).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return []


def guardar(pagos: list[dict], ruta: Path = RUTA_DATOS) -> None:
    ruta = Path(ruta)
    ruta.parent.mkdir(parents=True, exist_ok=True)
    tmp = ruta.with_suffix(".tmp")
    tmp.write_text(json.dumps(pagos, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(ruta)  # escritura atómica: no deja el archivo a medias


def datos_de_ejemplo(hoy: date) -> list[dict]:
    """Los mismos pagos del diseño, relativos al mes de `hoy`."""
    def mk(nombre, tipo, monto, dia, pagado):
        v = date(hoy.year, hoy.month, min(dia, calendar.monthrange(hoy.year, hoy.month)[1]))
        p = nuevo_pago(nombre, tipo, monto, "Mensual", v)
        if pagado:
            marcar_pagado(p, v)
        return p

    return [
        mk("Netflix", "Suscripción", 9990, 5, True),
        mk("Spotify", "Suscripción", 5990, 12, True),
        mk("iCloud", "Suscripción", 2990, 18, True),
        mk("Internet", "Servicio", 24990, 15, True),
        mk("Agua", "Servicio", 21300, 20, True),
        mk("Luz", "Servicio", 38450, 25, False),
        mk("Gas", "Servicio", 17800, 28, False),
    ]
