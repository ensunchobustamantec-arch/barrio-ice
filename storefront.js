const BarrioShared = window.BarrioShared;
      const {
        FIREBASE_CONFIG,
        ADMIN_UID,
        DEFAULTS,
        now,
        dateKey,
        esc,
        clean,
        fmt,
      } = BarrioShared;
      const Catalog = window.BarrioCatalog;
      const Channels = window.BarrioChannels;
      const OrderMode = window.BarrioOrderMode;
      const $ = (x) => document.getElementById(x),
        $$ = (x) => [...document.querySelectorAll(x)],
        days = [
          "domingo",
          "lunes",
          "martes",
          "miércoles",
          "jueves",
          "viernes",
          "sábado",
        ];
      const local = {
        get(k, f) {
          try {
            return JSON.parse(localStorage.getItem("barrio-ice-" + k)) ?? f;
          } catch {
            return f;
          }
        },
        set(k, v) {
          try {
            localStorage.setItem("barrio-ice-" + k, JSON.stringify(v));
          } catch {}
        },
      };
      function merge(data) {
        return BarrioShared.mergeMenu(data);
      }
      let menu = merge(), cart = [], store, pendingPromo = null, pricingKey = null;
      let stopTracking, showing = "";
      let catalogEntries = [];
      const entryFor = (name) => catalogEntries.find((entry) => entry.group === "cat" && entry.item.n === name);
      const menuDay = () => now().getDay();
      const variantsFor = (entry) => entry ? Catalog.presentations(entry.item, entry.group, menu, menuDay()) : [];
      const isAvailable = (entry) => entry && Catalog.available(entry, menu, menuDay());
      const compatibleFlavors = (variant) => variant?.active ? Catalog.choices(catalogEntries, variant, menu, menuDay()) : [];
      function plan(d) {
        const result = BarrioIcePricing.planForDay(d, menu);
        return {
          title: result.name,
          g: result.active ? result.receive : 0,
          p: result.prices,
          active: result.active,
        };
      }
      function openNow() {
        const manualState =
          menu.aperturaManual || (menu.cerradaManual ? "cerrada" : "horario");
        if (manualState === "abierta") return true;
        if (manualState === "cerrada") return false;
        const n = now(),
          day = n.getDay(),
          hours = menu.horario?.[day] || menu.horario?.[days[day]] || menu.horario || {};
        if (hours.abierto === false || hours.cerrado === true) return false;
        const toMinutes = (value) => {
          const [hour, minute] = String(value || "11:00").split(":").map(Number);
          return (hour || 0) * 60 + (minute || 0);
        };
        const current = n.getHours() * 60 + n.getMinutes();
        return current >= toMinutes(hours.abre || hours.open) &&
          current < toMinutes(hours.cierra || hours.close || "22:00");
      }
      function flavor(n) {
        return menu.cat.find((x) => x.n === n);
      }
      function sold(n) {
        return !isAvailable(entryFor(n));
      }
      function availableHalfFlavors() {
        return catalogEntries.filter((entry) => entry.group === "cat" && isAvailable(entry) &&
          variantsFor(entry).some((variant) => variant.active)).map((entry) => entry.item);
      }
      function renderHalfPicker() {
        const button = $("halfLaunch"),
          first = $("halfFlavorA"),
          second = $("halfFlavorB"),
          flavors = availableHalfFlavors();
        if (!button || !first || !second) return;
        const focused = first.value;
        button.classList.toggle(
          "hide",
          menu.mitadMitad === false || flavors.length < 2,
        );
        const options = flavors
          .map((item) => '<option value="' + esc(item.n) + '">' + esc(item.n) + "</option>")
          .join("");
        first.innerHTML = options;
        second.innerHTML = options;
        if (flavors.some((item) => item.n === focused)) first.value = focused;
        syncHalfPicker();
      }
      function syncHalfPicker() {
        const first = entryFor($("halfFlavorA").value), secondField = $("halfFlavorB"), size = $("halfSize");
        const prior = size.value, priorSecond = secondField.value;
        const variants = variantsFor(first).filter((variant) => compatibleFlavors(variant).some((other) => other !== first));
        size.innerHTML = variants.map((variant, index) => '<option value="' + index + '" data-variant="' + esc(variant.id) +
          '">' + esc(variant.label) + "</option>").join("");
        if ([...size.options].some((option) => option.value === prior)) size.value = prior;
        const variant = variants[Number(size.value)];
        const secondChoices = compatibleFlavors(variant).filter((other) => other !== first);
        secondField.innerHTML = secondChoices.map(({ item }) => '<option value="' + esc(item.n) + '">' + esc(item.n) + "</option>").join("");
        if (secondChoices.some(({ item }) => item.n === priorSecond)) secondField.value = priorSecond;
        const second = entryFor(secondField.value);
        $("halfAdd").disabled = !variant || !second;
        $("halfAdd").textContent = variant ? "Agregar al pedido · " + fmt(variant.price) : "Sin presentaciones compatibles";
        $("halfAgeNote").textContent =
          first?.adult || second?.adult
            ? "Uno de los sabores tiene licor. Al enviar el pedido confirmarás que eres mayor de 18 años."
            : "";
      }
      function showHalfPicker() {
        if (menu.mitadMitad === false || availableHalfFlavors().length < 2) return;
        renderHalfPicker();
        const dialog = $("halfDialog");
        if (dialog.showModal) dialog.showModal();
        else dialog.setAttribute("open", "");
      }
      function closeHalfPicker() {
        const dialog = $("halfDialog");
        if (dialog.close) dialog.close();
        else dialog.removeAttribute("open");
      }
      function addHalfMix() {
        const first = entryFor($("halfFlavorA").value), second = entryFor($("halfFlavorB").value);
        const variant = variantsFor(first).find((item) => item.id === $("halfSize").selectedOptions[0]?.dataset.variant);
        if (menu.mitadMitad === false || !isAvailable(first) || first === second || !compatibleFlavors(variant).includes(second)) {
          syncHalfPicker();
          return;
        }
        add(Catalog.line(first, variant, { second }), $("halfLaunch"));
        closeHalfPicker();
      }
      function savedOrders() {
        const records = local.get("orders", []);
        const recent = Array.isArray(records) ? records.filter(item => item && typeof item.id === "string" && Date.now() - Date.parse(item.date) < 86400000).slice(0, 8) : [];
        local.set("orders", recent);
        return recent;
      }
      function rememberOrder(id) {
        id = String(id || "").slice(0, 80);
        if (!id) return;
        const saved = savedOrders();
        if (saved.some(item => item.id === id)) return;
        const records = saved;
        records.unshift({ id, date: new Date().toISOString() });
        local.set("orders", records.slice(0, 8));
        renderOrderHistory();
      }
      function renderOrderHistory() {
        const container = $("orderHistory"),
          summary = $("orderHistorySummary"),
          list = $("orderHistoryList"),
          records = savedOrders();
        if (!container || !summary || !list) return;
        container.classList.toggle("hide", records.length === 0);
        summary.textContent = "Mis pedidos recientes (" + records.length + ")";
        list.innerHTML = records
          .map(
            (item) =>
              '<a href="/?pedido=' +
              encodeURIComponent(item.id) +
              '">Pedido #' +
              esc(item.id.slice(-6).toUpperCase()) +
              " · Ver estado</a>",
          )
          .join("");
      }
      function render() {
        const nextPricingKey = JSON.stringify([window.BarrioDailyPricing.dateKey(), plan().g, plan().p]);
        const pricesChanged = pricingKey !== null && pricingKey !== nextPricingKey;
        pricingKey = nextPricingKey;
        let p = plan(),
          on = openNow(),
          day = now().getDay();
        const payment = $("payment");
        if (payment) {
          const selectedPayment = payment.value;
          const methods = OrderMode.local ? Channels.TABLE_PAYMENTS : Channels.REMOTE_PAYMENTS;
          payment.innerHTML = methods
            .map((method) => "<option>" + esc(method) + "</option>")
            .join("");
          if (methods.includes(selectedPayment)) payment.value = selectedPayment;
        }
        $("heroStatus").textContent = on ? "Abierto ahora" : "Cerrado ahora";
        $("shopStatus").textContent = on
          ? "Abierto · hasta " + menu.horario.cierra
          : "Cerrado ahora";
        $("shopStatus").className = "status " + (on ? "open" : "closed");
        $("promoText").textContent =
          p.g === 2
            ? "Hoy es 2x1: compra un granizado y te regalamos otro del mismo precio."
            : "Hoy no hay promo: precios normales, sabor sin discusión.";
        $("week").innerHTML = [1, 2, 3, 4, 5, 6, 0]
          .map((d) => {
            let q = plan(d);
            return (
              '<div class="day ' +
              (d === day ? "today" : "") +
              '"><b>' +
              days[d].slice(0, 3) +
              "</b><span>" +
              (q.g ? q.g + "x" + (q.g - 1) : fmt(q.p[0])) +
              "</span></div>"
            );
          })
          .join("");
        catalogEntries = Catalog.products(menu);
        const today = (menu.dias[day] || []).map(entryFor).filter((entry) => entry?.visible);
        window.BarrioStorefrontCatalog.draw(menu, catalogEntries, day);
        renderHalfPicker();
        renderOrderHistory();
        const first = today[0]?.item;
        $("daily").textContent = first ? "Sabor del día: " + first.n : "Sabor del día";
        $("dailyCopy").textContent = first
          ? (Catalog.adult(first) ? "Para mayores de 18." : "Para todo el parche.") + " Hoy está sonando duro."
          : "Vuelve pronto a mirar qué salió del congelador.";
        let wa = String(menu.whatsapp).replace(/\D/g, ""),
          insta = menu.instagram || DEFAULTS.instagram;
        ["contact", "floatWa"].forEach(
          (x) => { const node = $(x); if (node) node.href = window.BarrioIceWhatsApp.buildWhatsAppUrl(wa, ""); },
        );
        const genericInstagram = (value) => {
            if (!value) return true;
            try {
              const url = new URL(value, location.origin);
              return (
                /^(www\.)?instagram\.com$/i.test(url.hostname) &&
                url.pathname.replace(/\/$/, "") === ""
              );
            } catch {
              return true;
            }
          },
          hasInstagram = !genericInstagram(insta);
        ["instagram", "footInsta"].forEach((id) => {
          const link = $(id);
          if (hasInstagram) link.href = insta;
          else link.removeAttribute("href");
          if (id === "instagram") link.closest("article").hidden = !hasInstagram;
          else link.hidden = !hasInstagram;
        });
        const previous = JSON.stringify(cart.map(({ n, s, p, adulto, secondFlavor }) => [n, s, p, adulto, secondFlavor]));
        const removed = refreshBasket();
        draw();
        if (removed) toast("Quitamos del pedido los productos que ya no están disponibles.");
        else if (cart.length && (pricesChanged || previous !== JSON.stringify(cart.map(({ n, s, p, adulto, secondFlavor }) => [n, s, p, adulto, secondFlavor]))))
          toast("Actualizamos los precios y la promo de tu pedido.");
        document.dispatchEvent(new CustomEvent("barrio:render", { detail: { menu } }));
      }
      function toast(m) {
        let t = $("toast");
        t.innerHTML =
          '<span></span><button type="button" id="toastGo">Ver pedido</button>';
        t.firstChild.textContent = m;
        t.classList.add("show");
        clearTimeout(toast.t);
        toast.t = setTimeout(() => t.classList.remove("show"), 2600);
      }
      function add(item, source, quantity = 1) {
        const previous = cart.find((line) => line.k === item.k);
        if (previous) previous.q = Math.min(60, previous.q + quantity);
        else cart.push({ ...item, q: quantity });
        fly(source);
        draw();
        document.dispatchEvent(new CustomEvent("barrio:item-added", { detail: { source } }));
        toast("✓ " + quantity + " × " + item.n + (item.s ? " · " + item.s : "") + " en tu pedido");
      }
      function closePromoPicker() {
        const dialog = $("promoDialog");
        if (dialog?.close) dialog.close();
        else dialog?.removeAttribute("open");
        pendingPromo = null;
      }
      function openPromoPicker(entry, variant, source, quantity) {
        const dialog = $("promoDialog"), select = $("promoGiftFlavor");
        pendingPromo = { name: entry.item.n, variantId: variant.id, source, quantity };
        $("promoBaseFlavor").textContent = entry.item.n;
        select.innerHTML = compatibleFlavors(variant).map(({ item, adult }) =>
          '<option value="' + esc(item.n) + '">' + (item.n === entry.item.n ? 'Mismo sabor · ' : 'Otro sabor · ') +
          esc(item.n) + (adult ? ' (+18)' : '') + '</option>').join("");
        select.value = entry.item.n;
        if (dialog.showModal) dialog.showModal();
        else dialog.setAttribute("open", "");
      }
      function selectProduct(button) {
        const card = button.closest("[data-catalog-card]");
        if (!card || button.disabled) return;
        const entry = catalogEntries.find((item) => item.group === card.dataset.group && item.index === +card.dataset.index);
        const variant = variantsFor(entry).find((item) => item.id === button.dataset.variant);
        if (!isAvailable(entry) || !variant?.active) return;
        const quantity = Number(card.querySelector("output")?.value) || 1;
        if (entry.group === "cat" && plan().active &&
            window.BarrioIceFeatures?.enabled(menu, "saboresDistintos2x1") !== false) {
          openPromoPicker(entry, variant, button, quantity);
        } else add(Catalog.line(entry, variant), button, quantity);
      }
      function compatibleGifts(item) {
        const entry = entryFor(item.sabores?.[0]);
        const variant = variantsFor(entry).find((row) => item.presentationId ? row.id === item.presentationId : row.label === item.s);
        return compatibleFlavors(variant);
      }
      function changeGift(key, name) {
        const item = cart.find((line) => line.k === key);
        if (!item || !compatibleGifts(item).some(({ item: candidate }) => candidate.n === name)) return;
        item.giftFlavor = name;
        if (name === item.sabores?.[0]) delete item.secondFlavor;
        else item.secondFlavor = name;
        refreshBasket();
        draw();
      }
      function refreshBasket() {
        let removed = false;
        const resolved = new Map();
        for (const line of cart) {
          if (line.regalo) continue;
          const current = Catalog.resolve(line, catalogEntries, menu, menuDay());
          if (current) {
            const prior = resolved.get(current.k);
            if (prior) prior.q = Math.min(60, prior.q + current.q);
            else resolved.set(current.k, current);
            continue;
          }
          // Older saved orders lack stable IDs. Keep unmatched history inspectable.
          if (!line.productId && !line.presentationId && !menu.catalogRevision) resolved.set(line.k, line);
          else removed = true;
        }
        cart = Array.from(resolved.values());
        return removed;
      }
      function totals() {
        const result = window.BarrioDailyPricing.calcOrderTotal(cart, undefined, menu);
        cart = result.paidLines;
        const fee = OrderMode.fee(menu);
        return { ...result, sub: result.subtotal, delivery: fee, total: result.total + (fee || 0) };
      }
      function nudgeText() {
        return totals().nudge ||
          (plan().g ? "La promo se aplica según los granizados elegidos." :
            "Hoy no hay promoción activa. Igual sabe brutal.");
      }
      function draw() {
        let r = totals(),
          num = cart.reduce((a, x) => a + x.q, 0);
        $("cartEmptyPhrase").hidden = cart.length > 0;
        $$(".count").forEach((x) => (x.textContent = num));
        $("fabTotal").textContent = fmt(r.total);
        $("lines").innerHTML = cart.length
          ? cart
              .map(
                (x) =>
                  '<div class="cart-line"><div><b>' +
                  esc(x.n) +
                  (x.s ? " · " + esc(x.s) : "") +
                  (x.sabores?.length > 1 ? " · " + esc(x.sabores.join(" / ")) : "") +
                  (x.secondFlavor && x.sabores?.[0] ? " · 2x1: " + esc(x.sabores[0]) + " + " + esc(x.secondFlavor) : "") +
                  (x.adulto ? " · +18" : "") +
                  "</b><small>" +
                  fmt(x.p) +
                  ' c/u</small></div><div class="qty"><button data-change="' +
                  esc(x.k) +
                  '" data-d="-1">−</button>' +
                  x.q +
                  '<button data-change="' +
                  esc(x.k) +
                  '" data-d="1">+</button></div></div>',
              )
              .join("")
          : '<p class="notice">Tu pedido está vacío.</p>';
        if (r.giftLines.length) {
          $("lines").insertAdjacentHTML("beforeend", r.giftLines.map((line) =>
            '<div class="cart-line"><div><b>Granizado de ' + esc(line.sabores.join(" / ")) +
            '</b><small>' + esc(line.s) + ' · REGALO 2x1' +
            (line.adulto ? ' · +18' : '') + '</small></div><b>×' + line.q + '</b></div>'
          ).join(""));
          if (window.BarrioIceFeatures?.enabled(menu, "saboresDistintos2x1") !== false) $("lines").insertAdjacentHTML("beforeend", cart.filter((item) => item.g).map((item) => {
            const options = (menu.dias[now().getDay()] || []).filter((name) => {
              const candidate = flavor(name);
              return candidate && candidate.active !== false && !sold(name);
            });
            return '<label class="field">Sabor del regalo · ' + esc(item.n) +
              '<select data-gift-flavor="' + esc(item.k) + '">' +
              options.map((name) => '<option' + (name === item.giftFlavor ? ' selected' : '') +
                '>' + esc(name) + '</option>').join("") + '</select></label>';
          }).join(""));
        }
        $("summary").innerHTML = cart.length
          ? "<div><span>Subtotal</span><b>" +
            fmt(r.sub) +
            "</b></div>" +
            (r.discount
              ? '<div class="discount"><span>Ahorro por promo ' +
                plan().title +
                "</span><b>−" +
                fmt(r.discount) +
                "</b></div>"
              : "") +
            deliverySummary(r.delivery)
          : "";
        $("nudge").textContent = nudgeText();
        $("total").textContent = fmt(r.total);
        $("ageBox").classList.toggle("hide", !cart.some((x) => x.adulto));
        paymentChanged();
        updateCashChange();
        markPicked();
        document.dispatchEvent(new Event("barrio:draw"));
      }
      document.addEventListener("barrio:draw-request", draw);
      function deliverySummary(fee) {
        $("deliveryTotalNote").hidden = OrderMode.type() !== "domicilio";
        $("deliveryTotalNote").textContent = fee === null ? "domicilio aparte" : "domicilio incluido";
        return OrderMode.type() === "domicilio" ? "<div><span>Domicilio</span><b>" +
          (fee === null ? "Se paga aparte" : fmt(fee)) + "</b></div>" : "";
      }
      function updateCashChange() {
        if (OrderMode.local) return;
        const change = Number($("cash").value) - totals().total;
        $("cashChange").textContent = $("payment").value === "Efectivo" && change >= 0 &&
          $("cash").value ? "Cambio para devolver: " + fmt(change) : "";
      }
      function markPicked() {
        const paid = cart.filter((item) => !item.regalo);
        const quantity = (items) => items.reduce((sum, item) => sum + (+item.q || 0), 0);
        const markButton = (button, count) => {
          if (!button) return;
          button.classList.toggle("on", count > 0);
          if (count) button.dataset.q = count;
          else delete button.dataset.q;
        };
        $$("[data-catalog-card]").forEach((card) => {
          const group = card.dataset.group;
          const entry = catalogEntries.find((row) => row.group === group && row.index === +card.dataset.index);
          if (!entry) return;
          const matching = paid.filter((item) => group === "cat"
            ? (item.g || item.tipo === "granizado") && BarrioIcePricing.flavorNames(item).includes(entry.item.n)
            : item.tipo === entry.type && (item.productId ? item.productId === entry.item.id : item.n === entry.item.n));
          const count = quantity(matching);
          for (const button of card.querySelectorAll("[data-variant]")) {
            const label = button.dataset.sizeLabel;
            markButton(button, quantity(matching.filter((item) =>
              (item.presentationId === button.dataset.variant && (!item.g || item.sabores?.[0] === entry.item.n)) ||
              (item.g && item.sabores?.length > 1 || !item.presentationId) && (label === undefined || item.s === label))));
          }
          markButton(card.querySelector(".half-trigger"), quantity(matching.filter((item) => item.sabores?.length > 1)));
          card.classList.toggle("picked", count > 0);
          const badge = card.querySelector(".selection-badge b");
          if (badge.textContent !== String(count)) badge.textContent = count;
        });
        markButton($("halfLaunch"), quantity(paid.filter((item) => item.sabores?.length > 1)));
      }
      function fly(source) {
        if (!source || matchMedia("(prefers-reduced-motion:reduce)").matches)
          return;
        let a = source.closest(".flavor")?.querySelector(".cup") || source,
          b = a.getBoundingClientRect(),
          t = (
            $("fab").offsetParent !== null ? $("fab") : $("cartTop")
          ).getBoundingClientRect(),
          g = document.createElement("i");
        g.className = "flying";
        g.textContent = String.fromCodePoint(0x1f9ca);
        g.style.left = b.left + "px";
        g.style.top = b.top + "px";
        document.body.append(g);
        const animation = g.animate([
          { transform: "translate3d(0,0,0) scale(.95)", opacity: 1 },
          { transform: `translate3d(${(t.left - b.left) * .45}px,${Math.min(-65, (t.top - b.top) * .5)}px,0) scale(1.1) rotate(60deg)`, opacity: 1, offset: .4 },
          { transform: `translate3d(${t.left + t.width / 2 - b.left}px,${t.top - b.top}px,0) scale(.35) rotate(180deg)`, opacity: 0 },
        ], { duration: 520, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
        animation.finished.then(() => g.remove(), () => g.remove());
      }
      function change(k, d) {
        let x = cart.find((x) => x.k === k);
        if (x) {
          x.q += +d;
          if (x.q < 1) cart = cart.filter((y) => y !== x);
          draw();
        }
      }
      function openCart() {
        if (!cart.length) {
          location.hash = "#sabores";
          return;
        }
        $("scrim").classList.add("show");
        $("sheet").classList.add("open");
        document.body.style.overflow = "hidden";
      }
      function closeCart() {
        $("scrim").classList.remove("show");
        $("sheet").classList.remove("open");
        document.body.style.overflow = "";
      }
      function paymentChanged() {
        let m = $("payment")?.value;
        if (!m) return;
        if (OrderMode.local) {
          $("digital").classList.toggle("hide", m === "Caja");
          $("digital").textContent = m === "Caja" ? "" :
            (String(menu.pagos[m] || "").trim()
              ? "Datos de " + m + " · " + menu.pagos[m] + ". Muestra el comprobante al equipo."
              : "El equipo te dará los datos de pago de " + m + ".");
          return;
        }
        $("addressBox").classList.toggle(
          "hide",
          $("delivery").value !== "domicilio",
        );
        $("cashBox").classList.toggle("hide", m !== "Efectivo");
        $("digital").classList.toggle("hide", m === "Efectivo");
        if (m !== "Efectivo") {
          const paymentDetails = String(menu.pagos[m] || "").trim();
          $("digital").innerHTML =
            (paymentDetails ? "Paga con " : "El negocio confirmará los datos de pago de ") +
            "<b>" +
            esc(m) +
            (paymentDetails ? ": " + esc(paymentDetails) + "</b> y envía el comprobante por WhatsApp." : "</b> por WhatsApp.");
        }
      }
      function restore() {
        let c = local.get("customer", {});
        $("name").value = c.name || "";
        $("phone").value = c.phone || "";
        $("address").value = c.address || "";
        $("neighborhood").value = c.neighborhood || "";
        $("reference").value = c.reference || "";
      }
      function saveCustomer() {
        local.set("customer", {
          name: clean($("name").value, 60),
          phone: clean($("phone").value, 18),
          address: clean($("address").value, 140),
          neighborhood: clean($("neighborhood").value, 60),
          reference: clean($("reference").value, 140),
        });
      }
      function orderMessage(o, locationUrl = "") {
        const itemLines = (o.items || []).map((item) => {
          const flavors = Array.isArray(item.sabores) ? item.sabores : [];
          let name = item.n || "Producto";
          if (item.tipo === "granizado" && flavors.length === 1)
            name = "Granizado de " + flavors[0];
          if (flavors.length > 1)
            name = "Granizado mitad y mitad (" + flavors.join(" / ") + ")";
          const quantity = Math.max(1, +item.q || 1);
          const amount = item.regalo
            ? "\u{1F381} cortesía"
            : fmt((+item.p || 0) * quantity);
          const promoLabel = item.secondFlavor && flavors[0]
            ? " · 2x1: " + flavors[0] + " + " + item.secondFlavor
            : "";
          return (
            "• " +
            quantity +
            " × " +
            name +
            (item.s ? " · " + item.s : "") +
            promoLabel +
            " · " +
            amount +
            (item.adulto ? " · +18" : "")
          );
        });
        return [
          "\u{1F9CA} *PEDIDO NUEVO · BARRIO ICE*",
          "Pedido #" + o.id.slice(-6).toUpperCase(),
          "",
          "\u{1F464} *Cliente:* " + o.cliente.nombre,
          "\u{1F4F1} *Celular:* " + o.cliente.celular,
          "",
          "\u{1F367} *PRODUCTOS*",
          ...itemLines,
          "",
          o.entrega.tipo === "domicilio"
            ? "\u{1F4CD} *Domicilio:* " +
              o.entrega.direccion +
              (o.entrega.referencia ? " – " + o.entrega.referencia : "")
            : "\u{1F3EA} *Entrega:* Recoger en el local",
          o.entrega.tipo === "domicilio"
            && /^https:\/\/www\.google\.com\/maps\?q=-?[\d.]+,-?[\d.]+$/.test(locationUrl)
            ? "\u{1F5FA} *Ubicación:* " + locationUrl
            : null,
          o.entrega.tipo === "domicilio"
            ? "\u{1F69A} " + (o.domicilioIncluido || o.domicilio > 0
              ? "Domicilio incluido: " + fmt(o.domicilio) : "El domicilio se cobra aparte")
            : null,
          "\u{1F4B3} *Pago:* " +
            o.pago +
            (o.conCuanto ? " (paga con " + fmt(o.conCuanto) + ")" : ""),
          o.descuento
            ? "\u{1F389} *Descuento " + o.promo + ":* −" + fmt(o.descuento)
            : null,
          o.notas ? "\u{1F4DD} *Nota:* " + o.notas : null,
          "\u{1F4B0} *TOTAL: " +
            fmt(o.total) +
            (o.entrega.tipo === "domicilio" && !o.domicilioIncluido && !o.domicilio ? " (domicilio aparte)" : "") +
            "*",
          "\u{1F517} Seguimiento: " +
            BarrioShared.SITE_URL +
            "/?pedido=" +
            encodeURIComponent(o.id),
        ]
          .filter((line) => line !== null && line !== undefined)
          .join("\n");
      }
      function confetti() {
        if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
        for (let i = 0; i < 24; i++) {
          let c = document.createElement("i");
          c.className = "confetti";
          c.style.left = 42 + Math.random() * 16 + "vw";
          c.style.top = "55vh";
          c.style.setProperty("--x", (Math.random() - 0.5) * 420 + "px");
          c.style.setProperty("--y", (Math.random() - 0.2) * -370 + "px");
          c.style.background = i % 3 ? "var(--ice)" : "var(--yellow)";
          document.body.append(c);
          setTimeout(() => c.remove(), 1000);
        }
      }
      function repeat() {
        document.dispatchEvent(new Event("barrio:repeat-order"));
        let last = local.get("last");
        if (!last?.items?.length) {
          alert(
            "Todavía no tenemos un pedido tuyo guardado en este navegador.",
          );
          return;
        }
        cart = last.items.map((x, i) =>
          Object.assign({}, x, { k: "r:" + i + ":" + x.n + ":" + x.s }),
        );
        if (!OrderMode.local) $("delivery").value = last.entrega?.tipo === "recoger" ? "recoger" : "domicilio";
        const methods = OrderMode.local ? Channels.TABLE_PAYMENTS : Channels.REMOTE_PAYMENTS;
        $("payment").value = methods.includes(last.pago) ? last.pago : methods[0];
        $("notes").value = last.notas || "";
        if (refreshBasket()) toast("Algunos productos del pedido anterior ya no están disponibles.");
        draw();
        openCart();
      }
      function showTracking(id) {
        if (id === showing) return;
        stopTracking?.();
        showing = id;
        $("trackOrderAgain").href = OrderMode.returnUrl;
        $("storefront").classList.add("hide");
        $("tracking").classList.remove("hide");
        $("fab").classList.add("hide");
        $("floatWa").classList.add("hide");
        $("steps").replaceChildren();
        $("trackingMeta").textContent = "";
        $("trackingCopy").textContent = "Buscando tu pedido…";
        $("trackingPhrase").hidden = true;
        $("trackingLoadingPhrase").hidden = false;
        document.dispatchEvent(new Event("barrio:phrase-loading"));
        document.dispatchEvent(new Event("barrio:tracking-mode"));
        if (!store.ready) {
          $("trackingLoadingPhrase").hidden = true;
          $("trackingCopy").textContent =
            "No pudimos conectarnos al seguimiento. Conserva tu WhatsApp para novedades.";
          return;
        }
        let confirmed = false;
        stopTracking = store.watchTracking(
          id,
          (o) => {
            $("trackingLoadingPhrase").hidden = true;
            if (!o) {
              $("trackingPhrase").hidden = true;
              $("trackingCopy").textContent =
                "No encontramos ese pedido. Si lo hiciste antes de esta actualización, escríbenos por WhatsApp.";
              return;
            }
            const rawState = o.status || o.estado || "Nuevo";
            const state = rawState === "Recibido" ? "Nuevo" : rawState;
            $("trackingPhrase").hidden = state !== "Nuevo";
            if (state === "Nuevo" && !confirmed) {
              confirmed = true;
              document.dispatchEvent(new Event("barrio:phrase-confirmation"));
            }
            const type = Channels.orderDestination({ canal: o.tipo, mesa: o.mesa });
            $("trackingTableHint").hidden = o.tipo !== "local_qr";
            $("trackingCopy").textContent =
              "Pedido #" + id.slice(-6).toUpperCase() + " · " + state + " · " + type;
            const flow = Channels.trackingSteps(o.tipo, state);
            const currentStep = flow.indexOf(state);
            $("steps").classList.add("bi-x-timeline");
            $("steps").innerHTML =
              state === "Cancelado"
                ? '<p class="tracking-cancelled">Este pedido fue cancelado. Comunícate con Barrio Ice si necesitas ayuda.</p>'
                : flow
                    .map(
                      (step, index) =>
                        '<div class="step ' +
                        (currentStep >= index ? "active " : "") +
                        (currentStep === index ? "current" : "") +
                        '"><i>' +
                        (currentStep > index ? "✓" : index + 1) +
                        "</i><span>" +
                        step +
                        "</span></div>",
                    )
                    .join("");
            $("trackingMeta").textContent = o.nombreCorto
              ? "A nombre de " +
                o.nombreCorto
              : "";
          },
          () => {
            $("trackingLoadingPhrase").hidden = true;
            $("trackingPhrase").hidden = true;
            $("trackingCopy").textContent =
              "No pudimos actualizar el estado. Revisa tu conexión.";
          },
        );
      }
      function route() {
        if (location.hash === "#admin") {
          location.replace("/admin/");
          return;
        }
        const id = new URLSearchParams(location.search).get("pedido");
        if (id && store) return showTracking(id);
        if (!showing) return;
        stopTracking?.();
        showing = "";
        $("tracking").classList.add("hide");
        $("storefront").classList.remove("hide");
        $("fab").classList.remove("hide");
        $("floatWa").classList.remove("hide");
        document.dispatchEvent(new Event("barrio:tracking-mode"));
      }
      function events() {
        $("cash").addEventListener("input", updateCashChange);
        $("neighborhood").addEventListener("input", draw);
        document.addEventListener("change", (event) => {
          const key = event.target.dataset?.giftFlavor;
          if (!key) return;
          changeGift(key, event.target.value);
        });
        document.addEventListener("click", (event) => {
          const product = event.target.closest("[data-variant][data-flavor], [data-variant][data-drink], [data-variant][data-combo]");
          const quantityButton = event.target.closest("[data-change]");
          const sameGift = event.target.closest("[data-gift-same]");
          if (product) selectProduct(product);
          if (sameGift) changeGift(sameGift.dataset.giftSame, cart.find((item) => item.k === sameGift.dataset.giftSame)?.sabores?.[0]);
          if (quantityButton && !$("send").disabled)
            change(quantityButton.dataset.change, quantityButton.dataset.d);
          if (event.target.closest("#halfLaunch")) showHalfPicker();
          if (event.target.closest("#halfAdd")) addHalfMix();
          if (event.target.closest("#halfClose")) closeHalfPicker();
          if (event.target.closest("#promoClose")) closePromoPicker();
          if (event.target.closest("#promoConfirm") && pendingPromo) {
            const { name, variantId, source, quantity } = pendingPromo;
            const entry = entryFor(name);
            const variant = variantsFor(entry).find((item) => item.id === variantId);
            const gift = compatibleFlavors(variant).find(({ item }) => item.n === $("promoGiftFlavor").value);
            if (isAvailable(entry) && variant?.active)
              add(Catalog.line(entry, variant, { gift: plan().active ? gift : null }), source, quantity);
            closePromoPicker();
          }
        });
        ["halfFlavorA", "halfFlavorB", "halfSize"].forEach((id) => {
          $(id).addEventListener("change", syncHalfPicker);
        });
        document.addEventListener("barrio:order-created", (event) =>
          rememberOrder(event.detail?.id),
        );
        $("cartTop").onclick = openCart;
        $("fab").onclick = openCart;
        $("close").onclick = closeCart;
        $("scrim").onclick = closeCart;
        $("delivery").onchange = draw;
        $("payment").onchange = paymentChanged;
        $("repeat").onclick = repeat;
        addEventListener("hashchange", route);
        addEventListener("popstate", route);
      }
      async function boot() {
        let catalogLoaded = false;
        setInterval(renderOrderHistory, 60000);
        document.documentElement.dataset.theme = "dark";
        restore();
        events();
        store = new Store();
        await store.init((data) => {
          if (store.loadError) {
            $("heroStatus").textContent = "Carta no disponible";
            $("shopStatus").textContent = "Reintenta cargar la carta";
            document.dispatchEvent(new Event("barrio:catalog-error"));
            return;
          }
          catalogLoaded = true;
          menu = merge(data);
          render();
        });
        window.BarrioDailyPricing.watchDay(() => { if (catalogLoaded) render(); });
        route();
        if ("serviceWorker" in navigator) {
          const hadController = !!navigator.serviceWorker.controller;
          let reloaded = false;
          let reloadTimer = null;
          const reloadWhenSafe = () => {
            if (
              reloaded ||
              !hadController ||
              cart.length > 0 ||
              $("sheet").classList.contains("open")
            ) {
              return;
            }
            reloaded = true;
            clearInterval(reloadTimer);
            location.reload();
          };
          navigator.serviceWorker.addEventListener("controllerchange", () => {
            if (!hadController || reloaded) return;
            reloadWhenSafe();
            reloadTimer = setInterval(reloadWhenSafe, 500);
          });
          navigator.serviceWorker
            .register("/sw.js", { updateViaCache: "none" })
            .then((registration) => {
              registration.update();
              setInterval(() => registration.update(), 60 * 60 * 1000);
            })
            .catch(() => {});
        }
      }
      document.addEventListener("click", (e) => {
        if (e.target.id === "toastGo")
          document.dispatchEvent(new Event("barrio:cart-open-request"));
      });
      if (
        ["localhost", "127.0.0.1"].includes(location.hostname) &&
        new URLSearchParams(location.search).get("e2e") === "1"
      ) {
        window.__barrio = {
          get menu() { return menu; },
          set menu(value) { menu = value; },
          get cart() { return cart; },
          set cart(value) { cart = value; },
          get store() { return store; },
          render,
          draw,
          openCart,
          closeCart,
          add,
          orderMessage,
        };
      }
      boot();
