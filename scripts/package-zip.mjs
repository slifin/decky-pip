import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const outDir = path.join(rootDir, "out");
const stagingParent = path.join(outDir, "stage");
const pluginFolderName = "decky-pip";
const stagingDir = path.join(stagingParent, pluginFolderName);
const zipPath = path.join(outDir, `${pluginFolderName}.zip`);

const requiredFiles = [
    "dist/index.js",
    "package.json",
    "plugin.json",
    "README.md",
    "LICENSE",
];

for (const relPath of requiredFiles) {
    const absPath = path.join(rootDir, relPath);
    if (!fs.existsSync(absPath)) {
        throw new Error(`Missing required file for packaging: ${relPath}`);
    }
}

fs.rmSync(stagingParent, { recursive: true, force: true });
fs.rmSync(zipPath, { force: true });
fs.mkdirSync(path.join(stagingDir, "dist"), { recursive: true });

for (const relPath of requiredFiles) {
    fs.copyFileSync(path.join(rootDir, relPath), path.join(stagingDir, relPath));
}

execFileSync("zip", ["-rq", zipPath, pluginFolderName], { cwd: stagingParent });
fs.rmSync(stagingParent, { recursive: true, force: true });

console.log(`Packaged Decky plugin zip at: ${zipPath}`);
