const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const standaloneDir = path.join(root, ".next", "standalone");
const staticSrc = path.join(root, ".next", "static");
const staticDest = path.join(standaloneDir, ".next", "static");
const publicSrc = path.join(root, "public");
const publicDest = path.join(standaloneDir, "public");
const envSrc = path.join(root, ".env.local");
const envDest = path.join(root, "electron", "app.env");

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn(`Skip missing path: ${src}`);
    return;
  }

  fs.mkdirSync(dest, { recursive: true });

  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyRecursive(srcPath, destPath);
      continue;
    }

    fs.copyFileSync(srcPath, destPath);
  }
}

if (!fs.existsSync(standaloneDir)) {
  console.error("Missing .next/standalone. Run `npm run build` first.");
  process.exit(1);
}

if (!fs.existsSync(envSrc)) {
  console.error("Missing .env.local. Add Supabase keys before building the desktop app.");
  process.exit(1);
}

copyRecursive(staticSrc, staticDest);
copyRecursive(publicSrc, publicDest);
fs.mkdirSync(path.dirname(envDest), { recursive: true });
fs.copyFileSync(envSrc, envDest);

console.log("Electron standalone bundle prepared.");
