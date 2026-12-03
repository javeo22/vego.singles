# Vego Singles · Guía rápida de administración

Guía de referencia rápida para la operación diaria del panel de administración (versión `22e410e`, actualizada el 21 de octubre de 2026). También disponible en inglés: [en/QUICK_GUIDE.md](en/QUICK_GUIDE.md).

Plantillas CSV incluidas en esta carpeta:
- [ejemplo-collectr.csv](ejemplo-collectr.csv) — ejemplo pequeño de exportación Collectr (solo demostración)
- [alta-manual.csv](alta-manual.csv) — plantilla para alta manual de cartas
- [producto-sellado.csv](producto-sellado.csv) — plantilla para productos sellados

## Enlaces de administración

- [Actualizar tienda](https://www.vego.singles/admin)
- [Inventario](https://www.vego.singles/admin/inventario)
- [Precios](https://www.vego.singles/admin/precios)
- [Importación manual](https://www.vego.singles/admin/importaciones)
- [Solicitudes](https://www.vego.singles/admin/solicitudes)
- [Ajustes](https://www.vego.singles/admin/ajustes)
- [Usuarios](https://www.vego.singles/admin/usuarios)

## Rutina diaria

1. **Nuevas variantes desde Collectr:** Actualizar tienda → Importar cartas → seleccionar el CSV → Importar y publicar. Leer nuevas/existentes/excluidas y pendientes.
2. **Resolver pendientes:** Revisar una por una → comprobar referencia → Aceptar y publicar, o elegir precio → Guardar. Usar Dejar para después cuando falte información.
3. **Actualizar precios existentes:** elegir Actualizar precios → Actualizar precios y publicar → revisar excepciones. El cambio es fijo en **₡500 por USD**.
4. **Recibir copias adicionales de una variante existente:** Inventario → carta → Movimiento de stock → cambio positivo, motivo y Guardar. `+1` suma una copia; no fija el total en uno.
5. **Atender pedidos:** Solicitudes → acordar envío/cotización → reservar → registrar venta después de confirmar pago → marcar entregada después del retiro o entrega real.
6. **Verificar el resultado:** abrir la tienda y comprobar variante, idioma, disponibilidad y precio final.

## Importar desde Collectr

En **Importaciones → Importar cartas**, arrastra el CSV de Collectr o selecciónalo desde tu dispositivo. También puedes descargar la plantilla y completar una fila por variante. Revisa el nombre del archivo y el número de filas antes de pulsar **Importar y publicar**. En **Precios → Aprobar precios**, aprueba o rechaza una propuesta diaria para pasar a la siguiente. Puedes continuar después de cerrar la pantalla.

Exporta la cartera como CSV y conserva los encabezados originales. Revisa el juego, nombre, set, número completo, variante, condición y cantidad. Las filas de Watchlist no son stock. El límite del importador es 2 MB y 5.000 filas por lote.

El atajo **Importar y publicar** incorpora variantes ausentes; reimportar conserva el stock que ya existe. No lo uses para incrementar copias de una variante existente. Los precios de mercado o sobrescritos del archivo son referencias y deben pasar la verificación correspondiente antes de publicar.

Collectr ya aporta la identidad aceptada; no hay que repetir su revisión rutinaria. El idioma por defecto es inglés salvo indicación contraria en el título o metadatos. Corrige las excepciones reales.

**ejemplo-collectr.csv** es un archivo pequeño de demostración, no tu inventario real. Para el trabajo diario utiliza una exportación original de Collectr.

## Alta manual de una o varias cartas

1. Abrir **/admin/importaciones** y desplegar **Importación manual y ajuste de columnas**. Esta es la ruta actual para el alta manual.
2. Pegar o subir **alta-manual.csv** con los datos reales. Conservar encabezados y número completo. Elegir juego e idioma si faltan en el archivo.
3. Nombrar el lote y usar una referencia de recepción única. Elegir **Recepción: sumar nuevas copias** para una entrada física. **Snapshot** reconcilia totales; usarlo solamente para un conteo deliberado.
4. **Validar y previsualizar**. Corregir filas y, si hace falta, **Ajustar columnas**. La vista previa no incorpora stock.
5. **Guardar lote para revisión** → **Revisar**. Elegir una coincidencia correcta o verificar manualmente los datos con evidencia. Confirmar idioma, condición y acabado → **Confirmar coincidencia**.
6. Cuando la fila esté **Lista**, seleccionar la ubicación general si el formulario la solicita → **Incorporar filas listas**. Confirmar que quedó incorporada.
7. En Inventario/Precios, comprobar el precio aprobado y publicar cuando esté lista. El alta manual puede quedar como borrador sin precio. Incorporar copias no implica publicarlas automáticamente.

El formulario avanzado todavía requiere una ubicación de recepción. Si no existe ninguna, crear **GENERAL** en Ajustes → Ubicaciones. El atajo principal de Collectr no requiere organizar ubicaciones. No hace falta hacer traslados si trabajas en una sola ubicación.

## Productos sellados

Usar **producto-sellado.csv**, reemplazando el producto por el real. La columna `Kind` debe ser `sealed`; condición `Sealed Product`. Conservar nombre exacto, juego, set, idioma y cantidad. No se requiere número de carta. Verificar edición, contenido, imagen y referencia del producto sellado exacto antes de poner precio y publicar. No usar el precio de una carta para valorar una caja.

## Precios y costos

- **Precio encontrado:** referencia externa, con moneda, sitio, enlace, fecha y tipo de referencia. Debe corresponder a la misma variante.
- **Calcular precio en colones:** prepara una propuesta. La conversión es **1 USD = ₡500**, antes de otros ajustes de la política.
- **Precio final en colones:** importe de venta elegido. Escribir motivo y pulsar **Guardar precio en la tienda**. Confirmar el mensaje de guardado.
- **Costo unitario:** lo que pagaste por la copia. Vacío significa desconocido. Usar cero solo cuando el costo realmente haya sido cero. Un costo pendiente no permite garantizar margen.
- **Bloqueo de precio:** fecha + motivo + Guardar conserva el precio frente a actualizaciones automáticas. Fecha vacía + motivo + Guardar lo libera.
- **Descartar este cambio:** motivo + Descartar propuesta conserva el precio actual. Las pestañas **Cambios pendientes** y **Consultas anteriores** permiten revisar propuestas e historial.

## Inventario

Buscar y abrir la carta por su nombre. Revisar los contadores físico/disponible; reservas y cuarentena afectan disponibilidad. Cambios en idioma, condición o acabado requieren revisar precio y publicación.

**Pausar publicación** oculta la ficha sin eliminar copias. **Lotes físicos** permite confirmar costos y poner/liberar cuarentena con motivo. **Movimientos recientes** muestra cambios y referencias. **Exportar resultados CSV** exporta los registros según los filtros actuales. Los traslados cambian ubicación y no representan compras nuevas.

Una venta registrada en Solicitudes ya descuenta stock; no repetir ese descuento con una salida manual.

## Solicitudes y entregas

- **Consulta:** revisar cartas, cantidades y método de entrega. La consulta/carrito no reserva por sí sola.
- **Envío pendiente:** acordar monto por WhatsApp → Costo de envío acordado → motivo → Confirmar costo de envío. Express se cotiza por solicitud (un monto como **₡2.500 es solo un ejemplo**, no una tarifa general).
- **Actualizar cotización:** trae precios actuales a una consulta; comunicar y confirmar los cambios con el cliente.
- **Confirmar reserva:** elegir duración; el formulario propone 24 horas y permite entre 1 y 72. Comprobar estado Reservada.
- **Registrar venta:** hacerlo después de confirmar pago y total de envío. Descuenta stock una sola vez.
- **Marcar entregada:** hacerlo después de entrega o retiro real.
- **Cancelar y liberar reserva:** disponible para consulta/reserva; escribir motivo. No es un flujo de devolución de una venta ya registrada.

## Ajustes, usuarios y actividad

En **Ajustes**, mantener el tipo de cambio en 500. Modificar margen, manejo o comisiones de forma deliberada: los cambios de política invalidan propuestas pendientes. En **Mi cuenta**, introducir personalmente contraseña actual, nueva y confirmación.

En **Usuarios**, el propietario puede crear una cuenta, asignar acceso a una existente, cambiar rol, restablecer contraseña o revocar acceso. Revisar siempre el correo y el rol antes de guardar. Propietario administra todo; Revisor trabaja datos/precios; Stock gestiona existencias/solicitudes. Revocar acceso conserva el historial.

En **Actualizar tienda → Actividad y herramientas avanzadas**, revisar cola, estado, intentos, errores y actividad. **Procesar siguiente trabajo** avanza la cola. **Reintentar** retoma trabajos fallidos que lo permiten después de revisar el problema. No repetir recepciones para resolver errores de consulta de precios.
