// Module hooks so plain Node can import the game's TypeScript sim directly.
//  - resolve: the sim uses extensionless relative imports ('./pathfinding', '../data/missions'),
//    so try '<spec>.ts' and '<spec>/index.ts' when the bare specifier doesn't resolve.
//  - load: Node's native type stripping handles the sim as-is; set BENCH_TRANSPILE=1 to
//    transpile with the repo's `typescript` package instead (for syntax stripping can't handle,
//    e.g. enums or parameter properties).
import { registerHooks, createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RELATIVE = /^\.{1,2}\//;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (RELATIVE.test(specifier) && context.parentURL?.startsWith('file:')) {
      const base = new URL(specifier, context.parentURL);
      const path = fileURLToPath(base);
      if (!existsSync(path) || !/\.[cm]?[jt]s$/.test(path)) {
        for (const candidate of [`${path}.ts`, `${path}/index.ts`]) {
          if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load: process.env.BENCH_TRANSPILE
    ? (url, context, nextLoad) => {
        if (!url.endsWith('.ts')) return nextLoad(url, context);
        const ts = createRequire(import.meta.url)('typescript');
        const out = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 },
          fileName: fileURLToPath(url),
        });
        return { format: 'module', source: out.outputText, shortCircuit: true };
      }
    : undefined,
});
