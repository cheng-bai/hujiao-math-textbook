import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const root = dirname(fileURLToPath(import.meta.url));
const [output] = process.argv.slice(2);
const glisse = await readFile(require.resolve("glisse/styles.css"), "utf8");
const theme = await readFile(join(root, "src", "theme.css"), "utf8");
const packages = ["glisse", "react", "react-dom", "scheduler"];
const notices = await Promise.all(packages.map(async (name) => {
  const metadata = require(`${name}/package.json`);
  const license = await readFile(join(dirname(require.resolve(`${name}/package.json`)), "LICENSE"), "utf8");
  return `${name} ${metadata.version}\n${license.trim()}`;
}));

const common = {
  absWorkingDir: root,
  bundle: true,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "inline",
  logLevel: "warning",
};

await Promise.all(["portal", "volume"].map(async (entry) => {
  const screen = await readFile(join(root, "src", `${entry}.css`), "utf8");
  await writeFile(join(output, `${entry}.css`), `${glisse}\n${theme}\n${screen}\n`);
}));
await Promise.all([
  build({ ...common, entryPoints: ["src/hydrate.jsx"], outfile: join(output, "catalog.js"),
    platform: "browser", format: "iife", target: "es2020", minify: true }),
  build({ ...common, entryPoints: ["src/render.jsx"], outfile: join(output, "render.cjs"),
    platform: "node", target: "node24" }),
]);

await writeFile(join(output, "THIRD-PARTY-LICENSES.txt"), `${notices.join("\n\n")}\n`);
