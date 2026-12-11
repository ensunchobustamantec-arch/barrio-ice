# Contenido de Barrio Ice

La carta, los precios, los tamaños, los días de 2x1 y los sabores se siguen editando en el panel de siempre. No se duplican en las campañas.

En `shared/campaigns.js`:

- `BUSINESS.address`: dirección escrita confirmada. Vacía hasta recibir el dato.
- `BUSINESS.storyTitle` y `BUSINESS.story`: presentación de marca. El texto inicial describe funciones existentes; no atribuye historia o antigüedad inventadas.

Los eventos y las promos temporales se gestionan desde el panel. [Guía de publicación](EVENTOS.md)

En **Ajustes → Editar frases**, puedes añadir, editar, activar y quitar frases. Usa el filtro para buscar por ubicación y pulsa **Guardar frases** para publicarlas. El texto de Inicio, la franja amarilla, el pie de página y los estados vacíos rota cada 14 segundos. En la carga y en la confirmación, el texto permanece fijo mientras se muestra y cambia la próxima vez que aparece. Con movimiento reducido se muestra una frase fija. El botón de pausa de la franja detiene la rotación y deja su texto visible.

La tienda arranca con frases de ejemplo editables hasta que el dueño guarde su lista en `tienda/menu.brandPhrases`. Las frases se pueden desactivar por separado. Una lista vacía conserva los avisos de la tienda y el texto de la promoción.

Usar fotografías propias autorizadas, en WebP, con proporción y tamaño definidos. Los productos ya admiten `image` o `imagen`; si no hay fotografía, mantienen la ilustración con el color del sabor. No usar capturas o imágenes de El Coctelazo como recursos de la tienda.

Pendiente del dueño: fotos reales, dirección escrita, condiciones de domicilio y futuras campañas con su vigencia. No se añadió un pedido mínimo, tarifa, sede, evento o testimonio que no estuviera confirmado. ES/EN se pospone conforme al plan: el catálogo en español sigue siendo la fuente única.
