export const shows = [
  {
    id: "little-bear",
    title: "Little Bear",
    description: "Little Bear | All Episodes",
    image: "https://i.ytimg.com/vi/nCkvQ10y_Zo/mqdefault.jpg",
  },
  {
    id: "big-blue-house",
    title: "Bear in the Big Blue House",
    description: "Shapes, Sounds & Colors with Bear",
    image: "https://i.ytimg.com/vi/A1SaFUKjnqA/mqdefault.jpg",
  },
  {
    id: "franklin",
    title: "Franklin the Turtle",
    description: "Franklin the Turtle — full episodes",
    image: "https://i.ytimg.com/vi/MXPccUSEHJY/mqdefault.jpg",
  },
  {
    id: "alphabet",
    title: "All About The Alphabet",
    description: "Noodle & Pals alphabet songs",
    image: "https://i.ytimg.com/vi/Wk3K9PLtNUQ/mqdefault.jpg",
  },
  {
    id: "nursery-rhymes",
    title: "Nursery Rhymes Compilation",
    description: "Itsy Bitsy Spider + more kids songs",
    image: "https://i.ytimg.com/vi/5gZOYKHXwyQ/mqdefault.jpg",
  },
];

export const initialSelection = ["little-bear", "big-blue-house", "franklin"];

export function brand() {
  return `
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">▶</span>
      <strong>LittlePlay</strong>
    </div>
  `;
}

export function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
