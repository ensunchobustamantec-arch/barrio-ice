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
        catalogColor,
      } = BarrioShared;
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
        ],
        sizes = window.BarrioDailyPricing.getSizes(),
        states = ["Nuevo", "Preparando", "Listo", "En camino", "Entregado", "Cancelado"];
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
      const selectionMark = '<span class="selection-glow" aria-hidden="true"></span>' +
        '<span class="selection-badge"><i aria-hidden="true">✓</i> En tu pedido <b></b></span>';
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
        return (menu.agotados[now().getDay()] || []).includes(n);
      }
      function availableHalfFlavors() {
        return (menu.dias[now().getDay()] || [])
          .map(flavor)
          .filter((item) => item && item.active !== false && !sold(item.n));
      }
      function renderHalfPicker() {
        const button = $("halfLaunch"),
          first = $("halfFlavorA"),
          second = $("halfFlavorB"),
          flavors = availableHalfFlavors();
        if (!button || !first || !second) return;
        const sizeSelect = $("halfSize"), selectedSize = sizeSelect?.value || "0";
        if (sizeSelect) { sizeSelect.innerHTML = sizes.map((size, index) => '<option value="' + index + '">' + esc(size) + '</option>').join(""); sizeSelect.value = selectedSize; }
        button.classList.toggle(
          "hide",
          menu.mitadMitad === false || flavors.length < 2,
        );
        const options = flavors
          .map((item) => '<option value="' + esc(item.n) + '">' + esc(item.n) + "</option>")
          .join("");
        first.innerHTML = options;
        second.innerHTML = options;
        if (flavors.length > 1) {
          second.value = flavors[1].n;
          first.value = flavors[0].n;
        }
        syncHalfPicker();
      }
      function syncHalfPicker() {
        const first = flavor($("halfFlavorA")?.value),
          second = flavor($("halfFlavorB")?.value),
          size = +($("halfSize")?.value || 0),
          addButton = $("halfAdd");
        if (!addButton) return;
        const same = first && second && first.n === second.n;
        addButton.disabled = !first || !second || same;
        addButton.textContent = "Agregar al pedido · " + fmt(plan().p[size]);
        $("halfAgeNote").textContent =
          first?.l || first?.adulto || second?.l || second?.adulto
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
        const firstName = $("halfFlavorA").value,
          secondName = $("halfFlavorB").value,
          size = +$("halfSize").value,
          first = flavor(firstName),
          second = flavor(secondName);
        if (
          menu.mitadMitad === false ||
          !first ||
          !second ||
          firstName === secondName ||
          sold(firstName) ||
          sold(secondName)
        ) {
          syncHalfPicker();
          return;
        }
        const names = [firstName, secondName],
          keyNames = [...names].sort().join("|");
        add(
          {
            k: "half:" + size + ":" + keyNames,
            n: "Granizado mitad y mitad",
            s: sizes[size],
            p: +plan().p[size],
            q: 1,
            g: true,
            tipo: "granizado",
            sabores: names,
            adulto: [first, second].some((item) => !!(item.l || item.adulto)),
            giftFlavor: firstName,
          },
          $("halfLaunch"),
        );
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
        sizes.splice(0, sizes.length, ...window.BarrioDailyPricing.getSizes(menu));
        const nextPricingKey = JSON.stringify([window.BarrioDailyPricing.dateKey(), plan().g, plan().p]);
        const pricesChanged = pricingKey !== null && pricingKey !== nextPricingKey;
        pricingKey = nextPricingKey;
        let p = plan(),
          on = openNow(),
          day = now().getDay();
        const payment = $("payment");
        if (payment) {
          const selectedPayment = payment.value;
          const methods = ["Efectivo", ...Object.keys(menu.pagos || {})];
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
        let today = menu.dias[day] || [];
        $("flavors").innerHTML = today.length
          ? today
              .map((n) => {
                  let f = flavor(n) || { n: n, c: "#5bc0eb" },
                  off = sold(n),
                  tag = off
                    ? '<span class="tag soldout">AGOTADO</span>'
                    : f.l || f.adulto
                      ? '<span class="tag adult">+18 · LICOR</span>'
                      : '<span class="tag">HOY HAY</span>';
                return (
                  '<article class="flavor ' +
                  (off ? "sold" : "") +
                  '" style="--flavor:' +
                  catalogColor(menu, "cat", f) +
                  '">' +
                  tag +
                  '<span class="cup"><i class="straw"></i><i class="rim"></i>' +
                  '<i class="glass"><i class="fill"></i></i></span><h3>' +
                  esc(f.n) +
                  "</h3><small>" +
                  (f.l || f.adulto
                    ? "Con licor · solo mayores de edad"
                    : "Granizado bien frío") +
                  '</small><div class="sizes">' +
                  sizes
                    .map(
                      (s, i) =>
                        '<button class="size" data-flavor="' +
                        esc(f.n) +
                        '" data-size="' +
                        i +
                        '" ' +
                        (off ? "disabled" : "") +
                        ">" +
                        s +
                        "<span>" +
                        fmt(p.p[i]) +
                        "</span></button>",
                    )
                    .join("") +
                  "</div>" + selectionMark + "</article>"
                );
              })
              .join("")
          : '<p class="notice">Hoy aún no hay sabores publicados. Escríbenos y miramos qué salió del congelador.</p>';
        renderHalfPicker();
        renderOrderHistory();
        let first = flavor(today[0]);
        $("daily").textContent = first
          ? "Sabor del día: " + first.n
          : "Sabor del día";
        $("dailyCopy").textContent = first
          ? (first.l ? "Para mayores de 18." : "Para todo el parche.") +
            " Hoy está sonando duro."
          : "Vuelve pronto a mirar qué salió del congelador.";
        $("drinks").innerHTML = menu.bebidas
          .map(
            (b, i) =>
              '<article class="drink" style="--flavor:' + catalogColor(menu, "bebidas", b) + '"><i class="drink-icon">' +
              esc(b.icon || String.fromCodePoint(0x1f9ca)) +
              "</i><div><h3>" +
              esc(b.n) +
              (b.adulto ? ' <span class="tag adult">+18</span>' : "") +
              "</h3><p>" +
              fmt(b.p) +
              (b.adulto ? " · Solo mayores de edad" : "") +
              '</p></div><button class="add" data-drink="' +
              i +
              '" aria-label="Agregar ' +
              esc(b.n) +
              '">+</button>' + selectionMark + '</article>',
          )
          .join("");
        $("combos").innerHTML = menu.combos
          .map(
            (c, i) =>
              '<article class="combo" style="--flavor:' + catalogColor(menu, "combos", c) + '"><i class="drink-icon">' + String.fromCodePoint(0x1f91d) + '</i><div><h3>' +
              esc(c.n) +
              "</h3><p>" +
              esc(c.d) +
              " · " +
              fmt((c.items || []).reduce((a, x) => a + x.p, 0)) +
              '</p></div><button class="add" data-combo="' +
              i +
              '" aria-label="Agregar ' +
              esc(c.n) +
              '">+</button>' + selectionMark + '</article>',
          )
          .join("");
        let wa = String(menu.whatsapp).replace(/\D/g, ""),
          maps = menu.maps || DEFAULTS.maps,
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
          genericMaps = (value) => {
            if (!value) return true;
            try {
              const url = new URL(value, location.origin),
                destination = (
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
              return /^(monteria(?:,? colombia)?|colombia)$/.test(destination);
            } catch {
              return true;
            }
          },
          hasInstagram = !genericInstagram(insta),
          hasMaps = !genericMaps(maps);
        ["maps", "footMaps"].forEach((id) => {
          const link = $(id);
          if (hasMaps) link.href = maps;
          else link.removeAttribute("href");
          if (id === "maps") link.closest("article").hidden = !hasMaps;
          else link.hidden = !hasMaps;
        });
        ["instagram", "footInsta"].forEach((id) => {
          const link = $(id);
          if (hasInstagram) link.href = insta;
          else link.removeAttribute("href");
          if (id === "instagram") link.closest("article").hidden = !hasInstagram;
          else link.hidden = !hasInstagram;
        });
        $("footMaps").parentElement.hidden = !hasMaps && !hasInstagram;
        draw();
        if (pricesChanged && cart.length) toast("Actualizamos los precios y la promo de tu pedido.");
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
      function add(x, source, quiet) {
        let old = cart.find((y) => y.k === x.k);
        old ? old.q++ : cart.push(Object.assign(x, { q: 1 }));
        fly(source);
        draw();
        document.dispatchEvent(new CustomEvent("barrio:item-added", { detail: { source } }));
        if (!quiet) toast("✓ " + x.n + (x.s ? " · " + x.s : "") + " agregado");
      }
      function closePromoPicker() {
        const dialog = $("promoDialog");
        if (dialog?.close) dialog.close();
        else dialog?.removeAttribute("open");
        pendingPromo = null;
      }
      function openPromoPicker(n, i, source) {
        const base = flavor(n), dialog = $("promoDialog"), select = $("promoGiftFlavor");
        if (!base || !dialog || !select) return addFlavor(n, i, source, n);
        const options = availableHalfFlavors();
        pendingPromo = { n, i, source };
        $("promoBaseFlavor").textContent = n;
        select.innerHTML = options.map((item) => '<option value="' + esc(item.n) + '">' + (item.n === n ? 'Mismo sabor · ' : 'Otro sabor · ') + esc(item.n) + (item.l || item.adulto ? ' (+18)' : '') + '</option>').join("");
        select.value = n;
        if (dialog.showModal) dialog.showModal();
        else dialog.setAttribute("open", "");
      }
      function addFlavor(n, i, s, giftName) {
        let f = flavor(n);
        if (f && f.active !== false && !sold(n)) {
          let p = plan();
          const giftFlavor = giftName || n, gift = flavor(giftFlavor);
          if (!gift || gift.active === false || sold(giftFlavor) || !(menu.dias[now().getDay()] || []).includes(giftFlavor)) return;
          const key = "g:" + n + ":" + i + ":" + giftFlavor;
          const item = {
            k: key,
            n: "Granizado de " + n,
            s: sizes[i],
            p: +p.p[i],
            q: 1,
            g: true,
            tipo: "granizado",
            sabores: [n],
            adulto: !!(f.l || f.adulto || gift.l || gift.adulto),
            giftFlavor,
          };
          if (giftFlavor !== n) item.secondFlavor = giftFlavor;
          add(
            item,
            s,
          );
        }
      }
      function addDrink(i, s) {
        let b = menu.bebidas[i];
        if (b && b.active !== false)
          add(
            {
              k: "b:" + i,
              n: b.n,
              s: "",
              p: +b.p,
              q: 1,
              g: false,
              tipo: "bebida",
              sabores: [],
              adulto: !!b.adulto,
            },
            s,
          );
      }
      function addCombo(i, s) {
        let c = menu.combos[i];
        if (!c || c.active === false) return;
        const price = Math.max(
          0,
          +c.p || (c.items || []).reduce((sum, line) => sum + (+line.p || 0), 0),
        );
        add(
          {
            k: "combo:" + i,
            n: c.n,
            s: c.d || "Combo",
            p: price,
            q: 1,
            g: false,
            tipo: "combo",
            adulto: !!c.adulto,
            sabores: [],
          },
          s,
        );
      }
      function totals() {
        const result = window.BarrioDailyPricing.calcOrderTotal(cart, undefined, menu);
        cart = result.paidLines;
        return Object.assign({ sub: result.subtotal }, result);
      }
      function nudgeText() {
        return totals().nudge ||
          (plan().g ? "La promo se aplica según los granizados elegidos." :
            "Hoy no hay promoción activa. Igual sabe brutal.");
      }
      function draw() {
        let r = totals(),
          num = cart.reduce((a, x) => a + x.q, 0);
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
          : '<p class="notice">El pedido está más vacío que la nevera un domingo.</p>';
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
            ($("delivery")?.value === "domicilio"
              ? "<div><span>Domicilio</span><b>Se paga aparte</b></div>"
              : "")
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
      function updateCashChange() {
        const change = Number($("cash").value) - totals().total;
        $("cashChange").textContent = $("payment").value === "Efectivo" && change >= 0 &&
          $("cash").value ? "Cambio para devolver: " + fmt(change) : "";
      }
      function markPicked() {
        const paid = cart.filter((item) => !item.regalo);
        const slushes = paid.filter((item) => item.g || item.tipo === "granizado")
          .map((item) => ({ ...item, flavors: BarrioIcePricing.flavorNames(item) }));
        const quantity = (items) => items.reduce((sum, item) => sum + (+item.q || 0), 0);
        const markButton = (button, count) => {
          if (!button) return;
          button.classList.toggle("on", count > 0);
          if (count) button.dataset.q = count;
          else delete button.dataset.q;
        };
        $$(".flavor, .drink, .combo").forEach((card) => {
          const badge = card.querySelector(".selection-badge b");
          if (!badge) return;
          const sizeButtons = card.querySelectorAll(".size[data-flavor]");
          let count;
          if (sizeButtons.length) {
            // El regalo de la promo se distingue en el carrito. Cuenta aquí el producto elegido.
            const matching = slushes.filter((item) => item.flavors.includes(sizeButtons[0].dataset.flavor));
            count = quantity(matching);
            sizeButtons.forEach((button) => markButton(button, quantity(matching.filter(
              (item) => item.s === sizes[+button.dataset.size],
            ))));
            markButton(card.querySelector(".half-trigger"), quantity(matching.filter((item) => item.flavors.length > 1)));
          } else {
            const button = card.querySelector("[data-drink], [data-combo]");
            if (!button) return;
            const isDrink = "drink" in button.dataset;
            const entry = isDrink ? menu.bebidas[+button.dataset.drink] : menu.combos[+button.dataset.combo];
            const type = isDrink ? "bebida" : "combo";
            const key = isDrink ? "b:" + button.dataset.drink : "combo:" + button.dataset.combo;
            count = quantity(paid.filter((item) => entry && item.n === entry.n &&
              (item.k === key || (item.tipo === type && item.k?.startsWith("r:")))));
            markButton(button, count);
          }
          card.classList.toggle("picked", count > 0);
          if (badge.textContent !== String(count)) badge.textContent = count;
        });
        markButton($("halfLaunch"), quantity(slushes.filter((item) => item.flavors.length > 1)));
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
            ? "\u{1F69A} El domicilio se cobra aparte"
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
            (o.entrega.tipo === "domicilio" ? " (domicilio aparte)" : "") +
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
        $("delivery").value = last.entrega?.tipo || "domicilio";
        $("payment").value = last.pago || "Efectivo";
        $("notes").value = last.notas || "";
        draw();
        openCart();
      }
      function showTracking(id) {
        $("storefront").classList.add("hide");
        $("tracking").classList.remove("hide");
        $("fab").classList.add("hide");
        $("floatWa").classList.add("hide");
        if (!store.ready) {
          $("trackingCopy").textContent =
            "No pudimos conectarnos al seguimiento. Conserva tu WhatsApp para novedades.";
          return;
        }
        store.watchTracking(
          id,
          (o) => {
            if (!o) {
              $("trackingCopy").textContent =
                "No encontramos ese pedido. Si lo hiciste antes de esta actualización, escríbenos por WhatsApp.";
              return;
            }
            const rawState = o.status || o.estado || "Nuevo";
            const state = rawState === "Recibido" ? "Nuevo" : rawState;
            const delivery = o.tipo === "domicilio";
            const type = delivery ? "Domicilio" : "Recoger";
            $("trackingCopy").textContent =
              "Pedido #" + id.slice(-6).toUpperCase() + " · " + state + " · " + type;
            const flow = states.slice(0, 5);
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
        if (!new URLSearchParams(location.search).get("pedido")) {
          $("storefront").classList.remove("hide");
          $("fab").classList.remove("hide");
          $("floatWa").classList.remove("hide");
        }
      }
      function events() {
        $("cash").addEventListener("input", updateCashChange);
        document.addEventListener("change", (event) => {
          const key = event.target.dataset?.giftFlavor;
          if (!key) return;
          const item = cart.find((line) => line.k === key);
          const candidate = flavor(event.target.value);
          if (item && candidate && candidate.active !== false && !sold(candidate.n) &&
              (menu.dias[now().getDay()] || []).includes(candidate.n)) {
            item.giftFlavor = candidate.n;
            if (candidate.n !== item.sabores?.[0]) item.secondFlavor = candidate.n;
            else delete item.secondFlavor;
            item.adulto = !!(candidate.l || candidate.adulto || (item.sabores || []).some((name) => flavor(name)?.l || flavor(name)?.adulto));
            if (item.k.startsWith("g:")) {
              item.k = "g:" + item.sabores[0] + ":" + sizes.indexOf(item.s) + ":" + candidate.n;
              const duplicate = cart.find((line) => line !== item && line.k === item.k);
              if (duplicate) { duplicate.q += item.q; cart.splice(cart.indexOf(item), 1); }
            }
            draw();
          }
        });
        document.addEventListener("click", (event) => {
          const flavorButton = event.target.closest("[data-flavor]"),
            drinkButton = event.target.closest("[data-drink]"),
            comboButton = event.target.closest("[data-combo]"),
            quantityButton = event.target.closest("[data-change]");
          if (flavorButton) {
            const name = flavorButton.dataset.flavor, size = +flavorButton.dataset.size;
            if (plan().g === 2 && window.BarrioIceFeatures?.enabled(menu, "saboresDistintos2x1") !== false)
              openPromoPicker(name, size, flavorButton);
            else addFlavor(name, size, flavorButton);
          }
          if (drinkButton) addDrink(+drinkButton.dataset.drink, drinkButton);
          if (comboButton) addCombo(+comboButton.dataset.combo, comboButton);
          if (quantityButton && !$("send").disabled)
            change(quantityButton.dataset.change, quantityButton.dataset.d);
          if (event.target.closest("#halfLaunch")) showHalfPicker();
          if (event.target.closest("#halfAdd")) addHalfMix();
          if (event.target.closest("#halfClose")) closeHalfPicker();
          if (event.target.closest("#promoClose")) closePromoPicker();
          if (event.target.closest("#promoConfirm") && pendingPromo) {
            addFlavor(pendingPromo.n, pendingPromo.i, pendingPromo.source, $("promoGiftFlavor")?.value || pendingPromo.n);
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
        let id = new URLSearchParams(location.search).get("pedido");
        if (id) showTracking(id);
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
