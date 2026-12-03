import { hydrateRoot } from "react-dom/client";
import CatalogApp from "./catalog-app.jsx";

const root = document.querySelector("main[data-glisse-catalog]");
const source = document.getElementById("glisse-catalog-data");

if (root && source) {
  hydrateRoot(root, <CatalogApp entry={root.dataset.glisseCatalog} data={JSON.parse(source.textContent)} />);
}
