import { brand, initialSelection, shows } from "./data.js";

const selected = new Set(initialSelection);
let saved = new Set(initialSelection);

function isDirty() {
  return (
    selected.size !== saved.size ||
    [...selected].some((id) => !saved.has(id))
  );
}

export function renderCatalogGrid() {
  return `
    <main class="tv-shell direction-grid">
      <header class="page-header">
        ${brand()}
        <span class="section-label">PARENT SETTINGS</span>
        <h1>Manage playlists</h1>
        <p>Choose the shows that can play during a watch window.</p>
      </header>

      <section class="catalog-grid" aria-label="Available shows">
        ${shows
          .map(
            (show) => `
              <button
                class="poster-card ${selected.has(show.id) ? "is-selected" : ""}"
                data-toggle="${show.id}"
                aria-pressed="${selected.has(show.id)}"
              >
                <span class="poster-frame">
                  <img src="${show.image}" alt="" />
                  <span class="check" aria-hidden="true">✓</span>
                </span>
                <strong>${show.title}</strong>
                <span>${show.description}</span>
              </button>
            `,
          )
          .join("")}
      </section>

      <footer class="action-dock">
        <button class="button secondary" data-back>Back</button>
        <div class="selection-copy" aria-live="polite">
          <strong>${selected.size} of ${shows.length} shows selected</strong>
          <span>${isDirty() ? "Unsaved changes" : "No changes yet"}</span>
        </div>
        <button class="button primary" data-save ${isDirty() ? "" : "disabled"}>
          Save changes
        </button>
      </footer>
      <div class="prototype-toast" role="status"></div>
    </main>
  `;
}

function paintCatalog(stage, poppedId) {
  stage.querySelectorAll("[data-toggle]").forEach((button) => {
    const id = button.dataset.toggle;
    const on = selected.has(id);
    button.classList.toggle("is-selected", on);
    button.setAttribute("aria-pressed", String(on));
    const check = button.querySelector(".check");
    if (on && id === poppedId) {
      check.classList.remove("is-pop");
      void check.offsetWidth;
      check.classList.add("is-pop");
    }
  });
  const copy = stage.querySelector(".selection-copy");
  copy.querySelector("strong").textContent =
    `${selected.size} of ${shows.length} shows selected`;
  copy.querySelector("span").textContent = isDirty()
    ? "Unsaved changes"
    : "No changes yet";
  stage.querySelector("[data-save]").disabled = !isDirty();
}

export function mountCatalogGrid(stage, notify) {
  stage.querySelectorAll("[data-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.toggle;
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      paintCatalog(stage, selected.has(id) ? id : null);
    });
  });

  stage.querySelector("[data-save]")?.addEventListener("click", () => {
    saved = new Set(selected);
    paintCatalog(stage);
    notify("Changes saved");
  });
}
