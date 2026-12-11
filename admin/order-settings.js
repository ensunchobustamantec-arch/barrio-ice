(() => {
  "use strict";
  const { esc, clean, fmt, SITE_URL } = window.BarrioShared;
  const model = window.BarrioChannels;
  const $ = (id) => document.getElementById(id);
  const dialog = $("orderSettingsDialog"), forms = $("orderSettingsForms");
  const status = $("orderSettingsStatus");
  let tables = [], locations = [], store, busy, tableReady, revision, deliveryRevision;

  function flash(text) { status.textContent = text; }
  const option = (value, label, selected) => '<option value="' + esc(value) + '"' +
    (value === selected ? " selected" : "") + ">" + esc(label) + "</option>";
  const tableURL = (table) => {
    const preview = /^barrio-ice-.+\.vercel\.app$/.test(location.hostname);
    const local = ["localhost", "127.0.0.1"].includes(location.hostname);
    const url = new URL("/", preview || local ? location.origin : SITE_URL);
    url.search = new URLSearchParams({ canal: "local", mesa: table.id, qr: table.token });
    url.hash = "carta";
    return url.href;
  };
  const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");

  function tableRow(item) {
    return '<fieldset class="site-editor-row table-editor-row" data-table-id="' + esc(item.id) + '">' +
      '<legend>' + esc(model.tableLabel(item)) + '</legend><div class="order-setting-fields">' +
      '<label class="field"><span>Tipo</span><select name="kind">' + option("mesa", "Mesa", item.kind) + option("zona", "Zona", item.kind) + '</select></label>' +
      '<label class="field"><span>Número o nombre</span><input name="label" required maxlength="36" value="' + esc(item.label) + '"></label>' +
      '<label class="field"><span>Sede</span><select name="sedeId">' + option("", "Local principal", item.sedeId) +
      locations.map((row) => option(row.id, row.name, item.sedeId)).join("") + '</select></label>' +
      '<label class="check"><input name="active" type="checkbox"' + (item.active ? " checked" : "") + '> Activa</label></div>' +
      '<div class="catalog-row-actions"><button class="secondary" data-table-action="copy" type="button">Copiar enlace</button>' +
      '<button class="secondary" data-table-action="png" type="button">PNG</button><button class="secondary" data-table-action="pdf" type="button">PDF</button>' +
      '<button class="secondary" data-table-action="rotate" type="button">Cambiar QR</button>' +
      '<button class="secondary danger-action" data-table-action="delete" type="button">Quitar</button></div></fieldset>';
  }

  function renderTables() {
    $("tableRows").innerHTML = tables.map(tableRow).join("") || '<p class="muted">Aún no tienes mesas ni zonas.</p>';
    $("tableSubmit").disabled = !tableReady;
    $("newTable").disabled = !tableReady;
  }

  function changeTables() {
    for (const row of $("tableRows").querySelectorAll("[data-table-id]")) {
      const item = tables.find((table) => table.id === row.dataset.tableId);
      for (const name of ["kind", "label", "sedeId"]) item[name] = row.querySelector('[name="' + name + '"]').value.trim();
      item.active = row.querySelector('[name="active"]').checked;
    }
  }

  function zoneRow(name, fee) {
    return '<div class="order-setting-fields delivery-zone"><label class="field"><span>Barrio o zona</span>' +
      '<input name="zoneName" maxlength="60" value="' + esc(name) + '"></label>' +
      '<label class="field"><span>Tarifa en COP</span><input name="zoneFee" type="number" min="0" max="' + model.MAX_FEE +
      '" step="1" inputmode="numeric" value="' + esc(fee) + '"></label>' +
      '<button class="secondary" type="button" data-remove-zone>Quitar</button></div>';
  }

  function syncDelivery() {
    const enabled = $("deliveryPricingEnabled").checked;
    const inputs = $("deliverySettings").querySelectorAll('input:not(#deliveryPricingEnabled), [data-remove-zone], #addDeliveryZone');
    inputs.forEach((node) => { node.disabled = !enabled; });
  }

  function setBusy(value) {
    busy = value;
    forms.inert = value;
  }

  $("newTable").onclick = () => {
    if (tables.length >= 100) { flash("Puedes registrar hasta 100 mesas o zonas."); return; }
    changeTables();
    tables.push({ id: token().slice(0, 20), label: "", kind: "mesa", sedeId: "", active: true, token: token() });
    renderTables();
    $("tableRows").lastElementChild.querySelector('[name="label"]').focus();
  };
  $("tableRows").onclick = async (event) => {
    const button = event.target.closest("[data-table-action]");
    if (!button || busy) return;
    changeTables();
    const item = tables.find((table) => table.id === button.closest("[data-table-id]").dataset.tableId);
    if (!item) return;
    const action = button.dataset.tableAction;
    if (action === "delete" || action === "rotate") {
      if (!confirm(action === "delete" ? "¿Quitar este punto de pedido?" : "¿Cambiar el código? El anterior dejará de funcionar cuando guardes.")) return;
      if (action === "delete") tables = tables.filter((table) => table !== item);
      else item.token = token();
      renderTables();
      flash("Guarda las mesas para publicar el cambio.");
      return;
    }
    const published = store.published.find((row) => row.id === item.id);
    if (!published || ["label", "token", "kind", "sedeId", "active"].some((key) => published[key] !== item[key]) || !item.active) {
      flash("Activa y guarda la mesa antes de descargar el QR.");
      return;
    }
    const url = tableURL(item);
    try {
      if (action === "copy") {
        await navigator.clipboard.writeText(url);
        flash("Enlace copiado.");
        return;
      }
      setBusy(true);
      const canvas = await window.BarrioTableQR.artwork(url, model.tableLabel(item), locations.find((row) => row.id === item.sedeId)?.name);
      const blob = action === "pdf" ? await window.BarrioTableQR.pdf(canvas) : await new Promise((resolve) => canvas.toBlob(resolve));
      if (!blob) throw new Error("download");
      const download = document.createElement("a");
      download.download = "barrio-ice-" + item.kind + "-" + item.label.replace(/[^\p{L}\p{N}-]+/gu, "-") + "." + action;
      download.href = URL.createObjectURL(blob);
      download.click();
      const resource = download.href;
      setTimeout(() => URL.revokeObjectURL(resource), 60000);
      flash("QR listo para imprimir.");
    } catch {
      flash("No se pudo preparar el archivo o copiar el enlace. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };
  $("tablesSettings").onsubmit = async (event) => {
    event.preventDefault();
    if (busy || !tableReady) return;
    changeTables();
    const data = tables.map((table) => ({ ...table, label: clean(table.label, 36) }));
    if (data.some((table) => !table.label || (table.sedeId && !locations.some((row) => row.id === table.sedeId)))) {
      flash("Completa el nombre y la sede de cada mesa o zona.");
      return;
    }
    const keys = data.map((table) => [table.sedeId, table.kind, model.keyFor(table.label)].join("|"));
    if (new Set(keys).size !== keys.length) { flash("Hay mesas o zonas repetidas en la misma sede."); return; }
    setBusy(true);
    try {
      revision = await store.saveTables(data, revision);
      store.published = data;
      tables = data.map((row) => ({ ...row }));
      renderTables();
      flash("Mesas guardadas.");
    } catch (error) {
      flash(error.code === "order-settings-conflict" ? "Otro usuario cambió las mesas. Cierra y vuelve a abrir para actualizar." : "No pudimos guardar las mesas. Revisa tu conexión.");
    } finally { setBusy(false); }
  };

  $("deliveryPricingEnabled").onchange = syncDelivery;
  $("addDeliveryZone").onclick = () => {
    if ($("deliveryZones").childElementCount >= 75) return flash("Puedes registrar hasta 75 barrios o zonas.");
    $("deliveryZones").insertAdjacentHTML("beforeend", zoneRow("", ""));
    $("deliveryZones").lastElementChild.querySelector("input").focus();
  };
  $("deliveryZones").onclick = (event) => event.target.closest("[data-remove-zone]")?.closest(".delivery-zone").remove();
  $("deliverySettings").onsubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const enabled = $("deliveryPricingEnabled").checked, base = $("deliveryFeeBase").valueAsNumber;
    const zones = [...$("deliveryZones").querySelectorAll(".delivery-zone")].map((row) => {
      const name = clean(row.querySelector('[name="zoneName"]').value, 60);
      return { name, key: model.keyFor(name), fee: row.querySelector('[name="zoneFee"]').valueAsNumber };
    });
    if (enabled && (!Number.isSafeInteger(base) || base < 0 || base > model.MAX_FEE ||
        zones.some((row) => !row.key || !Number.isSafeInteger(row.fee) || row.fee < 0 || row.fee > model.MAX_FEE) ||
        new Set(zones.map((row) => row.key)).size !== zones.length)) {
      flash("Escribe tarifas enteras y un nombre distinto para cada barrio.");
      return;
    }
    const data = enabled ? { base, zones: zones.map(({ name, fee }) => ({ name, fee })),
      zoneFees: Object.fromEntries(zones.map(({ key, fee }) => [key, fee])) } : null;
    setBusy(true);
    try {
      deliveryRevision = await store.saveDelivery(data, deliveryRevision);
      flash(data ? "Tarifas de domicilio guardadas." : "El domicilio se cobrará aparte.");
    } catch (error) {
      flash(error.code === "order-settings-conflict" ? "Otro usuario cambió las tarifas. Cierra y vuelve a abrir para actualizar." : "No pudimos guardar las tarifas. Revisa tu conexión.");
    } finally { setBusy(false); }
  };

  $("closeOrderSettings").onclick = () => { if (!busy) dialog.close(); };
  dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  window.BarrioOrderSettings = {
    async open(menu, connection) {
      if (dialog.open || busy) return;
      store = { ...connection, published: [] };
      const pricing = menu.deliveryPricing;
      deliveryRevision = menu.deliveryRevision || "";
      locations = Array.isArray(menu.locations) ? menu.locations.filter((row) => row?.id) : [];
      $("deliveryPricingEnabled").checked = Number.isSafeInteger(pricing?.base);
      $("deliveryFeeBase").value = pricing?.base ?? "";
      $("deliveryZones").innerHTML = (pricing?.zones || []).map((row) => zoneRow(row.name, row.fee)).join("");
      syncDelivery();
      tables = [];
      tableReady = false;
      renderTables();
      flash("Cargando mesas…");
      dialog.showModal();
      const opened = store;
      try {
        const config = await connection.readTables();
        if (store !== opened || !dialog.open) return;
        revision = config.revision || "";
        opened.published = Array.isArray(config.tables) ? config.tables : [];
        tables = opened.published.map((row) => ({ ...row }));
        tableReady = true;
        renderTables();
        flash("");
      } catch {
        if (store === opened && dialog.open) flash("No pudimos abrir las mesas. Revisa las reglas de Firestore.");
      }
    },
    close() { dialog.close(); },
  };
})();
