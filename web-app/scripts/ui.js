// scripts/ui.js
import { loadSnippet } from "./data.js";

const resultsEl  = document.getElementById("vendorResults");
const snippetEl  = document.getElementById("snippetView");
const filtersEl  = document.getElementById("topicFilters");
let activeVendor = null;
let lastList = [];
let lastOptions = {};

/** Render one chip per unique topic plus a "Favourites" chip */
export function renderTopicFilters(vendors, activeTopics, onToggle, showFavs, onFavToggle) {
  filtersEl.textContent = "";
  const topics = [...new Set(vendors.flatMap(v => v.topics))].sort();

  topics.forEach(t => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip" + (activeTopics.has(t) ? " active" : "");
    chip.dataset.topic = t;
    chip.setAttribute("aria-pressed", String(activeTopics.has(t)));
    chip.textContent = t;
    chip.onclick = () => onToggle(t);
    filtersEl.appendChild(chip);
  });

  const fav = document.createElement("button");
  fav.type = "button";
  fav.className = "chip fav-filter" + (showFavs ? " active" : "");
  fav.setAttribute("aria-pressed", String(showFavs));
  fav.textContent = "★ Favourites";
  fav.onclick = () => onFavToggle();
  filtersEl.appendChild(fav);
}

/** Render vendor cards from an array of metadata objects */
export function renderVendorList(arr, options = {}) {
  lastList = arr;
  lastOptions = options;
  const { favourites = new Set(), onFavToggle } = options;
  resultsEl.textContent = "";
  if (!arr.length) {
    resultsEl.textContent = "No matches found.";
    snippetEl.textContent = "";
    activeVendor = null;
    return;
  }

  arr.forEach(v => {
    const card = document.createElement("div");
    card.className = "vendor-card" + (activeVendor && activeVendor.vendorName === v.vendorName ? " active" : "");
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `View ${v.vendorName} snippet`);
    card.onclick = () => showSnippet(v);
    card.onkeydown = e => { if (e.key === "Enter" || e.key === " ") showSnippet(v); };

    // Title and language
    const title = document.createElement("span");
    title.className = "vendor-title";
    title.textContent = v.vendorName;
    const lang = document.createElement("span");
    lang.className = "vendor-lang";
    lang.textContent = v.language;
    title.appendChild(lang);

    // Favourite toggle
    const isFav = favourites.has(v.vendorName);
    const favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.className = "fav-btn";
    favBtn.dataset.vendor = v.vendorName;
    favBtn.setAttribute("aria-pressed", String(isFav));
    favBtn.setAttribute("aria-label", `${isFav ? "Remove" : "Add"} ${v.vendorName} ${isFav ? "from" : "to"} favourites`);
    favBtn.textContent = isFav ? "★" : "☆";
    favBtn.onclick = e => {
      e.stopPropagation();
      if (onFavToggle) onFavToggle(v.vendorName);
    };
    favBtn.onkeydown = e => e.stopPropagation();

    const head = document.createElement("div");
    head.className = "vendor-head";
    head.appendChild(title);
    head.appendChild(favBtn);
    card.appendChild(head);

    // Topic chips
    const chips = document.createElement("div");
    v.topics.forEach(t => {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = t;
      chips.appendChild(chip);
    });
    card.appendChild(chips);

    resultsEl.appendChild(card);
  });
}

/** Load, convert, and display a snippet with loading state */
async function showSnippet(vendorMeta) {
  activeVendor = vendorMeta;
  renderVendorList(lastList, lastOptions); // re-render to highlight
  snippetEl.innerHTML = '<div class="loading-msg">Loading…</div>';
  try {
    const md = await loadSnippet(vendorMeta.snippetPath);
    snippetEl.innerHTML = marked.parse(md);
    addCopyButtons(snippetEl);
  } catch (err) {
    snippetEl.innerHTML = `<div class="error-msg">${err.message}</div>`;
  }
}

/** Wrap each <pre> in a .code-block with a copy-to-clipboard button */
function addCopyButtons(container) {
  container.querySelectorAll("pre").forEach(pre => {
    const wrapper = document.createElement("div");
    wrapper.className = "code-block";
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.textContent = "Copy";
    btn.setAttribute("aria-label", "Copy code to clipboard");
    let resetTimer;
    btn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(pre.innerText);
        btn.textContent = "Copied!";
        btn.classList.add("copied");
      } catch {
        btn.textContent = "Failed";
      }
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        btn.textContent = "Copy";
        btn.classList.remove("copied");
      }, 1500);
    };
    wrapper.appendChild(btn);
  });
}
