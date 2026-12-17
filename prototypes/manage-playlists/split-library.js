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

export function renderSplitLibrary() {
  const focused = shows.find((show) => show.id === focusedId) ?? shows[0];
  const included = selected.has(focused.id);

  return `
    <main class="tv-shell direction-split">
      <header class="page-header split-heading">
        ${brand()}
        <span class="section-label">PARENT SETTINGS</span>
        <h1>Allowed shows</h1>
        <p>Review the library, then save when it looks right.</p>
      </header>

      <section class="split-layout">
        <div class="library-list" aria-label="Show library">
          ${shows
            .map(
              (show) => `
                <button
                  class="library-row ${show.id === focused.id ? "is-focused" : ""}"
                  data-focus-show="${show.id}"
                >
                  <span class="library-check ${selected.has(show.id) ? "included" : ""}">
                    ${selected.has(show.id) ? "✓" : ""}
                  </span>
                  <span>
                    <strong>${show.title}</strong>
                    <small>${selected.has(show.id) ? "Allowed to play" : "Not allowed"}</small>
                  </span>
                  <b aria-hidden="true">›</b>
                </button>
              `,
            )
            .join("")}
        </div>

        <article class="show-detail">
          <img src="${focused.image}" alt="" />
          <div class="detail-copy">
            <span class="eyebrow">SELECTED SHOW</span>
            <h2>${focused.title}</h2>
            <p>${focused.description}</p>
            <button class="button ${included ? "secondary" : "primary"} detail-toggle" data-detail-toggle>
              ${included ? "Remove from allowed shows" : "Add to allowed shows"}
            </button>
          </div>
        </article>
      </section>

      <footer class="split-footer">
        <button class="button secondary" data-back>Back</button>
        <div class="selection-copy">
          <strong>${selected.size} shows allowed</strong>
          <span>${isDirty() ? "Unsaved changes" : "Everything is saved"}</span>
        </div>
        <button class="button primary" data-save ${isDirty() ? "" : "disabled"}>
          Save changes
        </button>
      </footer>
      <div class="prototype-toast" role="status"></div>
    </main>
  `;
}

function paintSplit(stage, imageChanged) {
  const focused = shows.find((show) => show.id === focusedId) ?? shows[0];
  const included = selected.has(focused.id);
  const detail = stage.querySelector(".show-detail");
  const image = detail.querySelector("img");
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
  detail.querySelector("h2").textContent = focused.title;
  detail.querySelector(".detail-copy p").textContent = focused.description;
  const toggle = detail.querySelector("[data-detail-toggle]");
  toggle.classList.toggle("primary", !included);
  toggle.classList.toggle("secondary", included);
  toggle.textContent = included
    ? "Remove from allowed shows"
    : "Add to allowed shows";

  stage.querySelectorAll("[data-focus-show]").forEach((button) => {
    const id = button.dataset.focusShow;
    const on = selected.has(id);
    button.classList.toggle("is-focused", id === focused.id);
    const mark = button.querySelector(".library-check");
    mark.classList.toggle("included", on);
    mark.textContent = on ? "✓" : "";
    button.querySelector("small").textContent = on
      ? "Allowed to play"
      : "Not allowed";
  });

  const copy = stage.querySelector(".selection-copy");
  copy.querySelector("strong").textContent = `${selected.size} shows allowed`;
  copy.querySelector("span").textContent = isDirty()
    ? "Unsaved changes"
    : "Everything is saved";
  stage.querySelector("[data-save]").disabled = !isDirty();
}

export function mountSplitLibrary(stage, notify) {
  stage.querySelectorAll("[data-focus-show]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextId = button.dataset.focusShow;
      const changed = nextId !== focusedId;
      focusedId = nextId;
      paintSplit(stage, changed);
    });
  });

  stage.querySelector("[data-detail-toggle]").addEventListener("click", () => {
    if (selected.has(focusedId)) selected.delete(focusedId);
    else selected.add(focusedId);
    paintSplit(stage, false);
  });

  stage.querySelector("[data-save]")?.addEventListener("click", () => {
    saved = new Set(selected);
    paintSplit(stage, false);
    notify("Changes saved");
  });
}
