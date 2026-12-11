(() => {
  "use strict";
  const channels = window.BarrioChannels;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const local = params.get("canal") === "local" && !params.has("pedido");
  const mesa = params.get("mesa"), qr = params.get("qr");
  let table = null, error = "", pending = false;
  const labels = {
    "invalid-table": "Este código de mesa ya no está disponible. Pide el QR vigente al equipo.",
    "table-unavailable": "El pedido por mesa está temporalmente fuera de servicio.",
    "table-menu-disabled": "La carta para pedidos por mesa está cerrada.",
    "table-network": "No pudimos comprobar la mesa. Revisa tu conexión y vuelve a escanear el QR.",
  };
  const text = () => table ? channels.tableLabel(table) : "";
  const type = () => local ? "local_qr" : $("delivery").value;
  const fee = (menu) => channels.deliveryFee(menu, type(), $("neighborhood").value);
  const buttonText = () => local ? "Enviar pedido a cocina" : "Enviar pedido por WhatsApp ↗";

  function update() {
    $("tableStatus").textContent = table ? "Estás en " + (table.kind === "zona" ? "la zona " : "la mesa ") + table.label
      : pending ? "Verificando el QR…" : "Pedido en el local";
    $("tableHelp").textContent = table ? [table.sede, "Tu pedido llegará al equipo de cocina."].filter(Boolean).join(" · ")
      : labels[error] || "";
    $("checkoutTable").textContent = text();
    $("checkoutTable").hidden = !table;
    $("leaveTable").hidden = !error;
    if (local && !$("send").dataset.saving) $("send").disabled = !table;
    document.dispatchEvent(new Event("barrio:order-mode"));
  }

  function invalidate(code) {
    table = null;
    error = code;
    update();
  }

  async function inspect() {
    if (!channels.validTableId(mesa) || !channels.validToken(qr)) return invalidate("invalid-table");
    pending = true;
    update();
    try {
      const query = new URLSearchParams({ canal: "local", mesa, qr });
      const response = await fetch("/api/catalog-order?" + query, { signal: AbortSignal.timeout(10000) });
      const data = await response.json();
      if (response.ok && data.mesa?.id === mesa) table = data.mesa;
      else error = data.code || "table-unavailable";
    } catch {
      error = "table-network";
    } finally {
      pending = false;
      update();
    }
  }

  window.BarrioOrderMode = Object.freeze({
    local, type, fee, buttonText, get table() { return table; },
    get error() { return labels[error] || ""; },
    reference: local ? { mesa, qr } : null,
    returnUrl: local ? location.pathname + location.search + "#carta" : "./",
    invalidate,
  });
  if (local) {
    if (!location.hash) history.replaceState(history.state, "", "#carta");
    $("floatWa").hidden = true;
    for (const id of ["phoneField", "deliveryField", "addressBox", "notesField", "cashBox"]) $(id).hidden = true;
    $("checkoutHelp").textContent = "Tu pedido llegará a cocina. Puedes seguir su estado aquí mismo.";
    $("send").textContent = buttonText();
    $("tableBanner").hidden = false;
    inspect();
  }
})();
