// Bundles each Lambda handler into one ESM file for infra/template.yaml.
import { rm } from "node:fs/promises";
import { build } from "esbuild";

await rm(new URL("./dist", import.meta.url), { recursive: true, force: true });

for (const name of ["api", "evaluate", "voice"]) {
  await build({
    entryPoints: [`src/handlers/${name}.ts`],
    outfile: `dist/${name}/index.mjs`,
    bundle: true,
    platform: "node",
    target: "node22",
    format: "esm",
    minify: true,
    legalComments: "none",
    // Some bundled CommonJS dependencies call require() for Node built-ins.
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    logLevel: "info",
  });
}
