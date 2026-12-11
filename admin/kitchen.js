(() => {
  "use strict";
  const { esc, fmt } = window.BarrioShared;
  const { tableLabel, statusOptions } = window.BarrioChannels;
  const controls = { Preparando: "Empezar preparación", Listo: "Marcar listo", Entregado: "Entregar en mesa", Pagado: "Confirmar pago", Cancelado: "Cancelar pedido" };
  const byTime = (order) => order.creadoEn?.toMillis?.() ?? new Date(order.creadoEn || 0).getTime();

  function render(host, orders, update, enableSound) {
    const open = orders.filter((order) => !["Pagado", "Cancelado"].includes(order.estado)).sort((a, b) => byTime(a) - byTime(b));
    const done = orders.filter((order) => ["Pagado", "Cancelado"].includes(order.estado)).slice(0, 10);
    const card = (order) => '<article class="order" data-channel="local_qr" data-order-id="' + esc(order.id) +
      '"><h3>' + esc(tableLabel(order.mesa)) + '</h3><p>' + esc(order.mesa?.sede || "") +
      '</p><p class="order-channel">' + esc(order.estado) + '</p><p>' +
      esc(order.nombre || "Cliente") + " · #" + esc(order.id.slice(-6).toUpperCase()) + '</p><ul class="kitchen-items">' +
      (order.items || []).map((item) => '<li>' + esc(String(item.q || 1)) + ' × ' +
        esc(item.sabores?.length ? item.sabores.join(" / ") : item.n || "Producto") + (item.s ? " · " + esc(item.s) : "") +
        (item.regalo ? " · Regalo" : "") + (item.adulto ? " · +18" : "") + '</li>').join("") +
      '</ul><p>' + esc(order.pago || "") + " · " + fmt(order.total) + '</p><div class="admin-actions">' +
      statusOptions({ ...order, canal: "local_qr" }).filter((state) => state !== order.estado).map((state) =>
        '<button class="' + (state === "Cancelado" ? "secondary danger-action" : "primary") + '" type="button" data-kitchen-state="' +
        esc(state) + '">' + controls[state] + '</button>').join("") + '</div></article>';

    host.innerHTML = '<article class="card"><div class="section-head"><div><h2>Cocina</h2><p>Pedidos de mesa en tiempo real.</p></div>' +
      '<button class="secondary" type="button" id="kitchenSound">Activar avisos</button></div>' +
      '<p id="kitchenFeedback" role="status" class="saved"></p><div class="kitchen-orders">' +
      (open.map(card).join("") || '<p class="notice">Por ahora no hay pedidos de mesa pendientes.</p>') +
      '</div>' + (done.length ? '<details><summary>Atendidos recientemente</summary><div class="kitchen-orders">' +
      done.map(card).join("") + '</div></details>' : '') + '</article>';
    host.querySelector("#kitchenSound").onclick = enableSound;
    host.querySelectorAll("[data-kitchen-state]").forEach((button) => {
      button.onclick = async () => {
        const state = button.dataset.kitchenState, row = button.closest("[data-order-id]");
        if (state === "Cancelado" && !confirm("¿Cancelar este pedido de mesa?")) return;
        row.querySelectorAll("button").forEach((item) => { item.disabled = true; });
        try {
          await update(row.dataset.orderId, state);
        } catch {
          const feedback = host.querySelector("#kitchenFeedback");
          if (feedback) feedback.textContent = "No se pudo actualizar. Revisa el pedido y vuelve a intentar.";
          row.querySelectorAll("button").forEach((item) => { item.disabled = false; });
        }
      };
    });
  }
  window.BarrioKitchen = Object.freeze({ render });
})();
