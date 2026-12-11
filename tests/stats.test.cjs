const assert = require("node:assert/strict");
const stats = require("../admin/stats-core.js");
const result = stats.aggregate([
  { id: "online", fecha: "2026-11-08", total: 12000, descuento: 0, pago: "Efectivo", items: [{ n: "Granizado", sabores: ["Mora"], s: "Pequeño", q: 1, g: true }], entrega: { tipo: "recoger" }, creadoEn: new Date("2026-11-08T12:00:00") },
  { id: "local", canal: "mostrador", fecha: "2026-11-08", total: 15000, descuento: 3000, metodoPago: "Nequi", items: [{ n: "Granizado", sabores: ["Lulo"], s: "Mediano", q: 1, g: true }, { n: "Granizado", sabores: ["Lulo"], s: "Mediano", q: 1, g: true, regalo: true }], creadoEn: new Date("2026-11-08T13:00:00") },
  { id: "void", anulada: true, total: 99000 },
]);
assert.equal(result.total, 27000); assert.equal(result.n, 2); assert.equal(result.channels.recoger, 12000); assert.equal(result.channels.mostrador, 15000); assert.equal(result.freeGranizados, 1); assert.equal(result.cash, 12000);
assert.equal(result.paidTotal, 15000);
assert.equal(result.paidPay.Nequi, 15000);
const byChannel = stats.aggregate([
  { canal: "local_qr", estado: "Pagado", pago: "Caja", total: 9000 },
  { entrega: { tipo: "domicilio" }, pago: "Nequi", total: 12000 },
  { canal: "local_qr", estado: "Cancelado", total: 9000 },
], { dateKey: "2026-12-10" });
assert.deepEqual(byChannel.channels, { local_qr: 9000, domicilio: 12000 });
assert.equal(byChannel.cash, 9000);
assert.equal(byChannel.tables, 1);
const twoFlavors = stats.aggregate([{ fecha: "2026-11-08", items: [
  { n: "Granizado", sabores: ["Mango"], secondFlavor: "Maracuyá", s: "Mediano", q: 1, g: true },
  { n: "Granizado", sabores: ["Maracuyá"], s: "Mediano", q: 1, g: true, regalo: true },
] }]);
assert.equal(twoFlavors.flavors.Mango, 1);
assert.equal(twoFlavors.gifts.Maracuyá, 1, "El regalo solo debe contarse una vez");
const mixed = stats.aggregate([{ fecha: "2026-11-08", items: [
  { n: "Granizado", sabores: ["Mango", "Lulo"], secondFlavor: "Maracuyá", q: 1, g: true },
  { n: "Granizado", sabores: ["Maracuyá"], q: 1, g: true, regalo: true },
] }]);
assert.equal(mixed.flavors.Mango, .5);
assert.equal(mixed.flavors.Lulo, .5);
assert.equal(mixed.gifts.Maracuyá, 1);
const embeddedOnly = stats.aggregate([{ fecha: "2026-11-08", items: [
  { n: "Granizado", sabores: ["Mango"], secondFlavor: "Maracuyá", s: "Mediano", q: 1, g: true },
] }]);
assert.equal(embeddedOnly.flavors.Mango, 1);
assert.equal(embeddedOnly.gifts.Maracuyá, 1, "Un segundo sabor sin línea de regalo explícita debe contarse");
console.log("Stats core: 6 casos aprobados.");

const accounting = require("../admin/accounting-core.js");
const menu = require("../shared/menu-schema.js").mergeMenu({
  cat: [{ n: "Mora" }, { n: "Lulo" }], bebidas: [{ n: "Gaseosa", p: 3000 }],
  combos: [{ n: "Combo hielo", p: 15000, items: [{ n: "Gaseosa", q: 2 }] }],
  precios: { semana: [10000, 15000, 18000], finde: [10000, 15000, 18000] },
});
const products = accounting.products(menu), key = (name) => products.find((row) => row.label === name)?.key;
const drink = key("Gaseosa");
const drinkSale = { id: "s1", canal: "mostrador", collection: "ventas_local", metodoPago: "Nequi", total: 6000, fecha: "2026-12-11", creadoEn: "2026-12-12T04:59:59Z",
  items: [{ n: "Gaseosa", tipo: "bebida", q: 2 }] };
const tableSale = { id: "s2", canal: "local_qr", collection: "pedidos", estado: "Pagado", pago: "Caja", total: 15000, fecha: "2026-12-10", pagadoEn: "2026-12-12T04:59:59Z",
  items: [{ n: "Combo hielo", tipo: "combo", q: 1 }] };
const promoSale = { id: "s3", canal: "recoger", collection: "pedidos", estado: "Pagado", pago: "Nequi", total: 12000, descuento: 12000, fecha: "2026-12-11", pagadoEn: "2026-12-11T15:00:00Z",
  items: [{ n: "Granizado de Mora", sabores: ["Mora"], s: "Pequeño", g: true, q: 1 }, { n: "Granizado", sabores: ["Lulo"], s: "Pequeño", g: true, q: 1, regalo: true }] };
assert.equal(stats.paidDate(tableSale), "2026-12-11");
const ofDay = accounting.soldInPeriod([drinkSale, tableSale, tableSale, promoSale, { ...drinkSale, id: "void", anulada: true }], "2026-12-11", "2026-12-11");
assert.equal(ofDay.length, 3);
assert.deepEqual(accounting.expectedPayments(ofDay, "2026-12-11"), { efectivo: 15000, nequi: 18000, breb: 0, bancolombia: 0, daviplata: 0, otro: 0 });
assert.deepEqual(accounting.stockMovement(tableSale, menu), { [drink]: 2 });
const stock = [{ id: drink, base: 5, minimo: 1, actualizadoEn: "2026-12-11T12:00:00Z" }];
assert.equal(accounting.inventory(ofDay, stock, menu)[0].remaining, 1);
assert.equal(accounting.inventory(ofDay.filter(({ id }) => id !== "s1"), stock, menu)[0].remaining, 3);
assert.equal(accounting.inventory(ofDay, [{ ...stock[0], actualizadoEn: "2026-12-12T04:59:59Z" }], menu)[0].remaining, 5);
const normalCosts = [{ id: key("Mora · Pequeño"), valor: 4000 }, { id: key("Lulo · Pequeño"), valor: 3000 }];
const margins = accounting.margin([promoSale, drinkSale], menu, normalCosts);
assert.equal(margins.gross, 5000);
assert.equal(margins.promoNormal, 6000);
assert.equal(margins.promoActual, 5000);
assert.equal(margins.promoCost, 3000);
assert.equal(margins.missing, 1);
const cashTotals = accounting.expectedPayments(ofDay, "2026-12-11");
const workbook = accounting.workbook({ sales: ofDay, expenses: [{ valor: 4000 }], closings: [{ version: 2, fecha: "2026-12-11", esperado: cashTotals, contado: { ...cashTotals, efectivo: 13000 } }], from: "2026-12-11", to: "2026-12-11" });
assert.deepEqual(workbook.map(({ name }) => name), ["Resumen", "Ventas", "Gastos y compras", "Cierres"]);
assert.equal(workbook[3].rows[1][6].value, -2000);
assert.equal(workbook[1].rows[2][2], "Mostrador");
console.log("Contabilidad: cobros por día, margen con 2x1, inventario y valores del Excel verificados.");
