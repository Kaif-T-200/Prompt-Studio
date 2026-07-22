import { execSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";

// Builds a distribution ZIP from the extension root.
// Cross-platform: uses PowerShell Compress-Archive on Windows, `zip` on macOS/Linux.
const root = process.cwd();
const dist = join(root, "dist");
const out = join(dist, "prompt-improver.zip");

const include = [
  "manifest.json",
  "background.js",
  "content.js",
  "rewrite.js",
  "utils.js",
  "sites.js",
  "prompts.js",
  "popup.html",
  "popup.js",
  "styles.css",
  "providers",
  "icons",
];

if (existsSync(dist)) rmSync(dist, { recursive: true });
mkdirSync(dist, { recursive: true });

const tmp = join(dist, "_pkg");
mkdirSync(tmp, { recursive: true });

for (const item of include) {
  const src = join(root, item);
  if (!existsSync(src)) continue;
  cpSync(src, join(tmp, item), { recursive: true });
}

if (process.platform === "win32") {
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${join(
      tmp,
      "*"
    )}' -DestinationPath '${out}' -Force"`,
    { stdio: "inherit" }
  );
} else {
  execSync(`cd "${tmp}" && zip -r -q "${out}" .`, { stdio: "inherit" });
}

rmSync(tmp, { recursive: true });
console.log(`Packaged ${out}`);
