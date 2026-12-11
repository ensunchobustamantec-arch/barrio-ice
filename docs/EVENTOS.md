# Eventos y promos temporales

En **Ajustes → Editar eventos y promos**, crea o edita una publicación. Escribe el título y la descripción, elige el tipo y define las fechas. Puedes añadir un enlace HTTPS directo a una imagen y un botón hacia una sección de la tienda o un enlace HTTPS.

Activa la campaña para publicarla en **Eventos** y marca **Destacar en Home** para añadirla también debajo del hero. Las fechas de inicio y fin son inclusivas en Colombia. La pestaña **Eventos** debe estar habilitada en Navegación y sedes. Una promo temporal anuncia una oferta. Los precios y descuentos se configuran en el editor de Carta y promociones. Las publicaciones asociadas al 2x1 solo aparecen los días en que esa promo está activa.

## Modelo de datos

`tienda/menu.campaigns` guarda hasta 40 publicaciones con `id`, `type`, `title`, `description`, `image`, `startsOn`, `endsOn`, `ctaLabel`, `ctaHref`, `active`, `featured` y `requiresPromo`. El documento conserva sus permisos de edición para el dueño. `campaignRevision` evita que dos sesiones sobrescriban cambios simultáneos. Como `tienda/menu` es público, el editor se usa para contenido comercial, incluidas las publicaciones programadas.

### Extensión futura para rifas

El tipo `rifa` está reservado y siempre excluido de la publicación. Una fase futura podría guardar en una colección privada `rifas/{id}` la versión de las reglas, vigencia, estado de habilitación y política `boletasPorPedido`. En `rifas/{id}/participaciones/{pedidoId}` se podrían guardar boletas emitidas por pedido, su estado y un identificador de participante. La emisión por pedido confirmado se haría en el servidor con un identificador único que evite duplicados. El listado de participantes quedaría en el panel autorizado y los datos de contacto irían en registros privados.
