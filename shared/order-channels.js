(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BarrioChannels = api;
})(globalThis, function () {
  "use strict";

  const LABELS = Object.freeze({ local_qr: "Mesa / zona QR", domicilio: "Domicilio", recoger: "Recoger", mostrador: "Mostrador" });
  const REMOTE_PAYMENTS = ["Efectivo", "Nequi", "Llaves Bre-B", "Bancolombia"];
  const TABLE_PAYMENTS = ["Caja", ...REMOTE_PAYMENTS.slice(1)];
  const FINISHED = ["Entregado", "Pagado", "Cancelado"];
  const TABLE_FLOW = ["Nuevo", "Preparando", "Listo", "Entregado", "Pagado"];
  const MAX_FEE = 100000;
  const keyFor = (text) => String(text || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").toLocaleLowerCase("es");
  const fee = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_FEE ? value : null;

  function channel(order) {
    if (Object.hasOwn(LABELS, order?.canal)) return order.canal;
    if (order?.entrega?.tipo === "domicilio") return "domicilio";
    if (order?.metodoPago && !order?.entrega) return "mostrador";
    return "recoger";
  }

  function tableLabel(table) {
    if (!table || typeof table.label !== "string") return "";
    return (table.kind === "zona" ? "Zona " : "Mesa ") + table.label;
  }

  function orderDestination(order) {
    return channel(order) === "local_qr" ? [tableLabel(order.mesa), order.mesa?.sede].filter(Boolean).join(" · ") || LABELS.local_qr
      : LABELS[channel(order)];
  }

  function statusOptions(order, allowPaidCancellation = false) {
    const current = order?.estado || "Nuevo";
    if (current === "Cancelado") return ["Cancelado"];
    const type = channel(order);
    if (type === "local_qr") {
      if (current === "Pagado" && allowPaidCancellation) return ["Pagado", "Cancelado"];
      const index = TABLE_FLOW.indexOf(current);
      return [current, ...(index >= 0 && index + 1 < TABLE_FLOW.length ? [TABLE_FLOW[index + 1]] : []),
        ...(index >= 0 && index < TABLE_FLOW.indexOf("Entregado") ? ["Cancelado"] : [])];
    }
    if (current === "Pagado") return ["Pagado", "Cancelado"];
    return ["Nuevo", "Preparando", "Listo", ...(type === "domicilio" || current === "En camino" ? ["En camino"] : []),
      "Entregado", "Pagado", "Cancelado"];
  }

  function trackingSteps(type, state) {
    return type === "domicilio" || state === "En camino"
      ? ["Nuevo", "Preparando", "Listo", "En camino", "Entregado", "Pagado"]
      : TABLE_FLOW;
  }

  function deliveryFee(menu, type, neighborhood) {
    if (type !== "domicilio") return 0;
    const pricing = menu?.deliveryPricing, base = fee(pricing?.base);
    if (base === null) return null;
    return fee(pricing.zoneFees?.[keyFor(neighborhood)]) ?? base;
  }

  const validTableId = (value) => typeof value === "string" && /^[a-z0-9-]{1,40}$/.test(value);
  const validToken = (value) => typeof value === "string" && /^[a-f0-9]{32}$/.test(value);

  return Object.freeze({ LABELS, REMOTE_PAYMENTS, TABLE_PAYMENTS, FINISHED, MAX_FEE, channel, tableLabel, orderDestination,
    statusOptions, trackingSteps, deliveryFee, keyFor, validTableId, validToken });
});
