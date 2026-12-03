import Portal from "./portal.jsx";
import Volume from "./volume.jsx";

export default function CatalogApp({ entry, data }) {
  return entry === "portal" ? <Portal catalog={data} /> : <Volume volume={data} />;
}
