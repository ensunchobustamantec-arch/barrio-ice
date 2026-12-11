# Contabilidad de Barrio Ice

## Activación

Publica en Firestore las reglas de esta fase. Usa `firestore.rules` si el proyecto ya exige seguimiento al crear un pedido. Usa `firestore.rules.transition` si aún hay clientes anteriores que registran pedidos sin seguimiento. Ambas variantes incluyen los mismos permisos contables. Deja que Vercel despliegue la versión con el panel de Contabilidad después de actualizar las reglas. [Reglas de Cloud Firestore](https://firebase.google.com/docs/firestore/security/rules-conditions)

## Cómo usar el panel

1. **Ventas.** Filtra por fechas, canal y pago. Verás los pedidos registrados, las ventas cobradas, el ticket promedio, los productos más vendidos y los pedidos por hora. Las ventas usan la fecha de cobro en Colombia. Un pedido por web se cuenta como cobrado cuando se marca **Pagado**. Mostrador registra el pago desde la venta. Los pedidos históricos sin confirmación siguen en el registro de pedidos.
2. **Contabilidad → Cierre de caja.** Consulta la fecha, compara el sistema con el efectivo contado y el dinero recibido por cada método. Registra las diferencias con una nota y pulsa **Guardar cierre**. Se conserva un cierre general por día y los cierres anteriores de Mostrador. Cuando un movimiento posterior cambia los totales, el panel avisa al volver a consultar ese día y conserva el conteo original.
3. **Gastos y compras.** Elige la categoría, escribe proveedor, valor y fecha. Puedes adjuntar una foto. El panel comprime la imagen y la guarda en un documento privado separado del registro. Se abre desde **Ver foto**.
4. **Costos y margen.** Registra el costo de cada presentación con los ingredientes y empaque que uses. Selecciona un rango para ver ingresos de productos, costos y margen bruto estimado. Las promos comparan el margen real con lo que habría dejado el mismo pedido pagado a precio normal. El costo incluye los regalos, divide por mitades en mezclas y usa la configuración actual. La pantalla indica cuántas ventas quedaron por fuera por falta de costos. Una comparación sin el precio normal disponible queda fuera del cálculo de promos.
5. **Inventario.** Cuenta las unidades reales por presentación y elige el mínimo para la alerta. El saldo resta las ventas cobradas después del conteo. Una anulación revierte el consumo en el cálculo. Las ventas de combos descuentan las bebidas que estén vinculadas en su composición. El panel avisa cuando quedan las unidades indicadas o menos. El saldo funciona como control interno. La disponibilidad de Carta se maneja desde el catálogo.
6. **Exportar.** Selecciona el periodo y descarga el Excel. Las pestañas muestran el resumen, las ventas cobradas, los gastos y los cierres. Las fotos se consultan en el panel del dueño.
7. **Auditoría.** Consulta fecha, cuenta y campos modificados al guardar precios, ajustes, costos, inventario o equipo. Las anulaciones de Mostrador también aparecen. Los empleados activos conservan Mostrador y Cocina. El acceso contable es del dueño.

Las reglas protegen los datos privados incluso al abrir la dirección del panel sin sesión. Los cambios registrados por el panel y sus entradas de auditoría se guardan juntos. [Transacciones y escrituras por lotes](https://firebase.google.com/docs/firestore/manage-data/transactions)

La facturación electrónica ante la DIAN se integrará con un proveedor autorizado en un proyecto aparte.
