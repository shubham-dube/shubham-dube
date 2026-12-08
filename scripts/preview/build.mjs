/**
 * Builds the home page as a standalone static bundle (no Next server), for
 * sharing a preview link. The page is the same SiliconHome component the site
 * renders; only next/link is swapped for a plain anchor.
 *
 *   node scripts/preview/build.mjs [outdir]
 */
import { build } from 'esbuild';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.resolve(process.argv[2] ?? path.join(root, 'preview'));
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

await build({
  entryPoints: { app: path.join(root, 'scripts/preview/entry.tsx') },
  bundle: true,
  splitting: true,
  format: 'esm',
  outdir: out,
  minify: true,
  sourcemap: false,
  target: 'es2020',
  jsx: 'automatic',
  tsconfig: path.join(root, 'tsconfig.json'),
  alias: { 'next/link': path.join(root, 'scripts/preview/link-shim.tsx') },
  define: { 'process.env.NODE_ENV': '"production"' },
  chunkNames: 'chunks/[name]-[hash]',
  logLevel: 'warning',
});

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Shubham Dubey — Founder & Software Engineer</title>
<meta name="claude:search" content="A cinematic 3D developer portfolio that follows one request from a tap on a phone through servers, a network route of past jobs, a data centre where each rack is a project, a stack of skills, and back to the phone as the contact screen. Dark, engineer-styled text with leader lines into the scene.">
<meta name="description" content="Co-founder of CrediTouch and software engineer. A portfolio you open like a processor.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&family=Geist+Mono:wght@400;500;600&family=Instrument+Serif&display=swap">
<link rel="stylesheet" href="./app.css">
<style>
  :root { --ff-serif: 'Instrument Serif'; --ff-sans: 'Geist'; --ff-mono: 'Geist Mono'; }
  *, *::before, *::after { box-sizing: border-box; }
  * { margin: 0; }
  html, body { background: #050608; }
  body { -webkit-font-smoothing: antialiased; overflow-x: clip; }
  img, svg, canvas { display: block; max-width: 100%; }
</style>
</head>
<body>
<div id="root"></div>
<script type="module" src="./app.js"></script>
</body>
</html>
`;
await writeFile(path.join(out, 'index.html'), html);
// images the page loads at run time, such as the portrait on the phone
await cp(path.join(root, 'public', 'images'), path.join(out, 'images'), { recursive: true });
console.log(`preview written to ${path.relative(root, out) || out}`);
