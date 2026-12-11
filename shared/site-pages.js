(() => {
  "use strict";

  const { clean } = window.BarrioShared;
  const tabs = [
    { id: "home", hash: "#inicio", label: "Home" },
    { id: "carta", hash: "#carta", label: "Carta" },
    { id: "sedes", hash: "#sedes", label: "Sedes" },
    { id: "eventos", hash: "#eventos", label: "Eventos" },
  ];
  const limits = { label: 28, name: 80, address: 180, hours: 220, phone: 32, url: 1200 };
  const text = (value, max) => typeof value === "string" ? clean(value, max) : "";

  function normalizeNavigation(value) {
    const remaining = new Map(tabs.map((tab) => [tab.id, tab]));
    const result = [];
    for (const entry of Array.isArray(value) ? value : []) {
      const tab = remaining.get(entry?.id);
      if (!tab) continue;
      result.push({
        ...tab,
        label: text(entry.label, limits.label) || tab.label,
        active: entry.active !== false,
      });
      remaining.delete(tab.id);
    }
    return result.concat(Array.from(remaining.values(), (tab) => ({ ...tab, active: true })));
  }

  function httpsUrl(value) {
    if (typeof value !== "string" || value.length > limits.url) return "";
    try {
      const url = new URL(value.trim());
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch {
      return "";
    }
  }

  function phoneNumber(value) {
    const input = typeof value === "string" ? value.trim() : "";
    const digits = input.replace(/\D/g, "");
    if (!/^\+?[\d ().-]+$/.test(input) || digits.length < 7 || digits.length > 15) return "";
    return (input.startsWith("+") ? "+" : "") + digits;
  }

  function whatsappNumber(value) {
    const phone = phoneNumber(value);
    if (/^\d{10}$/.test(phone)) return "57" + phone;
    if (/^\+?[1-9]\d{10,14}$/.test(phone)) return phone.replace(/^\+/, "");
    return "";
  }

  function normalizeLocations(value) {
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry) => {
      const name = text(entry?.name, limits.name);
      if (!name) return [];
      return [{
        id: /^[-\w]{1,64}$/.test(entry.id || "") ? entry.id : "",
        name,
        address: text(entry.address, limits.address),
        hours: text(entry.hours, limits.hours),
        phone: phoneNumber(entry.phone),
        whatsapp: whatsappNumber(entry.whatsapp),
        maps: httpsUrl(entry.maps),
        photo: httpsUrl(entry.photo),
        active: entry.active === true,
      }];
    });
  }

  function legacyLocation(menu) {
    const address = text(menu.direccion, limits.address);
    let maps = httpsUrl(menu.maps);
    if (maps) {
      const url = new URL(maps);
      let destination = url.searchParams.get("q") || url.searchParams.get("query") ||
        url.pathname.split("/").filter(Boolean).pop() || "";
      try { destination = decodeURIComponent(destination); } catch {}
      const key = destination.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/\s*[,+]\s*/g, " ").trim().toLowerCase();
      if (!key || /^(monteria(?: (?:cordoba|colombia))?(?: colombia)?|colombia|maps|search)$/.test(key)) maps = "";
    }
    if (!address && !maps) return null;
    return {
      id: "sede-principal", name: "Barrio Ice · Montería", address, hours: "", phone: "",
      whatsapp: whatsappNumber(menu.whatsapp), maps, photo: "", active: true,
    };
  }

  window.BarrioSitePages = Object.freeze({
    limits, normalizeNavigation, normalizeLocations, httpsUrl, phoneNumber, whatsappNumber, legacyLocation,
  });
})();
