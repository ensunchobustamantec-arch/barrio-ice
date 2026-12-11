(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./stats-core.js") : root.BarrioStats,
    node ? require("../shared/catalog.js") : root.BarrioCatalog, node ? require("../shared/order-channels.js") : root.BarrioChannels);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BarrioAccountingCore = api;
})(globalThis, function (stats, catalog, channels) {
  "use strict";

  const PAYMENTS = Object.freeze({ efectivo: "Efectivo", nequi: "Nequi", breb: "Llaves Bre-B", bancolombia: "Bancolombia", daviplata: "Daviplata", otro: "Otro" });
  const paymentKey = new Map(Object.entries(PAYMENTS).map(([key, label]) => [label, key]));
  const CATEGORIES = Object.freeze(["Insumos", "Licores", "Hielo", "Domicilios", "Servicios", "Nómina", "Otros"]);
  const MAX_AMOUNT = 1000000000;
  const validAmount = (amount, min = 0) => Number.isSafeInteger(amount) && amount >= min && amount <= MAX_AMOUNT;
  const validDate = (value) => typeof value === "string" && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  const closingId = (date) => "caja-general-" + date;

  function expectedPayments(sales, day) {
    const expected = Object.fromEntries(Object.keys(PAYMENTS).map((key) => [key, 0]));
    for (const sale of sales) {
      if (!stats.isPaid(sale) || stats.paidDate(sale) !== day) continue;
      const key = paymentKey.get(stats.method(sale));
      expected[key] += Number(sale.total) || 0;
    }
    return expected;
  }

  function closingRows(closing) {
    if (closing.version !== 2) return [{ method: "Efectivo", expected: closing.efectivoEsperado || 0, counted: closing.efectivoContado || 0, difference: closing.diferencia || 0 }];
    return Object.entries(PAYMENTS).map(([key, method]) => {
      const expected = closing.esperado[key], counted = closing.contado[key];
      return { method, expected, counted, difference: counted - expected };
    });
  }

  function soldInPeriod(sales, from, to) {
    return [...new Map(sales.map((sale) => [sale.collection + ":" + sale.id, sale])).values()].filter((sale) => {
      if (!stats.isPaid(sale)) return false;
      const date = stats.paidDate(sale);
      return date >= from && date <= to;
    });
  }

  // Keep historical labels as a fallback for orders saved before the editable catalog.
  const folded = (name) => String(name || "").trim().normalize("NFC").toLocaleLowerCase("es");
  const sku = (entry, variant) => encodeURIComponent(JSON.stringify([
    entry.group, entry.item.id || folded(entry.item.n), entry.item.presentations?.length ? variant.id : folded(variant.label),
  ]));

  function products(menu) {
    return catalog.products(menu).flatMap((entry) => catalog.presentations(entry.item, entry.group, menu, undefined, { promo: "ninguna" })
      .map((variant) => ({ entry, variant, key: sku(entry, variant), label: [entry.item.n, variant.label].filter(Boolean).join(" · ") })));
  }

  function matchProduct(reference, group, id, name, presentationId, size) {
    const candidates = reference.filter(({ entry }) => entry.group === group && (id ? entry.item.id === id : folded(entry.item.n) === folded(name)));
    return candidates.find((row) => presentationId && row.variant.id === presentationId) || candidates.find(({ variant }) => folded(variant.label) === folded(size)) ||
      (group !== "cat" && candidates.length === 1 ? candidates[0] : null);
  }

  function resolveLine(line, reference) {
    const group = line.g || line.tipo === "granizado" ? "cat" : line.tipo === "combo" ? "combos" : "bebidas";
    const flavors = line.sabores?.length ? line.sabores : [String(line.n || "").replace(/^Granizado de\s*/i, "")];
    const first = matchProduct(reference, group, line.productId, group === "cat" ? flavors[0] : line.n, line.presentationId, line.s);
    if (group !== "cat" || flavors.length < 2) return [[first, 1]];
    const second = matchProduct(reference, group, line.secondProductId, flavors[1], null, first?.variant.label || line.s);
    return [[first, .5], [second, .5]];
  }

  function saleLines(sale) {
    const items = Array.isArray(sale.items) ? sale.items : [];
    const missing = Number(sale.descuento) > 0 ? stats.missingGifts(items) : new Map();
    const lines = items.filter(Boolean);
    for (const [index, q] of missing) lines.push({ g: true, sabores: [items[index].secondFlavor], s: items[index].s, q, regalo: true });
    return lines;
  }

  function margin(sales, menu, costs) {
    const reference = products(menu), costsByKey = new Map(costs.map((row) => [row.id, row.valor]));
    const result = { revenue: 0, cost: 0, gross: 0, eligible: 0, missing: 0, promos: 0, promoActual: 0, promoNormal: 0, promoCost: 0 };
    for (const sale of sales) {
      let actualCost = 0, paidCost = 0, normal = 0, unknown = false, unknownNormal = false;
      const day = sale.fecha || stats.paidDate(sale);
      const lines = saleLines(sale);
      for (const line of lines) {
        const quantity = Number(line.q) || 0;
        for (const [row, portion] of resolveLine(line, reference)) {
          const cost = costsByKey.get(row?.key);
          if (cost === undefined) { unknown = true; continue; }
          actualCost += cost * quantity * portion;
          if (line.regalo) continue;
          paidCost += cost * quantity * portion;
          const price = catalog.presentations(row.entry.item, row.entry.group, menu, day, { promo: "ninguna" })
            .find((variant) => variant.id === row.variant.id)?.price;
          if (!Number.isSafeInteger(price)) unknownNormal = true;
          else normal += price * quantity * portion;
        }
      }
      if (unknown || !lines.length) { result.missing++; continue; }
      const revenue = Number(sale.total || 0) - Number(sale.domicilio || 0);
      result.revenue += revenue;
      result.cost += actualCost;
      result.eligible++;
      if (!unknownNormal && (Number(sale.descuento) > 0 || lines.some((line) => line.regalo))) {
        result.promos++;
        result.promoActual += revenue - actualCost;
        result.promoNormal += normal - paidCost;
        result.promoCost += actualCost - paidCost;
      }
    }
    result.gross = result.revenue - result.cost;
    return result;
  }

  function stockMovement(sale, menu, reference = products(menu)) {
    const movement = Object.create(null);
    const count = (row, quantity) => { if (row) movement[row.key] = (movement[row.key] || 0) + quantity; };
    for (const line of saleLines(sale)) {
      const quantity = Number(line.q);
      if (!Number.isSafeInteger(quantity) || quantity <= 0) continue;
      const [[row]] = resolveLine(line, reference);
      if (row?.entry.group === "bebidas") count(row, quantity);
      if (row?.entry.group === "combos") {
        for (const item of row.entry.item.items || []) {
          if (!item || item.g || item.tipo === "granizado") continue;
          const drink = matchProduct(reference, "bebidas", item.productId, item.n, item.presentationId, item.s);
          count(drink, quantity * (Number(item.q) > 0 ? Number(item.q) : 1));
        }
      }
    }
    return { ...movement };
  }

  function inventory(sales, tracks, menu) {
    const reference = products(menu);
    const totals = new Map(tracks.map((row) => [row.id, {
      ...row, remaining: row.base, countedAt: +new Date(row.actualizadoEn?.toDate?.() || row.actualizadoEn),
    }]));
    for (const sale of sales) {
      const stamp = +stats.paidTime(sale);
      for (const [key, quantity] of Object.entries(sale.stockUnits || stockMovement(sale, menu, reference))) {
        const row = totals.get(key);
        if (row && stamp > row.countedAt && Number.isSafeInteger(quantity) && quantity > 0) row.remaining -= quantity;
      }
    }
    return [...totals.values()];
  }

  function workbook({ sales, expenses, closings, from, to }) {
    const ordered = [...sales].sort((a, b) => +stats.paidTime(a) - +stats.paidTime(b));
    const sortedMoney = (value) => ({ value: Number(value) || 0, style: 4 });
    const sheets = [
      ["Resumen", [25, 20], ["Concepto", "Valor"], [
        ["Desde", from], ["Hasta", to], ["Ventas cobradas", soldTotal(ordered, "total")], ["Gastos y compras", soldTotal(expenses, "valor")],
        ["Ventas registradas", ordered.length], ["Cierres registrados", closings.length],
      ]],
      ["Ventas", [14, 39, 18, 18, 17, 17, 17, 17, 17], ["Fecha de cobro", "Referencia", "Canal", "Pago", "Subtotal", "Descuento promo", "Ajuste manual", "Domicilio", "Total cobrado"], ordered.map((row) => [
        stats.paidDate(row), row.id, channels.LABELS[channels.channel(row)], stats.method(row),
        ...[row.subtotal ?? row.total, row.descuento, row.ajuste, row.domicilio, row.total].map(sortedMoney),
      ])],
      ["Gastos y compras", [15, 14, 18, 32, 18, 43, 15], ["Fecha", "Tipo", "Categoría", "Proveedor", "Valor", "Notas", "Soporte"], expenses.map((row) => [
        row.fecha, row.tipo, row.categoria, row.proveedor, sortedMoney(row.valor), row.notas, row.tieneSoporte ? "En el panel" : "—",
      ])],
      ["Cierres", [15, 16, 24, 20, 18, 18, 17, 43], ["Fecha", "Alcance", "Registrado por", "Método", "Sistema", "Contado", "Diferencia", "Notas"], closings.flatMap((row) => closingRows(row).map((payment) => [
        row.fecha, row.version === 2 ? "General" : "Mostrador", row.empleadoNombre || "", payment.method,
        ...[payment.expected, payment.counted, payment.difference].map(sortedMoney), row.notas || "",
      ]))],
    ];
    return sheets.map(([name, widths, headers, rows]) => ({ name, widths, rows: [headers, ...rows], headerRow: true, freezeRows: 1, filter: name !== "Resumen" }));

    function soldTotal(rows, key) { return sortedMoney(rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0)); }
  }

  return Object.freeze({ PAYMENTS, CATEGORIES, MAX_AMOUNT, validAmount, validDate, closingId, expectedPayments, closingRows,
    soldInPeriod, products, margin, stockMovement, inventory, workbook });
});
