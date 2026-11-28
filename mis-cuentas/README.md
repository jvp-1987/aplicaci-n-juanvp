# Mis Cuentas

App personal para llevar suscripciones y cuentas de servicios (luz, agua, gas, internet…):
qué vence cuándo, cuánto llevas pagado en el mes y cuánto gastas al año en suscripciones.

Es independiente de la escala SALUFAM del resto del repositorio: tiene su propia carpeta,
sus propias dependencias y sus propios datos.

## Cómo correrla

```bash
cd mis-cuentas
pip install -r requirements.txt
streamlit run app.py
```

La primera vez, usa **Cargar datos de ejemplo** en el menú lateral para ver cómo funciona.

## Datos

Se guardan en `datos/pagos.json` (ignorado por git, para que tus montos no se suban).
Para guardarlos en otro lugar: `MIS_CUENTAS_DATOS=/ruta/pagos.json streamlit run app.py`.

## Pruebas

```bash
cd mis-cuentas
python -m unittest -v
```

## Cómo funciona

- Cada pago tiene un próximo vencimiento y una frecuencia (mensual, bimestral, trimestral, anual).
- **Marcar pagado** guarda el pago en el historial y avanza el vencimiento un período.
  **Deshacer último pago** lo revierte.
- Montos en pesos chilenos (CLP).
