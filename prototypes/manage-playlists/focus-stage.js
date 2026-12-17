import { brand, initialSelection, shows } from "./data.js";

const selected = new Set(initialSelection);
let saved = new Set(initialSelection);
let focusedId = shows[0].id;

function isDirty() {
  return (
    selected.size !== saved.size ||
    [...selected].some((id) => !saved.has(id))
  );
}

export function renderFocusStage() {
  const focused = shows.find((show) => show.id === focusedId) ?? shows[0];
  const included = selected.has(focused.id);

  return `
    <main class="tv-shell direction-stage">
      <header class="compact-header">
        ${brand()}
        <div>
          <h1>Choose what can play</h1>
          <p>Press a show to include or remove it.</p>
        </div>
        <span class="selection-pill">${selected.size} selected</span>
      </header>

      <section class="stage-layout">
        <article class="featured-show">
          <img src="${focused.image}" alt="" />
          <div class="featured-gradient"></div>
          <div class="featured-copy">
            <span class="status-chip ${included ? "included" : ""}">
              ${included ? "✓ Included" : "Not included"}
            </span>
            <h2>${focused.title}</h2>
            <p>${focused.description}</p>
          </div>
        </article>

        <div class="show-rail" aria-label="Available shows">
          ${shows
            .map(
              (show) => `
                <button
                  class="rail-item ${show.id === focused.id ? "is-focused" : ""}"
                  data-show="${show.id}"
                  aria-pressed="${selected.has(show.id)}"
                >
                  <img src="${show.image}" alt="" />
                  <span>
                    <strong>${show.title}</strong>
                    <small>${selected.has(show.id) ? "Included" : "Not included"}</small>
                  </span>
                  <b aria-hidden="true">${selected.has(show.id) ? "✓" : "+"}</b>
                </button>
              `,
            )
            .join("")}
        </div>
      </section>

      <footer class="stage-actions">
        <button class="button secondary" data-back>Back</button>
        <span class="save-state">${isDirty() ? "Unsaved changes" : "Up to date"}</span>
        <button class="button primary" data-save ${isDirty() ? "" : "disabled"}>
          Save changes
        </button>
      </footer>
      <div class="prototype-toast" role="status"></div>
    </main>
  `;
}

function paintFocus(stage, imageChanged) {
  const focused = shows.find((show) => show.id === focusedId) ?? shows[0];
  const included = selected.has(focused.id);
  const feature = stage.querySelector(".featured-show");
  const image = feature.querySelector("img");
  if (imageChanged && image.getAttribute("src") !== focused.image) {
    const src = focused.image;
    image.classList.add("is-incoming");
    const swap = () => {
      if (image.dataset.pending !== src) return;
      image.src = src;
      requestAnimationFrame(() => image.classList.remove("is-incoming"));
    };
    image.dataset.pending = src;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) swap();
    else {
      image.addEventListener("transitionend", swap, { once: true });
      setTimeout(swap, 180);
    }
  }
  const chip = feature.querySelector(".status-chip");
  chip.classList.toggle("included", included);
  chip.textContent = included ? "✓ Included" : "Not included";
  feature.querySelector("h2").textContent = focused.title;
  feature.querySelector(".featured-copy p").textContent = focused.description;

  stage.querySelectorAll("[data-show]").forEach((button) => {
    const id = button.dataset.show;
    const on = selected.has(id);
    button.classList.toggle("is-focused", id === focused.id);
    button.setAttribute("aria-pressed", String(on));
    button.querySelector("small").textContent = on ? "Included" : "Not included";
    button.querySelector("b").textContent = on ? "✓" : "+";
  });

  stage.querySelector(".selection-pill").textContent = `${selected.size} selected`;
  stage.querySelector(".save-state").textContent = isDirty()
    ? "Unsaved changes"
    : "Up to date";
  stage.querySelector("[data-save]").disabled = !isDirty();
}

export function mountFocusStage(stage, notify) {
  stage.querySelectorAll("[data-show]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.show;
      const changedShow = id !== focusedId;
      focusedId = id;
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      paintFocus(stage, changedShow);
    });
  });

  stage.querySelector("[data-save]")?.addEventListener("click", () => {
    saved = new Set(selected);
    paintFocus(stage, false);
    notify("Changes saved");
  });
}
