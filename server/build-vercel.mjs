import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const ROOT = process.cwd();
const DIST_DIR = path.resolve(ROOT, 'dist');
const OUTPUT_DIR = path.resolve(ROOT, '.vercel', 'output');
const STATIC_DIR = path.resolve(OUTPUT_DIR, 'static');
const FUNC_DIR = path.resolve(OUTPUT_DIR, 'functions', 'api', 'index.func');

async function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist/ directory not found. Run `vite build` first.');
  }

  fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(STATIC_DIR, { recursive: true });
  fs.mkdirSync(FUNC_DIR, { recursive: true });

  // 1. Copy Vite static build output
  fs.cpSync(DIST_DIR, STATIC_DIR, { recursive: true, force: true });

  // 2. Bundle Express Vercel handler + all runtime dependencies into a single
  //    self-contained CommonJS file (zero node_modules copy / ESM interop issues).
  await build({
    entryPoints: [path.resolve(ROOT, 'server', 'vercel.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    outfile: path.join(FUNC_DIR, 'index.js'),
    external: ['fsevents', 'pg-native'],
    footer: {
      js: 'if (module.exports && typeof module.exports.default === "function") { module.exports = module.exports.default; }',
    },
  });

  // 3. Explicit CommonJS package marker & Vercel function config
  fs.writeFileSync(
    path.join(FUNC_DIR, 'package.json'),
    JSON.stringify({ type: 'commonjs' }, null, 2) + '\n',
    'utf8'
  );

  fs.writeFileSync(
    path.join(FUNC_DIR, '.vc-config.json'),
    JSON.stringify(
      {
        runtime: 'nodejs22.x',
        handler: 'index.js',
        launcherType: 'Nodejs',
        shouldAddHelpers: false,
        maxDuration: 10,
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  // 4. Write Build Output API v3 routing config
  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'config.json'),
    JSON.stringify(
      {
        version: 3,
        routes: [
          { src: '^/api(?:/(.*))?$', dest: '/api/index' },
          { handle: 'filesystem' },
          { src: '^/(.*)$', dest: '/index.html' },
        ],
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  const stats = fs.statSync(path.join(FUNC_DIR, 'index.js'));
  console.log(
    `Built self-contained Vercel Output API v3 bundle (.vercel/output), function size: ${(stats.size / 1024 / 1024).toFixed(2)} MB.`
  );
}

main().catch((err) => {
  console.error('Vercel build failed:', err);
  process.exit(1);
});
