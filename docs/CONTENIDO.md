# Contenido de Barrio Ice

La carta, los precios, los tamaños, los días de 2x1 y los sabores se siguen editando en el panel de siempre. No se duplican en las campañas.

En `shared/campaigns.js`:

- `BUSINESS.address`: dirección escrita confirmada. Vacía hasta recibir el dato.
- `BUSINESS.storyTitle` y `BUSINESS.story`: presentación de marca. El texto inicial describe funciones existentes; no atribuye historia o antigüedad inventadas.
- `CAMPAIGNS`: novedades adicionales. Empieza vacía; no hay sorteos ni eventos ficticios.

Cada campaña admite `id`, `active`, `title`, `description`, `startsOn`, `endsOn`, `image`, `ctaLabel`, `ctaHref` y `requiresPromo`. Las fechas usan `YYYY-MM-DD` y se comparan con el día de Montería. Una campaña vencida, inactiva o con fecha pendiente no aparece. Para campañas relacionadas con el 2x1 se requiere que la promoción esté activa en el panel.

Usar fotografías propias autorizadas, en WebP, con proporción y tamaño definidos. Los productos ya admiten `image` o `imagen`; si no hay fotografía, mantienen la ilustración con el color del sabor. No usar capturas o imágenes de El Coctelazo como recursos de la tienda.

Pendiente del dueño: fotos reales, dirección escrita, condiciones de domicilio y futuras campañas con su vigencia. No se añadió un pedido mínimo, tarifa, sede, evento o testimonio que no estuviera confirmado. ES/EN se pospone conforme al plan: el catálogo en español sigue siendo la fuente única.
