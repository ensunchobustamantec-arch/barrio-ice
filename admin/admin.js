const BarrioShared = window.BarrioShared;
const Channels = window.BarrioChannels;
const {
  FIREBASE_CONFIG,
  ADMIN_UID,
  APP_CHECK_SITE_KEY,
  DEFAULTS,
  now,
  dateKey,
  esc,
  clean,
  fmt,
  catalogColor,
} = BarrioShared;
const $ = (id) => document.getElementById(id);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const firestoreId = () => {
  if (self.crypto?.randomUUID) return self.crypto.randomUUID().replace(/-/g, "");
  return (Date.now().toString(36) + Math.random().toString(36).slice(2) +
    Math.random().toString(36).slice(2)).slice(0, 32);
};
const days = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const dayNames = days;
const weekdayKeys = days;
const orderStates = ["Nuevo", "Preparando", "Listo", "En camino", "Entregado", "Pagado", "Cancelado"];
const adminState = {
  tab: location.hash === "#orders" ? "orders" : "today",
  from: dateKey(),
  to: dateKey(),
  status: "",
  channel: "",
  statsChannel: "",
  statsPayment: "",
  search: "",
  period: "today",
  todayChannel: "",
  statsPeriod: "today",
  statsFrom: dateKey(),
  statsTo: dateKey(),
};
let statsHistory = null;
let statsRefresh;
let menu = BarrioShared.mergeMenu();
let orders = [];
let kitchenOrders = [];
let unsubscribeKitchen = null;
let unsubscribeStaff = null;
let kitchenLoaded = false;
let seen = new Set();
let admin = false;
let selectedDay = now().getDay();
let store = null;
let menuDocumentExists = false;
let menuLoaded = false;
let audio = null;
let unsubscribeOrders = null;
let unsubscribeMenu = null;
let unsubscribeLocalSales = null;
let localSales = [];
let ordersLoaded = false;
let deferredInstall = null;
let session = { user: null, role: null, staff: null };
let employeeIdleTimer = null;
let hiddenAt = 0;

