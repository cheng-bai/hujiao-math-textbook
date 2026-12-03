import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import CatalogApp from "./catalog-app.jsx";

const pages = JSON.parse(readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(pages.map(({ entry, data }) => renderToString(<CatalogApp entry={entry} data={data} />))));
