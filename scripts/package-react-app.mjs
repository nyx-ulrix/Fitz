/**
 * Packages Fitz as a standalone React + Vite app zip for download.
 * Output: public/fitz-react-app.zip
 *
 * Usage: node scripts/package-react-app.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const archiver = require("archiver");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const publicDir = path.join(root, "public");
const outFile = path.join(publicDir, "fitz-react-app.zip");

const INCLUDE = [
  "src",
  "server",
  "api",
  "supabase",
  "index.html",
  "package.json",
  "package-lock.json",
  "vite.config.ts",
  "tsconfig.json",
  "tsconfig.server.json",
  "vercel.json",
  "README.md",
  ".env.example",
  ".gitignore",
];

const SKIP_DIR_NAMES = new Set([
  "node_modules",
  "dist",
  ".git",
  ".vercel",
  "graphify-out",
  "terminals",
]);

function shouldSkip(relPosix) {
  if (relPosix === "public/fitz-react-app.zip") return true;
  if (relPosix === ".env" || relPosix.endsWith("/.env")) return true;
  if (relPosix.endsWith(".env.local")) return true;
  const parts = relPosix.split("/");
  return parts.some((part) => SKIP_DIR_NAMES.has(part));
}

function collectFiles(absDir, relBase = "") {
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const abs = path.join(absDir, entry.name);
    if (shouldSkip(rel.replace(/\\/g, "/"))) continue;
    if (entry.isDirectory()) {
      files.push(...collectFiles(abs, rel));
    } else if (entry.isFile()) {
      files.push({ abs, rel: rel.replace(/\\/g, "/") });
    }
  }
  return files;
}

async function main() {
  fs.mkdirSync(publicDir, { recursive: true });
  if (fs.existsSync(outFile)) fs.unlinkSync(outFile);

  const output = fs.createWriteStream(outFile);
  const archive = archiver("zip", { zlib: { level: 9 } });

  const done = new Promise((resolve, reject) => {
    output.on("close", resolve);
    archive.on("error", reject);
  });

  archive.pipe(output);

  // README for people who unzip the download
  archive.append(
    `# Fitz — React application

This zip is a full React + Vite + Hono source package for Fitz.

## Quick start

\`\`\`bash
npm install
cp .env.example .env
# Add your Gemini, Agnes, and Supabase keys
npm run dev
\`\`\`

- Web: http://localhost:5173
- API: http://localhost:3001

See README.md for full documentation.
`,
    { name: "GETTING_STARTED.md" },
  );

  for (const item of INCLUDE) {
    const abs = path.join(root, item);
    if (!fs.existsSync(abs)) continue;
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      for (const file of collectFiles(abs, item)) {
        archive.file(file.abs, { name: file.rel });
      }
    } else {
      archive.file(abs, { name: item.replace(/\\/g, "/") });
    }
  }

  // Include other public assets except the zip itself
  const publicAbs = path.join(root, "public");
  if (fs.existsSync(publicAbs)) {
    for (const file of collectFiles(publicAbs, "public")) {
      if (file.rel === "public/fitz-react-app.zip") continue;
      archive.file(file.abs, { name: file.rel });
    }
  }

  await archive.finalize();
  await done;

  const sizeMb = (fs.statSync(outFile).size / (1024 * 1024)).toFixed(2);
  console.log(`Created ${outFile} (${sizeMb} MB)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
