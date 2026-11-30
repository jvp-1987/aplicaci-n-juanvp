# Mis Cuentas

App personal para llevar suscripciones y cuentas de servicios (luz, agua, gas, internet…):
qué vence cuándo, cuánto llevas pagado en el mes y cuánto gastas al año en suscripciones.

Es independiente de la escala SALUFAM del resto del repositorio: tiene su propia carpeta,
sus propias dependencias y sus propios datos.

Hay dos versiones, con las mismas reglas de cálculo:

| Carpeta | Para qué | Datos |
|---|---|---|
| `web/` | **Celular** (app instalable, funciona sin internet) | En el navegador del teléfono |
| raíz (`app.py`) | Computador (Streamlit) | `datos/pagos.json` |

## Versión del celular (`web/`)

Es una página web instalable (PWA): HTML, CSS y JavaScript, sin servidor ni cuentas.
Tus datos se guardan solo en el teléfono.

Para probarla en tu computador:

```bash
cd mis-cuentas/web
python3 -m http.server 8765
# abre http://localhost:8765
```

**Dirección publicada:** https://mis-cuentas-three-black.vercel.app (proyecto `mis-cuentas` en Vercel,
plan gratuito Hobby). La página es pública, pero no contiene datos: los tuyos viven solo en tu teléfono.

Para usarla en el celular hay que publicar la carpeta `web/` en una dirección `https://`
(Vercel, GitHub Pages, Netlify…). El modo sin internet y la instalación solo funcionan con `https`.
El proyecto de Vercel no está conectado a Git: si cambias algo en `web/`, hay que volver a publicar
la carpeta (por ejemplo con `npx vercel --prod` dentro de `mis-cuentas/web`, o pidiéndoselo a Claude).

Instalar en el celular:
- **iPhone (Safari):** Compartir → Agregar a pantalla de inicio.
- **Android (Chrome):** menú ⋮ → Instalar app.

> **Importante:** si solo la usas desde una pestaña de Safari, el iPhone puede borrar los datos
> de un sitio que no abres por varios días. Instalada en la pantalla de inicio no pasa.
> De todas formas, usa **Exportar copia** (en "Pagos") de vez en cuando.

Pruebas de la lógica: `cd mis-cuentas/web && node --test`

Si cambias algún archivo de `web/`, sube el número de `VERSION` en `sw.js` para que los teléfonos
reciban la versión nueva.

## Versión Streamlit (computador)

```bash
cd mis-cuentas
pip install -r requirements.txt
streamlit run app.py
```

La primera vez, usa **Cargar datos de ejemplo** en el menú lateral.
Los datos van en `datos/pagos.json` (ignorado por git, para que tus montos no se suban).
Para guardarlos en otro lugar: `MIS_CUENTAS_DATOS=/ruta/pagos.json streamlit run app.py`.

Pruebas: `cd mis-cuentas && python -m unittest -v`

## Cómo funciona

- Cada pago tiene un próximo vencimiento y una frecuencia (mensual, bimestral, trimestral, anual).
- **Marcar pagado** guarda el pago en el historial y avanza el vencimiento un período.
  **Deshacer** lo revierte.
- En cuentas variables (luz, agua) cambia el monto desde **Opciones** cuando llegue la boleta
  (solo en la versión del celular).
- Montos en pesos chilenos (CLP).
- El campo "Avisarme" sirve para destacar en el Resumen lo que está por vencer. No envía
  notificaciones al teléfono.
