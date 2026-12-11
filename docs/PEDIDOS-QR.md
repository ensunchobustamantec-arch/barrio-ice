# Pedidos por QR y domicilio

## Activación

1. Publica en Firestore la versión de reglas que utiliza el negocio (`firestore.rules` o `firestore.rules.transition`) desde esta rama. Ambas incluyen permisos para cocina y tarifas. La variante de transición conserva el soporte para clientes anteriores del Mostrador.
2. En Vercel, configura `BARRIO_FIREBASE_SERVICE_ACCOUNT` como variable privada del entorno donde se habilitarán los QR. Acepta el JSON de una cuenta de servicio del proyecto `barrio-ice` o ese JSON codificado en base64. La cuenta necesita permisos de lectura y escritura de Firestore, como **Cloud Datastore User**. Vuelve a desplegar tras guardar la variable. [Firestore REST](https://firebase.google.com/docs/firestore/use-rest-api) · [Variables de Vercel](https://vercel.com/docs/environment-variables)
3. En **Ajustes → Mesas y domicilios**, registra una mesa o zona, elige su sede si corresponde y pulsa **Guardar mesas**. Descarga el QR en PNG o PDF. Si desactivas la mesa o pulsas **Cambiar QR**, guarda los cambios para invalidar el código anterior. Los QR de la vista previa apuntan a la vista previa. Imprime los generados desde la tienda de producción para el local.

## Operación

- **Cocina** muestra los pedidos nuevos en tiempo real para el dueño y para los empleados activos del equipo. Pulsa **Activar avisos** en el equipo que estará atendiendo. Después de recibir el pedido, marca **Preparando**, **Listo**, **Entregado** y **Pagado** según corresponda. Puedes cancelarlo antes de entregarlo. El cliente recibe el estado en su enlace de seguimiento.
- Un pedido de mesa pide nombre y método de pago, aplica el control +18 y se registra directamente. La API comprueba el QR revocable, el horario, la carta, el precio, los topes por pedido y los límites por mesa y conexión. Cocina ve los productos, la mesa, el primer nombre y el estado. El público solo puede consultar el seguimiento con el enlace individual.
- En **Ajustes → Mesas y domicilios**, activa la tarifa, guarda el valor base en pesos colombianos y agrega los barrios con tarifa distinta. El cliente puede compartir su GPS, escribir la dirección y el barrio, o usar ambas opciones. El importe se calcula con el barrio escrito y usa la tarifa base cuando no hay coincidencia. Las coordenadas viajan en el enlace de Google Maps del mensaje de WhatsApp y no se guardan en el pedido.
- **Pedidos**, **Ventas del día** y **Ventas** se pueden filtrar por canal. El Excel de pedidos aplica el canal elegido a todo el historial e incluye mesa o zona y tarifa de domicilio. Los pedidos anteriores conservan sus datos y se agrupan según su modo de entrega.
