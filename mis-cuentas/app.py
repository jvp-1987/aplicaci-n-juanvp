from datetime import date

import streamlit as st

import logica as L

st.set_page_config(page_title="Mis Cuentas", page_icon="💳", layout="wide")

HOY = date.today()


def pagos() -> list[dict]:
    if "pagos" not in st.session_state:
        st.session_state.pagos = L.cargar()
    return st.session_state.pagos


def persistir() -> None:
    L.guardar(st.session_state.pagos)


def pagar(id_pago: str) -> None:
    for p in pagos():
        if p["id"] == id_pago:
            L.marcar_pagado(p, HOY)
    persistir()


def deshacer(id_pago: str) -> None:
    for p in pagos():
        if p["id"] == id_pago:
            L.deshacer_pago(p)
    persistir()


def eliminar(id_pago: str) -> None:
    st.session_state.pagos = [p for p in pagos() if p["id"] != id_pago]
    persistir()


def etiqueta_estado(p: dict) -> str:
    texto, dias = L.estado(p, HOY)
    icono = "🔴" if dias < 0 else "🟠" if dias == 0 else "⚪"
    return f"{icono} {texto}"


def fila_pago(p: dict, clave: str) -> None:
    c1, c2, c3, c4, c5 = st.columns([3, 1.4, 1.6, 1.6, 1.6], vertical_alignment="center")
    c1.markdown(f"**{p['nombre']}**  \n{p['tipo']} · {p['frecuencia']}")
    c2.markdown(f"**{L.clp(p['monto'])}**")
    c3.write(L.fecha_corta(L.vencimiento_de(p)))
    c4.write(etiqueta_estado(p))
    c5.button("Marcar pagado", key=f"pagar_{clave}_{p['id']}", on_click=pagar, args=(p["id"],), use_container_width=True)


# ---------- navegación ----------

st.sidebar.title("💳 Mis Cuentas")
pagina = st.sidebar.radio("Ir a", ["Resumen", "Todos los pagos", "Agregar pago"], label_visibility="collapsed")

if not pagos():
    st.sidebar.info("Aún no tienes pagos registrados.")
    if st.sidebar.button("Cargar datos de ejemplo"):
        st.session_state.pagos = L.datos_de_ejemplo(HOY)
        persistir()
        st.rerun()

# ---------- Resumen ----------

if pagina == "Resumen":
    st.title("Resumen")
    st.caption(L.nombre_mes(HOY))

    al = L.alertas(pagos(), HOY)
    if al["vencidos"] or al["hoy"]:
        partes = []
        if al["vencidos"]:
            partes.append(f"{len(al['vencidos'])} vencida(s): " + ", ".join(p["nombre"] for p in al["vencidos"]))
        if al["hoy"]:
            partes.append(f"{len(al['hoy'])} vence(n) hoy: " + ", ".join(p["nombre"] for p in al["hoy"]))
        st.warning("**Atención:** " + " · ".join(partes))

    r = L.resumen_mes(pagos(), HOY)
    anual, mensual_equiv, n_subs = L.suscripciones_anual(pagos())
    k1, k2, k3, k4 = st.columns(4)
    k1.metric("Total del mes", L.clp(r["total"]), f"{r['n_total']} pagos", delta_color="off")
    k2.metric("Pagado", L.clp(r["pagado"]), f"{r['porcentaje_pagado']}% · {r['n_pagados']} de {r['n_total']}", delta_color="off")
    k3.metric("Por pagar", L.clp(r["por_pagar"]), f"{r['n_pendientes']} pendientes", delta_color="off")
    k4.metric("Suscripciones al año", L.clp(anual), f"{L.clp(mensual_equiv)} al mes en {n_subs}", delta_color="off")
    st.progress(r["porcentaje_pagado"] / 100 if r["total"] else 0.0)

    izq, der = st.columns([3, 2], gap="large")
    with izq:
        st.subheader("Próximos vencimientos")
        prox = L.proximos(pagos(), HOY, 7)
        if not prox:
            st.write("Nada vence en los próximos 7 días. 🎉")
        for p in prox:
            fila_pago(p, "res")
    with der:
        st.subheader("Gasto del mes")
        if r["por_nombre"]:
            maximo = max(r["por_nombre"].values())
            for nombre, monto in r["por_nombre"].items():
                st.markdown(f"{nombre} — **{L.clp(monto)}**")
                st.progress(monto / maximo)
        else:
            st.write("Sin movimientos este mes.")

# ---------- Todos los pagos ----------

elif pagina == "Todos los pagos":
    st.title("Todos los pagos")
    filtro = st.segmented_control("Tipo", ["Todos", "Suscripciones", "Servicios"], default="Todos", label_visibility="collapsed") or "Todos"
    busqueda = st.text_input("Buscar por nombre", placeholder="Buscar por nombre")

    lista = L.ordenar_por_vencimiento(pagos())
    if filtro == "Suscripciones":
        lista = [p for p in lista if p["tipo"] == "Suscripción"]
    elif filtro == "Servicios":
        lista = [p for p in lista if p["tipo"] == "Servicio"]
    if busqueda:
        lista = [p for p in lista if busqueda.lower() in p["nombre"].lower()]

    if not lista:
        st.info("No hay pagos que coincidan.")
    for p in lista:
        fila_pago(p, "lista")
        with st.expander(f"Opciones de {p['nombre']}"):
            if p["notas"]:
                st.write(p["notas"])
            st.caption(f"Aviso: {p['aviso']} · {len(p['historial'])} pago(s) registrado(s)")
            a, b = st.columns(2)
            a.button("Deshacer último pago", key=f"und_{p['id']}", on_click=deshacer, args=(p["id"],),
                     disabled=not p["historial"], use_container_width=True)
            b.button("Eliminar", key=f"del_{p['id']}", on_click=eliminar, args=(p["id"],), use_container_width=True)

# ---------- Agregar pago ----------

else:
    st.title("Agregar pago")
    st.caption("Registra una suscripción o una cuenta de servicio que se repite.")
    with st.form("nuevo", clear_on_submit=True):
        tipo = st.radio("Tipo de pago", L.TIPOS, horizontal=True, format_func=lambda t: "Cuenta de servicio" if t == "Servicio" else t)
        nombre = st.text_input("Nombre", placeholder="Ej: Netflix")
        c1, c2 = st.columns(2)
        monto = c1.number_input("Monto (CLP)", min_value=0, step=500, format="%d",
                                help="En cuentas variables pon el último monto; lo ajustas cada mes.")
        frecuencia = c2.selectbox("Frecuencia", list(L.FRECUENCIAS))
        c3, c4 = st.columns(2)
        venc = c3.date_input("Próximo vencimiento", value=HOY)
        aviso = c4.selectbox("Avisarme", list(L.AVISOS))
        notas = st.text_area("Notas (opcional)", placeholder="N.º de cliente, medio de pago, link para pagar")
        if st.form_submit_button("Guardar pago", type="primary"):
            try:
                st.session_state.pagos = pagos() + [L.nuevo_pago(nombre, tipo, monto, frecuencia, venc, aviso, notas)]
                persistir()
                st.success(f"«{nombre.strip()}» guardado.")
            except ValueError as e:
                st.error(str(e))
