/* Barrio Ice · venta presencial. Mantiene la UI aislada de admin.js. */
(function (root) {
  "use strict";

  const state = {
    cart: [], selected: "", promo: true, payment: "Efectivo", adjustment: 0,
    adjustmentReason: "", sales: [], unsubscribe: null, saving: false,
    notice: "", lastSale: null, dayKey: "", pricingKey: "", activePromo: null,
  };
  const money = (value, helpers) => helpers.fmt(Math.max(0, Number(value) || 0));
  const saleDate = (value) => value?.toDate ? value.toDate() : new Date(value || 0);
  const saleSort = (left, right) => saleDate(right.creadoEn) - saleDate(left.creadoEn);
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random())
    .replace(/-/g, "");

  const catalog = root.BarrioCatalog;
  const pricingOptions = () => ({ promo: state.promo ? undefined : "ninguna" });
  function productOptions(entry, ctx, day) { return catalog.presentations(entry.item, entry.group, ctx.menu, day, pricingOptions()); }
  function displayName(item) {
    const flavors = Array.isArray(item.sabores) ? item.sabores : [];
    return flavors.length ? "Granizado de " + flavors.join(" / ") + (item.secondFlavor ? " · 2x1: " + flavors[0] + " + " + item.secondFlavor : "") : item.n;
  }
  function removeOne(index) {
    const item = state.cart[index];
    if (!item) return;
    if (item.q > 1) item.q -= 1;
    else state.cart.splice(index, 1);
  }
  function addItem(item) {
    const same = state.cart.find((line) => line.n === item.n && line.s === item.s &&
      JSON.stringify(line.sabores || []) === JSON.stringify(item.sabores || []) &&
      line.secondFlavor === item.secondFlavor && line.presentationId === item.presentationId && line.productId === item.productId);
    if (same) same.q += 1;
    else state.cart.push(item);
  }
  function current(ctx) {
    return root.BarrioDailyPricing.calcOrderTotal(state.cart, undefined, ctx.menu, { promo: state.promo ? undefined : "ninguna" });
  }
  function render(ctx) {
    const target = document.getElementById("adminView");
    if (!target || !ctx.menu || !ctx.user) return;
    const day = root.BarrioDailyPricing.dayIndex();
    const plan = ctx.pricing.planForDay(undefined, ctx.menu), today = root.BarrioDailyPricing.dateKey();
    const pricingKey = JSON.stringify([today, plan.promo, plan.prices]);
    if (!state.cart.length || state.dayKey !== today || state.activePromo !== plan.active) state.promo = plan.active;
    if (state.pricingKey && state.pricingKey !== pricingKey && state.cart.length) state.notice = "✓ Actualizamos los precios y la promo de esta venta.";
    state.dayKey = today; state.pricingKey = pricingKey; state.activePromo = plan.active;
    const entries = catalog.products(ctx.menu);
    const next = state.cart.map((line) => catalog.resolve(line, entries, ctx.menu, day, pricingOptions())).filter(Boolean);
    if (next.length < state.cart.length) state.notice = "Quitamos los productos que ya no están disponibles.";
    state.cart = next;
    const result = current(ctx);
    const flavors = entries.filter((entry) => entry.group === "cat" && entry.visible &&
      (ctx.menu.dias?.[day] || []).includes(entry.item.n)).map((entry) => ({
        ...entry.item, color: entry.color, adult: entry.adult, sold: !catalog.available(entry, ctx.menu, day),
      }));
    const selected = flavors.find((flavor) => flavor.n === state.selected && !flavor.sold);
    const selectedEntry = selected && entries.find((entry) => entry.group === "cat" && entry.item.n === selected.n);
    const sizes = selectedEntry ? productOptions(selectedEntry, ctx, day).filter((item) => item.active) : [];
    const promoGiftOptions = flavors.filter((flavor) => !flavor.sold);
    const halfOptions = promoGiftOptions.filter((flavor) => flavor.n !== state.selected);
    const extra = entries.filter((entry) => entry.group !== "cat" && catalog.available(entry, ctx.menu, day))
      .flatMap((entry) => productOptions(entry, ctx, day).filter((variant) => variant.active).map((variant) =>
        '<button data-pos-item="' + entry.group + ':' + entry.index + '" data-pos-variant="' + ctx.esc(variant.id) +
        '" type="button">' + ctx.esc(entry.item.n) + (variant.label ? " · " + ctx.esc(variant.label) : "") +
        " <b>" + money(variant.price, ctx) + "</b>" + (entry.adult ? " <em>+18</em>" : "") + "</button>")).join("");
    const hasAlcohol = result.lines.some((item) => item.adulto === true);
    const validSales = state.sales.filter((sale) => !sale.anulada && sale.fecha === ctx.dateKey());
    const cashExpected = validSales.filter((sale) => sale.metodoPago === "Efectivo")
      .reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
    const paymentRows = ["Efectivo", "Nequi", "Llaves Bre-B", "Bancolombia", "Otro"]
      .map((method) => {
        const total = validSales.filter((sale) => sale.metodoPago === method)
          .reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
        return total ? `<span>${ctx.esc(method)} <b>${money(total, ctx)}</b></span>` : "";
      }).join("");

    target.innerHTML = `
      <section class="pos-shell" aria-label="Mostrador">
        <header class="pos-heading"><div><p class="eyebrow">Venta presencial</p><h2>Mostrador</h2></div>
          <span class="pos-sync ${state.sales.some((sale) => sale.pending) ? "pending" : ""}">
            ${state.sales.filter((sale) => sale.pending).length ? "Sincronizando ventas…" : "Al día"}</span></header>
        ${state.notice ? `<p class="notice ${state.notice.startsWith("✓") ? "success" : "error"}" role="status">${ctx.esc(state.notice)}</p>` : ""}
        <div class="pos-layout">
          <div class="pos-products">
            <section class="card"><div class="section-head"><h3>Sabores de hoy</h3><small>${plan.active ? "2x1 disponible" : "Precio normal"}</small></div>
              <div class="pos-flavors">${flavors.map((flavor) => `<button class="pos-flavor ${state.selected === flavor.n ? "selected" : ""}" data-pos-flavor="${ctx.esc(flavor.n)}" ${flavor.sold ? "disabled" : ""} style="--flavor:${flavor.color}">
                <span class="pos-swatch" aria-hidden="true"></span><span>${ctx.esc(flavor.n)}</span>${flavor.adulto || flavor.l ? "<em>+18</em>" : ""}${flavor.sold ? "<small>Agotado</small>" : ""}</button>`).join("") || "<p class=\"muted\">No hay sabores disponibles hoy.</p>"}</div>
              ${selected ? `<div class="pos-picker"><strong>${ctx.esc(selected.n)}</strong><div class="pos-size-row">${sizes.map((size) => `<button data-pos-size="${ctx.esc(size.label)}" data-pos-variant="${ctx.esc(size.id)}" type="button">${ctx.esc(size.label)}<small>${money(size.price, ctx)}</small></button>`).join("")}</div>
                ${result.plan.active && ctx.menu.funcionesNuevas?.saboresDistintos2x1 !== false && promoGiftOptions.length ? `<label class="pos-half">Sabor del regalo · 2x1 <select id="posPromoGift">${promoGiftOptions.map((flavor) => `<option value="${ctx.esc(flavor.n)}" ${flavor.n === selected.n ? "selected" : ""}>${flavor.n === selected.n ? "Mismo sabor · " : "Otro sabor · "}${ctx.esc(flavor.n)}${flavor.l || flavor.adulto ? " (+18)" : ""}</option>`).join("")}</select></label>` : ctx.menu.mitadMitad !== false && halfOptions.length ? `<label class="pos-half">Mitad y mitad <select id="posHalf"><option value="">Elige el segundo sabor</option>${halfOptions.map((flavor) => `<option value="${ctx.esc(flavor.n)}">${ctx.esc(flavor.n)}</option>`).join("")}</select></label>` : ""}</div>` : ""}
            </section>
             <footer class="pos-checkout"><label>Método de pago <select id="posPayment">${["Efectivo", "Nequi", "Llaves Bre-B", "Bancolombia", "Otro"].map((method) => `<option ${state.payment === method ? "selected" : ""}>${ctx.esc(method)}</option>`).join("")}</select></label><button class="primary" data-pos-save type="button" ${!state.cart.length || state.saving ? "disabled" : ""}>${state.saving ? "Registrando…" : "Registrar compra · " + money(Math.max(0, result.total - state.adjustment), ctx)}</button></footer>
             <section class="card pos-secondary"><h3>Bebidas y combos</h3><div class="pos-secondary-grid">${extra}</div></section>
          </div>
          <aside class="card pos-cart"><div class="section-head"><h3>Venta actual</h3>${state.cart.length ? "<button class=\"text-button\" data-pos-clear type=\"button\">Vaciar</button>" : ""}</div>
            <div class="pos-lines">${result.lines.map((item, index) => item.regalo ? `<p class="pos-gift">Regalo: ${ctx.esc(displayName(item))} · ${item.s}</p>` : `<div class="pos-line"><span>${ctx.esc(displayName(item))}<small>${ctx.esc(item.s || "")}</small></span><div><button data-pos-minus="${index}" aria-label="Quitar uno">−</button><b>${item.q}</b><button data-pos-plus="${index}" aria-label="Agregar uno">+</button></div><strong>${money((item.p || 0) * item.q, ctx)}</strong></div>`).join("") || "<p class=\"muted\">Toca un sabor para empezar la venta.</p>"}</div>
            <label class="check pos-promo"><input id="posPromo" type="checkbox" ${state.promo ? "checked" : ""} ${plan.active ? "" : "disabled"}> Aplicar promo de hoy a esta venta ${plan.active ? "" : "(no disponible hoy)"}</label>
            <details class="pos-adjust"><summary>Descuento manual</summary><label>Monto <input id="posAdjustment" type="number" min="0" step="1000" value="${state.adjustment || ""}" inputmode="numeric"></label><label>Motivo <input id="posAdjustmentReason" maxlength="160" value="${ctx.esc(state.adjustmentReason)}"></label></details>
            <div class="pos-totals"><span>Subtotal <b>${money(result.subtotal, ctx)}</b></span>${result.discount ? `<span>Ahorro promo <b>−${money(result.discount, ctx)}</b></span>` : ""}${state.adjustment ? `<span>Ajuste <b>−${money(state.adjustment, ctx)}</b></span>` : ""}<strong>Total <b>${money(Math.max(0, result.total - state.adjustment), ctx)}</b></strong></div>
          </aside>
        </div>
        <section class="card pos-history"><div class="section-head"><div><h3>Mis ventas de hoy</h3><small>${validSales.length} ventas · ${money(validSales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0), ctx)}</small></div>${state.lastSale ? "<button data-pos-undo type=\"button\">Deshacer última</button>" : ""}</div><div class="pos-payments">${paymentRows || "<span class=\"muted\">Todavía no hay ventas registradas.</span>"}</div>${validSales.slice(0, 8).map((sale) => `<div class="pos-sale"><span>${saleDate(sale.creadoEn).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })} · ${ctx.esc(sale.metodoPago)}</span><b>${money(sale.total, ctx)}</b>${ctx.role === "owner" && !sale.anulada ? `<button data-pos-void="${sale.id}" type="button">Anular</button>` : ""}</div>`).join("")}</section>
        <section class="card pos-closing"><h3>Cierre de caja</h3>${ctx.role === "owner"
          ? '<button class="secondary" type="button" data-pos-accounting>Ir al cierre diario</button>'
          : `<p>Efectivo esperado de tus ventas: <b>${money(cashExpected, ctx)}</b></p><div class="pos-closing-fields"><label>Efectivo contado <input id="posCounted" type="number" min="0" inputmode="numeric"></label><label>Notas <input id="posClosingNotes" maxlength="300"></label><button data-pos-close type="button">Guardar cierre</button></div>`}</section>
        ${ctx.role === "owner" ? `<section class="card pos-staff"><h3>Equipo de mostrador</h3><p class="muted">La cuenta se crea primero en Firebase Authentication.</p><div class="pos-staff-fields"><label>UID <input id="staffUid" maxlength="128"></label><label>Nombre <input id="staffName" maxlength="60"></label><label class="check"><input id="staffActive" type="checkbox" checked> Activo</label><button data-pos-staff type="button">Guardar empleado</button></div></section>` : ""}
      </section>`;
    bind(ctx);
  }
  function bind(ctx) {
    const view = document.getElementById("adminView");
    view.onclick = async (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.posFlavor !== undefined) { state.selected = button.dataset.posFlavor; return render(ctx); }
      if (button.dataset.posVariant) {
        const day = root.BarrioDailyPricing.dayIndex();
        const entries = catalog.products(ctx.menu);
        const [group, idx] = (button.dataset.posItem || "").split(":");
        const entry = group ? entries.find((item) => item.group === group && item.index === +idx)
          : entries.find((item) => item.group === "cat" && item.item.n === state.selected);
        if (!entry || !catalog.available(entry, ctx.menu, day)) return;
        const variant = productOptions(entry, ctx, day).find((item) => item.active && item.id === button.dataset.posVariant);
        if (!variant) return;
        const secondName = document.getElementById("posHalf")?.value, giftName = document.getElementById("posPromoGift")?.value;
        const matching = entry.group === "cat" ? catalog.choices(entries, variant, ctx.menu, day, pricingOptions()) : [];
        const second = matching.find((item) => item !== entry && item.item.n === secondName);
        const gift = matching.find((item) => item.item.n === giftName);
        if (entry.group === "cat" && (secondName && !second || giftName && !gift)) {
          state.notice = "El segundo sabor no tiene esa presentación al mismo precio.";
          return render(ctx);
        }
        addItem(catalog.line(entry, variant, { second, gift }));
        state.selected = "";
        return render(ctx);
      }
      if (button.dataset.posMinus !== undefined) { removeOne(+button.dataset.posMinus); return render(ctx); }
      if (button.dataset.posPlus !== undefined) { const item = state.cart[+button.dataset.posPlus]; if (item) item.q += 1; return render(ctx); }
      if (button.hasAttribute("data-pos-clear")) { state.cart = []; state.adjustment = 0; state.adjustmentReason = ""; return render(ctx); }
      if (button.hasAttribute("data-pos-save")) return save(ctx);
      if (button.hasAttribute("data-pos-undo")) return undo(ctx);
      if (button.dataset.posVoid) return voidSale(ctx, button.dataset.posVoid);
      if (button.hasAttribute("data-pos-accounting") && ctx.role === "owner") return ctx.onAccounting();
      if (button.hasAttribute("data-pos-close")) return closeCash(ctx);
      if (button.hasAttribute("data-pos-staff")) return saveStaff(ctx);
    };
    view.onchange = (event) => {
      const field = event.target;
      if (!field.matches("#posPromo, #posPayment, #posAdjustment, #posAdjustmentReason")) return;
      state.promo = !!document.getElementById("posPromo")?.checked;
      state.payment = document.getElementById("posPayment")?.value || state.payment;
      state.adjustment = Math.max(0, Math.round(Number(document.getElementById("posAdjustment")?.value) || 0));
      state.adjustmentReason = document.getElementById("posAdjustmentReason")?.value || "";
      render(ctx);
    };
    view.onfocusin = (event) => {
      const target = event.target;
      if (!target.matches("input, select, textarea") || !matchMedia("(pointer: coarse)").matches) return;
      window.setTimeout(() => target.scrollIntoView({ block: "center", behavior: "smooth" }), 120);
    };
  }
  async function save(ctx) {
    if (state.saving) return;
    const result = current(ctx), adjustment = Math.max(0, Math.round(state.adjustment || 0));
    if (adjustment * 2 > result.subtotal || (adjustment && state.adjustmentReason.trim().length < 5)) { state.notice = "El descuento requiere motivo y no puede superar el 50%."; return render(ctx); }
    const alcohol = result.lines.some((item) => item.adulto === true);
    if (alcohol && !window.confirm("¿El cliente es mayor de 18 años?")) { state.notice = "Confirma la mayoría de edad para registrar bebidas con licor."; return render(ctx); }
    state.saving = true; render(ctx);
    const saleId = id();
    try {
      await ctx.store.createLocalSale(saleId, {
        items: result.lines, subtotal: Math.round(result.subtotal), descuento: Math.round(result.discount), ajuste: adjustment,
        total: Math.round(result.total - adjustment), promo: result.plan.name, metodoPago: state.payment,
        mayor18: alcohol, tieneLicor: alcohol, fecha: ctx.dateKey(), creadoEn: ctx.store.time(),
        empleadoUid: ctx.user.uid, empleadoNombre: ctx.staff?.nombre || ctx.user.email || "Empleado",
        canal: "mostrador", anulada: false, anuladaMotivo: "", anuladaPor: "", anuladaEn: null,
        ajusteMotivo: adjustment ? ctx.clean(state.adjustmentReason, 160) : "",
      });
      state.lastSale = saleId; state.cart = []; state.adjustment = 0; state.adjustmentReason = "";
      state.notice = "✓ Venta registrada."; navigator.vibrate?.(30);
      window.setTimeout(() => { if (state.lastSale === saleId) { state.lastSale = null; render(ctx); } }, 120000);
    } catch (error) { state.notice = "No fue posible registrar la venta. Revisa la conexión y permisos."; console.error(error); }
    state.saving = false; render(ctx);
  }
  async function undo(ctx) { const reason = "Anulación inmediata"; try { await ctx.store.voidLocalSale(state.lastSale, reason, ctx.user.uid); state.notice = "Venta anulada."; state.lastSale = null; } catch { state.notice = "No fue posible anular esta venta."; } render(ctx); }
  async function voidSale(ctx, saleId) { const reason = window.prompt("Motivo de anulación (mínimo 5 caracteres):", ""); if (!reason || reason.trim().length < 5) { state.notice = "Escribe un motivo de al menos 5 caracteres para anular."; return render(ctx); } try { await ctx.store.voidLocalSale(saleId, ctx.clean(reason, 160), ctx.user.uid); state.notice = "Venta anulada."; } catch (error) { console.error(error); state.notice = "No fue posible anular la venta. Revisa las reglas de Firebase."; } render(ctx); }
  async function closeCash(ctx) { const counted = Math.max(0, Math.round(Number(document.getElementById("posCounted")?.value) || 0)); const notes = ctx.clean(document.getElementById("posClosingNotes")?.value, 300); const expected = state.sales.filter((sale) => !sale.anulada && sale.fecha === ctx.dateKey() && sale.empleadoUid === ctx.user.uid && sale.metodoPago === "Efectivo").reduce((sum, sale) => sum + (Number(sale.total) || 0), 0); try { await ctx.store.createClosing(id(), { fecha: ctx.dateKey(), creadoEn: ctx.store.time(), empleadoUid: ctx.user.uid, empleadoNombre: ctx.staff?.nombre || ctx.user.email || "Empleado", efectivoEsperado: expected, efectivoContado: counted, diferencia: counted - expected, notas }); state.notice = "✓ Cierre guardado."; } catch { state.notice = "No fue posible guardar el cierre."; } render(ctx); }
  async function saveStaff(ctx) { const uid = document.getElementById("staffUid")?.value.trim(); const nombre = ctx.clean(document.getElementById("staffName")?.value, 60); if (!uid || !nombre) { state.notice = "Ingresa el UID y nombre del empleado."; return render(ctx); } try { await ctx.store.saveStaff(uid, { rol: "empleado", activo: !!document.getElementById("staffActive")?.checked, nombre }); state.notice = "✓ Empleado guardado."; } catch { state.notice = "No fue posible guardar el empleado."; } render(ctx); }
  root.BarrioPos = {
    render(ctx) {
      if (state.unsubscribe) state.unsubscribe();
      state.unsubscribe = ctx.store.watchLocalSales({ uid: ctx.user.uid, all: ctx.role === "owner" }, (sales) => { state.sales = (sales || []).sort(saleSort); render(ctx); }, () => { state.notice = "No se pudieron cargar las ventas de mostrador."; render(ctx); });
      render(ctx);
    },
    stop() {
      state.unsubscribe?.();
      state.unsubscribe = null;
    },
  };
})(window);
