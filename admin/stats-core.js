(function (root, factory) {
  const channels = typeof module === "object" && module.exports ? require("../shared/order-channels.js") : root.BarrioChannels;
  const api = factory(channels);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.BarrioStats = api;
})(typeof globalThis === "undefined" ? this : globalThis, function (channels) {
  const localHour = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", hour: "2-digit", hourCycle: "h23" });
  const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota" });
  const METHODS = ["Efectivo", "Nequi", "Llaves Bre-B", "Bancolombia", "Daviplata", "Otro"];
  function method(value) {
    const name = value?.metodoPago || value?.pago;
    return name === "Caja" ? "Efectivo" : METHODS.includes(name) ? name : "Otro";
  }
  function isPaid(value) {
    return !!value && !value.pending && !value.anulada && (channels.channel(value) === "mostrador" || (value.estado || value.status) === "Pagado");
  }
  function paidTime(value) {
    if (channels.channel(value) === "mostrador") return created(value);
    const raw = value.pagadoEn || value.statusUpdatedAt || value.actualizadoEn;
    return raw ? new Date(raw.toDate?.() || raw) : created(value);
  }
  function paidDate(value) {
    if (channels.channel(value) === "mostrador" && value.fecha) return dateOf(value);
    const stamp = paidTime(value);
    return value.fechaPago || (!Number.isNaN(+stamp) && localDate.format(stamp)) || dateOf(value);
  }
  function dateOf(value, fallback) { return String(value?.fecha || fallback || "").slice(0, 10); }
  function created(value) {
    const raw = value?.creadoEn;
    if (typeof raw?.toDate === "function") return raw.toDate();
    if (raw instanceof Date) return raw;
    if (typeof raw === "number" || typeof raw === "string") return new Date(raw);
    return new Date(value?.fecha + "T12:00:00-05:00");
  }
  function flavorNames(item) {
    if (Array.isArray(item?.sabores) && item.sabores.length) return item.sabores.map(String);
    return item?.sabor ? [String(item.sabor)] : String(item?.n || "").replace(/^Granizado de\s*/i, "").trim() ? [String(item.n).replace(/^Granizado de\s*/i, "").trim()] : [];
  }
  function normalize(value, fallbackDate) {
    if (!value || value.estado === "Cancelado" || value.anulada) return null;
    return {
      id: value.id || "", canal: channels.channel(value), total: Number(value.total) || 0,
      descuento: Number(value.descuento) || 0, pago: method(value),
      fecha: dateOf(value, fallbackDate), items: Array.isArray(value.items) ? value.items : [], paid: isPaid(value),
      entrega: value.entrega || {}, creadoEn: created(value),
    };
  }
  function missingGifts(items) {
    const lines = Array.isArray(items) ? items : [], available = new Map(), missing = new Map();
    const key = (size, name) => JSON.stringify([size || "", name]);
    lines.forEach((item) => {
      if (!item || !item.regalo) return;
      const names = flavorNames(item), quantity = Math.max(0, Number(item.q) || 0);
      names.forEach((name) => {
        const id = key(item.s, name);
        available.set(id, (available.get(id) || 0) + quantity / names.length);
      });
    });
    lines.forEach((item, index) => {
      if (!item || item.regalo || !item.secondFlavor) return;
      const id = key(item.s, item.secondFlavor), quantity = Math.max(0, Number(item.q) || 0);
      const covered = Math.min(quantity, available.get(id) || 0);
      available.set(id, (available.get(id) || 0) - covered);
      if (quantity > covered) missing.set(index, quantity - covered);
    });
    return missing;
  }
  function aggregate(values, options) {
    const list = (values || []).map((value) => normalize(value, options?.dateKey)).filter(Boolean);
    const paid = (values || []).filter(isPaid);
    const summary = { total: 0, paidTotal: paid.reduce((sum, order) => sum + (Number(order.total) || 0), 0), paidN: paid.length,
      discount: 0, n: list.length, dom: 0, pickup: 0, tables: 0, cash: 0, flavors: {}, gifts: {}, sizes: {}, pay: {}, weekdays: {}, hours: {}, paidGranizados: 0, freeGranizados: 0, channels: {} };
    const products = Object.create(null);
    summary.paidPay = Object.fromEntries(METHODS.map((name) => [name, 0]));
    for (const order of paid) summary.paidPay[method(order)] += Number(order.total) || 0;
    list.forEach((sale) => {
      summary.total += sale.total; summary.discount += sale.descuento;
      summary.channels[sale.canal] = (summary.channels[sale.canal] || 0) + sale.total;
      if (sale.canal === "domicilio") summary.dom += 1;
      if (sale.canal === "recoger") summary.pickup += 1;
      if (sale.canal === "local_qr") summary.tables += 1;
      summary.pay[sale.pago] = (summary.pay[sale.pago] || 0) + sale.total;
      if (["Efectivo", "Caja"].includes(sale.pago)) summary.cash += sale.total;
      const date = new Date(sale.fecha + "T12:00:00");
      const weekday = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][date.getDay()];
      summary.weekdays[weekday] = (summary.weekdays[weekday] || 0) + sale.total;
      if (!Number.isNaN(sale.creadoEn.getTime())) {
        const hour = localHour.format(sale.creadoEn) + ":00";
        summary.hours[hour] = (summary.hours[hour] || 0) + 1;
      }
      const missing = missingGifts(sale.items);
      sale.items.forEach((item, index) => {
        if (!item) return;
        const q = Number(item.q) || 0, names = flavorNames(item);
        if (!item.regalo && q > 0 && sale.paid) {
          const name = names.length > 1 ? "Granizado · " + names.join(" / ") : String(item.n || names[0] || "Sin nombre");
          products[name] = (products[name] || 0) + q;
        }
        if (!(item.g === true || item.tipo === "granizado" || /granizado/i.test(item.n || ""))) return;
        if (item.regalo) summary.freeGranizados += q; else summary.paidGranizados += q;
        names.forEach((name) => { const target = item.regalo ? summary.gifts : summary.flavors; target[name] = (target[name] || 0) + q / Math.max(1, names.length); });
        if (item.s) summary.sizes[item.s] = (summary.sizes[item.s] || 0) + q;
        const extra = missing.get(index) || 0;
        if (extra) {
          summary.gifts[item.secondFlavor] = (summary.gifts[item.secondFlavor] || 0) + extra;
          summary.freeGranizados += extra;
          if (item.s) summary.sizes[item.s] = (summary.sizes[item.s] || 0) + extra;
        }
      });
    });
    summary.avg = summary.n ? summary.total / summary.n : 0;
    summary.paidAvg = summary.paidN ? summary.paidTotal / summary.paidN : 0;
    summary.products = Object.fromEntries(Object.entries(products).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "es")).slice(0, 10));
    return summary;
  }
  return Object.freeze({ METHODS, method, isPaid, paidDate, paidTime, normalize, aggregate, missingGifts });
});
