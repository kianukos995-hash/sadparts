#!/usr/bin/env node
/**
 * After `next build` with output: 'standalone', copy static assets and prisma
 * into .next/standalone so electron-builder can ship one folder.
 */
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(root, ".next", "standalone");
const staticSrc = path.join(root, ".next", "static");
const publicSrc = path.join(root, "public");
const prismaSrc = path.join(root, "prisma");

if (!existsSync(standalone)) {
  console.error("Missing .next/standalone — run next build with output: 'standalone' first");
  process.exit(1);
}

// Strip pack artifacts that Next tracing sometimes pulls into standalone.
for (const junk of ["dist", "parts-soft-recon", "release", "backup", "data"]) {
  const p = path.join(standalone, junk);
  if (existsSync(p)) {
    rmSync(p, { recursive: true, force: true });
    console.log(`removed standalone/${junk}`);
  }
}

const staticDest = path.join(standalone, ".next", "static");
mkdirSync(path.dirname(staticDest), { recursive: true });
if (existsSync(staticSrc)) {
  if (existsSync(staticDest)) rmSync(staticDest, { recursive: true, force: true });
  cpSync(staticSrc, staticDest, { recursive: true });
  console.log("copied .next/static → standalone");
}

if (existsSync(publicSrc)) {
  const publicDest = path.join(standalone, "public");
  if (existsSync(publicDest)) rmSync(publicDest, { recursive: true, force: true });
  cpSync(publicSrc, publicDest, { recursive: true });
  console.log("copied public → standalone");
}

if (existsSync(prismaSrc)) {
  const prismaDest = path.join(standalone, "prisma");
  if (existsSync(prismaDest)) rmSync(prismaDest, { recursive: true, force: true });
  cpSync(prismaSrc, prismaDest, { recursive: true });
  console.log("copied prisma → standalone");
}

// exceljs is serverExternalPackages — ensure it is present for standalone
const exceljsSrc = path.join(root, "node_modules", "exceljs");
const exceljsDest = path.join(standalone, "node_modules", "exceljs");
if (existsSync(exceljsSrc) && !existsSync(exceljsDest)) {
  mkdirSync(path.dirname(exceljsDest), { recursive: true });
  cpSync(exceljsSrc, exceljsDest, { recursive: true });
  console.log("copied exceljs → standalone/node_modules");
}

console.log("prepare-electron: ok");
