"use strict";

const themeKey = "hesed-contract.theme";
const themeRoot = document.documentElement;
try {
  if (localStorage.getItem(themeKey) === "dark") themeRoot.dataset.theme = "dark";
} catch {
  // The current page can still switch themes when storage is unavailable.
}

document.addEventListener("DOMContentLoaded", () => {
  const settings = document.querySelector("#appearance");
  const theme = themeRoot.dataset.theme || "light";
  settings.querySelector(`input[value="${theme}"]`).checked = true;
  function selectTheme(event) {
    if (!event.target.matches('input[name="theme"]')) return;
    const value = event.target.value;
    themeRoot.dataset.theme = value;
    try {
      localStorage.setItem(themeKey,value);
    } catch {
      // Keep the selection for the current page.
    }
    if (settings.matches(":popover-open")) {
      settings.hidePopover();
      document.querySelector("#settings").focus();
    }
  }
  settings.addEventListener("click",selectTheme);
  settings.addEventListener("change",selectTheme);
});
