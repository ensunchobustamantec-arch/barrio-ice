(() => {
  "use strict";
  const configuration = window.BarrioCampaigns;
  const $ = (id) => document.getElementById(id);
  const section = $("campaignSection"), dialog = $("campaignDetails");
  const dateLabel = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const today = () => window.BarrioDailyPricing.dateKey();
  let renderedKey = "";
  let selectedId = "", trigger;

  function readDates(entry) {
    const first = new Date(entry.startsOn + "T00:00:00Z"), last = new Date(entry.endsOn + "T00:00:00Z");
    if (entry.startsOn === entry.endsOn) return dateLabel.format(first);
    return dateLabel.formatRange?.(first, last) || dateLabel.format(first) + " – " + dateLabel.format(last);
  }

  function action(entry, views) {
    if (!entry.ctaHref) return null;
    const view = configuration.actionView(entry.ctaHref);
    if (view && !views.has(view)) return null;
    const link = document.createElement("a");
    link.className = "secondary";
    link.href = entry.ctaHref;
    link.textContent = entry.ctaLabel;
    if (new URL(link.href).origin !== location.origin) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    return link;
  }

  function content(entry, views, detail = false) {
    const card = document.createElement(detail ? "div" : "article");
    card.className = "campaign-card";
    const event = entry.type !== undefined;
    if (event) card.classList.add("campaign-event");
    const body = document.createElement("div");
    body.className = "campaign-card-body";
    const kicker = document.createElement("span");
    kicker.className = "eyebrow";
    kicker.textContent = event ? configuration.TYPES[entry.type] : "Promo seleccionada";
    const title = document.createElement(detail ? "h2" : "h3");
    title.textContent = entry.title;
    if (detail) title.id = "campaignDetailsTitle";
    body.append(kicker, title);
    if (event) {
      const dates = document.createElement("p");
      dates.className = "campaign-dates";
      dates.textContent = readDates(entry);
      body.append(dates);
    }
    const description = document.createElement("p");
    description.className = "campaign-copy";
    description.textContent = entry.description;
    body.append(description);
    if (entry.image) {
      const image = new Image(640, 400);
      image.alt = "";
      image.loading = detail ? "eager" : "lazy";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => image.remove(), { once: true });
      image.src = entry.image;
      card.append(image);
    }
    const link = action(entry, views);
    if (event && !detail) {
      const actions = document.createElement("div");
      actions.className = "campaign-actions";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary";
      button.textContent = "Ver detalles";
      button.setAttribute("aria-label", "Ver detalles de " + entry.title);
      button.setAttribute("aria-haspopup", "dialog");
      button.onclick = () => {
        trigger = button;
        selectedId = entry.id;
        $("campaignDetailsContent").replaceChildren(content(entry, views, true));
        dialog.showModal();
      };
      if (link) actions.append(link);
      actions.append(button);
      body.append(actions);
    } else if (link) body.append(link);
    card.append(body);
    return card;
  }

  $("closeCampaignDetails").onclick = () => dialog.close();
  dialog.addEventListener("click", (event) => { if (event.target.closest("a[href]")) dialog.close(); });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    selectedId = "";
    if (trigger?.isConnected && trigger.getClientRects().length) trigger.focus({ preventScroll: true });
  });
  addEventListener("hashchange", () => { if (dialog.open) dialog.close(); });

  document.addEventListener("barrio:render", (event) => {
    const { menu: data } = event.detail;
    const date = today(), promoActive = window.BarrioDailyPricing.getDayPromo(date, data) === "2x1";
    const views = new Set(window.BarrioSitePages.normalizeNavigation(data.siteNavigation).filter((tab) => tab.active).map((tab) => tab.id));
    const entries = views.has("eventos") ? configuration.active(date, promoActive, data.campaigns) : [];
    const featured = entries.filter((entry) => entry.featured);
    const currentPromo = promoActive && views.has("carta") ? {
      id: "current-promo",
      title: "El frío viene de a dos",
      description: data.promoBanner || "Tu 2x1 se aplica en el pedido. Elige granizados del mismo tamaño y precio.",
      ctaLabel: "Elegir mis sabores",
      ctaHref: "#sabores",
    } : null;
    const key = JSON.stringify([currentPromo, entries, [...views]]);
    if (key !== renderedKey) {
      renderedKey = key;
      if (dialog.open) {
        const selection = entries.find((entry) => entry.id === selectedId);
        if (selection) $("campaignDetailsContent").replaceChildren(content(selection, views, true));
        else dialog.close();
      }
      $("campaignCards").replaceChildren(...(currentPromo ? [content(currentPromo, views)] : []));
      $("eventCards").replaceChildren(...entries.map((entry) => content(entry, views)));
      $("featuredCampaignCards").replaceChildren(...featured.map((entry) => content(entry, views)));
    }
    section.hidden = !currentPromo;
    $("featuredCampaigns").hidden = !featured.length;
    $("eventsEmpty").hidden = entries.length > 0;
    $("brandStoryTitle").textContent = configuration.BUSINESS.storyTitle;
    $("brandStoryCopy").textContent = configuration.BUSINESS.story;
    const day = now().getDay();
    const hours = data.horario?.[day] || data.horario?.[days[day]] || data.horario || {};
    const node = $("businessHours");
    const time = value => /^\d{1,2}:\d{2}$/.test(String(value || "")) ? value : "";
    const opens = time(hours.abre || hours.open), closes = time(hours.cierra || hours.close);
    node.textContent = hours.abierto === false || hours.cerrado === true ? "Hoy no hay atención programada." : opens && closes ? "Horario programado de hoy: " + opens + " – " + closes : "";
    node.hidden = !node.textContent;
  });
})();
