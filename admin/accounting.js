(() => {
  "use strict";
  const core = window.BarrioAccountingCore;
  const { esc, fmt, clean, dateKey } = window.BarrioShared;
  const tabs = { cash: "Cierre de caja", expenses: "Gastos y compras", cost: "Costos y margen", stock: "Inventario", export: "Exportar", audit: "Auditoría" };
  let context, view = "cash";

  const currency = (value) => value < 0 ? "−" + fmt(-value) : fmt(value);
  const empty = (text) => '<p class="notice">' + esc(text) + '</p>';
  const field = (label, input) => '<label class="field"><span>' + esc(label) + '</span>' + input + '</label>';
  const dateField = (label, name, value = dateKey()) => field(label, '<input type="date" name="' + name + '" value="' + esc(value) + '" max="' + dateKey() + '" required>');
  const moneyInput = (name, value = "") => '<input type="number" inputmode="numeric" min="0" max="' + core.MAX_AMOUNT + '" step="1" name="' + name + '" value="' + esc(value) + '" required>';
  const message = (node, text) => { if (node?.isConnected) node.textContent = text; };
  const table = (head, rows) => '<div class="account-table" tabindex="0" role="region" aria-label="' + esc(head[0]) + '"><table><thead><tr>' +
    head.map((label) => '<th scope="col">' + esc(label) + '</th>').join("") + '</tr></thead><tbody>' +
    rows.map((row) => '<tr>' + row.map((value) => '<td>' + value + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';

  async function paidSales(store, from, to) {
    const candidates = await store.getPaymentPeriod(from, to);
    return core.soldInPeriod(candidates, from, to);
  }
  const periodFields = () => dateField("Desde", "from", dateKey().slice(0, 8) + "01") + dateField("Hasta", "to");
  function range(form, output) {
    const from = form.elements.from.value, to = form.elements.to.value;
    if (core.validDate(from) && core.validDate(to) && from <= to) return [from, to];
    output.innerHTML = empty("Selecciona un rango válido.");
    return null;
  }

  function cash(panel, ctx) {
    panel.innerHTML = '<form class="card account-form"><h3>Cierre diario</h3><div class="account-fields">' + dateField("Fecha del cierre", "day") +
      '<button class="secondary" type="button" data-load-day>Consultar día</button></div>' +
      '<p class="muted">Compara las ventas cobradas con lo contado en efectivo y lo recibido por cada medio. Consulta los cierres anteriores en esta misma fecha.</p>' +
      '<div data-cash-lines></div><p role="status" data-feedback></p></form>';
    const { store, user } = ctx, form = panel.querySelector("form");
    const fieldset = form.querySelector("[data-cash-lines]"), feedback = form.querySelector("[data-feedback]");
    const day = form.elements.day, query = form.querySelector("[data-load-day]");
    let revision = 0;

    async function load() {
      if (!day.reportValidity() || !core.validDate(day.value)) return;
      const date = day.value, token = ++revision;
      message(feedback, "Consultando…");
      fieldset.replaceChildren();
      try {
        const [sales, previous] = await Promise.all([paidSales(store, date, date), store.getAccountPeriod("cierres", date, date)]);
        if (token !== revision || !form.isConnected) return;
        const saved = previous.find((row) => row.id === core.closingId(date));
        const current = core.expectedPayments(sales, date), expected = saved?.esperado || current;
        const changed = saved && Object.keys(current).some((key) => current[key] !== expected[key]);
        const lines = Object.entries(core.PAYMENTS).map(([key, label]) => [esc(label), currency(expected[key]),
          saved ? currency(saved.contado[key]) : '<label><span class="sr-only">Contado en ' + esc(label) + '</span>' + moneyInput("count-" + key, expected[key] === 0 ? 0 : "") + '</label>',
          saved ? currency(saved.contado[key] - expected[key]) : '<output data-difference="' + key + '">' + (expected[key] === 0 ? currency(0) : "—") + '</output>']);
        fieldset.innerHTML = table(["Método", "Sistema", "Contado", "Diferencia"], lines) + (saved
          ? '<p class="notice">Cierre guardado por ' + esc(saved.empleadoNombre) + (saved.notas ? ' · ' + esc(saved.notas) : '') + '</p>' +
            (changed ? '<p class="notice">Hay movimientos posteriores al cierre. Consulta Ventas para ver los importes actuales.</p>' : '')
          : field("Notas", '<textarea name="notes" maxlength="300" rows="2"></textarea>') + '<button class="primary" type="submit">Guardar cierre</button>') +
          previous.filter((row) => row.version !== 2).map((row) => '<p class="muted">Mostrador · ' + esc(row.empleadoNombre || "Empleado") +
            ' · Efectivo contado ' + currency(row.efectivoContado || 0) + ' · Diferencia ' + currency(row.diferencia || 0) + '</p>').join("");
        message(feedback, "");
        if (saved) return;
        fieldset.oninput = (event) => {
          if (!event.target.name?.startsWith("count-")) return;
          const key = event.target.name.slice(6), value = event.target.valueAsNumber;
          fieldset.querySelector('[data-difference="' + key + '"]').value = core.validAmount(value) ? currency(value - expected[key]) : "—";
        };
        form.onsubmit = async (event) => {
          event.preventDefault();
          const button = form.querySelector('button[type="submit"]');
          if (!button || button.disabled || date !== day.value) return;
          const counted = Object.fromEntries(Object.keys(expected).map((key) => [key, form.elements["count-" + key].valueAsNumber]));
          if (!Object.values(counted).every((value) => core.validAmount(value))) return;
          button.disabled = query.disabled = day.disabled = true;
          try {
            const refreshed = core.expectedPayments(await paidSales(store, date, date), date);
            if (Object.keys(expected).some((key) => refreshed[key] !== expected[key])) {
              message(feedback, "Entraron cambios en las ventas. Consulta el día de nuevo antes de cerrar.");
              return;
            }
            await store.saveDailyClosing(date, {
              version: 2, fecha: date, creadoEn: store.time(), empleadoUid: user.uid,
              empleadoNombre: clean(user.email || "Dueño", 100), esperado: refreshed, contado: counted,
              notas: clean(form.elements.notes.value, 300),
            });
            await load();
          } catch (error) {
            message(feedback, error.code === "closing-exists" ? "Esa fecha ya tiene cierre. Consulta el día de nuevo." : "No se pudo guardar el cierre. Revisa la conexión.");
          } finally { button.disabled = query.disabled = day.disabled = false; }
        };
      } catch { message(feedback, "No se pudo consultar el cierre. Vuelve a intentar."); }
    }
    form.addEventListener("submit", (event) => event.preventDefault());
    day.onchange = () => { ++revision; fieldset.replaceChildren(); message(feedback, ""); };
    query.onclick = load;
    load();
  }

  async function receiptImage(file) {
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || file.size > 18000000) throw new Error("photo");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
      const draw = canvas.getContext("2d", { alpha: false });
      draw.fillStyle = "#fff";
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [.8, .62, .42]) {
        const encoded = canvas.toDataURL("image/jpeg", quality);
        if (encoded.startsWith("data:image/jpeg;base64,") && encoded.length <= 480000) return encoded;
      }
      throw new Error("photo");
    } finally { URL.revokeObjectURL(url); }
  }

  function expenses(panel, { store, user, id }) {
    panel.innerHTML = '<form class="card account-form" data-expense><h3>Registrar gasto o compra</h3><div class="account-fields">' +
      field("Tipo", '<select name="type"><option>Gasto</option><option>Compra</option></select>') +
      field("Categoría", '<select name="category">' + core.CATEGORIES.map((item) => '<option>' + esc(item) + '</option>').join("") + '</select>') +
      field("Proveedor", '<input name="vendor" maxlength="120" required>') + field("Valor en COP", moneyInput("amount")) +
      dateField("Fecha del gasto", "day") + field("Foto del comprobante (opcional)", '<input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif">') +
      '</div>' + field("Notas", '<textarea name="notes" maxlength="300" rows="2"></textarea>') +
      '<button class="primary" type="submit">Registrar</button><p role="status" data-feedback></p></form>' +
      '<form class="card account-form" data-expense-list><h3>Gastos registrados</h3><div class="account-fields">' +
      dateField("Desde", "from", dateKey().slice(0, 8) + "01") + dateField("Hasta", "to") +
      '<button class="secondary" type="submit">Consultar</button></div><div data-rows></div></form>';
    const entry = panel.querySelector("[data-expense]"), list = panel.querySelector("[data-expense-list]");
    const feedback = entry.querySelector("[data-feedback]"), output = list.querySelector("[data-rows]");
    const submit = entry.querySelector('button[type="submit"]');
    entry.elements.amount.min = "1";
    let request = 0, expenseId = id();

    async function load() {
      const from = list.elements.from.value, to = list.elements.to.value;
      if (!core.validDate(from) || !core.validDate(to) || from > to) {
        output.innerHTML = empty("Selecciona un rango válido.");
        return;
      }
      const token = ++request;
      output.innerHTML = empty("Consultando…");
      try {
        const entries = await store.getAccountPeriod("gastos", from, to);
        if (token !== request || !list.isConnected) return;
        output.innerHTML = entries.length ? table(["Fecha", "Tipo", "Categoría", "Proveedor", "Valor", "Soporte"], entries.slice().reverse().map((expense, index) => [
          esc(expense.fecha), esc(expense.tipo), esc(expense.categoria), esc(expense.proveedor), currency(expense.valor),
          expense.tieneSoporte ? '<button type="button" class="secondary" data-receipt="' + index + '">Ver foto</button>' : "—",
        ])) : empty("Aún no hay gastos en estas fechas.");
        output.onclick = async (event) => {
          const button = event.target.closest("[data-receipt]");
          if (!button) return;
          const record = entries[entries.length - 1 - Number(button.dataset.receipt)];
          button.disabled = true;
          try {
            const photo = await store.getReceipt(record.id);
            if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo || "")) throw new Error("photo");
            if (!button.isConnected) return;
            const dialog = document.getElementById("accountReceipt"), image = dialog.querySelector("img");
            image.src = photo;
            dialog.showModal();
          } catch { message(feedback, "No se pudo abrir el comprobante."); }
          finally { button.disabled = false; }
        };
      } catch { output.innerHTML = empty("No se pudieron consultar los gastos."); }
    }

    entry.onsubmit = async (event) => {
      event.preventDefault();
      const fields = entry.elements, value = fields.amount.valueAsNumber, provider = clean(fields.vendor.value, 120);
      if (submit.disabled || !provider || !core.validAmount(value, 1) || !core.validDate(fields.day.value)) return;
      submit.disabled = true;
      message(feedback, "Guardando…");
      try {
        const file = fields.photo.files[0], photo = file ? await receiptImage(file) : null;
        await store.saveExpense(expenseId, {
          fecha: fields.day.value, tipo: fields.type.value, categoria: fields.category.value,
          proveedor: provider, valor: value, notas: clean(fields.notes.value, 300), tieneSoporte: !!photo,
          creadoEn: store.time(), actorUid: user.uid,
        }, photo);
        expenseId = id();
        entry.reset();
        message(feedback, "Registro guardado.");
        await load();
      } catch (error) { message(feedback, error.message === "photo" || error.name === "EncodingError" ? "No pudimos leer la foto. Prueba con un JPG o PNG más pequeño." : "No se pudo guardar el gasto."); }
      finally { submit.disabled = false; }
    };
    list.onsubmit = (event) => { event.preventDefault(); load(); };
    load();
  }

  function productSelect(products) {
    return field("Producto y presentación", '<select name="sku" required><option value="">Selecciona un producto</option>' +
      products.map((row) => '<option value="' + esc(row.key) + '">' + esc(row.label) + '</option>').join("") + '</select>');
  }

  function costs(panel, ctx) {
    const { store, user, getMenu } = ctx, products = core.products(getMenu());
    panel.innerHTML = '<form class="card account-form" data-cost><h3>Costo por presentación</h3>' +
      '<p class="muted">Registra en pesos el costo de un vaso, bebida o combo, con los ingredientes y el empaque de su receta.</p><div class="account-fields">' +
      productSelect(products) + field("Costo unitario en COP", moneyInput("amount")) + '</div>' +
      field("Receta o componentes del costo", '<textarea name="notes" rows="2" maxlength="300"></textarea>') +
      '<button class="primary" type="submit">Guardar costo</button><p role="status" data-feedback></p></form>' +
      '<form class="card account-form" data-margin><h3>Margen estimado</h3><div class="account-fields">' + periodFields() +
      '<button class="secondary" type="submit">Calcular</button></div><div data-rows></div></form>';
    const form = panel.querySelector("[data-cost]"), feedback = form.querySelector("[data-feedback]"), submit = form.querySelector('button[type="submit"]');
    const report = panel.querySelector("[data-margin]"), output = report.querySelector("[data-rows]");
    let catalogCosts, request = 0, revision;
    submit.disabled = true;

    function useCost() {
      const match = catalogCosts?.find((row) => row.id === form.elements.sku.value);
      revision = match?.revision || "";
      form.elements.amount.value = match?.valor ?? "";
      form.elements.notes.value = match?.receta || "";
    }
    async function load() {
      const dates = range(report, output);
      if (!dates) return;
      const token = ++request;
      output.innerHTML = empty("Consultando ventas y costos…");
      try {
        const [sales, rows] = await Promise.all([paidSales(store, ...dates), store.getAccountRows("costos")]);
        if (token !== request || !form.isConnected) return;
        const first = !catalogCosts;
        catalogCosts = rows;
        if (first) useCost();
        submit.disabled = false;
        const model = core.margin(sales, getMenu(), rows);
        const metrics = [["Ingresos de productos", model.revenue], ["Costo estimado", model.cost], ["Margen bruto", model.gross],
          ["Margen de pedidos con promo", model.promoActual], ["Esos pedidos a precio normal", model.promoNormal],
          ["Diferencia por promociones", model.promoActual - model.promoNormal], ["Costo de productos de regalo", model.promoCost]];
        output.innerHTML = '<dl class="account-metrics">' + metrics.map(([key, value]) => '<div><dt>' + key + '</dt><dd>' + currency(Math.round(value)) + '</dd></div>').join("") + '</dl>' +
          '<p class="muted">' + model.eligible + ' ventas con todos sus costos · ' + model.missing + ' sin costo completo · ' + model.promos + ' promos comparables. Se aplican los costos y el precio normal configurados actualmente. Mitad y mitad reparte el costo entre los sabores.</p>';
      } catch { output.innerHTML = empty("No se pudieron consultar los costos. Vuelve a intentar."); }
    }
    form.elements.sku.onchange = useCost;
    form.onsubmit = async (event) => {
      event.preventDefault();
      const product = products.find((row) => row.key === form.elements.sku.value);
      if (submit.disabled || !product || !core.validAmount(form.elements.amount.valueAsNumber)) return;
      submit.disabled = true;
      form.elements.sku.disabled = true;
      try {
        await store.saveAccountRecord("costos", product.key, {
          nombre: clean(product.label, 140), valor: form.elements.amount.valueAsNumber,
          receta: clean(form.elements.notes.value, 300), actorUid: user.uid, actualizadoEn: store.time(),
        }, revision);
        catalogCosts = null;
        message(feedback, "Costo guardado.");
        await load();
      } catch (error) { message(feedback, error.code === "account-conflict" ? "Otro usuario cambió este costo. Elige de nuevo el producto después de recalcular." : "No se pudo guardar el costo."); }
      finally { submit.disabled = false; form.elements.sku.disabled = false; }
    };
    report.onsubmit = (event) => { event.preventDefault(); load(); };
    load();
  }

  function inventory(panel, ctx) {
    const { store, user, getMenu } = ctx;
    const products = core.products(getMenu()).filter((row) => row.entry.group === "bebidas");
    panel.innerHTML = '<form class="card account-form" data-stock><h3>Contar existencias</h3>' +
      '<p class="muted">Cuenta las unidades disponibles de una presentación. Las ventas cobradas posteriores se restan automáticamente.</p><div class="account-fields">' +
      productSelect(products) + field("Unidades contadas", moneyInput("count")) + field("Avisar cuando queden", moneyInput("threshold")) + '</div>' +
      '<button class="primary" type="submit" disabled>Guardar conteo</button><p role="status" data-feedback></p></form>' +
      '<section class="card account-form"><h3>Existencias de licores y bebidas</h3><button class="secondary" type="button" data-refresh>Actualizar existencias</button><div data-rows></div></section>';
    const form = panel.querySelector("[data-stock]"), feedback = form.querySelector("[data-feedback]");
    const output = panel.querySelector("[data-rows]"), submit = form.querySelector('button[type="submit"]');
    const refresh = panel.querySelector("[data-refresh]");
    let stockRows, revision = "", fetching = false, saving = false, subscribed = false, token = 0;

    function select() {
      const row = stockRows?.find((item) => item.id === form.elements.sku.value);
      revision = row?.revision || "";
      form.elements.count.value = "";
      form.elements.threshold.value = row?.minimo ?? "";
    }
    async function load() {
      if (!form.isConnected) return;
      const request = ++token;
      fetching = refresh.disabled = true;
      try {
        const rows = await store.getAccountRows("inventario");
        if (!form.isConnected || request !== token) return;
        if (!stockRows) { stockRows = rows; select(); } else stockRows = rows;
        const first = rows.reduce((earliest, row) => !earliest || row.fecha < earliest ? row.fecha : earliest, "");
        const sales = first ? await paidSales(store, first, dateKey()) : [];
        if (!form.isConnected || request !== token) return;
        const current = core.inventory(sales, rows, getMenu());
        output.innerHTML = current.length ? table(["Presentación", "Unidades restantes", "Aviso desde", "Estado"], current.map((row) => [
          esc(row.nombre), String(row.remaining), String(row.minimo), row.remaining <= row.minimo ? '<strong class="low-stock">Stock bajo</strong>' : "Disponible",
        ])) : empty("Registra el primer conteo para activar el seguimiento de existencias.");
        if (!subscribed) {
          subscribed = true;
          stopStock = store.watchStockChanges?.(load);
        }
      } catch { output.innerHTML = empty("No se pudieron consultar las existencias."); }
      finally {
        if (request === token) {
          fetching = refresh.disabled = false;
          submit.disabled = saving || !stockRows;
        }
      }
    }
    refresh.onclick = load;
    form.elements.sku.onchange = select;
    form.onsubmit = async (event) => {
      event.preventDefault();
      const row = products.find((product) => product.key === form.elements.sku.value);
      const base = form.elements.count.valueAsNumber, min = form.elements.threshold.valueAsNumber;
      if (saving || fetching || !row || !core.validAmount(base) || !core.validAmount(min)) return;
      saving = submit.disabled = form.elements.sku.disabled = true;
      try {
        revision = await store.saveAccountRecord("inventario", row.key, {
          nombre: clean(row.label, 140), base, minimo: min, fecha: dateKey(), actorUid: user.uid, actualizadoEn: store.time(),
        }, revision);
        form.elements.count.value = "";
        message(feedback, "Conteo guardado.");
        await load();
      } catch (error) { message(feedback, error.code === "account-conflict" ? "El conteo cambió en otra sesión. Actualiza, selecciona de nuevo y vuelve a contar." : "No se pudo guardar el conteo."); }
      finally { saving = form.elements.sku.disabled = false; submit.disabled = fetching || !stockRows; }
    };
    load();
  }

  let stopStock;
  function stopWatchingStock() { stopStock?.(); stopStock = null; }

  function exportAccounts(panel, { store }) {
    panel.innerHTML = '<form class="card account-form"><h3>Excel para el contador</h3><p class="muted">Descarga ventas cobradas, gastos y cierres de las fechas elegidas.</p>' +
      '<div class="account-fields">' + periodFields() + '<button type="submit" class="primary">Descargar Excel</button></div><p role="status" data-feedback></p></form>';
    const form = panel.querySelector("form"), button = form.querySelector("button"), feedback = form.querySelector("[data-feedback]");
    form.onsubmit = async (event) => {
      event.preventDefault();
      const from = form.elements.from.value, to = form.elements.to.value;
      if (button.disabled) return;
      if (!core.validDate(from) || !core.validDate(to) || from > to) { message(feedback, "Selecciona un rango válido."); return; }
      button.disabled = true;
      message(feedback, "Preparando el Excel…");
      try {
        const [sales, expenses, closings] = await Promise.all([
          paidSales(store, from, to), store.getAccountPeriod("gastos", from, to), store.getAccountPeriod("cierres", from, to),
        ]);
        if (!form.isConnected) return;
        window.BarrioIceXlsx.download("barrio-ice-contabilidad-" + from + "-" + to + ".xlsx", core.workbook({ sales, expenses, closings, from, to }));
        message(feedback, "Excel preparado.");
      } catch { message(feedback, "No se pudo exportar. Revisa la conexión e inténtalo de nuevo."); }
      finally { button.disabled = false; }
    };
  }

  function audit(panel, { store }) {
    panel.innerHTML = '<form class="card account-form"><h3>Historial de cambios</h3><div class="account-fields">' + periodFields() +
      '<button type="submit" class="secondary">Consultar</button></div><div data-rows></div></form>';
    const form = panel.querySelector("form"), output = form.querySelector("[data-rows]");
    const formatter = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", dateStyle: "short", timeStyle: "short" });
    const names = { configuracion: "Configuración", inventario: "Inventario", costo: "Costo", equipo: "Equipo", anulacion: "Anulación" };
    const fields = { precios: "Precios", dailyPricing: "Precios por día", promos: "Días de 2x1", cat: "Granizados", bebidas: "Bebidas", combos: "Combos",
      efectivo: "Efectivo", deliveryPricing: "Tarifas de domicilio", brandPhrases: "Frases", campaigns: "Eventos y promos", siteNavigation: "Navegación" };
    let request = 0;
    async function load() {
      const dates = range(form, output);
      if (!dates) return;
      const token = ++request;
      output.innerHTML = empty("Consultando cambios…");
      try {
        const entries = await store.getAccountAudit(...dates);
        if (!form.isConnected || token !== request) return;
        output.innerHTML = entries.length ? table(["Fecha y hora", "Cambio", "Cuenta", "Detalle"], entries.map((row) => {
          const stamp = new Date(row.creadoEn?.toDate?.() || row.creadoEn);
          const details = row.detalle || (row.campos || []).filter((name) => !name.endsWith("Revision")).map((name) => fields[name] || name).join(", ") || row.recurso;
          return [Number.isNaN(+stamp) ? "—" : esc(formatter.format(stamp)), esc(names[row.tipo] || row.tipo), esc(row.actorNombre || row.actorUid), esc(details || "—")];
        })) + (entries.length >= 200 ? '<p class="muted">Se muestran los 200 cambios más recientes del rango.</p>' : '') : empty("Aún no hay cambios registrados en estas fechas.");
      } catch { output.innerHTML = empty("No se pudo consultar el historial."); }
    }
    form.onsubmit = (event) => { event.preventDefault(); load(); };
    load();
  }

  function render(host, next) {
    if (context?.host === host && host.querySelector("[data-account-panel]")) return;
    context = { ...next, host };
    host.innerHTML = '<section class="accounting"><h2>Contabilidad</h2><nav class="quick-periods account-tabs" aria-label="Contabilidad">' +
      Object.entries(tabs).map(([key, label]) => '<button type="button" data-account-view="' + key + '">' + esc(label) + '</button>').join("") +
      '</nav><div data-account-panel></div></section>';
    const panel = host.querySelector("[data-account-panel]");
    function show(key) {
      view = key;
      stopWatchingStock();
      for (const button of host.querySelectorAll("[data-account-view]")) {
        const active = button.dataset.accountView === key;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      }
      ({ cash, expenses, cost: costs, stock: inventory, export: exportAccounts, audit }[key])(panel, context);
    }
    host.querySelector(".account-tabs").onclick = (event) => {
      const button = event.target.closest("[data-account-view]");
      if (button && button.dataset.accountView !== view) show(button.dataset.accountView);
    };
    show(view);
  }

  const receipt = document.getElementById("accountReceipt");
  receipt.querySelector("button").onclick = () => receipt.close();
  receipt.addEventListener("close", () => receipt.querySelector("img").removeAttribute("src"));
  window.BarrioAccounting = Object.freeze({ render, stop() { context = null; view = "cash"; stopWatchingStock(); receipt.close(); } });
})();
