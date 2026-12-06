// scripts/theme.js
const STORAGE_KEY = "theme";

function currentTheme() {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function updateButton(btn, theme) {
  const next = theme === "light" ? "dark" : "light";
  btn.textContent = theme === "light" ? "Dark mode" : "Light mode";
  btn.setAttribute("aria-label", `Switch to ${next} theme`);
  btn.setAttribute("aria-pressed", String(theme === "light"));
}

/** Wire #themeToggle to flip data-theme on <html> and persist the choice */
export function initThemeToggle() {
  const btn = document.getElementById("themeToggle");
  if (!btn) return;
  updateButton(btn, currentTheme());
  btn.addEventListener("click", () => {
    const theme = currentTheme() === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(STORAGE_KEY, theme); } catch (e) {}
    updateButton(btn, theme);
  });
}
