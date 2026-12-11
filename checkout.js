(() => {
  "use strict";
  let submitting = false;

  async function sendOrder(event) {
    event.preventDefault();
    if (submitting) return;
    const result = totals();
    const delivery = $("delivery").value === "domicilio";
    const name = clean($("name").value, 60),
      phone = clean(
        $("phone").value.replace(/[^0-9+()\s-]/g, ""),
        18,
      );
    const street = clean($("address").value, 140);
    const neighborhood = clean($("neighborhood").value, 60);
    const address = [street, neighborhood].filter(Boolean).join(" · "),
      reference = clean($("reference").value, 140);
    const locationUrl = delivery ? window.BarrioDeliveryLocation?.mapUrl() || "" : "";
    const notes = clean($("notes").value, 300),
      method = $("payment").value,
      cash = +$("cash").value || 0;
    const errors = [];
    if (!cart.length) errors.push("Agrega al menos un producto.");
    if (!openNow())
      errors.push(menu.closedMessage || "La tienda está cerrada ahora.");
    if (!name) errors.push("Escribe tu nombre.");
    if (phone.replace(/\D/g, "").length < 10)
      errors.push("Escribe un celular válido de 10 dígitos.");
    if (delivery && !street && !locationUrl) errors.push("Escribe la dirección y el barrio o comparte tu ubicación.");
    if (delivery && address.length > 140) errors.push("Acorta la dirección y el barrio: juntos pueden tener hasta 140 caracteres.");
    if (cart.some((item) => item.adulto) && !$("age").checked)
      errors.push("Confirma que eres mayor de 18 años.");
    if (method === "Efectivo" && cash < result.total)
      errors.push("Escribe con cuánto pagas. Debe ser igual o mayor al total.");
    if (errors.length) {
      $("checkoutError").textContent = errors.join(" ");
      return;
    }
    if (!store.ready || navigator.onLine === false) {
      $("checkoutError").textContent =
        "No hay conexión con la tienda. Revisa internet e inténtalo de nuevo.";
      return;
    }
    saveCustomer();
    submitting = true;
    $("send").disabled = true;
    $("send").textContent = "Guardando tu pedido…";
    const promo = result.plan;
    const items = result.lines.map((line) => ({
      n: clean(line.n || "Producto", 80),
      s: clean(line.s || "", 30),
      sabores: BarrioIcePricing.flavorNames(line)
        .map((name) => clean(name, 30))
        .slice(0, 2),
      p: line.regalo ? 0 : +line.p,
      q: +line.q,
      g: !!line.g,
      tipo: line.tipo || (line.g ? "granizado" : "bebida"),
      adulto: !!line.adulto,
      regalo: !!line.regalo,
      promo: clean(line.promo || "", 30),
      ahorroUnitario: +line.ahorroUnitario || 0,
      secondFlavor: clean(line.secondFlavor || "", 30),
      ...(line.productId ? { productId: line.productId } : {}),
      ...(line.presentationId ? { presentationId: line.presentationId } : {}),
      ...(line.secondProductId ? { secondProductId: line.secondProductId } : {}),
    }));
    const order = {
      items,
      cliente: { nombre: name, celular: phone },
      entrega: {
        tipo: delivery ? "domicilio" : "recoger",
        direccion: delivery ? address || "Ubicación compartida por WhatsApp" : "",
        referencia: delivery ? reference : "",
      },
      pago: method,
      conCuanto: method === "Efectivo" ? cash : 0,
      notas: notes,
      subtotal: result.subtotal,
      descuento: result.discount,
      domicilio: 0,
      total: result.total,
      promo: promo.active ? promo.name : "Sin promo",
      promoBuy: promo.buy,
      promoReceive: promo.receive,
      mayor18: $("age").checked === true,
      tieneLicor: result.lines.some((line) => line.adulto),
      estado: "Nuevo",
      fecha: dateKey(),
      creadoEn: store.time(),
    };
    try {
      if (menu.catalogRevision) {
        const confirmed = await store.createCatalogOrder(
          items.filter((line) => !line.regalo).map(({ n, s, sabores, tipo, q, secondFlavor, productId, presentationId, secondProductId }) =>
            ({ n, s, sabores, tipo, q, secondFlavor, productId, presentationId, secondProductId })),
          Catalog.quoteKey(result),
          { name, phone, type: order.entrega.tipo, address: order.entrega.direccion, reference, method, cash: order.conCuanto, notes, adult: order.mayor18 },
        );
        Object.assign(order, confirmed);
      } else order.id = await store.createOrder(order);
      document.dispatchEvent(
        new CustomEvent("barrio:order-created", { detail: { id: order.id } }),
      );
      local.set("last", order);
      cart = [];
      document.dispatchEvent(new Event("barrio:draw-request"));
      document.dispatchEvent(new Event("barrio:cart-close-request"));
      confetti();
      history.pushState({}, "", "?pedido=" + encodeURIComponent(order.id));
      showTracking(order.id);
      const url = window.BarrioIceWhatsApp.buildWhatsAppUrl(menu.whatsapp, orderMessage(order, locationUrl));
      $("send").textContent = "Abriendo WhatsApp…";
      location.assign(url);
    } catch (error) {
      submitting = false;
      console.error(error);
      $("checkoutError").textContent =
        error?.code === "catalog-changed"
          ? "La carta cambió. Revisa los productos y precios de tu pedido antes de volver a enviar."
          : error?.code === "closed"
          ? menu.closedMessage
          : error?.code === "adult-required"
          ? "Confirma que eres mayor de 18 años."
          : error?.code === "order-too-large"
          ? "El pedido supera el máximo en línea. Puedes comunicarte con la tienda por WhatsApp."
          : error?.code === "invalid-order"
          ? "Revisa tus datos y el método de pago."
          : error?.code === "firebase-write" || error?.code === "menu-unavailable" || error?.code === "catalog-unavailable"
          ? "No se pudo confirmar el pedido con la tienda. Inténtalo de nuevo."
          : error?.code === "permission-denied"
          ? "Firebase rechazó el pedido. Publica primero las reglas de transición de Firestore."
          : error?.code === "unavailable" || error?.code === "network-request-failed"
            ? "No hay conexión con Firebase. Revisa internet e inténtalo de nuevo."
            : "No se pudo guardar el pedido (" +
              String(error?.code || "error de Firebase") +
              "). Revisa la conexión y las reglas de Firestore.";
    } finally {
      if (!submitting) {
        $("send").disabled = false;
        $("send").textContent = "Enviar pedido por WhatsApp";
      }
    }
  }
  $("checkout").onsubmit = sendOrder;
})();
