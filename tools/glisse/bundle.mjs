import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const root = dirname(fileURLToPath(import.meta.url));
const [output, ...entries] = process.argv.slice(2);
const glisse = await readFile(require.resolve("glisse/styles.css"), "utf8");
const theme = await readFile(join(root, "src", "theme.css"), "utf8");
const packages = ["glisse", "react", "react-dom", "scheduler"];
const notices = await Promise.all(packages.map(async (name) => {
  const metadata = require(`${name}/package.json`);
  const license = await readFile(join(dirname(require.resolve(`${name}/package.json`)), "LICENSE"), "utf8");
  return `${name} ${metadata.version}\n${license.trim()}`;
}));

await Promise.all(entries.map(async (entry) => {
  const screen = await readFile(join(root, "src", `${entry}.css`), "utf8");
  await writeFile(join(output, `${entry}.css`), `${glisse}\n${theme}\n${screen}\n`);
  await build({
    absWorkingDir: root,
    entryPoints: [`src/${entry}.jsx`],
    outfile: join(output, `${entry}.js`),
    bundle: true,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
    target: "es2020",
    define: { "process.env.NODE_ENV": '"production"' },
    minify: true,
    legalComments: "inline",
    logLevel: "warning",
  });
}));

await writeFile(join(output, "THIRD-PARTY-LICENSES.txt"), `${notices.join("\n\n")}\n`);
