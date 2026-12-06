// scripts/main.js
import { loadIndex }  from "./data.js";
import { renderVendorList, renderTopicFilters } from "./ui.js";
import { initThemeToggle } from "./theme.js";

const FAV_KEY = "favourites";

let allVendors = [];
let query = "";
let showFavs = false;
const activeTopics = new Set();
const favourites = loadFavourites();

window.addEventListener("DOMContentLoaded", async () => {
  initThemeToggle();
  try {
    const index = await loadIndex();
    allVendors = index.vendors; // Use .vendors property
    window.allVendors = allVendors;
    update();
  } catch (err) {
    document.getElementById("vendorResults").textContent = err.message;
    return;
  }

  document.getElementById("searchBox")
          .addEventListener("input", handleSearch);
});

/** Filter vendors by keyword against vendorName and topics */
function handleSearch(e) {
  query = e.target.value.trim().toLowerCase();
  update();
}

/** Vendors matching the search query AND all active topics AND (optionally) favourites */
function filterVendors() {
  return allVendors.filter(v =>
    (!query ||
      v.vendorName.toLowerCase().includes(query) ||
      v.topics.some(t => t.toLowerCase().includes(query))) &&
    [...activeTopics].every(t => v.topics.includes(t)) &&
    (!showFavs || favourites.has(v.vendorName)));
}

/** Re-render the filter bar and the vendor list */
function update() {
  const focusSel = focusedControlSelector();
  renderTopicFilters(allVendors, activeTopics, toggleTopic, showFavs, toggleFavFilter);
  renderVendorList(filterVendors(), { favourites, onFavToggle: toggleFavourite });
  if (focusSel) document.querySelector(focusSel)?.focus();
}

/** Selector for the focused filter chip or star, so focus survives a re-render */
function focusedControlSelector() {
  const el = document.activeElement;
  if (!el || !el.dataset) return null;
  if (el.dataset.topic) return `#topicFilters [data-topic="${CSS.escape(el.dataset.topic)}"]`;
  if (el.classList.contains("fav-filter")) return "#topicFilters .fav-filter";
  if (el.dataset.vendor) return `.fav-btn[data-vendor="${CSS.escape(el.dataset.vendor)}"]`;
  return null;
}

function toggleTopic(topic) {
  if (activeTopics.has(topic)) activeTopics.delete(topic);
  else activeTopics.add(topic);
  update();
}

function toggleFavFilter() {
  showFavs = !showFavs;
  update();
}

function toggleFavourite(vendorName) {
  if (favourites.has(vendorName)) favourites.delete(vendorName);
  else favourites.add(vendorName);
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify([...favourites]));
  } catch { /* storage unavailable */ }
  update();
}

function loadFavourites() {
  try {
    const arr = JSON.parse(localStorage.getItem(FAV_KEY));
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}
