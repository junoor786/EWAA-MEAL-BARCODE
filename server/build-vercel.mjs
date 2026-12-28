import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const DIST_DIR = path.resolve(ROOT, 'dist');
const OUTPUT_DIR = path.resolve(ROOT, '.vercel', 'output');
const STATIC_DIR = path.resolve(OUTPUT_DIR, 'static');
const FUNC_DIR = path.resolve(OUTPUT_DIR, 'functions', 'api', 'index.func');
const FUNC_NODE_MODULES = path.resolve(FUNC_DIR, 'node_modules');

function resolvePackageDir(pkgName, fromDir) {
  try {
    const pkgJsonPath = require.resolve(`${pkgName}/package.json`, { paths: [fromDir, ROOT] });
    return path.dirname(pkgJsonPath);
  } catch {
    const candidate = path.resolve(ROOT, 'node_modules', pkgName);
    if (fs.existsSync(path.join(candidate, 'package.json'))) {
      return candidate;
    }
    return null;
  }
}

function copyRuntimeDependencies(rootPackages) {
  const copied = new Set();
  const queue = rootPackages.map((name) => ({ name, fromDir: ROOT }));

  while (queue.length > 0) {
    const { name, fromDir } = queue.shift();
    if (copied.has(name)) continue;

    const srcDir = resolvePackageDir(name, fromDir);
    if (!srcDir) {
      continue;
    }

    const realSrcDir = fs.realpathSync(srcDir);
    const destDir = path.resolve(FUNC_NODE_MODULES, name);
    fs.mkdirSync(path.dirname(destDir), { recursive: true });
    fs.cpSync(realSrcDir, destDir, {
      recursive: true,
      dereference: true,
      filter: (entry) => {
        const base = path.basename(entry);
        return base !== '.git' && base !== '.cache';
      },
    });
    copied.add(name);

    const pkgJsonPath = path.join(realSrcDir, 'package.json');
    if (fs.existsSync(pkgJsonPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
      const deps = {
        ...(pkg.dependencies || {}),
        ...(pkg.optionalDependencies || {}),
      };
      for (const depName of Object.keys(deps)) {
        if (!copied.has(depName)) {
          queue.push({ name: depName, fromDir: realSrcDir });
        }
      }
    }
  }

  return copied.size;
}

async function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist/ directory not found. Run `vite build` first.');
  }

  fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(STATIC_DIR, { recursive: true });
  fs.mkdirSync(FUNC_DIR, { recursive: true });

  // 1. Copy Vite static build output
  fs.cpSync(DIST_DIR, STATIC_DIR, { recursive: true, force: true });

  // 2. Bundle Express Vercel handler into a single self-contained ESM function
  await build({
    entryPoints: [path.resolve(ROOT, 'server', 'vercel.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    packages: 'external',
    outfile: path.join(FUNC_DIR, 'index.mjs'),
  });

  // 3. Function package.json & Vercel config
  fs.writeFileSync(
    path.join(FUNC_DIR, 'package.json'),
    JSON.stringify({ type: 'module' }, null, 2) + '\n',
    'utf8'
  );

  fs.writeFileSync(
    path.join(FUNC_DIR, '.vc-config.json'),
    JSON.stringify(
      {
        runtime: 'nodejs22.x',
        handler: 'index.mjs',
        launcherType: 'Nodejs',
        shouldAddHelpers: false,
        maxDuration: 10,
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  // 4. Copy production dependencies used by the server bundle
  const count = copyRuntimeDependencies(['express', 'dotenv']);

  // 5. Write Build Output API v3 routing config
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

  console.log(`Built Vercel Output API v3 bundle (.vercel/output) with ${count} runtime packages.`);
}

main().catch((err) => {
  console.error('Vercel build failed:', err);
  process.exit(1);
});
