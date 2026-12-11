(() => {
  "use strict";
  const configuration = window.BarrioCampaigns;
  const section = document.getElementById("campaignSection");
  if (!configuration || !section) return;
  let renderedKey = "";
  function safeHref(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    if (/^#[a-zA-Z][\w-]*$/.test(value)) return value;
    try { const url = new URL(value, location.origin); return url.protocol === "https:" ? url.href : ""; } catch { return ""; }
  }
  document.addEventListener("barrio:render", event => {
    const data = event.detail.menu;
    const promo = plan();
    const entries = configuration.active(window.BarrioDailyPricing.dateKey(), promo.g === 2);
    const campaigns = promo.g === 2 ? [{ id: "current-promo", title: "El frío viene de a dos", description: data.promoBanner || "Tu 2x1 se aplica en el pedido. Elige granizados del mismo tamaño y precio.", ctaLabel: "Elegir mis sabores", ctaHref: "#sabores" }, ...entries] : entries;
    const key = JSON.stringify(campaigns);
    if (key !== renderedKey) {
      renderedKey = key;
      const cards = campaigns.map(entry => {
        const article = document.createElement("article");
        article.className = "campaign-card";
        const kicker = document.createElement("span"); kicker.className = "eyebrow";
        kicker.textContent = entry.id === "current-promo" ? "Promo seleccionada" : "Novedades del barrio";
        const title = document.createElement("h3"); title.textContent = entry.title;
        const description = document.createElement("p"); description.textContent = entry.description || "";
        article.append(kicker, title, description);
        const image = safeHref(entry.image);
        if (image && !image.startsWith("#")) {
          const img = new Image(); img.src = image; img.alt = entry.title; img.loading = "lazy"; img.decoding = "async"; img.width = 640; img.height = 400;
          article.prepend(img);
        }
        const href = safeHref(entry.ctaHref);
        if (href) {
          const link = document.createElement("a"); link.className = "secondary"; link.href = href; link.textContent = entry.ctaLabel || "Ver más";
          if (!href.startsWith("#")) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
          article.append(link);
        }
        return article;
      });
      document.getElementById("campaignCards").replaceChildren(...cards);
    }
    section.hidden = !campaigns.length;
    document.getElementById("brandStoryTitle").textContent = configuration.BUSINESS.storyTitle;
    document.getElementById("brandStoryCopy").textContent = configuration.BUSINESS.story;
    const address = data.direccion || configuration.BUSINESS.address;
    document.getElementById("businessAddress").textContent = address;
    document.getElementById("businessAddress").hidden = !address;
    const day = now().getDay();
    const hours = data.horario?.[day] || data.horario?.[days[day]] || data.horario || {};
    const node = document.getElementById("businessHours");
    const time = value => /^\d{1,2}:\d{2}$/.test(String(value || "")) ? value : "";
    const opens = time(hours.abre || hours.open), closes = time(hours.cierra || hours.close);
    node.textContent = hours.abierto === false || hours.cerrado === true ? "Hoy no hay atención programada." : opens && closes ? "Horario programado de hoy: " + opens + " – " + closes : "";
    node.hidden = !node.textContent;
  });
})();
