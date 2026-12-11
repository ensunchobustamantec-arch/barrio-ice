(() => {
  "use strict";
  const sheet = document.getElementById("sheet");
  const dialog = document.getElementById("clearCartDialog");
  if (!sheet || !dialog) return;
  document.getElementById("clearCart").addEventListener("click", () => {
    if (cart.length && !document.getElementById("send").disabled) {
      dialog.returnValue = "";
      dialog.showModal();
    }
  });
  dialog.addEventListener("close", () => {
    if (dialog.returnValue !== "clear" || document.getElementById("send").disabled) return;
    cart = [];
    document.dispatchEvent(new Event("barrio:draw-request"));
    document.dispatchEvent(new Event("barrio:cart-cleared"));
    document.dispatchEvent(new Event("barrio:cart-close-request"));
    document.getElementById("checkoutError").textContent = "";
    toast("Pedido vaciado. Elige algo frío para empezar de nuevo.");
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove]");
    if (!button || document.getElementById("send").disabled) return;
    const key = button.dataset.remove;
    const index = cart.findIndex(item => item.k === key);
    cart = cart.filter(item => item.k !== key);
    document.dispatchEvent(new Event("barrio:draw-request"));
    const next = sheet.querySelectorAll("[data-remove]");
    (next[Math.min(Math.max(index, 0), next.length - 1)] || document.getElementById("close")).focus();
  });
  document.addEventListener("barrio:draw", () => {
    document.getElementById("fab").hidden = !cart.length;
    document.documentElement.classList.toggle("has-cart", cart.length > 0);
    document.getElementById("clearCart").hidden = !cart.length;
    document.getElementById("deliveryTotalNote").hidden = document.getElementById("delivery").value !== "domicilio";
  });
  sheet.addEventListener("focusin", event => {
    if (!event.target.matches("input,select,textarea") || !matchMedia("(pointer: coarse)").matches) return;
    setTimeout(() => {
      if (document.activeElement === event.target) event.target.scrollIntoView({ block: "center", behavior: "auto" });
    }, 250);
  });
  if (window.visualViewport) {
    const resize = () => {
      const viewport = window.visualViewport;
      const open = sheet.classList.contains("open");
      sheet.style.maxHeight = open ? Math.max(160, viewport.height - 12) + "px" : "";
      sheet.style.bottom = open ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + "px" : "";
    };
    window.visualViewport.addEventListener("resize", resize);
    window.visualViewport.addEventListener("scroll", resize);
  }
})();