function flavor(name) {
  return menu.cat.find((item) => item.n === name);
}
function flavorText(item, includeProduct = true) {
  const names = BarrioIcePricing.flavorNames(item);
  if (names.length > 1) return names.join(" / ") + " (mitad y mitad)";
  if (names.length === 1)
    return (includeProduct ? "Granizado de " : "") + names[0];
  return item.n || "Producto";
}
function safeColor(color) {
  return /^#[0-9a-f]{6}$/i.test(String(color || "")) ? color : "#5bc0eb";
}
function dayPlan(day) {
  const result = BarrioIcePricing.planForDay(day, menu);
  return Object.assign({}, result, {
    g: result.active ? result.receive : 0,
    p: result.prices,
  });
}
function manualStoreState() {
  if (menu.aperturaManual === "abierta" || menu.aperturaManual === "cerrada")
    return menu.aperturaManual;
  return menu.cerradaManual ? "cerrada" : "horario";
}
function openNow() {
  const manualState = manualStoreState();
  if (manualState === "abierta") return true;
  if (manualState === "cerrada") return false;
  const date = now();
  const hours =
    menu.horario?.[date.getDay()] ||
    menu.horario?.[dayNames[date.getDay()]] ||
    menu.horario ||
    {};
  if (hours.abierto === false || hours.cerrado === true) return false;
  const current = date.getHours() * 60 + date.getMinutes();
  const toMinutes = (value) => {
    const [hour, minute] = String(value || "11:00").split(":").map(Number);
    return (hour || 0) * 60 + (minute || 0);
  };
  return (
    current >= toMinutes(hours.abre || hours.open) &&
    current < toMinutes(hours.cierra || hours.close || "22:00")
  );
}
function sold(name) {
  return flavor(name)?.soldOut === true || (menu.agotados?.[now().getDay()] || []).includes(name);
}
function allTodayFlavors() {
  return (menu.dias?.[now().getDay()] || [])
    .map(flavor)
    .filter((item) => item && item.active !== false && !sold(item.n));
}
function render() {}
function orderLineText(item) {
  return (
    (item.regalo
      ? "REGALO " + String(item.promo || "").replace(/^Promo\s+/i, "") + ": "
      : "") +
    (+item.q || 0) +
    " x " +
    flavorText(item) +
    (item.s ? " " + item.s : "") +
    (item.secondFlavor ? " · 2x1: " + (BarrioIcePricing.flavorNames(item)[0] || item.n || "") + " + " + item.secondFlavor : "") +
    " = " +
    fmt(item.p || 0)
  );
}
function orderTime(dateValue) {
  const date = dateValue?.toDate
    ? dateValue.toDate()
    : dateValue
      ? new Date(dateValue)
      : new Date();
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
function trackUrl(id) {
  return BarrioShared.SITE_URL + "/?pedido=" + encodeURIComponent(id);
}
function activateSound() {
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    localStorage.setItem("barrio-ice-admin-sound", "true");
    window.BarrioIceAdminNotice?.setEnabled(true);
    $("soundToggle").setAttribute("aria-pressed", "true");
    const soundButton = $("sound");
    if (soundButton) {
      soundButton.textContent = String.fromCodePoint(0x1f514) + " Avisos activos";
      soundButton.setAttribute("aria-pressed", "true");
    }
    beep();
  } catch {
    alert("El navegador no permitió activar el sonido.");
  }
}
function beep() {
  if (!audio) return;
  try {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(0.001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.28);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.3);
  } catch {}
}
  function eligibleOrders(list) {
    const seenIds = new Set();
    return list.filter((order) => {
      if (!order || !order.id || seenIds.has(order.id)) return false;
      seenIds.add(order.id);
      return order.estado !== "Cancelado";
    });
  }
  function orderDate(order) {
    return String(order.fecha || "").slice(0, 10);
  }
  function orderCreatedAt(order) {
    const value = order.creadoEn;
    const date = typeof value?.toDate === "function" ? value.toDate() : new Date(value || order.fecha || "");
    return date.getTime();
  }
  function publicTracking(order, estado = order.estado || "Nuevo") {
    const type = Channels.channel(order);
    if (type === "local_qr") return {
      estado, tipo: type, fecha: order.fecha || "", creadoEn: order.creadoEn || store.time(),
      mesa: { label: order.mesa?.label || "", kind: order.mesa?.kind || "mesa" },
    };
    return {
      estado,
      tipo: order.entrega?.tipo === "domicilio" ? "domicilio" : "recoger",
      fecha: order.fecha || "",
      creadoEn: order.creadoEn || store.time(),
      nombreCorto:
        (order.cliente?.nombre || "").trim().split(/\s+/)[0].slice(0, 20) ||
        "Cliente",
    };
  }
  function linesText(order) {
    return (order.items || []).map(orderLineText).join(" · ");
  }
  function orderWhatsapp(order, status) {
    const first = order.cliente?.nombre?.split(/\s+/)[0] || "";
    const messages = {
      Preparando: "Ya estamos preparando tu pedido",
      Listo: "Tu pedido ya está listo para recoger",
      "En camino": "Tu pedido va en camino",
      Entregado: "Tu pedido fue entregado. Gracias por comprar en Barrio Ice",
      Pagado: "Confirmamos el pago de tu pedido",
      Cancelado: "Necesitamos hablar contigo sobre la cancelación de tu pedido",
    };
    return (
      "Hola " +
      first +
      ". " +
      (messages[status] || "Tenemos una actualización de tu pedido") +
      " #" +
      String(order.id).slice(-6).toUpperCase() +
      ". Total: " +
      fmt(order.total) +
      (order.entrega?.tipo === "domicilio"
        ? (order.zonaDomicilio !== undefined || Number(order.domicilio) > 0 ? ". Domicilio incluido." : ". Confirma la tarifa de domicilio con la tienda.")
        : ".") +
      " Gracias por elegir Barrio Ice."
    );
  }
  function normalizeClientPhone(value) {
    const digits = String(value || "").replace(/\D/g, "").replace(/^0+/, "");
    if (!digits) return "";
    return digits.length === 12 && digits.startsWith("57") ? digits : "57" + digits;
  }
  function orderContactLink(order, status = order.estado) {
    const phone = normalizeClientPhone(order.cliente?.celular);
    return window.BarrioIceWhatsApp.buildWhatsAppUrl(phone, orderWhatsapp(order, status));
  }
  async function setOrderStatus(id, status) {
    if (!store?.ready) return;
    const order = orders.find((item) => item.id === id);
    if (!order || session.role !== "owner" || !Channels.statusOptions(order, true).includes(status) || order.estado === status) return;
    if (status === "Cancelado" && BarrioStats.isPaid(order) && !confirm("¿Anular el pedido cobrado? Registra la devolución si corresponde.")) {
      ordersView();
      return;
    }
    const feedback = $("orderStatusFeedback");
    if (feedback) feedback.textContent = "Guardando estado…";
    try {
      const fromTable = Channels.channel(order) === "local_qr";
      if (fromTable) await store.updateKitchen(id, status);
      const result = fromTable ? { tracking: true } : await store.update(
        id,
        { estado: status, status: status === "Nuevo" ? "Recibido" : status },
      );
      if (feedback)
        feedback.textContent = result?.tracking === false
          ? "Pedido actualizado; el seguimiento público no pudo actualizarse."
          : "Estado guardado.";
    } catch (error) {
      console.error(error);
      if (feedback)
        feedback.textContent = "No se pudo guardar el estado. Revisa las reglas de Firebase.";
    }
  }
  function orderAudit(order) {
    const warnings = [];
    const fee = Number(order.domicilio || 0);
    const paidLines = (order.items || []).filter((item) => item.regalo !== true);
    const paidTotal = paidLines.reduce((sum, item) => sum + Number(item.p || 0) * Number(item.q || 0), 0);
    if (
      paidTotal + fee !== Number(order.total || 0) ||
      Number(order.subtotal || 0) + fee !== Number(order.total || 0) + Number(order.descuento || 0)
    )
      warnings.push("Total no cuadra con los productos y la promo");

    for (const item of paidLines) {
      const price = Number(item.p);
      if (!Number.isSafeInteger(price) || price < 0) {
        warnings.push("Precio fuera del menú: " + (item.n || "producto"));
        break;
      }
    }

    const phone = String(order.cliente?.celular || "").replace(/\D/g, "");
    const created = orderCreatedAt(order);
    if (
      phone &&
      orders.some((other) => {
        if (other.id === order.id) return false;
        const otherPhone = String(other.cliente?.celular || "").replace(/\D/g, "");
        const otherCreated = orderCreatedAt(other);
        return (
          phone === otherPhone &&
          otherPhone &&
          Number.isFinite(created) &&
          Number.isFinite(otherCreated) &&
          Math.abs(created - otherCreated) < 3 * 60 * 1000
        );
      })
    )
      warnings.push("Posible duplicado: mismo celular en menos de 3 minutos");

    if (
      /(?:https?:\/\/|www\.)/i.test(
        [order.cliente?.nombre, order.entrega?.direccion].join(" "),
      ) ||
      String(order.notas || "").length > 250
    )
      warnings.push("Texto sospechoso en nombre, dirección o notas");
    return warnings;
  }
  async function deleteOrders(ids) {
    if (!ids.length) return;
    if (orders.some((order) => ids.includes(order.id) && (BarrioStats.isPaid(order) || order.fechaPago))) {
      window.alert("Conserva los pedidos cobrados en el historial. Para corregir una venta, anula el pedido.");
      return;
    }
    const message =
      ids.length === 1
        ? "¿Eliminar este pedido y su seguimiento?"
        : "¿Eliminar " + ids.length + " pedidos seleccionados y sus seguimientos?";
    if (!window.confirm(message)) return;
    try {
      await Promise.all(ids.map((id) => store.deleteOrder(id)));
      orders = orders.filter((order) => !ids.includes(order.id));
      ordersView();
    } catch (error) {
      console.error(error);
      window.alert("No se pudieron eliminar los pedidos seleccionados.");
    }
  }
  function printOrder(id) {
    const order = orders.find((item) => item.id === id);
    if (!order) return;
    const popup = window.open("", "_blank", "width=760,height=900");
    if (!popup) return;
    const rows = (order.items || []).map((item) => {
      const details = [item.s, ...(Array.isArray(item.sabores) ? item.sabores : [])]
        .filter(Boolean)
        .map(esc)
        .join(" · ");
      const amount = item.regalo
        ? "CORTESÍA"
        : esc(fmt((+item.p || 0) * (+item.q || 0)));
      return `<div class="item"><div><strong>${+item.q || 1} × ${esc(orderLineText(item))}</strong><small>${details}${item.adulto ? " · +18" : ""}${item.regalo ? " · REGALO" : ""}</small></div><b>${amount}</b></div>`;
    }).join("");
    const address = order.entrega?.tipo === "domicilio"
      ? `<div class="detail"><span>Dirección</span><b>${esc(order.entrega?.direccion || "")}${order.entrega?.referencia ? " · " + esc(order.entrega.referencia) : ""}</b></div>`
      : "";
    const payment = [order.pago, order.conCuanto ? "Paga con " + fmt(order.conCuanto) : ""]
      .filter(Boolean).map(esc).join(" · ");
    const markup = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Comanda ${esc(id)}</title><style>
      :root{color-scheme:light;--ink:#07131d;--ice:#087eae;--mist:#eaf7fc;--line:#d6e7ed;--muted:#56717d}
      *{box-sizing:border-box}body{margin:0;padding:28px;background:#edf4f7;color:var(--ink);font:15px/1.45 Inter,Arial,sans-serif}
      .ticket{width:min(100%,680px);margin:0 auto;overflow:hidden;border:1px solid var(--line);border-radius:24px;background:#fff;box-shadow:0 18px 55px #07131d22}
      .brand{display:flex;align-items:center;gap:16px;padding:24px 28px;background:var(--ink);color:#fff}.brand img{width:64px;height:64px;object-fit:contain}.brand strong{display:block;font-size:21px;letter-spacing:.12em}.brand small{color:#9bcde0;letter-spacing:.16em}
      .content{padding:26px 30px}.eyebrow{color:var(--ice);font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}.heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin:5px 0 20px}.heading h1{margin:0;font-size:clamp(26px,6vw,38px);line-height:1}.number{border-radius:999px;padding:8px 12px;background:var(--mist);font-weight:800;white-space:nowrap}
      .details{display:grid;grid-template-columns:1fr 1fr;gap:0 20px;margin:0 0 20px}.detail{display:grid;gap:3px;border-top:1px solid var(--line);padding:10px 0;min-width:0}.detail span{color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.08em}.detail b{overflow-wrap:anywhere}
      .items{border-top:2px solid var(--ink)}.item{display:flex;justify-content:space-between;gap:14px;border-bottom:1px solid var(--line);padding:14px 0}.item strong{display:block}.item small{display:block;margin-top:4px;color:var(--muted)}.item>b{text-align:right;white-space:nowrap}
      .totals{width:min(100%,320px);margin:18px 0 0 auto}.total-row{display:flex;justify-content:space-between;gap:16px;padding:5px 0}.grand{margin-top:7px;border-top:2px solid var(--ink);padding-top:12px;font-size:21px;font-weight:900}.notice{margin-top:18px;border-radius:14px;padding:12px 15px;background:var(--mist);color:#194456}.notes{margin-top:18px;border-left:4px solid var(--ice);padding:10px 14px;background:#f6fbfd}.footer{margin-top:22px;color:var(--muted);font-size:12px;text-align:center}.actions{display:flex;justify-content:center;gap:10px;margin:20px auto 0}.actions button{min-height:46px;border:0;border-radius:12px;padding:0 20px;background:var(--ice);color:white;font:inherit;font-weight:800;cursor:pointer}.actions .close{background:#e5eef2;color:var(--ink)}
      @media(max-width:520px){body{padding:10px}.ticket{border-radius:18px}.brand{padding:18px}.content{padding:22px 18px}.details{grid-template-columns:1fr}.actions{position:sticky;bottom:8px}.actions button{flex:1}}
      @media print{@page{size:auto;margin:12mm}body{padding:0;background:#fff}.ticket{width:100%;border:1px solid var(--line);border-radius:0;box-shadow:none}.brand{-webkit-print-color-adjust:exact;print-color-adjust:exact}.actions{display:none}.content{padding:18px 22px}.item{break-inside:avoid}}
      </style></head><body><article class="ticket"><header class="brand"><img src="/assets/brand/logo-mark-light.webp" alt=""><div><strong>BARRIO ICE</strong><small>COLD FLOW · MONTERÍA</small></div></header><main class="content"><div class="eyebrow">Comanda de preparación</div><div class="heading"><h1>Pedido recibido</h1><span class="number">#${esc(String(id).slice(-6).toUpperCase())}</span></div><section class="details"><div class="detail"><span>Cliente</span><b>${esc(order.cliente?.nombre || "")}</b></div><div class="detail"><span>Fecha</span><b>${esc(orderDate(order))}</b></div>${order.cliente?.celular ? '<div class="detail"><span>Celular</span><b>' + esc(order.cliente.celular) + "</b></div>" : ""}<div class="detail"><span>Entrega</span><b>${esc(Channels.orderDestination(order))}</b></div>${address}<div class="detail"><span>Pago</span><b>${payment}</b></div></section><section class="items">${rows || "<p>Sin productos</p>"}</section><section class="totals"><div class="total-row"><span>Subtotal</span><b>${esc(fmt(order.subtotal ?? order.total))}</b></div>${order.descuento ? `<div class="total-row"><span>Descuento${order.promo ? " · " + esc(order.promo) : ""}</span><b>−${esc(fmt(order.descuento))}</b></div>` : ""}<div class="total-row grand"><span>Total</span><b>${esc(fmt(order.total))}</b></div></section>${Channels.channel(order) === "domicilio" ? '<div class="notice">' + deliveryCopy(order) + "</div>" : ""}${order.notas ? `<div class="notes"><b>Nota del cliente</b><br>${esc(order.notas)}</div>` : ""}<p class="footer">Seguimiento: ${esc(trackUrl(id))}<br>BARRIO ICE · COLD FLOW · MONTERÍA</p><p id="printFallback" class="footer" role="status"></p><div class="actions"><button id="printOrder" type="button">Imprimir comanda</button><button class="close" id="closeTicket" type="button">Cerrar</button></div></main></article></body></html>`;
    popup.document.open();
    popup.document.write(markup);
    popup.document.close();
    popup.document.getElementById("printOrder")?.addEventListener("click", () => {
      const fallback = popup.document.getElementById("printFallback");
      if (typeof popup.print !== "function") {
        if (fallback)
          fallback.textContent =
            "Este navegador no abrió la impresión. Usa el menú del navegador y elige Imprimir.";
        return;
      }
      try {
        popup.focus();
        popup.print();
      } catch (error) {
        console.error(error);
        if (fallback)
          fallback.textContent =
            "No se pudo abrir la impresión. Usa el menú del navegador y elige Imprimir.";
      }
    });
    popup.document.getElementById("closeTicket")?.addEventListener("click", () =>
      popup.close(),
    );
  }
  const yesterday = () => {
    const date = now();
    date.setDate(date.getDate() - 1);
    return (
      date.getFullYear() +
      "-" +
      String(date.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(date.getDate()).padStart(2, "0")
    );
  };
  function setOrdersPeriod(period) {
    adminState.period = period;
    if (period === "today") adminState.from = adminState.to = dateKey();
    if (period === "yesterday") adminState.from = adminState.to = yesterday();
    if (period === "week") {
      const start = now();
      start.setDate(start.getDate() - 6);
      adminState.from =
        start.getFullYear() +
        "-" +
        String(start.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(start.getDate()).padStart(2, "0");
      adminState.to = dateKey();
    }
    if (period === "all") adminState.from = adminState.to = "";
    ordersView();
  }
  function channelSelect(id, selected, includeCounter = true) {
    return '<select id="' + id + '" aria-label="Canal del pedido"><option value="">Todos los canales</option>' +
      Object.entries(Channels.LABELS).filter(([key]) => includeCounter || key !== "mostrador").map(([key, label]) =>
        '<option value="' + key + '"' + (selected === key ? " selected" : "") + ">" + esc(label) + "</option>").join("") + "</select>";
  }
  function deliveryCopy(order) {
    return order.zonaDomicilio !== undefined || Number(order.domicilio) > 0
      ? "Domicilio incluido · " + fmt(order.domicilio) : "Domicilio por confirmar con el negocio.";
  }
  function orderMatches(order) {
    const date = orderDate(order);
    if (adminState.from && date < adminState.from) return false;
    if (adminState.to && date > adminState.to) return false;
    if (adminState.status && order.estado !== adminState.status) return false;
    if (adminState.channel && Channels.channel(order) !== adminState.channel) return false;
    if (adminState.search) {
      const value = adminState.search.toLowerCase();
      const haystack = [order.cliente?.nombre, order.cliente?.celular, Channels.orderDestination(order), order.id]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(value)) return false;
    }
    return true;
  }
  function ordersView() {
    const list = [...orders]
      .filter(orderMatches)
      .sort((a, b) =>
        String(b.creadoEn || "").localeCompare(String(a.creadoEn || "")),
      );
    const filterValue = (value) => esc(value || "");
    $("adminView").innerHTML =
      '<article class="card"><h2>Pedidos</h2><p>Busca, filtra por periodo y actualiza el estado.</p><div class="quick-periods">' +
      [
        ["today", "Hoy"],
        ["yesterday", "Ayer"],
        ["week", "Últimos 7 días"],
        ["all", "Todos"],
      ]
        .map(
          ([period, label]) =>
            '<button class="' +
            (adminState.period === period ? "active" : "") +
            '" data-order-period="' +
            period +
            '">' +
            label +
            "</button>",
        )
        .join("") +
      '</div><div class="filter-grid"><input id="orderFrom" type="date" aria-label="Desde" value="' +
      filterValue(adminState.from) +
      '"><input id="orderTo" type="date" aria-label="Hasta" value="' +
      filterValue(adminState.to) +
      '"><select id="orderState"><option value="">Todos los estados</option>' +
      orderStates
        .map(
          (state) =>
            "<option " +
            (adminState.status === state ? "selected" : "") +
            ">" +
            esc(state) +
            "</option>",
        )
        .join("") +
      '</select>' + channelSelect("orderChannel", adminState.channel, false) + '<input id="orderSearch" type="search" placeholder="Nombre, celular o mesa" value="' +
      filterValue(adminState.search) +
      '"></div><div class="toolbar"><strong>' +
      list.length +
      " pedido" +
      (list.length === 1 ? "" : "s") +
      '</strong><button class="secondary" id="deleteSelected" disabled>Eliminar seleccionados</button><button class="secondary" id="sound" title="Activa un aviso sonoro cada vez que llegue un pedido nuevo." aria-label="Activar avisos sonoros para pedidos nuevos" aria-pressed="' +
      String(audio?.state === "running") +
      '">' +
      (audio?.state === "running" ? String.fromCodePoint(0x1f514) + " Avisos activos" : String.fromCodePoint(0x1f514) + " Activar avisos") +
      '</button><button class="primary" id="xlsx" title="Descarga el historial de los canales seleccionados.">' + (adminState.channel ? "Exportar Excel del canal" : "Exportar Excel completo") + '</button><span class="saved" id="xlsxFeedback" role="status" aria-live="polite"></span><span class="saved" id="orderStatusFeedback" role="status" aria-live="polite"></span></div><div class="orders">' +
      (list.length
        ? list
            .map((order) => {
              const warnings = orderAudit(order);
              const options = Channels.statusOptions(order, true)
                .map(
                  (state) =>
                    "<option " +
                    (order.estado === state ? "selected" : "") +
                    ">" +
                    esc(state) +
                    "</option>",
                )
                .join("");
              return (
                '<article class="order" data-order-id="' +
                esc(order.id) +
                '" data-channel="' + Channels.channel(order) + '"><div class="order-top"><div><label class="order-select"><input type="checkbox" aria-label="Seleccionar pedido" data-order-select="' +
                esc(order.id) +
                '"></label><h3>' +
                esc(order.cliente?.nombre || "Cliente") + (order.cliente?.celular ? "<small>+" + esc(normalizeClientPhone(order.cliente.celular).replace(/^(57)(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3 $4")) + "</small>" : "") +
                (order.estado === "Nuevo"
                  ? ' <span class="new">NUEVO</span>'
                  : "") +
                "</h3><p>" +
                esc(orderTime(order.creadoEn)) +
                " · " +
                '<span class="order-channel">' + esc(Channels.orderDestination(order)) + '</span>' +
                " · " +
                esc(order.pago || "") +
                '</p><p class="order-line">' +
                esc(linesText(order)) +
                "</p>" + (Channels.channel(order) === "domicilio" ? '<p>' + deliveryCopy(order) + '</p>' : '') + "<b>" +
                fmt(order.total) +
                '</b>' +
                (warnings.length
                  ? '<p class="audit-warning" data-audit-warning><b>⚠ Revisar</b><br>' +
                    warnings.map(esc).join("<br>") +
                    "</p>"
                  : "") +
                '</div><select data-status="' +
                esc(order.id) +
                '" aria-label="Cambiar estado">' +
                options +
                '</select></div><div class="admin-actions">' +
                (order.cliente?.celular ? '<a class="secondary" href="' + esc(orderContactLink(order)) +
                  '" target="_blank" rel="noopener">Responder por WhatsApp</a>' : '') + '<button class="secondary" data-print="' +
                esc(order.id) +
                '">Imprimir comanda</button><button class="secondary danger-action" data-delete-order="' +
                esc(order.id) +
                '">Eliminar</button></div></article>'
              );
            })
            .join("")
        : '<p class="notice">No hay pedidos con estos filtros.</p>') +
      "</div></article>";
    $("orderFrom").onchange = (event) => {
      adminState.from = event.target.value;
      adminState.period = "custom";
      ordersView();
    };
    $("orderTo").onchange = (event) => {
      adminState.to = event.target.value;
      adminState.period = "custom";
      ordersView();
    };
    $("orderState").onchange = (event) => {
      adminState.status = event.target.value;
      ordersView();
    };
    $("orderChannel").onchange = (event) => { adminState.channel = event.target.value; ordersView(); };
    $("orderSearch").oninput = (event) => {
      adminState.search = clean(event.target.value, 80);
      const start = event.target.selectionStart;
      ordersView();
      const next = $("orderSearch");
      next.focus();
      next.setSelectionRange(start, start);
    };
    $("sound").onclick = activateSound;
    $("xlsx").onclick = exportExcel;
    const deleteSelected = $("deleteSelected");
    const selectedOrders = () => $$('[data-order-select]:checked');
    const syncDeleteButton = () => {
      deleteSelected.disabled = selectedOrders().length === 0;
    };
    $$('[data-order-select]').forEach((input) =>
      input.addEventListener("change", syncDeleteButton),
    );
    deleteSelected.onclick = () =>
      deleteOrders(selectedOrders().map((input) => input.dataset.orderSelect));
    $$('[data-delete-order]').forEach((button) => {
      button.onclick = () => deleteOrders([button.dataset.deleteOrder]);
    });
  }

  function hourOf(order) {
    const value = order.creadoEn?.toDate
      ? order.creadoEn.toDate()
      : new Date(order.creadoEn || order.fecha + "T12:00:00");
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) return 0;
    return Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Bogota",
        hour: "2-digit",
        hourCycle: "h23",
      }).format(value),
    );
  }
  function aggregate(list) {
    const valid = eligibleOrders(list),
      summary = {
        total: valid.reduce((sum, order) => sum + (+order.total || 0), 0),
        discount: valid.reduce(
          (sum, order) => sum + (+order.descuento || 0),
          0,
        ),
        n: valid.length,
        dom: 0,
        pickup: 0,
        cash: 0,
        flavors: {},
        gifts: {},
        sizes: {},
        pay: {},
        weekdays: {},
        hours: {},
        paidGranizados: 0,
        freeGranizados: 0,
      };
    summary.avg = summary.n ? summary.total / summary.n : 0;
    valid.forEach((order) => {
      if (order.entrega?.tipo === "domicilio") summary.dom += 1;
      else summary.pickup += 1;
      summary.pay[order.pago || "Sin método"] =
        (summary.pay[order.pago || "Sin método"] || 0) + (+order.total || 0);
      if (order.pago === "Efectivo") summary.cash += +order.total || 0;
      const weekday =
        dayNames[new Date((order.fecha || dateKey()) + "T12:00:00").getDay()];
      summary.weekdays[weekday] =
        (summary.weekdays[weekday] || 0) + (+order.total || 0);
      const hour = hourOf(order);
      summary.hours[hour + ":00"] = (summary.hours[hour + ":00"] || 0) + 1;
      const missing = BarrioStats.missingGifts(order.items);
      (order.items || []).forEach((item, index) => {
        const isGranizado =
          item.g === true ||
          item.tipo === "granizado" ||
          /granizado/i.test(item.n || "");
        if (!isGranizado) return;
        const names = BarrioIcePricing.flavorNames(item);
        if (item.regalo) summary.freeGranizados += +item.q || 0;
        else summary.paidGranizados += +item.q || 0;
        const bucket = item.regalo ? summary.gifts : summary.flavors;
        names.forEach((name) => { bucket[name] = (bucket[name] || 0) + (+item.q || 0) / Math.max(1, names.length); });
        if (item.s)
          summary.sizes[item.s] = (summary.sizes[item.s] || 0) + (+item.q || 0);
        const extra = missing.get(index) || 0;
        if (extra) {
          summary.gifts[item.secondFlavor] = (summary.gifts[item.secondFlavor] || 0) + extra;
          summary.freeGranizados += extra;
          if (item.s) summary.sizes[item.s] = (summary.sizes[item.s] || 0) + extra;
        }
      });
    });
    return summary;
  }
  function barRows(data, money = false) {
    const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
    if (!entries.length)
      return '<p class="notice">Todavía no hay datos para mostrar.</p>';
    const max = Math.max(1, ...entries.map(([, value]) => value));
    return (
      "<div>" +
      entries
        .map(
          ([name, value]) =>
            '<div class="bar-row"><span class="bar-label">' +
            esc(name) +
            '</span><div class="bar-track"><i style="width:' +
            Math.max(3, (value / max) * 100) +
            '%"></i></div><b class="bar-value">' +
            (money ? fmt(value) : value) +
            "</b></div>",
        )
        .join("") +
      "</div>"
    );
  }
  function periodDates(period) {
    const end = now(),
      start = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    if (period === "yesterday") {
      start.setDate(start.getDate() - 1);
      end.setDate(end.getDate() - 1);
    } else if (period === "week") start.setDate(start.getDate() - 6);
    else if (period === "month") start.setDate(1);
    else if (period === "custom") {
      const from = adminState.statsFrom || dateKey(),
        to = adminState.statsTo || dateKey();
      const length = Math.max(
        1,
        Math.round(
          (new Date(to + "T12:00:00") - new Date(from + "T12:00:00")) /
            86400000,
        ) + 1,
      );
      const previousEnd = new Date(from + "T12:00:00");
      previousEnd.setDate(previousEnd.getDate() - 1);
      const previousStart = new Date(previousEnd);
      previousStart.setDate(previousStart.getDate() - length + 1);
      const key = (date) =>
        date.getFullYear() +
        "-" +
        String(date.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(date.getDate()).padStart(2, "0");
      return {
        from,
        to,
        previousFrom: key(previousStart),
        previousTo: key(previousEnd),
      };
    }
    const from =
      start.getFullYear() +
      "-" +
      String(start.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(start.getDate()).padStart(2, "0");
    const to =
      end.getFullYear() +
      "-" +
      String(end.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(end.getDate()).padStart(2, "0");
    const length = Math.max(
      1,
      Math.round(
        (new Date(to + "T12:00:00") - new Date(from + "T12:00:00")) / 86400000,
      ) + 1,
    );
    const previousEnd = new Date(start);
    previousEnd.setDate(previousEnd.getDate() - 1);
    const previousStart = new Date(previousEnd);
    previousStart.setDate(previousStart.getDate() - length + 1);
    const key = (date) =>
      date.getFullYear() +
      "-" +
      String(date.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(date.getDate()).padStart(2, "0");
    return {
      from,
      to,
      previousFrom: key(previousStart),
      previousTo: key(previousEnd),
    };
  }
  function between(order, from, to) {
    const value = orderDate(order);
    return (!from || value >= from) && (!to || value <= to);
  }
  function statsView() {
    const dates = periodDates(adminState.statsPeriod);
    const to = dates.to, key = dates.previousFrom + ":" + to;
    if (dates.from <= to && statsHistory?.key !== key) {
      const request = { key, rows: null, paid: null };
      statsHistory = request;
      Promise.all([store.getSalesPeriod(dates.previousFrom, to), store.getPaymentPeriod(dates.previousFrom, to)]).then(([rows, paid]) => {
        request.rows = rows;
        request.paid = paid;
      }).catch(() => { request.failed = true; }).finally(() => {
        if (statsHistory === request && adminState.tab === "stats" && session.role === "owner") statsView();
      });
    }
    const history = statsHistory?.key === key ? statsHistory : null;
    const combined = orders.map((row) => ({ ...row, collection: "pedidos" })).concat(localSales.map((row) => ({ ...row, collection: "ventas_local" })));
    function merged(historyRows) {
      return [...new Map((historyRows || []).concat(combined).map((row) => [row.collection + ":" + row.id, row])).values()];
    }
    const matches = (order) =>
      (!adminState.statsChannel || Channels.channel(order) === adminState.statsChannel) &&
      (!adminState.statsPayment || BarrioStats.method(order) === adminState.statsPayment);
    const filtered = merged(history?.rows).filter(matches);
    const paid = (from, to) => BarrioStats.aggregate(BarrioAccountingCore.soldInPeriod(merged(history?.paid).filter(matches), from, to), { dateKey: dateKey() });
    const current = BarrioStats.aggregate(
      filtered.filter((order) => between(order, dates.from, dates.to)), { dateKey: dateKey() },
    );
    const collected = paid(dates.from, dates.to), previous = paid(dates.previousFrom, dates.previousTo);
    const periodButtons = [
      ["today", "Hoy"],
      ["week", "Últimos 7 días"],
      ["month", "Mes"],
      ["custom", "Rango"],
    ];
    const comparison = collected.paidTotal - previous.paidTotal;
    $("adminView").innerHTML =
      '<article class="card"><h2>Ventas y cierre</h2><div class="quick-periods">' +
      periodButtons
        .map(
          ([key, label]) =>
            '<button class="' +
            (adminState.statsPeriod === key ? "active" : "") +
            '" data-stats-period="' +
            key +
            '">' +
            label +
            "</button>",
        )
        .join("") +
      '</div><div class="filter-grid"><input id="statsFrom" aria-label="Desde" type="date" value="' +
      esc(dates.from) +
      '"><input id="statsTo" aria-label="Hasta" type="date" value="' +
      esc(dates.to) +
      '">' + channelSelect("statsChannel", adminState.statsChannel) + '<select id="statsPayment" aria-label="Método de pago"><option value="">Todos los pagos</option>' +
      BarrioStats.METHODS.map((method) => '<option' + (adminState.statsPayment === method ? ' selected' : '') + '>' + esc(method) + '</option>').join('') + '</select></div>' +
      (dates.from > to ? '<p class="notice" role="status">Elige una fecha final igual o posterior al inicio.</p>' : history?.failed ? '<p class="notice" role="status">Se muestran datos recientes. <button type="button" class="secondary" id="retryStats">Reintentar historial</button></p>' : !history?.rows ? '<p class="notice" role="status">Cargando historial del periodo…</p>' : '') +
      '<div class="metrics"><div class="metric"><b>' +
      fmt(collected.paidTotal) + '</b><span>VENTAS COBRADAS · ' + collected.paidN + ' PAGADAS</span></div><div class="metric"><b>' +
      fmt(current.total) +
      "</b><span>REGISTRADO · " +
      current.n +
      ' PEDIDOS</span></div><div class="metric"><b>' +
      fmt(collected.paidAvg) +
      '</b><span>TICKET PROMEDIO</span></div><div class="metric"><b>' +
      fmt(current.discount) +
      '</b><span>AHORRO POR PROMOS</span></div><div class="metric"><b>' +
      fmt(collected.paidPay.Efectivo) +
      '</b><span>EFECTIVO ESPERADO EN CAJA</span></div><div class="metric"><b>' +
      current.paidGranizados +
      '</b><span>GRANIZADOS PAGADOS</span></div><div class="metric"><b>' +
      current.freeGranizados +
      '</b><span>GRANIZADOS DE REGALO</span></div><div class="metric"><b>' +
      current.dom +
      '</b><span>PEDIDOS A DOMICILIO</span></div><div class="metric"><b>' +
      current.pickup +
      '</b><span>PEDIDOS PARA RECOGER</span></div><div class="metric"><b>' +
      current.tables +
      '</b><span>PEDIDOS DE MESA</span></div></div><p class="notice">Comparado con el periodo anterior: ' +
      (comparison >= 0 ? "+" : "−") +
      fmt(Math.abs(comparison)) +
      ' en ventas cobradas. Se usa la fecha de cobro de Mostrador y de los pedidos marcados como Pagado.</p></article><div class="chart-grid"><article class="card"><h3>Productos más vendidos</h3>' + barRows(collected.products) +
      '<h3 style="margin-top:16px">Granizados pagados por sabor</h3>' +
      barRows(current.flavors) +
      '<h3 style="margin-top:16px">Granizados de regalo por sabor</h3>' +
      barRows(current.gifts) +
      '</article><article class="card"><h3>Granizados por tamaño</h3>' +
      barRows(current.sizes) +
      '<h3 style="margin-top:16px">Ventas por método de pago</h3>' +
      barRows(Object.fromEntries(Object.entries(collected.paidPay).filter(([, amount]) => amount)), true) +
      '<h3 style="margin-top:16px">Ventas por canal</h3>' +
      barRows(Object.fromEntries(Object.entries(current.channels).map(([key, value]) => [Channels.LABELS[key], value])), true) +
      '</article><article class="card"><h3>Ventas por día de semana</h3>' +
      barRows(current.weekdays, true) +
      '</article><article class="card"><h3>Pedidos por hora</h3>' +
      barRows(current.hours) +
      "</article></div>";
    $("statsFrom").onchange = (event) => {
      adminState.statsFrom = event.target.value;
      adminState.statsPeriod = "custom";
      statsView();
    };
    $("statsChannel").onchange = (event) => { adminState.statsChannel = event.target.value; statsView(); };
    $("statsTo").onchange = (event) => {
      adminState.statsTo = event.target.value;
      adminState.statsPeriod = "custom";
      statsView();
    };
    $("statsPayment").onchange = (event) => { adminState.statsPayment = event.target.value; statsView(); };
    if ($("retryStats")) $("retryStats").onclick = () => { statsHistory = null; statsView(); };
  }
  function refreshSalesHistory() {
    if (adminState.tab !== "stats" || session.role !== "owner") return;
    clearTimeout(statsRefresh);
    statsRefresh = setTimeout(() => {
      if (adminState.tab === "stats" && session.role === "owner") { statsHistory = null; statsView(); }
    }, 300);
  }

  function timedFeedback(node, text, className, duration, restoreClass = "") {
    if (!node) return;
    if (node._feedbackTimer) window.clearTimeout(node._feedbackTimer);
    node.textContent = text;
    node.className = className;
    node._feedbackTimer = window.setTimeout(() => {
      if (node.textContent === text) {
        node.textContent = node.dataset.baseText || "";
        node.className = restoreClass;
      }
      node._feedbackTimer = null;
    }, duration);
  }
  function saveNotice(node, text, ok) {
    timedFeedback(node, text, ok ? "saved" : "error", ok ? 3600 : 6500, "saved");
  }
  function welcomeNotice(text, ok) {
    const node = $("welcome");
    if (node)
      timedFeedback(
        node,
        text,
        ok ? "notice" : "notice error",
        ok ? 3600 : 6500,
        "muted",
      );
  }
  function syncCatalogFromControls() {
    document.querySelectorAll("[data-cat-name]").forEach((input) => {
      const index = +input.dataset.catName,
        item = menu.cat[index],
        old = item?.n,
        name = clean(input.value, 30);
      if (!item) return;
      if (old && name && old !== name) {
        Object.keys(menu.dias || {}).forEach((day) => {
          menu.dias[day] = (menu.dias[day] || []).map((value) =>
            value === old ? name : value,
          );
        });
        Object.keys(menu.agotados || {}).forEach((day) => {
          menu.agotados[day] = (menu.agotados[day] || []).map((value) => value === old ? name : value);
        });
      }
      item.n = name || old;
    });
    document.querySelectorAll("[data-cat-cup-style]").forEach((input) => {
      const item = menu.cat[+input.dataset.catCupStyle];
      if (item) item.cupStyle = input.value === "black" ? "black" : "white";
    });
    document.querySelectorAll("[data-cat-adult]").forEach((input) => {
      const item = menu.cat[+input.dataset.catAdult];
      if (item) item.l = item.adulto = item.restringido_18 = input.checked;
    });
    document.querySelectorAll("[data-cat-active]").forEach((input) => {
      const item = menu.cat[+input.dataset.catActive];
      if (item) item.active = input.checked;
    });
    $$("[data-category-color]").forEach((input) => {
      menu.categoryColors[input.dataset.categoryColor] = safeColor(input.value);
    });
    $$("[data-product-color]").forEach((input) => {
      const item = menu[input.dataset.productColor][+input.dataset.index];
      if (!item) return;
      if (input.closest(".catalog-color").querySelector(".use-category-color").checked) {
        delete item.color;
        delete item.c;
      } else {
        item.color = safeColor(input.value);
        if (input.dataset.productColor === "cat") item.c = item.color;
      }
    });
  }
  async function saveMenu(noteId) {
    syncCatalogFromControls();
    try {
      const field = { todaySaved: "agotados", menuSaved: "dias" }[noteId] || "";
      await store.save(menu, field);
      welcomeNotice("Cambios guardados correctamente.", true);
      render();
      adminRender();
      saveNotice($(noteId), "Guardado correctamente.", true);
      return true;
    } catch (error) {
      console.error(error);
      welcomeNotice(
        "No se pudo guardar. Revisa la conexión e inténtalo de nuevo.",
        false,
      );
      saveNotice(
        $(noteId),
        error?.code === "catalog-conflict"
          ? "La carta cambió en otra sesión. Vuelve a abrir el panel antes de guardar."
          : "No se pudo guardar. Revisa la conexión e inténtalo de nuevo.",
        false,
      );
      return false;
    }
  }
  function colorControl(group, item, index) {
    const custom = /^#[0-9a-f]{6}$/i.test(item.color || item.c || "");
    return '<div class="catalog-color field"><label>Color de selección <input type="color" data-product-color="' +
      group + '" data-index="' + index + '" value="' + catalogColor(menu, group, item) +
      '"></label><label class="check"><input class="use-category-color" type="checkbox" ' +
      (custom ? "" : "checked") + '> Usar color de la categoría</label></div>';
  }
  function menuView() {
    const flavors = menu.cat || [],
      chosen = menu.dias?.[selectedDay] || [];
    const catalog = flavors
      .map(
        (item, index) =>
          '<div class="editable-row" data-flavor-row="' +
          index +
          '"><div class="field"><label>Nombre</label><input data-cat-name="' +
          index +
          '" maxlength="30" value="' +
          esc(item.n) +
          '"></div>' + colorControl("cat", item, index) +
          '<div class="field"><label>Estilo del vaso</label><select data-cat-cup-style="' + index + '"><option value="white" ' + (item.cupStyle !== "black" ? "selected" : "") + '>Blanco</option><option value="black" ' + (item.cupStyle === "black" ? "selected" : "") + '>Negro Venom</option></select></div><label class="check"><input data-cat-adult="' +
          index +
          '" type="checkbox" ' +
          (item.l || item.adulto ? "checked" : "") +
          '> +18</label><label class="check"><input data-cat-active="' +
          index +
          '" type="checkbox" ' +
          (item.active !== false ? "checked" : "") +
          '> Activo</label><button class="secondary" data-delete-flavor="' +
          index +
          '">Eliminar</button></div>',
      )
      .join("");
    const selectedHours = [1, 2, 3, 4, 5, 6, 0]
      .map((day) => {
        const hours =
          menu.horario?.[day] ||
          menu.horario?.[dayNames[day]] ||
          menu.horario ||
          {};
        return (
          '<div class="editable-row"><strong>' +
          days[day] +
          '</strong><div class="field"><label>Abre</label><input type="time" data-hours-open="' +
          day +
          '" value="' +
          esc(hours.abre || hours.open || "11:00") +
          '"></div><div class="field"><label>Cierra</label><input type="time" data-hours-close="' +
          day +
          '" value="' +
          esc(hours.cierra || hours.close || "22:00") +
          '"></div></div>'
        );
      })
      .join("");
    const drinks = (menu.bebidas || [])
      .map(
        (item, index) =>
          '<div class="editable-row"><div class="field"><label>Bebida</label><input data-drink-name="' +
          index +
          '" value="' +
          esc(item.n) +
          '"></div><div class="field"><label>Precio</label><input type="number" min="0" data-drink-price="' +
          index +
          '" value="' +
          (+item.p || 0) +
          '"></div>' + colorControl("bebidas", item, index) +
          '<label class="check"><input type="checkbox" data-drink-active="' +
          index +
          '" ' +
          (item.active !== false ? "checked" : "") +
          '> Activa</label><button class="secondary" data-delete-drink="' +
          index +
          '">Eliminar</button></div>',
      )
      .join("");
    const combos = (menu.combos || [])
      .map(
        (item, index) =>
          '<div class="editable-row"><div class="field"><label>Combo</label><input data-combo-name="' +
          index +
          '" value="' +
          esc(item.n) +
          '"></div><div class="field"><label>Descripción</label><input data-combo-description="' +
          index +
          '" value="' +
          esc(item.d || "") +
          '"></div><div class="field"><label>Precio</label><input type="number" min="0" data-combo-price="' +
          index +
          '" value="' +
          (+item.p || 0) +
          '"></div>' + colorControl("combos", item, index) +
          '<label class="check"><input type="checkbox" data-combo-active="' +
          index +
          '" ' +
          (item.active !== false ? "checked" : "") +
          '> Activo</label><button class="secondary" data-delete-combo="' +
          index +
          '">Eliminar</button></div>',
      )
      .join("");
    const dailyCard = '<article class="card"><h2>Sabores por día</h2><div class="daypick">' +
      [1, 2, 3, 4, 5, 6, 0]
        .map(
          (day) =>
            '<button type="button" data-v4-day="' +
            day +
            '" class="' +
            (day === selectedDay ? "active" : "") +
            '">' +
            days[day].slice(0, 3) +
            "</button>",
        )
        .join("") +
      '</div><div class="chips">' +
      flavors
        .filter((item) => item.active !== false)
        .map(
          (item) =>
            '<button class="choice ' +
            (chosen.includes(item.n) ? "active" : "") +
            '" data-v4-flavor="' +
            esc(item.n) +
            '">' +
            esc(item.n) +
            "</button>",
        )
        .join("") +
      '</div><div class="row"><div class="field"><label for="copyFromDay">Copiar desde otro día</label><select id="copyFromDay">' +
      [1, 2, 3, 4, 5, 6, 0]
        .filter((day) => day !== selectedDay)
        .map((day) => '<option value="' + day + '">' + days[day] + "</option>")
        .join("") +
      '</select></div><button class="secondary" id="copyDay">Copiar</button><button class="secondary" id="repeatYesterday">Repetir ayer</button></div><div class="save"><button class="primary" id="saveDayMenu">Guardar sabores</button><span class="saved" id="menuSaved"></span></div></article>';
    $("adminView").innerHTML =
      '<div class="admin-grid"><article class="card"><h2>Carta y presentaciones</h2><p>Organiza categorías y productos, y asigna un precio a cada presentación.</p><button class="primary" type="button" id="editCatalogV3">Editar carta</button></article>' +
      (menu.catalogRevision
        ? dailyCard + '<article class="card"><h2>Precios por día</h2><div id="biXDailyPricing"></div></article></div>'
        : '<article class="card"><h2>Catálogo de sabores</h2><p>Edita nombre, color, edad mínima y disponibilidad.</p><div class="table-like">' +
      catalog +
      '</div><div class="row"><div class="field"><label for="newFlavorName">Nuevo sabor</label><input id="newFlavorName" maxlength="30"></div><div class="field"><label for="newFlavorColor">Color</label><input id="newFlavorColor" type="color" value="#5bc0eb"></div><div class="field"><label for="newFlavorCupStyle">Estilo del vaso</label><select id="newFlavorCupStyle"><option value="white">Blanco</option><option value="black">Negro Venom</option></select></div><label class="check"><input id="newFlavorAdult" type="checkbox"> +18</label><button class="secondary" id="addFlavorV4">Agregar</button></div></article>' + dailyCard + '<article class="card"><h2>Precios</h2><div id="biXDailyPricing"></div></article><article class="card"><h2>Bebidas</h2><div class="table-like">' +
      drinks +
      '</div><div class="row"><div class="field"><label for="newDrinkName">Nueva bebida</label><input id="newDrinkName"></div><div class="field"><label for="newDrinkPrice">Precio</label><input id="newDrinkPrice" type="number" min="0"></div><button class="secondary" id="addDrinkV4">Agregar bebida</button></div><h2 style="margin-top:22px">Combos</h2><div class="table-like">' +
      combos +
      '</div><div class="form-grid"><div class="field"><label for="newComboName">Nombre del combo</label><input id="newComboName"></div><div class="field"><label for="newComboDescription">Descripción</label><input id="newComboDescription"></div><div class="field"><label for="newComboPrice">Precio</label><input id="newComboPrice" type="number" min="0"></div></div><button class="secondary" id="addComboV4">Agregar combo</button></article></div>');
    $("editCatalogV3").disabled = !menuLoaded;
    $("editCatalogV3").onclick = () => {
      if (session.role !== "owner") return;
      window.BarrioCatalogEditor.open(menu, async (data, expected) => {
        const revision = await store.saveCatalog(data, expected);
        menu = BarrioShared.mergeMenu({ ...menu, ...data, catalogRevision: revision });
        if (adminState.tab === "menu") menuView();
        return { menu, revisionKey: window.BarrioCatalog.revisionKey(menu) };
      }, firestoreId, (image) => store.uploadCatalogPhoto(image));
    };
    if (menu.catalogRevision) {
      window.BarrioDailyPricingEditor.mount($("biXDailyPricing"), { menu, onSave: async (dailyPricing, half) => {
        const previous = menu.dailyPricing, previousHalf = menu.mitadMitad;
        menu.dailyPricing = dailyPricing;
        menu.mitadMitad = half;
        const saved = await saveMenu("priceSaved");
        if (!saved) {
          if (previous === undefined) delete menu.dailyPricing;
          else menu.dailyPricing = previous;
          menu.mitadMitad = previousHalf;
        }
        return saved;
      } });
      return;
    }
    const catalogCard = [...document.querySelectorAll("#adminView .card")].find(
      (card) => card.querySelector("#newFlavorName"),
    );
    const categoryControls = [["cat", "Granizados"], ["bebidas", "Bebidas"], ["combos", "Combos"]]
      .map(([group, name]) => '<label class="field">' + name + ' <input type="color" data-category-color="' +
        group + '" value="' + catalogColor(menu, group) + '"></label>').join("");
    const drinksCard = $("addDrinkV4").closest(".card");
    drinksCard.insertAdjacentHTML("beforeend",
      '<fieldset class="category-colors"><legend>Colores de categorías</legend><div class="form-grid">' + categoryControls +
      '</div></fieldset><div class="save"><button class="primary" id="saveProductColors">Guardar colores</button>' +
      '<span class="saved" id="productColorsSaved" role="status"></span></div>',
    );
    $("saveProductColors").onclick = () => saveMenu("productColorsSaved");
    $("adminView").oninput = (event) => {
      const control = event.target;
      if (control.matches("[data-product-color]")) {
        control.closest(".catalog-color").querySelector(".use-category-color").checked = false;
      }
      if (control.matches(".use-category-color") && control.checked) {
        const input = control.closest(".catalog-color").querySelector("[data-product-color]");
        input.value = document.querySelector('[data-category-color="' + input.dataset.productColor + '"]').value;
      }
      if (control.matches("[data-category-color]")) {
        $$('[data-product-color="' + control.dataset.categoryColor + '"]').forEach((input) => {
          if (input.closest(".catalog-color").querySelector(".use-category-color").checked) input.value = control.value;
        });
      }
    };
    if (catalogCard && !catalogCard.querySelector("#saveCatalogV4"))
      catalogCard.insertAdjacentHTML(
        "beforeend",
        '<div class="save"><button class="primary" id="saveCatalogV4">Guardar catálogo</button><span id="catalogSaved" class="saved"></span></div>',
      );
    $("saveCatalogV4").onclick = () => saveMenu("catalogSaved");
    $("saveDayMenu").onclick = () => saveMenu("menuSaved");
    window.BarrioDailyPricingEditor.mount($("biXDailyPricing"), { menu, onSave: async (dailyPricing, half) => {
      document.querySelectorAll("[data-cat-name]").forEach((input) => {
        const index = +input.dataset.catName;
        const old = menu.cat[index]?.n;
        const name = clean(input.value, 30);
        if (old && name && old !== name) {
          Object.keys(menu.dias).forEach((day) => {
            menu.dias[day] = (menu.dias[day] || []).map((value) =>
              value === old ? name : value,
            );
          });
        }
        if (menu.cat[index]) menu.cat[index].n = name || old;
      });
      document.querySelectorAll("[data-cat-adult]").forEach((input) => {
        const item = menu.cat[+input.dataset.catAdult];
        if (item) {
          item.l = item.adulto = item.restringido_18 = input.checked;
        }
      });
      document.querySelectorAll("[data-cat-active]").forEach((input) => {
        const item = menu.cat[+input.dataset.catActive];
        if (item) item.active = input.checked;
      });
      const previousPricing = menu.dailyPricing, previousHalf = menu.mitadMitad;
      menu.dailyPricing = dailyPricing;
      menu.mitadMitad = half;
      document.querySelectorAll("[data-drink-name]").forEach((input) => {
        const item = menu.bebidas[+input.dataset.drinkName];
        if (item) item.n = clean(input.value, 40);
      });
      document.querySelectorAll("[data-drink-price]").forEach((input) => {
        const item = menu.bebidas[+input.dataset.drinkPrice];
        if (item) item.p = Math.max(0, +input.value || 0);
      });
      document.querySelectorAll("[data-drink-active]").forEach((input) => {
        const item = menu.bebidas[+input.dataset.drinkActive];
        if (item) item.active = input.checked;
      });
      document.querySelectorAll("[data-combo-name]").forEach((input) => {
        const item = menu.combos[+input.dataset.comboName];
        if (item) item.n = clean(input.value, 50);
      });
      document.querySelectorAll("[data-combo-description]").forEach((input) => {
        const item = menu.combos[+input.dataset.comboDescription];
        if (item) item.d = clean(input.value, 120);
      });
      document.querySelectorAll("[data-combo-price]").forEach((input) => {
        const item = menu.combos[+input.dataset.comboPrice];
        if (item) item.p = Math.max(0, +input.value || 0);
      });
      document.querySelectorAll("[data-combo-active]").forEach((input) => {
        const item = menu.combos[+input.dataset.comboActive];
        if (item) item.active = input.checked;
      });
      const saved = await saveMenu("priceSaved");
      if (!saved) { if (previousPricing === undefined) delete menu.dailyPricing; else menu.dailyPricing = previousPricing; menu.mitadMitad = previousHalf; }
      return saved;
    } });
  }

  function settingsView() {
    const storeMode = manualStoreState();
    const featureConfig = window.BarrioIceFeatures?.config(menu) || menu.funcionesNuevas || {};
    const featureKeys = [
      ["avisosPedido", "Avisos de pedidos nuevos"],
      ["seguimiento", "Seguimiento público del pedido"],
      ["edad18", "Confirmación de mayoría de edad"],
      ["dropDia", "Drop de sabores del día"],
      ["armador", "Armador visual de granizados"],
      ["saboresDistintos2x1", "Sabores distintos en el 2x1"],
      ["preciosPorDia", "Precios por día"],
      ["sonidosCliente", "Sonido y vibración del cliente"],
      ["sonidoAdmin", "Sonido de avisos del panel"],
    ];
    const featureCard = '<article class="card"><h2>Funciones nuevas</h2><p>Activa o desactiva cada función sin cambiar precios ni pedidos.</p><div class="bi-x-feature-list">' +
      featureKeys.map(([key, label]) => '<label class="switch"><span>' + label + '</span><input type="checkbox" data-feature="' + key + '" ' + (featureConfig[key] !== false ? "checked" : "") + '></label>').join("") +
      '</div><div class="field"><label for="themeSetting">Tema de temporada</label><select id="themeSetting"><option value="normal" ' + (featureConfig.theme !== "navidad" ? "selected" : "") + '>Normal</option><option value="navidad" ' + (featureConfig.theme === "navidad" ? "selected" : "") + '>Navidad</option></select></div><div class="admin-actions"><button class="secondary" id="allowNotifications" type="button">Permitir avisos del navegador</button><span id="notificationSaved" class="saved" role="status"></span></div><div class="save"><button class="primary" id="saveFeatureSettings" type="button">Guardar ajustes</button><span id="featureSettingsSaved" class="saved" role="status"></span></div></article>';
    const schedule = [1, 2, 3, 4, 5, 6, 0]
      .map((day) => {
        const hours =
          menu.horario?.[day] ||
          menu.horario?.[dayNames[day]] ||
          menu.horario ||
          {};
        return (
          '<div class="editable-row"><strong>' +
          days[day] +
          '</strong><div class="field"><label>Abre</label><input type="time" data-hours-open="' +
          day +
          '" value="' +
          esc(hours.abre || hours.open || "11:00") +
          '"></div><div class="field"><label>Cierra</label><input type="time" data-hours-close="' +
          day +
          '" value="' +
          esc(hours.cierra || hours.close || "22:00") +
          '"></div></div>'
        );
      })
      .join("");
    $("adminView").innerHTML =
      '<div class="admin-grid"><article class="card"><h2>Mesas y domicilios</h2><p>Crea códigos QR para el local y define las tarifas de entrega.</p><button id="editOrderSettings" class="primary" type="button">Editar mesas y domicilios</button></article><article class="card"><h2>Navegación y sedes</h2><p>Edita las pestañas de la tienda y publica la información de tus locales.</p><button id="editSitePages" class="primary" type="button">Editar navegación y sedes</button></article><article class="card"><h2>Horario por día</h2><p>El cambio de horario se aplica con la hora de Colombia.</p><div class="table-like">' +
      schedule +
      '</div><div class="field"><label for="storeMode">Estado de apertura</label><select id="storeMode"><option value="horario" ' +
      (storeMode === "horario" ? "selected" : "") +
      '>Seguir el horario</option><option value="abierta" ' +
      (storeMode === "abierta" ? "selected" : "") +
      '>Abrir manualmente</option><option value="cerrada" ' +
      (storeMode === "cerrada" ? "selected" : "") +
      '>Cerrar manualmente</option></select></div></article><article class="card"><h2>Contacto y pagos</h2><div class="field"><label>WhatsApp</label><input id="waSetting" value="' +
      esc(menu.whatsapp || "") +
      '"></div><div class="field"><label>Nequi</label><input id="nequiSetting" value="' +
      esc(menu.pagos?.Nequi || "") +
      '"></div><div class="field"><label>Llaves Bre-B</label><input id="breBSetting" value="' +
      esc(menu.pagos?.["Llaves Bre-B"] || "") +
      '"></div><div class="field"><label>Bancolombia</label><input id="bancolombiaSetting" value="' +
      esc(menu.pagos?.Bancolombia || "") +
      '"></div><div class="field"><label>Instagram</label><input id="instaSetting" value="' +
      esc(menu.instagram || "") +
      '"></div><div class="field"><label>Google Maps</label><input id="mapsSetting" value="' +
      esc(menu.maps || "") +
      '"></div></article><article class="card"><h2>Mensajes</h2><div class="field"><label>Banner de promoción (opcional)</label><textarea id="promoSetting" maxlength="180">' +
      esc(menu.promoBanner || "") +
      '</textarea></div><div class="field"><label>Mensaje de tienda cerrada</label><textarea id="closedSetting" maxlength="180">' +
      esc(menu.closedMessage || "") +
      '</textarea></div><div class="save"><button class="primary" id="saveSettingsV4">Guardar ajustes</button><span id="settingsSaved" class="saved"></span></div></article><article class="card"><h2>Eventos y promos temporales</h2><p>Programa publicaciones para Eventos y el inicio de la tienda.</p><button id="editCampaigns" class="primary" type="button">Editar eventos y promos</button></article><article class="card"><h2>Frases del barrio</h2><p>Elige los textos que rotan en la tienda y dónde aparecen.</p><button id="editBrandPhrases" class="primary" type="button">Editar frases</button></article>' + featureCard + '<article class="card"><h2>Mantenimiento</h2><p>Completa el seguimiento público de pedidos de los últimos 7 días que no tengan documento.</p><div class="admin-actions"><button class="secondary" id="repairTrackingV4">Reparar seguimiento de pedidos recientes</button><span id="trackingRepairResult" class="saved" role="status"></span></div></article><article class="card diagnostics" id="diagnosticsCard"><h2>Diagnóstico</h2><p>Estado actual del menú y la conexión.</p><ul class="diagnostic-list">' +
      diagnosticsMarkup() +
      "</ul></article></div>";
    showPanelVersion();
    $("editOrderSettings").disabled = !menuLoaded;
    $("editOrderSettings").onclick = () => {
      if (session.role !== "owner") return;
      window.BarrioOrderSettings.open(menu, {
        readTables: store.readTables,
        saveTables: store.saveTables,
        saveDelivery: async (pricing, expected) => {
          const revision = await store.saveDelivery(pricing, expected);
          menu = BarrioShared.mergeMenu({ ...menu, deliveryPricing: pricing, deliveryRevision: revision });
          return revision;
        },
      });
    };
    $("editCampaigns").disabled = !menuLoaded;
    $("editCampaigns").onclick = () => {
      if (session.role !== "owner") return;
      window.BarrioCampaignEditor.open(() => menu, async (campaigns, expected) => {
        const campaignRevision = await store.saveCampaigns(campaigns, expected);
        menu = BarrioShared.mergeMenu({ ...menu, campaigns, campaignRevision });
        return campaignRevision;
      }, firestoreId);
    };
    $("editBrandPhrases").disabled = !menuLoaded;
    $("editBrandPhrases").onclick = () => {
      if (session.role !== "owner") return;
      window.BarrioPhraseEditor.open(menu, async (brandPhrases, expected) => {
        const brandPhrasesRevision = await store.saveBrandPhrases(brandPhrases, expected);
        menu = BarrioShared.mergeMenu({ ...menu, brandPhrases, brandPhrasesRevision });
        return brandPhrasesRevision;
      }, firestoreId);
    };
    $("editSitePages").disabled = !menuLoaded;
    $("editSitePages").onclick = () => {
      if (session.role !== "owner") return;
      window.BarrioSiteEditor.open(menu, async (changes) => {
        await store.saveSitePages(changes);
        menu = BarrioShared.mergeMenu({ ...menu, ...changes });
      }, firestoreId);
    };
    $("allowNotifications").onclick = async () => {
      const result = $("notificationSaved");
      if (!window.Notification) { result.textContent = "Este navegador no admite avisos."; return; }
      try { result.textContent = (await Notification.requestPermission()) === "granted" ? "Avisos permitidos." : "Avisos no activados."; } catch { result.textContent = "No se pudo activar avisos."; }
    };
    const saveSettings = async (event) => {
      const hours = {};
      [0, 1, 2, 3, 4, 5, 6].forEach((day) => {
        hours[day] = {
          abre:
            document.querySelector('[data-hours-open="' + day + '"]').value ||
            "11:00",
          cierra:
            document.querySelector('[data-hours-close="' + day + '"]').value ||
            "22:00",
        };
      });
      menu.horario = hours;
      menu.aperturaManual = $("storeMode").value;
      menu.cerradaManual = menu.aperturaManual === "cerrada";
      menu.whatsapp = clean($("waSetting").value.replace(/[^\d+]/g, ""), 20);
      menu.pagos = Object.assign({}, menu.pagos, {
        Nequi: clean($("nequiSetting").value, 50),
        "Llaves Bre-B": clean($("breBSetting").value, 100),
        Bancolombia: clean($("bancolombiaSetting").value, 100),
      });
      delete menu.pagos.Daviplata;
      menu.instagram = clean($("instaSetting").value, 200);
      menu.maps = clean($("mapsSetting").value, 300);
      menu.promoBanner = clean($("promoSetting").value, 180);
      menu.closedMessage = clean($("closedSetting").value, 180);
      menu.funcionesNuevas = Object.assign({}, menu.funcionesNuevas, Object.fromEntries(
        $$("[data-feature]").map((input) => [input.dataset.feature, input.checked]),
      ));
      menu.theme = $("themeSetting").value === "navidad" ? "navidad" : "normal";
      window.BarrioIceFeatures?.setLocal("barrio-ice-admin-sound", menu.funcionesNuevas.sonidoAdmin !== false);
      await saveMenu(event.currentTarget.id === "saveFeatureSettings" ? "featureSettingsSaved" : "settingsSaved");
    };
    $("saveSettingsV4").onclick = saveSettings;
    $("saveFeatureSettings").onclick = saveSettings;
    $("repairTrackingV4").onclick = async () => {
      const button = $("repairTrackingV4");
      const result = $("trackingRepairResult");
      button.disabled = true;
      result.textContent = "Revisando pedidos recientes…";
      try {
        const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const recent = orders.filter((order) => orderCreatedAt(order) >= cutoff);
        const repaired = await store.repairRecentTracking(recent);
        result.textContent =
          repaired + " seguimiento" + (repaired === 1 ? " reparado." : "s reparados.");
      } catch (error) {
        console.error(error);
        result.textContent = "No se pudo reparar el seguimiento.";
      } finally {
        button.disabled = false;
      }
    };
  }

  function todayView() {
    const day = now().getDay(),
      names = menu.dias?.[day] || [];
    const todayOrders = orders.filter(
      (order) => orderDate(order) === dateKey(),
    );
    const current = BarrioStats.aggregate(todayOrders.concat(localSales.filter(
      (sale) => orderDate(sale) === dateKey(),
    )).filter((order) => !adminState.todayChannel || Channels.channel(order) === adminState.todayChannel), { dateKey: dateKey() });
    const flavors = names
      .map(
        (name) =>
          '<label class="switch"><span>' +
          esc(name) +
          (sold(name) ? " · AGOTADO" : " · DISPONIBLE") +
          '</span><input type="checkbox" data-today-flavor="' +
          esc(name) +
          '" ' +
          (!sold(name) ? "checked" : "") +
          "></label>",
      )
      .join("");
    $("adminView").innerHTML =
      '<div class="admin-grid today-dashboard"><article class="card"><h2>Estado de la tienda</h2><p class="status ' +
      (openNow() ? "open" : "closed") +
      '">' +
      (openNow() ? "Abierta ahora" : "Cerrada ahora") +
      '</p><button class="primary send" id="storeSwitch">' +
      (openNow() ? "Cerrar tienda" : "Abrir tienda") +
      "</button><p>" +
      esc(menu.closedMessage) +
      '</p></article><article class="card"><h2>Sabores de hoy · ' +
      esc(days[day]) +
      "</h2>" +
      (flavors || '<p class="notice">No hay sabores publicados hoy.</p>') +
      '<div class="admin-actions"><button class="secondary" id="saveTodayFlavors">Guardar disponibilidad</button><button class="secondary" id="editTodayFlavors">Cambiar sabores de hoy</button></div><span id="todaySaved" class="saved"></span></article><article class="card"><h2>Pedidos nuevos</h2>' +
      (todayOrders
        .filter((order) => order.estado === "Nuevo")
        .slice(0, 5)
        .map(
          (order) =>
            "<p><b>#" +
            esc(String(order.id).slice(-6).toUpperCase()) +
            " · " +
            esc(order.cliente?.nombre || "Cliente") +
            "</b><br>" +
            esc(linesText(order)) +
            "</p>",
        )
        .join("") || '<p class="notice">No hay pedidos nuevos.</p>') +
      '</article><article class="card day-sales-card"><h2>Ventas del día</h2>' + channelSelect("todayChannel", adminState.todayChannel) + '<div class="metrics"><div class="metric"><b>' +
      fmt(current.total) +
      '</b><span>VENTAS</span></div><div class="metric"><b>' +
      current.n +
      '</b><span>PEDIDOS</span></div><div class="metric"><b>' +
      fmt(current.cash) +
      '</b><span>EFECTIVO ESPERADO</span></div></div></article></div>';
    const statusCopy =
      $("storeSwitch")?.parentElement.querySelector("p:last-child");
    if (statusCopy) {
      const hours = menu.horario?.[day] || menu.horario || {};
      statusCopy.textContent = manualStoreState() === "abierta"
        ? "Abierta manualmente, aunque esté fuera del horario."
        : openNow()
        ? "Horario de hoy: " +
          (hours.abre || hours.open || "11:00") +
          " a " +
          (hours.cierra || hours.close || "22:00")
        : menu.closedMessage;
    }
    $("todayChannel").onchange = (event) => { adminState.todayChannel = event.target.value; todayView(); };
    $("storeSwitch").onclick = async () => {
      menu.aperturaManual = openNow() ? "cerrada" : "abierta";
      menu.cerradaManual = menu.aperturaManual === "cerrada";
      await saveMenu("storeStatusSaved");
    };
    $("editTodayFlavors").onclick = () => {
      selectedDay = day;
      adminState.tab = "menu";
      adminRender();
    };
    $("saveTodayFlavors").onclick = async () => {
      const set = new Set(menu.agotados[day] || []);
      document
        .querySelectorAll("[data-today-flavor]")
        .forEach((input) =>
          input.checked
            ? set.delete(input.dataset.todayFlavor)
            : set.add(input.dataset.todayFlavor),
        );
      menu.agotados[day] = [...set];
      await saveMenu("todaySaved");
    };
  }

  function adminRender() {
    if (!admin) return;
    const view = $("adminView");
    const changedTab = view.dataset.tab !== adminState.tab;
    view.dataset.tab = adminState.tab;
    if (adminState.tab !== "menu") view.oninput = null;
    if (adminState.tab !== "pos") window.BarrioPos?.stop?.();
    if (adminState.tab !== "accounting") window.BarrioAccounting.stop();
    document
      .querySelectorAll("[data-admin-tab]")
      .forEach((button) =>
        button.classList.toggle(
          "active",
          button.dataset.adminTab === adminState.tab,
        ),
      );
    if (adminState.tab === "today") todayView();
    if (adminState.tab === "orders") ordersView();
    if (adminState.tab === "kitchen") window.BarrioKitchen.render(view, kitchenOrders, store.updateKitchen, () => {
      activateSound();
      const button = $("kitchenSound");
      if (button) button.textContent = "Avisos activos";
    });
    if (adminState.tab === "menu") menuView();
    if (adminState.tab === "pos") window.BarrioPos?.render?.({
      menu,
      store,
      user: session.user,
      role: session.role,
      staff: session.staff,
      fmt,
      esc,
      clean,
      dateKey,
      now,
      pricing: BarrioIcePricing,
      onChange: adminRender,
      onAccounting: () => { adminState.tab = "accounting"; adminRender(); },
    });
    if (adminState.tab === "stats") statsView();
    if (adminState.tab === "accounting") window.BarrioAccounting.render(view, { store, user: session.user, id: firestoreId, getMenu: () => menu });
    if (adminState.tab === "settings") settingsView();
    if (changedTab && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      view.dataset.tabChanging = "";
      clearTimeout(view.tabTimer);
      view.tabTimer = setTimeout(() => delete view.dataset.tabChanging, 220);
    }
  };

  async function exportExcel() {
    const button = $("xlsx");
    if (button) {
      button.disabled = true;
      button.textContent = "Cargando historial…";
    }
    try {
      if (!window.BarrioIceXlsx) throw new Error("No se pudo cargar el generador de Excel.");
      const source = typeof store.getAllOrders === "function"
        ? await store.getAllOrders()
        : orders;
      const uniqueOrders = new Map();
      (Array.isArray(source) ? source : []).forEach((order) => {
        if (order?.id) uniqueOrders.set(order.id, order);
      });
      const selectedChannel = adminState.channel;
      const selected = [...uniqueOrders.values()].filter((order) => !selectedChannel || Channels.channel(order) === selectedChannel).sort(
        (left, right) => orderCreatedAt(left) - orderCreatedAt(right),
      );
      if (button) button.textContent = "Armando Excel…";

      const quantityOf = (item) => Math.max(0, Number(item.q) || 0);
      const priceOf = (item) => Math.max(0, Number(item.p) || 0);
      const lineValue = (item) => priceOf(item) * quantityOf(item);
      const isGranizado = (item) =>
        item.tipo === "granizado" || item.g === true || /granizado/i.test(item.n || "");
      const granizados = (order) => (order.items || []).filter(isGranizado);
      const count = (value) => ({ value: Number(value) || 0, style: 5 });
      const money = (value, bold = false) => ({ value: Number(value) || 0, style: bold ? 8 : 4 });
      const excelDate = (value) => {
        const [year, month, day] = String(value || "").split("-").map(Number);
        return year && month && day
          ? { value: Date.UTC(year, month - 1, day) / 86400000 + 25569, style: 2 }
          : "";
      };
      const excelTime = (value) => {
        const match = /^(\d{2}):(\d{2})$/.exec(String(value || ""));
        return match
          ? { value: (Number(match[1]) * 60 + Number(match[2])) / 1440, style: 3 }
          : "";
      };
      const idOf = (order) => String(order.id || "");
      const timeOf = (order) => {
        const value = order.creadoEn;
        const date = typeof value?.toDate === "function"
          ? value.toDate()
          : value
            ? new Date(value)
            : null;
        return date && !Number.isNaN(date.getTime())
          ? new Intl.DateTimeFormat("es-CO", {
              timeZone: "America/Bogota",
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            }).format(date)
          : "";
      };
      const validOrders = selected.filter((order) => order.estado !== "Cancelado");
      const cancelledOrders = selected.length - validOrders.length;
      const totalPaidGranizados = validOrders.reduce(
        (sum, order) => sum + granizados(order)
          .filter((item) => !item.regalo)
          .reduce((lineSum, item) => lineSum + quantityOf(item), 0),
        0,
      );
      const totalGiftGranizados = validOrders.reduce(
        (sum, order) => sum + granizados(order)
          .filter((item) => item.regalo)
          .reduce((lineSum, item) => lineSum + quantityOf(item), 0) +
          [...BarrioStats.missingGifts(order.items).values()].reduce((total, quantity) => total + quantity, 0),
        0,
      );

      const orderRows = [[
        "N.º pedido", "Fecha", "Hora", "Cliente", "Celular", "Canal", "Mesa / zona",
        "Dirección", "Referencia", "Método de pago", "Estado",
        "Granizados pagados", "Granizados de regalo", "Subtotal",
        "Descuento promo", "Tarifa de domicilio", "Total", "Notas",
      ]];
      const detailRows = [[
        "N.º pedido", "Fecha", "Producto", "Sabor(es)", "Tamaño",
        "Cantidad", "Precio unitario", "Valor pagado", "¿Regalo?", "Solo +18", "Estado del pedido",
      ]];
      const flavorTotals = new Map();
      const sizeTotals = new Map();
      const paymentTotals = new Map();
      const dailyTotals = new Map();
      const stateTotals = new Map();
      const channelTotals = new Map();
      const weekdayTotals = new Map();
      const hourTotals = new Map();

      selected.forEach((order) => {
        const lines = Array.isArray(order.items) ? order.items : [];
        const missing = BarrioStats.missingGifts(lines);
        const orderGranizados = granizados(order);
        const paid = orderGranizados.filter((item) => !item.regalo)
          .reduce((sum, item) => sum + quantityOf(item), 0);
        const gifts = orderGranizados.filter((item) => item.regalo)
          .reduce((sum, item) => sum + quantityOf(item), 0) +
          [...missing.values()].reduce((sum, quantity) => sum + quantity, 0);
        orderRows.push([
          idOf(order),
          excelDate(orderDate(order)),
          excelTime(timeOf(order)),
          order.cliente?.nombre || "",
          order.cliente?.celular || "",
          Channels.LABELS[Channels.channel(order)],
          order.mesa ? Channels.orderDestination(order) : "",
          order.entrega?.direccion || "",
          order.entrega?.referencia || "",
          order.pago || "Sin método",
          order.estado || "Sin estado",
          count(paid),
          count(gifts),
          money(order.subtotal ?? order.total),
          money(order.descuento),
          order.zonaDomicilio !== undefined || Number(order.domicilio) > 0 ? money(order.domicilio) : "",
          money(order.total, true),
          order.notas || "",
        ]);

        lines.forEach((item, index) => {
          const quantity = quantityOf(item);
          const value = lineValue(item);
          const names = isGranizado(item)
            ? [...new Set(
                BarrioIcePricing.flavorNames(item).concat(item.secondFlavor ? [item.secondFlavor] : [])
                  .map((name) => String(name).trim())
                  .filter(Boolean),
              )]
            : [];
          detailRows.push([
            idOf(order),
            excelDate(orderDate(order)),
            item.n || "Producto",
            names.join(" / ") || "—",
            item.s || "—",
            count(quantity),
            money(priceOf(item)),
            money(value),
            item.regalo ? "Sí" : "No",
            item.adulto ? "Sí" : "No",
            order.estado || "Sin estado",
          ]);
          if (order.estado === "Cancelado" || !isGranizado(item)) return;

          const aggregateNames = BarrioIcePricing.flavorNames(item);
          const allocation = aggregateNames.length ? 1 / aggregateNames.length : 1;
          aggregateNames.forEach((name) => {
            const current = flavorTotals.get(name) || { paid: 0, gifts: 0, value: 0 };
            if (item.regalo) current.gifts += quantity * allocation;
            else {
              current.paid += quantity * allocation;
              current.value += value * allocation;
            }
            flavorTotals.set(name, current);
          });
          const size = item.s || "Sin tamaño";
          const currentSize = sizeTotals.get(size) || { paid: 0, gifts: 0, value: 0 };
          if (item.regalo) currentSize.gifts += quantity;
          else {
            currentSize.paid += quantity;
            currentSize.value += value;
          }
          sizeTotals.set(size, currentSize);
          const extra = missing.get(index) || 0;
          if (extra) {
            const currentGift = flavorTotals.get(item.secondFlavor) || { paid: 0, gifts: 0, value: 0 };
            currentGift.gifts += extra;
            flavorTotals.set(item.secondFlavor, currentGift);
            currentSize.gifts += extra;
          }
        });

        const status = order.estado || "Sin estado";
        const statusTotal = stateTotals.get(status) || { count: 0, value: 0 };
        statusTotal.count += 1;
        statusTotal.value += Number(order.total) || 0;
        stateTotals.set(status, statusTotal);

        if (order.estado === "Cancelado") return;
        const channel = Channels.channel(order);
        const channelTotal = channelTotals.get(channel) || { count: 0, value: 0 };
        channelTotal.count += 1;
        channelTotal.value += Number(order.total) || 0;
        channelTotals.set(channel, channelTotal);
        const payment = order.pago || "Sin método";
        const paymentTotal = paymentTotals.get(payment) || { count: 0, value: 0 };
        paymentTotal.count += 1;
        paymentTotal.value += Number(order.total) || 0;
        paymentTotals.set(payment, paymentTotal);

        const date = orderDate(order);
        if (date) {
          const daily = dailyTotals.get(date) || { count: 0, value: 0 };
          daily.count += 1;
          daily.value += Number(order.total) || 0;
          dailyTotals.set(date, daily);
          const [year, month, day] = date.split("-").map(Number);
          if (year && month && day) {
            const weekday = new Intl.DateTimeFormat("es-CO", {
              timeZone: "America/Bogota",
              weekday: "long",
            }).format(new Date(Date.UTC(year, month - 1, day, 12)));
            const dayTotal = weekdayTotals.get(weekday) || { count: 0, value: 0 };
            dayTotal.count += 1;
            dayTotal.value += Number(order.total) || 0;
            weekdayTotals.set(weekday, dayTotal);
          }
        }
        const time = timeOf(order);
        if (time) {
          const hour = time.slice(0, 2) + ":00";
          const hourTotal = hourTotals.get(hour) || { count: 0, value: 0 };
          hourTotal.count += 1;
          hourTotal.value += Number(order.total) || 0;
          hourTotals.set(hour, hourTotal);
        }
      });

      const summaryRows = [];
      const section = (title) => summaryRows.push([{ value: title, style: 7 }]);
      const header = (labels) => summaryRows.push(labels.map((value) => ({ value, style: 1 })));
      summaryRows.push([{ value: "RESUMEN DEL HISTORIAL", style: 7 }]);
      summaryRows.push(["Periodo", "Todos los pedidos registrados"]);
      summaryRows.push(["Canal", selectedChannel ? Channels.LABELS[selectedChannel] : "Todos los canales"]);
      summaryRows.push(["Pedidos registrados", count(selected.length)]);
      summaryRows.push(["Pedidos no cancelados", count(validOrders.length)]);
      summaryRows.push(["Pedidos cancelados", count(cancelledOrders)]);
      summaryRows.push(["Ventas cobradas", money(validOrders.reduce((sum, order) => sum + (Number(order.total) || 0), 0), true)]);
      summaryRows.push(["Descuentos promocionales", money(validOrders.reduce((sum, order) => sum + (Number(order.descuento) || 0), 0))]);
      summaryRows.push(["Granizados pagados", count(totalPaidGranizados)]);
      summaryRows.push(["Granizados de regalo", count(totalGiftGranizados)]);
      summaryRows.push(["Tarifas de domicilio incluidas", money(validOrders.reduce((sum, order) => sum + (Number(order.domicilio) || 0), 0))]);
      summaryRows.push(["Generado", new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short" }).format(new Date())]);

      section("Pedidos por canal");
      header(["Canal", "Pedidos no cancelados", "Total de pedidos"]);
      channelTotals.forEach((value, key) => summaryRows.push([Channels.LABELS[key], count(value.count), money(value.value)]));

      section("Pedidos por estado");
      header(["Estado", "Pedidos", "Total de pedidos"]);
      [...stateTotals.entries()].sort(([a], [b]) => a.localeCompare(b, "es")).forEach(([name, value]) => {
        summaryRows.push([name, count(value.count), money(value.value)]);
      });

      section("Ventas por fecha");
      header(["Fecha", "Pedidos", "Ventas cobradas"]);
      [...dailyTotals.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([date, value]) => {
        summaryRows.push([excelDate(date), count(value.count), money(value.value)]);
      });

      section("Ventas por método de pago");
      header(["Método", "Pedidos", "Ventas cobradas"]);
      [...paymentTotals.entries()].sort(([a], [b]) => a.localeCompare(b, "es")).forEach(([name, value]) => {
        summaryRows.push([name, count(value.count), money(value.value)]);
      });

      section("Granizados por sabor");
      header(["Sabor", "Porciones pagadas", "Porciones de regalo", "Venta atribuida"]);
      [...flavorTotals.entries()].sort(([a], [b]) => a.localeCompare(b, "es")).forEach(([name, value]) => {
        summaryRows.push([name, count(value.paid), count(value.gifts), money(value.value)]);
      });

      section("Granizados por tamaño");
      header(["Tamaño", "Unidades pagadas", "Unidades de regalo", "Venta atribuida"]);
      [...sizeTotals.entries()].sort(([a], [b]) => a.localeCompare(b, "es")).forEach(([name, value]) => {
        summaryRows.push([name, count(value.paid), count(value.gifts), money(value.value)]);
      });

      section("Pedidos por día de la semana");
      header(["Día", "Pedidos", "Ventas cobradas"]);
      [...weekdayTotals.entries()].sort(([a], [b]) => a.localeCompare(b, "es")).forEach(([name, value]) => {
        summaryRows.push([name, count(value.count), money(value.value)]);
      });

      section("Pedidos por hora");
      header(["Hora", "Pedidos", "Ventas cobradas"]);
      [...hourTotals.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([name, value]) => {
        summaryRows.push([name, count(value.count), money(value.value)]);
      });

      window.BarrioIceXlsx.download("barrio-ice-pedidos-" + (selectedChannel || "completo") + "-" + dateKey() + ".xlsx", [
        {
          name: "Pedidos",
          rows: orderRows,
          widths: [26, 14, 12, 24, 16, 17, 26, 36, 32, 18, 17, 16, 17, 16, 17, 20, 16, 36],
          headerRow: true,
          freezeRows: 1,
          filter: true,
        },
        {
          name: "Detalle",
          rows: detailRows,
          widths: [22, 14, 24, 34, 14, 12, 17, 17, 12, 12, 20],
          headerRow: true,
          freezeRows: 1,
          filter: true,
        },
        {
          name: "Resumen",
          rows: summaryRows,
          widths: [36, 24, 24, 24],
          freezeRows: 1,
        },
      ]);
      saveNotice($("xlsxFeedback"), selected.length + " pedidos exportados.", true);
    } catch (error) {
      console.error(error);
      saveNotice(
        $("xlsxFeedback"),
        "No se pudo exportar. Revisa la conexión e inténtalo de nuevo.",
        false,
      );
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = adminState.channel ? "Exportar Excel del canal" : "Exportar Excel completo";
      }
    }
  }
  function adminClick(event) {
    const target = event.target.closest("button, select, input");
    if (!target) return;
    if (target.matches("[data-admin-tab]")) {
      const tab = target.dataset.adminTab;
      if (!admin || (session.role !== "owner" && !["pos", "kitchen"].includes(tab))) return;
      if (tab === "stats" && adminState.tab !== tab) statsHistory = null;
      adminState.tab = tab;
      adminRender();
      return;
    }
    if (target.matches("[data-order-period]")) {
      setOrdersPeriod(target.dataset.orderPeriod);
      return;
    }
    if (target.matches("[data-stats-period]")) {
      adminState.statsPeriod = target.dataset.statsPeriod;
      if (adminState.statsPeriod !== "custom") statsView();
      return;
    }
    if (target.matches("[data-print]")) {
      printOrder(target.dataset.print);
      return;
    }
    if (target.matches("[data-gift-same]")) {
      const item = cart.find((line) => line.k === target.dataset.giftSame);
      if (item) {
        item.giftFlavor = BarrioIcePricing.flavorNames(item)[0];
        draw();
      }
      return;
    }
    if (target.matches("[data-delete-flavor]")) {
      const index = +target.dataset.deleteFlavor,
        item = menu.cat[index];
      if (
        item &&
        confirm(
          '¿Eliminar el sabor "' +
            item.n +
            '"? También se quitará de los días publicados.',
        )
      ) {
        syncCatalogFromControls();
        menu.cat.splice(index, 1);
        Object.keys(menu.dias || {}).forEach((day) => {
          menu.dias[day] = (menu.dias[day] || []).filter(
            (name) => name !== item.n,
          );
        });
        menuView();
      }
      return;
    }
    if (target.matches("[data-delete-drink]")) {
      const index = +target.dataset.deleteDrink;
      if (confirm("¿Eliminar esta bebida del menú?")) {
        syncCatalogFromControls();
        menu.bebidas.splice(index, 1);
        menuView();
      }
      return;
    }
    if (target.matches("[data-delete-combo]")) {
      const index = +target.dataset.deleteCombo;
      if (confirm("¿Eliminar este combo?")) {
        syncCatalogFromControls();
        menu.combos.splice(index, 1);
        menuView();
      }
      return;
    }
    if (target.matches("[data-v4-day]")) {
      syncCatalogFromControls();
      selectedDay = +target.dataset.v4Day;
      menuView();
      return;
    }
    if (target.matches("[data-v4-flavor]")) {
      syncCatalogFromControls();
      const name = target.dataset.v4Flavor,
        list = menu.dias[selectedDay] || [];
      menu.dias[selectedDay] = list.includes(name)
        ? list.filter((value) => value !== name)
        : list.concat(name);
      menuView();
      return;
    }
    if (target.id === "addFlavorV4") {
      syncCatalogFromControls();
      const name = clean($("newFlavorName").value, 30);
      const adult = $("newFlavorAdult").checked;
      if (
        name &&
        !menu.cat.some((item) => item.n.toLowerCase() === name.toLowerCase())
      )
        menu.cat.push({
          n: name,
          c: safeColor($("newFlavorColor").value),
          cupStyle: $("newFlavorCupStyle").value === "black" ? "black" : "white",
          l: adult,
          adulto: adult,
          active: true,
        });
      menuView();
      return;
    }
    if (target.id === "copyDay") {
      syncCatalogFromControls();
      const from = +$("copyFromDay").value;
      menu.dias[selectedDay] = [...(menu.dias[from] || [])];
      menuView();
      return;
    }
    if (target.id === "repeatYesterday") {
      syncCatalogFromControls();
      const from = (selectedDay + 6) % 7;
      menu.dias[selectedDay] = [...(menu.dias[from] || [])];
      menuView();
      return;
    }
    if (target.id === "addDrinkV4") {
      syncCatalogFromControls();
      const name = clean($("newDrinkName").value, 40),
        price = Math.max(0, +$("newDrinkPrice").value || 0);
      if (name)
        menu.bebidas.push({ n: name, p: price, icon: "Vaso", active: true });
      menuView();
      return;
    }
    if (target.id === "addComboV4") {
      syncCatalogFromControls();
      const name = clean($("newComboName").value, 50),
        description = clean($("newComboDescription").value, 120),
        price = Math.max(0, +$("newComboPrice").value || 0);
      if (name)
        menu.combos.push({
          n: name,
          d: description,
          p: price,
          items: [],
          active: true,
        });
      menuView();
      return;
    }
    if (target.matches("[data-half-launch]")) {
      ensureHalfOptions(target.dataset.halfLaunch);
      if ($("halfDialog").showModal) $("halfDialog").showModal();
      else alert("La opción mitad y mitad necesita un navegador actualizado.");
      return;
    }
  }


document.addEventListener("click", adminClick);
document.addEventListener("change", (event) => {
  const target = event.target;
  if (target.matches("[data-status]"))
    setOrderStatus(target.dataset.status, target.value);
});

function showLogin(error = "") {
  window.BarrioSiteEditor.close();
  window.BarrioCatalogEditor.close();
  window.BarrioOrderSettings.close();
  window.BarrioCampaignEditor.close();
  window.BarrioPhraseEditor.close();
  $("panel").classList.add("hide");
  $("login").classList.remove("hide");
  $("loginError").textContent = error;
}
function resetEmployeeIdle() {
  if (session.role !== "empleado") return;
  clearTimeout(employeeIdleTimer);
  employeeIdleTimer = setTimeout(() => store?.logout?.(), 10 * 60 * 1000);
}
function enforceEmployeeVisibility() {
  if (session.role !== "empleado") return;
  if (document.hidden) {
    hiddenAt = Date.now();
    return;
  }
  if (hiddenAt && Date.now() - hiddenAt > 2 * 60 * 1000) store?.logout?.();
  hiddenAt = 0;
  resetEmployeeIdle();
}
function showPanel(user, role = "owner", staff = null) {
  $("login").classList.add("hide");
  $("panel").classList.remove("hide");
  const welcome = $("welcome");
  session = { user, role, staff };
  welcome.dataset.baseText = role === "empleado"
    ? "Mostrador · " + (staff?.nombre || user?.email || "Empleado")
    : user?.email || "Conectado";
  welcome.textContent = welcome.dataset.baseText;
  welcome.className = "muted";
  admin = true;
  document.querySelectorAll("[data-admin-tab]").forEach((button) => {
    const allowed = role === "owner" || ["pos", "kitchen"].includes(button.dataset.adminTab);
    button.hidden = !allowed;
  });
  if (role === "empleado") adminState.tab = "pos";
  resetEmployeeIdle();
  adminRender();
}
function startPanel(user, role = "owner", staff = null) {
  unsubscribeOrders?.();
  unsubscribeMenu?.();
  unsubscribeLocalSales?.();
  unsubscribeKitchen?.();
  clearTimeout(employeeIdleTimer);
  ordersLoaded = false;
  menuLoaded = false;
  orders = [];
  kitchenOrders = [];
  kitchenLoaded = false;
  if (role === "owner") unsubscribeOrders = store.watchOrders((nextOrders) => {
    const incoming = nextOrders.filter((order) => !seen.has(order.id));
    orders = nextOrders;
    const shouldNotify = ordersLoaded ? incoming.filter(
      (order) => order.estado === "Nuevo" && window.BarrioIceFeatures?.enabled(menu, "avisosPedido") !== false,
    ) : [];
    if (
      ordersLoaded &&
      incoming.some(
        (order) =>
          Channels.channel(order) !== "local_qr" &&
          order.estado === "Nuevo" &&
          window.BarrioIceFeatures?.enabled(menu, "avisosPedido") !== false &&
          !orderAudit(order).some((warning) => warning.startsWith("Total no cuadra")),
      )
    )
      if (window.BarrioIceFeatures?.getLocal("barrio-ice-admin-sound", true) !== false) beep();
    orders.forEach((order) => seen.add(order.id));
    if ($("newBadge"))
      $("newBadge").textContent = String(
        orders.filter(
          (order) => !Channels.FINISHED.includes(order.estado) ||
            Channels.channel(order) === "local_qr" && order.estado === "Entregado",
        ).length || "",
      );
    ordersLoaded = true;
    adminRender();
    refreshSalesHistory();
    shouldNotify.filter((order) => Channels.channel(order) !== "local_qr")
      .forEach((order) => window.BarrioIceAdminNotice?.notify(order, { enabled: true }));
  }, showConnectionError);
  else unsubscribeOrders = null;
  unsubscribeKitchen = store.watchKitchen((incoming) => {
    const previous = new Set(kitchenOrders.map((order) => order.id));
    const notify = kitchenLoaded && window.BarrioIceFeatures?.enabled(menu, "avisosPedido") !== false
      ? incoming.filter((order) => order.estado === "Nuevo" && !previous.has(order.id)) : [];
    kitchenLoaded = true;
    kitchenOrders = incoming;
    if ($("kitchenBadge")) $("kitchenBadge").textContent = String(incoming.filter(
      (order) => !["Cancelado", "Pagado"].includes(order.estado),
    ).length || "");
    if (adminState.tab === "kitchen") adminRender();
    if (notify.length && window.BarrioIceFeatures?.getLocal("barrio-ice-admin-sound", true) !== false) beep();
    notify.forEach((order) => window.BarrioIceAdminNotice?.notify({
      ...order, canal: "local_qr", cliente: { nombre: order.nombre },
    }, { playSound: false }));
  }, () => {
    if (adminState.tab === "kitchen" && $("kitchenFeedback")) $("kitchenFeedback").textContent = "No pudimos cargar cocina. Revisa la conexión y las reglas.";
  });
  if (role === "owner") unsubscribeLocalSales = store.watchLocalSales(
    { uid: user.uid, all: true },
    (nextSales) => {
      localSales = nextSales || [];
      if (adminState.tab === "today" || adminState.tab === "stats") adminRender();
      refreshSalesHistory();
    },
    showConnectionError,
  );
  else unsubscribeLocalSales = null;
  unsubscribeMenu = store.watchMenu((data) => {
    menuLoaded = true;
    menu = BarrioShared.mergeMenu(data || DEFAULTS);
    document.dispatchEvent(new CustomEvent("barrio:render", { detail: { menu } }));
    adminRender();
  }, showConnectionError);
  showPanel(user, role, staff);
}
function showConnectionError() {
  const welcome = $("welcome");
  if (!welcome) return;
  welcome.textContent = "No se pudieron cargar los datos. Revisa las reglas y el UID.";
  welcome.className = "muted error";
}

function diagnosticRow(key, label, ok, detail) {
  return (
    '<li data-diagnostic="' +
    key +
    '" class="diagnostic-' +
    (ok ? "ok" : "warn") +
    '"><span><b aria-hidden="true">' +
    (ok ? "✓" : "⚠") +
    "</b> " +
    label +
    '</span><small>' +
    esc(detail) +
    "</small></li>"
  );
}

function diagnosticsMarkup() {
  const socialUrlIsSet = (value, hostname) => {
    if (!value) return false;
    try {
      const url = new URL(value);
      if (hostname === "instagram")
        return /^(www\.)?instagram\.com$/i.test(url.hostname) &&
          url.pathname.replace(/\/$/, "") !== "";
      const place = (
        url.searchParams.get("q") ||
        url.searchParams.get("query") ||
        url.pathname.split("/").filter(Boolean).pop() ||
        ""
      )
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return !/^(monteria(?:,? colombia)?|colombia)$/.test(place);
    } catch {
      return false;
    }
  };
  const hoursComplete = [0, 1, 2, 3, 4, 5, 6].every((day) => {
    const hours = menu.horario?.[day] || menu.horario?.[days[day]];
    if (!hours) return false;
    return [hours.abre || hours.open, hours.cierra || hours.close].every(
      (value) => /^\d{2}:\d{2}$/.test(String(value || "")),
    );
  });
  const whatsapp = String(menu.whatsapp || "").replace(/\D/g, ""),
    nequi = String(menu.pagos?.Nequi || "").replace(/\D/g, ""),
    breB = String(menu.pagos?.["Llaves Bre-B"] || "").trim(),
    bancolombia = String(menu.pagos?.Bancolombia || "").trim(),
    lastOrder = orders.reduce(
      (latest, order) =>
        !latest || orderCreatedAt(order) > orderCreatedAt(latest)
          ? order
          : latest,
      null,
    ),
    reviewed = orders.filter((order) => orderAudit(order).length).length,
    lastOrderTimestamp = lastOrder ? orderCreatedAt(lastOrder) : NaN,
    lastOrderDate = Number.isFinite(lastOrderTimestamp)
      ? new Intl.DateTimeFormat("es-CO", {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(lastOrderTimestamp))
      : lastOrder
        ? "Fecha no disponible"
        : "Sin pedidos";
  return [
    diagnosticRow(
      "instagram",
      "Instagram configurado",
      socialUrlIsSet(menu.instagram, "instagram"),
      menu.instagram || "Falta el enlace real del negocio",
    ),
    diagnosticRow(
      "maps",
      "Ubicación configurada",
      socialUrlIsSet(menu.maps, "maps"),
      menu.maps || "Falta el enlace real de Google Maps",
    ),
    diagnosticRow(
      "whatsapp",
      "WhatsApp internacional",
      /^57\d{10}$/.test(whatsapp),
      whatsapp ? "+" + whatsapp : "Falta un número de 12 dígitos que empiece por 57",
    ),
    diagnosticRow("nequi", "Nequi configurado", nequi.length > 0, nequi || "Sin número"),
    diagnosticRow("bre-b", "Llaves Bre-B configuradas", breB.length > 0, breB || "Sin llave"),
    diagnosticRow("bancolombia", "Bancolombia configurado", bancolombia.length > 0, bancolombia || "Sin dato de pago"),
    diagnosticRow(
      "hours",
      "Horario definido para los 7 días",
      hoursComplete,
      hoursComplete ? "Los siete días tienen hora de apertura y cierre" : "Completa los horarios diarios",
    ),
    diagnosticRow(
      "menu-document",
      "Documento tienda/menu",
      menuDocumentExists,
      menuDocumentExists ? "Documento disponible en Firestore" : "Documento no encontrado en Firestore",
    ),
    diagnosticRow(
      "app-check",
      "Protección anti-bots (App Check)",
      true,
      APP_CHECK_SITE_KEY ? "activa" : "inactiva — opcional. 1. Registra reCAPTCHA v3 en Firebase App Check. 2. Añade BARRIO_APP_CHECK_SITE_KEY en Vercel. 3. Vuelve a desplegar.",
    ),
    '<li class="diagnostic-version"><span>Versión del panel</span><small id="diagnosticsVersion" aria-live="polite">Consultando service worker…</small></li>',
    diagnosticRow(
      "orders",
      "Último pedido y revisión",
      reviewed === 0,
      lastOrderDate + " · " + orders.length + " pedidos · " + reviewed + " ⚠ Revisar",
    ),
  ].join("");
}

async function showPanelVersion() {
  const node = $("diagnosticsVersion");
  if (!node) return;
  try {
    const registration = await navigator.serviceWorker?.getRegistration("/admin/"),
      scriptUrl = registration?.active?.scriptURL || "/admin/sw.js",
      response = await fetch(scriptUrl, { cache: "no-store" });
    if (!response.ok) throw new Error("Versión no disponible");
    const source = await response.text(),
      build = source.match(/const BUILD = ["']([^"']+)["']/)?.[1];
    node.textContent = build && !build.startsWith("__") ? build : "Desarrollo";
  } catch {
    node.textContent = "No disponible";
  }
}
function stopPanel() {
  window.BarrioPos?.stop?.();
  window.BarrioAccounting.stop();
  unsubscribeOrders?.();
  unsubscribeMenu?.();
  unsubscribeLocalSales?.();
  unsubscribeKitchen?.();
  unsubscribeStaff?.();
  unsubscribeStaff = null;
  unsubscribeKitchen = null;
  unsubscribeOrders = unsubscribeMenu = unsubscribeLocalSales = null;
  orders = [];
  kitchenOrders = [];
  localSales = [];
  statsHistory = null;
  clearTimeout(statsRefresh);
  seen.clear();
  clearTimeout(employeeIdleTimer);
  session = { user: null, role: null, staff: null };
  admin = false;
  $("adminView").replaceChildren();
  showLogin();
}

const catalogKeys = ["categories", "cat", "bebidas", "combos", "dias", "agotados", "alcoholWarning", "catalogRevision"];

function generalMenuFields(menu, catalogPublished, availability) {
  const general = { ...menu };
  delete general.siteNavigation;
  delete general.locations;
  delete general.deliveryPricing;
  delete general.deliveryRevision;
  delete general.campaigns;
  delete general.campaignRevision;
  delete general.brandPhrases;
  delete general.brandPhrasesRevision;
  if (catalogPublished) for (const key of catalogKeys) delete general[key];
  if (catalogPublished && availability) general[availability] = menu[availability];
  return general;
}

function catalogConflict() {
  return Object.assign(new Error("La carta cambió."), { code: "catalog-conflict" });
}
function campaignConflict() {
  return Object.assign(new Error("Los eventos cambiaron."), { code: "campaign-conflict" });
}
function phrasesConflict() {
  return Object.assign(new Error("Las frases cambiaron."), { code: "phrases-conflict" });
}
function orderSettingsConflict() {
  return Object.assign(new Error("Los ajustes cambiaron."), { code: "order-settings-conflict" });
}

function makeLocalTestStore() {
  const readMenu = () => {
    try {
      return JSON.parse(localStorage.getItem("barrio-ice-visual-menu") || "{}");
    } catch {
      return {};
    }
  };
  const readOrders = () => {
    try {
      return JSON.parse(localStorage.getItem("barrio-ice-visual-orders") || "[]");
    } catch {
      return [];
    }
  };
  function testAudit(kind, fields) {
    const key = "barrio-ice-visual-audit", entries = JSON.parse(localStorage.getItem(key) || "[]");
    entries.unshift({ tipo: kind, campos: fields, creadoEn: new Date(), actorUid: session.user?.uid || ADMIN_UID });
    localStorage.setItem(key, JSON.stringify(entries));
  }
  const readSales = () => {
    try {
      return JSON.parse(localStorage.getItem("barrio-ice-visual-local-sales") || "[]");
    } catch {
      return [];
    }
  };
  menu = BarrioShared.mergeMenu(readMenu());
  menuDocumentExists = true;
  orders = readOrders();
  let localSales = readSales();
  let kitchenListener;
  const writeSales = () =>
    localStorage.setItem("barrio-ice-visual-local-sales", JSON.stringify(localSales));
  store = {
    ready: true,
    time: () => new Date(),
    getAllOrders: async () => [...orders],
    getSalesPeriod: async (from, to) => [
      ...readOrders().map((row) => ({ ...row, collection: "pedidos" })),
      ...readSales().map((row) => ({ ...row, collection: "ventas_local" })),
    ].filter((row) => row.fecha && row.fecha >= from && row.fecha <= to),
    getPaymentPeriod: async (from, to) => [
      ...readOrders().map((row) => ({ ...row, collection: "pedidos" })),
      ...readSales().map((row) => ({ ...row, collection: "ventas_local" })),
    ].filter((row) => BarrioStats.paidDate(row) >= from && BarrioStats.paidDate(row) <= to),
    getAccountPeriod: async (collection, from, to) => JSON.parse(localStorage.getItem("barrio-ice-visual-" + (collection === "cierres" ? "closings" : collection)) || "[]")
      .filter((row) => row.fecha >= from && row.fecha <= to).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    getAccountAudit: async (from, to) => JSON.parse(localStorage.getItem("barrio-ice-visual-audit") || "[]")
      .filter((row) => { const date = BarrioDailyPricing.dateKey(row.creadoEn); return date >= from && date <= to; }),
    async saveDailyClosing(date, value) {
      const id = BarrioAccountingCore.closingId(date);
      if ((await this.getAccountPeriod("cierres", date, date)).some((row) => row.id === id)) throw Object.assign(new Error(), { code: "closing-exists" });
      await this.createClosing(id, value);
    },
    async saveExpense(id, value, photo) {
      const records = JSON.parse(localStorage.getItem("barrio-ice-visual-gastos") || "[]");
      if (records.some((row) => row.id === id)) return;
      records.push({ id, ...value });
      if (photo) localStorage.setItem("barrio-ice-visual-receipt-" + id, photo);
      localStorage.setItem("barrio-ice-visual-gastos", JSON.stringify(records));
    },
    getReceipt: async (id) => localStorage.getItem("barrio-ice-visual-receipt-" + id),
    watchStockChanges(callback) {
      const watch = (event) => { if (["barrio-ice-visual-orders", "barrio-ice-visual-local-sales", "barrio-ice-visual-inventario"].includes(event.key)) callback(); };
      window.addEventListener("storage", watch);
      return () => window.removeEventListener("storage", watch);
    },
    getAccountRows: async (collection) => JSON.parse(localStorage.getItem("barrio-ice-visual-" + collection) || "[]"),
    async saveAccountRecord(collection, id, value, expected) {
      const records = await this.getAccountRows(collection);
      if ((records.find((row) => row.id === id)?.revision || "") !== expected) throw Object.assign(new Error(), { code: "account-conflict" });
      const revision = firestoreId();
      const record = { ...value, id, revision, actualizadoEn: value.actualizadoEn.toISOString() };
      localStorage.setItem("barrio-ice-visual-" + collection, JSON.stringify([...records.filter((row) => row.id !== id), record]));
      testAudit(collection === "costos" ? "costo" : "inventario", collection === "costos" ? ["valor", "receta"] : ["base", "minimo"]);
      return revision;
    },
    readTables: async () => JSON.parse(localStorage.getItem("barrio-ice-visual-tables") || "{}"),
    saveTables: async (tables, expected) => {
      const config = JSON.parse(localStorage.getItem("barrio-ice-visual-tables") || "{}");
      if ((config.revision || "") !== expected) throw orderSettingsConflict();
      const revision = firestoreId();
      localStorage.setItem("barrio-ice-visual-tables", JSON.stringify({ tables, revision }));
      return revision;
    },
    saveDelivery: async (deliveryPricing, expected) => {
      const current = readMenu();
      if ((current.deliveryRevision || "") !== expected) throw orderSettingsConflict();
      const deliveryRevision = firestoreId();
      localStorage.setItem("barrio-ice-visual-menu", JSON.stringify({ ...current, deliveryPricing, deliveryRevision }));
      return deliveryRevision;
    },
    watchKitchen: (callback) => {
      kitchenListener = callback;
      const refresh = () => callback(JSON.parse(localStorage.getItem("barrio-ice-visual-kitchen") || "[]"));
      const changed = (event) => { if (event.key === "barrio-ice-visual-kitchen") refresh(); };
      window.addEventListener("storage", changed);
      refresh();
      return () => { window.removeEventListener("storage", changed); kitchenListener = null; };
    },
    updateKitchen: async (id, estado) => {
      const kitchen = JSON.parse(localStorage.getItem("barrio-ice-visual-kitchen") || "[]");
      const current = kitchen.find((order) => order.id === id);
      if (!current || !Channels.statusOptions({ ...current, canal: "local_qr" }).includes(estado)) throw orderSettingsConflict();
      current.estado = estado;
      localStorage.setItem("barrio-ice-visual-kitchen", JSON.stringify(kitchen));
      await store.update(id, { estado, actualizadoEn: new Date() });
      kitchenListener?.(kitchen);
    },
    save: async (value, availability) => {
      const current = readMenu();
      if (!value.catalogRevision && current.catalogRevision) throw catalogConflict();
      if (availability && (value.catalogRevision || "") !== (current.catalogRevision || "")) throw catalogConflict();
      const fields = generalMenuFields(value, !!value.catalogRevision, availability);
      testAudit("configuracion", Object.keys(fields).filter((field) => JSON.stringify(current[field]) !== JSON.stringify(fields[field])));
      menu = BarrioShared.mergeMenu({ ...current, ...fields });
      localStorage.setItem("barrio-ice-visual-menu", JSON.stringify(menu));
    },
    uploadCatalogPhoto: async (image) => {
      const bytes = Uint8Array.from(atob(image.split(",", 2)[1]), (char) => char.charCodeAt(0));
      const digest = await self.crypto.subtle.digest("SHA-256", bytes);
      const id = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("barrio-ice-visual-photo-" + id, image);
      return "/api/catalog-photo?id=" + id;
    },
    saveCatalog: async (data, expected) => {
      const current = readMenu();
      if (window.BarrioCatalog.revisionKey(BarrioShared.mergeMenu(current)) !== expected) throw catalogConflict();
      const revision = firestoreId();
      testAudit("configuracion", Object.keys(data));
      menu = BarrioShared.mergeMenu({ ...current, ...data, catalogRevision: revision });
      localStorage.setItem("barrio-ice-visual-menu", JSON.stringify(menu));
      return revision;
    },
    saveSitePages: async (changes) => {
      localStorage.setItem("barrio-ice-visual-menu", JSON.stringify({ ...readMenu(), ...changes }));
    },
    saveCampaigns: async (campaigns, expected) => {
      const current = readMenu();
      if ((current.campaignRevision || "") !== expected) throw campaignConflict();
      const campaignRevision = firestoreId();
      localStorage.setItem("barrio-ice-visual-menu", JSON.stringify({ ...current, campaigns, campaignRevision }));
      return campaignRevision;
    },
    saveBrandPhrases: async (brandPhrases, expected) => {
      const current = readMenu();
      if ((current.brandPhrasesRevision || "") !== expected) throw phrasesConflict();
      const brandPhrasesRevision = firestoreId();
      localStorage.setItem("barrio-ice-visual-menu", JSON.stringify({ ...current, brandPhrases, brandPhrasesRevision }));
      return brandPhrasesRevision;
    },
    update: async (id, value) => {
      const timestamp = value.actualizadoEn || new Date();
      orders = orders.map((order) =>
        order.id === id ? { ...order, ...value, actualizadoEn: timestamp, statusUpdatedAt: timestamp,
          ...(value.estado === "Pagado" && order.estado !== "Pagado" ? { fechaPago: dateKey(), pagadoEn: timestamp, stockUnits: BarrioAccountingCore.stockMovement(order, menu) } : {}) } : order,
      );
      localStorage.setItem("barrio-ice-visual-orders", JSON.stringify(orders));
      const tracking = JSON.parse(
        localStorage.getItem("barrio-ice-visual-tracking") || "{}",
      );
      const order = orders.find((item) => item.id === id) || {};
      tracking[id] = Object.assign(
        tracking[id] || publicTracking(order),
        { estado: value.estado, actualizadoEn: timestamp },
      );
      localStorage.setItem("barrio-ice-visual-tracking", JSON.stringify(tracking));
    },
    deleteOrder: async (id) => {
      orders = orders.filter((order) => order.id !== id);
      localStorage.setItem("barrio-ice-visual-orders", JSON.stringify(orders));
      const tracking = JSON.parse(
        localStorage.getItem("barrio-ice-visual-tracking") || "{}",
      );
      delete tracking[id];
      localStorage.setItem("barrio-ice-visual-tracking", JSON.stringify(tracking));
    },
    repairRecentTracking: async (recentOrders) => {
      const tracking = JSON.parse(
        localStorage.getItem("barrio-ice-visual-tracking") || "{}",
      );
      let repaired = 0;
      for (const order of recentOrders) {
        if (tracking[order.id]) continue;
        tracking[order.id] = publicTracking(order);
        repaired += 1;
      }
      localStorage.setItem("barrio-ice-visual-tracking", JSON.stringify(tracking));
      return repaired;
    },
    watchMenu: (callback) => {
      callback(menu);
      return () => {};
    },
    watchOrders: (callback) => {
      const refresh = (event) => {
        if (event.key !== "barrio-ice-visual-orders") return;
        orders = readOrders();
        callback(orders);
      };
      window.addEventListener("storage", refresh);
      callback(orders);
      return () => window.removeEventListener("storage", refresh);
    },
    watchLocalSales: ({ uid, all = false }, callback) => {
      callback(all ? localSales : localSales.filter((sale) => sale.empleadoUid === uid));
      return () => {};
    },
    createLocalSale: async (id, value) => {
      if (!localSales.some((sale) => sale.id === id)) {
        localSales.unshift(Object.assign({ id, creadoEn: new Date() }, value));
        writeSales();
      }
    },
    voidLocalSale: async (id, reason, uid) => {
      localSales = localSales.map((sale) => sale.id === id
        ? Object.assign({}, sale, {
            anulada: true,
            anuladaMotivo: reason,
            anuladaPor: uid,
            anuladaEn: new Date(),
          })
        : sale);
      writeSales();
    },
    createClosing: async (id, value) => {
      const closings = JSON.parse(localStorage.getItem("barrio-ice-visual-closings") || "[]");
      closings.push(Object.assign({ id, creadoEn: new Date() }, value));
      localStorage.setItem("barrio-ice-visual-closings", JSON.stringify(closings));
    },
    saveStaff: async () => {},
  };
}

const e2eAllowed =
  new URLSearchParams(location.search).get("e2e") === "1" &&
  ["localhost", "127.0.0.1"].includes(location.hostname);
if (e2eAllowed) {
  makeLocalTestStore();
  $("connState").textContent = "Prueba local disponible.";
  window.__barrioAdminE2E = Object.freeze({
    startSession(user) {
      if (!user) throw new Error("Usuario de prueba requerido.");
      const role = user.uid === ADMIN_UID ? "owner" : "empleado";
      startPanel(user, role, role === "empleado"
        ? { nombre: user.nombre || "Empleado de prueba", activo: true, rol: "empleado" }
        : null);
    },
    replaceOrders(nextOrders) {
      orders = nextOrders;
      ordersLoaded = true;
      adminState.period = "all";
      adminState.from = adminState.to = "";
      adminState.status = "";
      localStorage.setItem("barrio-ice-visual-orders", JSON.stringify(nextOrders));
      ordersView();
    },
  });
} else {
  initializeFirebase().catch((error) => {
    console.error(error);
    $("connState").textContent = "Sin conexión con Firebase.";
  });
}

async function initializeFirebase() {
  $("connState").textContent = "Conectando con Firebase…";
  const base = "https://www.gstatic.com/firebasejs/10.12.2/";
  const [appSdk, dbSdk, authSdk] = await Promise.all([
    import(base + "firebase-app.js"),
    import(base + "firebase-firestore.js"),
    import(base + "firebase-auth.js"),
  ]);
  const app = appSdk.initializeApp(FIREBASE_CONFIG);
  if (APP_CHECK_SITE_KEY) {
    if (location.hostname === "localhost") self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    const appCheckSdk = await import(base + "firebase-app-check.js");
    appCheckSdk.initializeAppCheck(app, {
      provider: new appCheckSdk.ReCaptchaV3Provider(APP_CHECK_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  }
  const db = dbSdk.initializeFirestore(app, { localCache: dbSdk.memoryLocalCache() });
  const auth = authSdk.getAuth(app);
  function recordAudit(tx, target, kind, fields) {
    tx.set(dbSdk.doc(db, "auditoria", firestoreId()), {
      tipo: kind, recurso: target.path, campos: fields, creadoEn: dbSdk.serverTimestamp(), actorUid: auth.currentUser.uid,
      actorNombre: auth.currentUser.email || "",
    });
  }
  function writeMenu(tx, reference, snapshot, fields) {
    const previous = snapshot.data() || {};
    const keys = Object.keys(fields);
    const changed = keys.filter((key) => !Object.hasOwn(previous, key) || JSON.stringify(previous[key]) !== JSON.stringify(fields[key]));
    if (!changed.length) return;
    tx.set(reference, fields, { mergeFields: keys });
    recordAudit(tx, reference, "configuracion", changed);
  }
  async function readAudit(from, to) {
    const edges = [new Date(from + "T00:00:00-05:00"), new Date(to + "T00:00:00-05:00")];
    edges[1].setUTCDate(edges[1].getUTCDate() + 1);
    const snapshot = await dbSdk.getDocsFromServer(dbSdk.query(dbSdk.collection(db, "auditoria"),
      dbSdk.where("creadoEn", ">=", edges[0]), dbSdk.where("creadoEn", "<", edges[1]), dbSdk.orderBy("creadoEn", "desc"), dbSdk.limit(200)));
    return snapshot.docs.map((row) => ({ ...row.data(), id: row.id }));
  }
  async function readPeriod(collection, from, to, field = "fecha", inclusiveEnd = true) {
    const ref = dbSdk.collection(db, collection), result = [];
    const query = [dbSdk.where(field, ">=", from), dbSdk.where(field, inclusiveEnd ? "<=" : "<", to), dbSdk.orderBy(field), dbSdk.limit(300)];
    let cursor;
    do {
      const snapshot = await dbSdk.getDocsFromServer(dbSdk.query(ref, ...query, ...(cursor ? [dbSdk.startAfter(cursor)] : [])));
      result.push(...snapshot.docs.map((row) => ({ ...row.data(), id: row.id, collection })));
      cursor = snapshot.size === 300 ? snapshot.docs.at(-1) : null;
    } while (cursor);
    return result;
  }
  store = {
    ready: true,
    time: () => dbSdk.serverTimestamp(),
    login: (email, password) =>
      authSdk.signInWithEmailAndPassword(auth, email, password),
    logout: () => authSdk.signOut(auth),
    async getSalesPeriod(from, to) {
      return (await Promise.all(["pedidos", "ventas_local"].map((collection) => readPeriod(collection, from, to)))).flat();
    },
    async getPaymentPeriod(from, to) {
      const bounds = [from, to].map((date) => new Date(date + "T00:00:00-05:00"));
      bounds[1].setUTCDate(bounds[1].getUTCDate() + 1);
      return (await Promise.all([
        this.getSalesPeriod(from, to), readPeriod("pedidos", from, to, "fechaPago"),
        readPeriod("pedidos", ...bounds, "statusUpdatedAt", false), readPeriod("pedidos", ...bounds, "actualizadoEn", false),
      ])).flat();
    },
    getAccountPeriod: readPeriod,
    getAccountAudit: readAudit,
    saveDailyClosing(date, value) {
      const ref = dbSdk.doc(db, "cierres", BarrioAccountingCore.closingId(date));
      return dbSdk.runTransaction(db, async (tx) => {
        if ((await tx.get(ref)).exists()) throw Object.assign(new Error(), { code: "closing-exists" });
        tx.set(ref, value);
      });
    },
    saveExpense(id, value, photo) {
      const ref = dbSdk.doc(db, "gastos", id);
      return dbSdk.runTransaction(db, async (tx) => {
        if ((await tx.get(ref)).exists()) return;
        tx.set(ref, value);
        if (photo) tx.set(dbSdk.doc(db, "soportes_gastos", id), { foto: photo });
      });
    },
    async getReceipt(id) { return (await dbSdk.getDocFromServer(dbSdk.doc(db, "soportes_gastos", id))).data()?.foto; },
    async getAccountRows(collection) {
      return (await dbSdk.getDocsFromServer(dbSdk.collection(db, collection))).docs.map((row) => ({ ...row.data(), id: row.id }));
    },
    saveAccountRecord(collection, id, value, expected) {
      const ref = dbSdk.doc(db, collection, id), revision = firestoreId();
      return dbSdk.runTransaction(db, async (tx) => {
        const snapshot = await tx.get(ref);
        if ((snapshot.data()?.revision || "") !== expected) throw Object.assign(new Error(), { code: "account-conflict" });
        tx.set(ref, { ...value, revision });
        recordAudit(tx, ref, collection === "costos" ? "costo" : "inventario", collection === "costos" ? ["valor", "receta"] : ["base", "minimo"]);
        return revision;
      });
    },
    watchStockChanges(callback) {
      let refresh;
      const watch = (collection, field) => {
        return dbSdk.onSnapshot(dbSdk.query(dbSdk.collection(db, collection), dbSdk.orderBy(field, "desc"), dbSdk.limit(1)),
          { includeMetadataChanges: true }, (snapshot) => {
          if (snapshot.metadata.fromCache) return;
          clearTimeout(refresh);
          refresh = setTimeout(callback, 250);
        });
      };
      const stop = [watch("pedidos", "statusUpdatedAt"), watch("ventas_local", "creadoEn"), watch("ventas_local", "anuladaEn"), watch("inventario", "actualizadoEn")];
      return () => { clearTimeout(refresh); stop.forEach((unsubscribe) => unsubscribe()); };
    },
    async getAllOrders() {
      const result = [];
      let cursor = null;
      while (true) {
        const constraints = [dbSdk.orderBy("creadoEn", "desc"), dbSdk.limit(300)];
        if (cursor) constraints.push(dbSdk.startAfter(cursor));
        const snapshot = await dbSdk.getDocs(
          dbSdk.query(dbSdk.collection(db, "pedidos"), ...constraints),
        );
        result.push(
          ...snapshot.docs.map((document) => ({
            ...document.data(),
            id: document.id,
          })),
        );
        if (snapshot.size < 300) return result;
        cursor = snapshot.docs[snapshot.docs.length - 1];
      }
    },
    save: (value, availability) => {
      const reference = dbSdk.doc(db, "tienda", "menu");
      const fields = generalMenuFields(value, !!value.catalogRevision, availability);
      return dbSdk.runTransaction(db, async (tx) => {
        const snapshot = await tx.get(reference);
        const current = snapshot.data()?.catalogRevision || "";
        if ((!value.catalogRevision && current) || (availability && (value.catalogRevision || "") !== current)) throw catalogConflict();
        writeMenu(tx, reference, snapshot, fields);
      });
    },
    async uploadCatalogPhoto(image) {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw Object.assign(new Error("photo-forbidden"), { code: "photo-forbidden" });
      const response = await fetch("/api/catalog-photo", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ photo: image.split(",", 2)[1] }),
        signal: AbortSignal.timeout?.(15000),
      }).catch(() => {
        throw Object.assign(new Error("photo-unavailable"), { code: "photo-unavailable" });
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !window.BarrioCatalog.photo(result.image)) {
        const code = result.code || "photo-unavailable";
        throw Object.assign(new Error(code), { code });
      }
      return result.image;
    },
    saveCatalog: (data, expected) => {
      const reference = dbSdk.doc(db, "tienda", "menu");
      const revision = firestoreId();
      return dbSdk.runTransaction(db, async (tx) => {
        const snapshot = await tx.get(reference);
        if (window.BarrioCatalog.revisionKey(BarrioShared.mergeMenu(snapshot.data())) !== expected) throw catalogConflict();
        const fields = { ...data, catalogRevision: revision };
        writeMenu(tx, reference, snapshot, fields);
        return revision;
      });
    },
    saveSitePages(changes) {
      const ref = dbSdk.doc(db, "tienda", "menu");
      return dbSdk.runTransaction(db, async (tx) => writeMenu(tx, ref, await tx.get(ref), changes));
    },
    saveCampaigns(campaigns, expected) {
      const reference = dbSdk.doc(db, "tienda", "menu"), campaignRevision = firestoreId();
      return dbSdk.runTransaction(db, async (tx) => {
        const snapshot = await tx.get(reference);
        if ((snapshot.data()?.campaignRevision || "") !== expected) throw campaignConflict();
        writeMenu(tx, reference, snapshot, { campaigns, campaignRevision });
        return campaignRevision;
      });
    },
    saveBrandPhrases(brandPhrases, expected) {
      const reference = dbSdk.doc(db, "tienda", "menu"), brandPhrasesRevision = firestoreId();
      return dbSdk.runTransaction(db, async (tx) => {
        const snapshot = await tx.get(reference);
        if ((snapshot.data()?.brandPhrasesRevision || "") !== expected) throw phrasesConflict();
        writeMenu(tx, reference, snapshot, { brandPhrases, brandPhrasesRevision });
        return brandPhrasesRevision;
      });
    },
    async readTables() {
      const snapshot = await dbSdk.getDoc(dbSdk.doc(db, "tienda", "mesas"));
      return snapshot.data() || {};
    },
    saveTables(tables, expected) {
      const reference = dbSdk.doc(db, "tienda", "mesas"), revision = firestoreId();
      return dbSdk.runTransaction(db, async (tx) => {
        const snapshot = await tx.get(reference);
        if ((snapshot.data()?.revision || "") !== expected) throw orderSettingsConflict();
        tx.set(reference, { tables, revision });
        recordAudit(tx, reference, "configuracion", ["mesas"]);
        return revision;
      });
    },
    saveDelivery(deliveryPricing, expected) {
      const reference = dbSdk.doc(db, "tienda", "menu"), deliveryRevision = firestoreId();
      return dbSdk.runTransaction(db, async (tx) => {
        const snapshot = await tx.get(reference);
        if ((snapshot.data()?.deliveryRevision || "") !== expected) throw orderSettingsConflict();
        writeMenu(tx, reference, snapshot, { deliveryPricing, deliveryRevision });
        return deliveryRevision;
      });
    },
    watchKitchen(callback, onError) {
      const query = dbSdk.query(dbSdk.collection(db, "cocina"), dbSdk.orderBy("creadoEn", "desc"), dbSdk.limit(300));
      return dbSdk.onSnapshot(query, (snapshot) => callback(snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }))), onError);
    },
    async updateKitchen(id, estado) {
      const batch = dbSdk.writeBatch(db), actualizadoEn = dbSdk.serverTimestamp();
      const value = { estado, status: estado, actualizadoEn, statusUpdatedAt: actualizadoEn };
      if (estado === "Pagado") {
        const source = orders.find((row) => row.id === id) || kitchenOrders.find((row) => row.id === id);
        if (!source) throw new Error("missing-kitchen-order");
        Object.assign(value, { pagadoEn: actualizadoEn, fechaPago: dateKey(), stockUnits: BarrioAccountingCore.stockMovement(source, menu) });
      }
      batch.update(dbSdk.doc(db, "pedidos", id), value);
      batch.update(dbSdk.doc(db, "seguimiento", id), { estado, actualizadoEn });
      batch.update(dbSdk.doc(db, "cocina", id), { estado, actualizadoEn });
      await batch.commit();
    },
    update: async (id, value) => {
      const ref = dbSdk.doc(db, "pedidos", id);
      const trackingRef = dbSdk.doc(db, "seguimiento", id);
      try {
        await dbSdk.runTransaction(db, async (tx) => {
          const [snapshot, tracking] = await Promise.all([tx.get(ref), tx.get(trackingRef)]);
          if (!snapshot.exists()) throw new Error("missing-order");
          const current = snapshot.data(), actualizadoEn = dbSdk.serverTimestamp();
          const paid = value.estado === "Pagado" && current.estado !== "Pagado";
          tx.update(ref, { ...value, actualizadoEn, statusUpdatedAt: actualizadoEn,
            ...(paid ? { fechaPago: dateKey(), pagadoEn: actualizadoEn, stockUnits: BarrioAccountingCore.stockMovement(current, menu) } : {}) });
          const update = { estado: value.estado, actualizadoEn };
          tx.set(trackingRef, tracking.exists() ? update : { ...publicTracking(current, value.estado), ...update }, { merge: true });
        });
        return { tracking: true };
      } catch (error) {
        console.warn("No se pudo actualizar el pedido y su seguimiento.", error);
        throw error;
      }
    },
    async deleteOrder(id) {
      const batch = dbSdk.writeBatch(db);
      batch.delete(dbSdk.doc(db, "pedidos", id));
      batch.delete(dbSdk.doc(db, "seguimiento", id));
      if (orders.some((order) => order.id === id && Channels.channel(order) === "local_qr"))
        batch.delete(dbSdk.doc(db, "cocina", id));
      await batch.commit();
    },
    async repairRecentTracking(recentOrders) {
      let repaired = 0;
      for (const order of recentOrders) {
        const reference = dbSdk.doc(db, "seguimiento", order.id);
        const existing = await dbSdk.getDoc(reference);
        if (existing.exists()) continue;
        await dbSdk.setDoc(reference, publicTracking(order));
        repaired += 1;
      }
      return repaired;
    },
    watchMenu(callback, onError) {
      return dbSdk.onSnapshot(
        dbSdk.doc(db, "tienda", "menu"),
        (snapshot) => {
          menuDocumentExists = snapshot.exists();
          callback(snapshot.exists() ? snapshot.data() : DEFAULTS);
        },
        onError,
      );
    },
    watchOrders(callback, onError) {
      const ordersQuery = dbSdk.query(
        dbSdk.collection(db, "pedidos"),
        dbSdk.orderBy("creadoEn", "desc"),
        dbSdk.limit(300),
      );
      return dbSdk.onSnapshot(
        ordersQuery,
        (snapshot) =>
          callback(
            snapshot.docs.map((document) =>
              Object.assign({ id: document.id }, document.data()),
            ),
          ),
        onError,
      );
    },
    watchLocalSales({ uid, all = false }, callback, onError) {
      const constraints = all
        ? [dbSdk.orderBy("creadoEn", "desc"), dbSdk.limit(150)]
        : [dbSdk.where("empleadoUid", "==", uid), dbSdk.limit(150)];
      return dbSdk.onSnapshot(
        dbSdk.query(dbSdk.collection(db, "ventas_local"), ...constraints),
        (snapshot) => callback(snapshot.docs.map((document) => Object.assign({
          id: document.id,
          pending: document.metadata.hasPendingWrites,
        }, document.data()))),
        onError,
      );
    },
    createLocalSale: (id, value) =>
      dbSdk.setDoc(dbSdk.doc(db, "ventas_local", id), { ...value, stockUnits: BarrioAccountingCore.stockMovement(value, menu) }),
    async voidLocalSale(id, reason, uid) {
      const auditId = firestoreId();
      const batch = dbSdk.writeBatch(db);
      batch.update(dbSdk.doc(db, "ventas_local", id), {
        anulada: true,
        anuladaMotivo: reason,
        anuladaPor: uid,
        anuladaEn: dbSdk.serverTimestamp(),
      });
      batch.set(dbSdk.doc(db, "auditoria", auditId), {
        tipo: "anulacion",
        ventaId: id,
        creadoEn: dbSdk.serverTimestamp(),
        actorUid: uid,
        detalle: reason,
      });
      await batch.commit();
    },
    createClosing: (id, value) => dbSdk.setDoc(dbSdk.doc(db, "cierres", id), value),
    saveStaff(uid, value) {
      const ref = dbSdk.doc(db, "staff", uid), batch = dbSdk.writeBatch(db);
      batch.set(ref, value);
      recordAudit(batch, ref, "equipo", ["nombre", "rol", "activo"]);
      return batch.commit();
    },
  };
  authSdk.onAuthStateChanged(auth, async (user) => {
    if (!user) {
      stopPanel();
      return;
    }
    if (user.uid === ADMIN_UID) {
      startPanel(user, "owner");
      return;
    }
    try {
      const staff = await dbSdk.getDoc(dbSdk.doc(db, "staff", user.uid));
      const data = staff.exists() ? staff.data() : null;
      if (data?.activo === true && data?.rol === "empleado") {
        startPanel(user, "empleado", data);
        const revoke = () => {
          stopPanel();
          authSdk.signOut(auth).catch(console.error);
        };
        unsubscribeStaff = dbSdk.onSnapshot(dbSdk.doc(db, "staff", user.uid), (snapshot) => {
          if (auth.currentUser?.uid !== user.uid) return;
          const current = snapshot.data();
          if (current?.activo !== true || current.rol !== "empleado") revoke();
        }, revoke);
        return;
      }
    } catch (error) {
      console.error(error);
    }
    showLogin("Esta cuenta no tiene permiso de mostrador.");
    authSdk.signOut(auth);
  });
  $("loginButton").addEventListener("click", async () => {
    try {
      $("loginError").textContent = "";
      await store.login($("email").value.trim(), $("password").value);
    } catch {
      $("loginError").textContent =
        "No fue posible iniciar sesión. Revisa el correo y la contraseña.";
    }
  });
  $("logout").addEventListener("click", () => store.logout());
  $("connState").textContent = "Ingresa con el correo autorizado.";
}

$("soundToggle").addEventListener("click", activateSound);
window.BarrioDailyPricing.watchDay(() => {
  selectedDay = window.BarrioDailyPricing.dayIndex();
  if (session.user) adminRender();
});
["pointerdown", "keydown", "touchstart"].forEach((event) =>
  document.addEventListener(event, resetEmployeeIdle, { passive: true }),
);
document.addEventListener("visibilitychange", enforceEmployeeVisibility);
function applyBrandTheme() {
  const theme = "dark";
  document.querySelectorAll("img[data-brand]").forEach((image) => {
    image.src = "/assets/brand/" + image.dataset.brand + "-" + theme + ".webp";
  });
}
applyBrandTheme();
new MutationObserver(applyBrandTheme).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-theme"],
});

let updateRegistration = null;
let reloaded = false;
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("/admin/sw.js", { scope: "/admin/", updateViaCache: "none" })
    .then((registration) => {
      updateRegistration = registration;
      const showUpdate = () => $("updateBar").classList.remove("hide");
      if (registration.waiting) showUpdate();
      registration.addEventListener("updatefound", () =>
        registration.installing?.addEventListener("statechange", function () {
          if (this.state === "installed" && navigator.serviceWorker.controller)
            showUpdate();
        }),
      );
      registration.update();
      setInterval(() => registration.update(), 30 * 60 * 1000);
    })
    .catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!reloaded) {
      reloaded = true;
      location.reload();
    }
  });
}
$("updateNow").addEventListener("click", () =>
  updateRegistration?.waiting?.postMessage("SKIP_WAITING"),
);
const installBar = $("installBar");
const installButton = $("installNow");
const installHelp = $("installHelp");
const iosDevice = /iPhone|iPad|iPod/.test(navigator.userAgent);
const installedApp =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;
if (!installedApp && (iosDevice || window.matchMedia("(max-width: 900px)").matches))
  installBar.classList.remove("hide");
if (iosDevice && !installedApp) {
  installButton.textContent = "Ver pasos";
  installHelp.textContent = "En Safari, usa Compartir y luego Añadir a pantalla de inicio.";
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  if (installedApp) return;
  deferredInstall = event;
  installButton.textContent = "Instalar app";
  installHelp.textContent = "Abre el instalador del panel en este navegador.";
  installBar.classList.remove("hide");
});
installButton.addEventListener("click", async () => {
  if (!deferredInstall) {
    installHelp.textContent = iosDevice
      ? "En Safari: Compartir → Añadir a pantalla de inicio → Añadir."
      : "En Chrome: abre el menú ⋮ y elige Instalar aplicación o Añadir a pantalla principal.";
    return;
  }
  const prompt = deferredInstall;
  deferredInstall = null;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === "accepted") installBar.classList.add("hide");
    else {
      installButton.textContent = "Ver pasos";
      installHelp.textContent = "Puedes instalarla desde el menú del navegador cuando quieras.";
    }
  } catch (error) {
    console.error(error);
    installButton.textContent = "Ver pasos";
    installHelp.textContent = "Abre el menú del navegador y selecciona Instalar aplicación.";
  }
});
window.addEventListener("appinstalled", () => installBar.classList.add("hide"));
