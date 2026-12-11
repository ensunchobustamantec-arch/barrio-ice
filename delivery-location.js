(() => {
  "use strict";
  const button = document.getElementById("useLocation");
  if (!button) return;
  const status = document.getElementById("locationStatus");
  const actions = document.getElementById("locationActions");
  const map = document.getElementById("locationMap");
  const delivery = document.getElementById("delivery");
  let coordinates = null;
  let request = 0;
  let busy = false;

  function show(message, error = false) {
    status.textContent = message;
    status.classList.toggle("location-error", error);
    button.disabled = busy;
    button.textContent = busy ? "Buscando ubicación…" : coordinates ? "Actualizar ubicación" : "Usar mi ubicación";
    actions.hidden = !coordinates;
  }
  function mapUrl() {
    const decimal = value => value.toFixed(8).replace(/\.?0+$/, "");
    return coordinates && delivery.value === "domicilio" && !window.BarrioOrderMode?.local
      ? "https://www.google.com/maps?q=" + decimal(coordinates.latitude) + "," + decimal(coordinates.longitude)
      : "";
  }
  function reset() {
    request++;
    busy = false;
    coordinates = null;
    map.removeAttribute("href");
    show("Comparte tu ubicación o escribe tu dirección abajo.");
  }
  button.addEventListener("click", () => {
    if (busy || delivery.value !== "domicilio" || window.BarrioOrderMode?.local) return;
    if (!window.isSecureContext) {
      show("La ubicación necesita una conexión segura HTTPS. Puedes escribir tu dirección.", true);
      return;
    }
    if (!navigator.geolocation) {
      show("Este navegador no ofrece ubicación. Escribe tu dirección y barrio.", true);
      return;
    }
    const ticket = ++request;
    // An update replaces the old location, including when the new request fails.
    coordinates = null;
    map.removeAttribute("href");
    busy = true;
    show("Buscando tu ubicación. Puedes seguir escribiendo la dirección.");
    const fail = (error) => {
      if (ticket !== request) return;
      busy = false;
      const messages = {
        1: "No diste permiso de ubicación. Puedes activarlo en el navegador o escribir tu dirección.",
        2: "No pudimos obtener tu ubicación. Revisa la ubicación del celular o escribe tu dirección.",
        3: "La ubicación tardó demasiado. Intenta otra vez o escribe tu dirección.",
      };
      show(messages[error?.code] || "No pudimos obtener la ubicación. Escribe tu dirección para continuar.", true);
    };
    try {
      navigator.geolocation.getCurrentPosition((position) => {
        if (ticket !== request || delivery.value !== "domicilio") return;
        const { latitude, longitude, accuracy } = position.coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
          fail({ code: 2 });
          return;
        }
        coordinates = { latitude, longitude };
        busy = false;
        map.href = mapUrl();
        const precision = Number.isFinite(accuracy) && accuracy > 100 ? " Es aproximada; añade una referencia para llegar mejor." : " Puedes añadir una referencia abajo.";
        show("Ubicación lista para compartir." + precision);
      }, fail, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    } catch {
      fail({ code: 1 });
    }
  });
  document.getElementById("removeLocation").addEventListener("click", reset);
  delivery.addEventListener("change", () => {
    if (delivery.value !== "domicilio") reset();
  });
  document.addEventListener("barrio:repeat-order", reset);
  document.addEventListener("barrio:cart-cleared", reset);
  window.addEventListener("pagehide", reset);
  // Deliberately kept out of customer, last order, storage and Firestore.
  window.BarrioDeliveryLocation = Object.freeze({ mapUrl, reset });
})();
