import { cp, mkdir, readdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const fromRoot = (path) => fileURLToPath(new URL(path, root));
const assets = fromRoot('public/assets/');

await mkdir(assets, { recursive: true });
await cp(fromRoot('preview/assets/'), assets, { recursive: true });

const themeAssets = await readdir(fromRoot('theme/assets/'));
const ambiAssets = themeAssets.filter((name) => /^ambi[.-]/.test(name));
await Promise.all([
  ...ambiAssets.map((name) => cp(fromRoot('theme/assets/' + name), fromRoot('public/assets/' + name))),
  cp(fromRoot('preview/preview.js'), fromRoot('public/assets/preview.js')),
  build({
    entryPoints: [fromRoot('preview/vercel-metrics.js')],
    outfile: fromRoot('public/assets/ambi-vercel-metrics.js'),
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2020',
    define: { 'process.env.NODE_ENV': '"production"' },
    minify: true,
  }),
]);
