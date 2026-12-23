import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rcedit } from 'rcedit';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = packageJson.version;
const releaseDir = path.join(root, 'release');
const folderName = 'ScreenwriterStudio-win32-x64';
const outputDir = path.join(releaseDir, folderName);
const electronDist = path.join(root, 'node_modules', 'electron', 'dist');
const electronExe = path.join(electronDist, 'electron.exe');
const skipZip = process.argv.includes('--no-zip');

if (!fs.existsSync(electronExe)) {
  throw new Error('The Electron Windows runtime is missing. Run "npm rebuild electron" and try again.');
}

fs.rmSync(outputDir, { recursive: true, force: true });
fs.mkdirSync(releaseDir, { recursive: true });
fs.cpSync(electronDist, outputDir, { recursive: true });
const executablePath = path.join(outputDir, 'Screenwriter Studio.exe');
fs.renameSync(path.join(outputDir, 'electron.exe'), executablePath);
await rcedit(executablePath, {
  icon: path.join(root, 'build', 'icon.ico'),
  'file-version': `${version}.0`,
  'product-version': `${version}.0`,
  'version-string': {
    CompanyName: 'Paul Swann',
    FileDescription: 'Screenwriter Studio',
    InternalName: 'Screenwriter Studio',
    LegalCopyright: 'Copyright © 2026 Paul Swann',
    OriginalFilename: 'Screenwriter Studio.exe',
    ProductName: 'Screenwriter Studio',
  },
});

const appDir = path.join(outputDir, 'resources', 'app');
fs.mkdirSync(appDir, { recursive: true });
fs.cpSync(path.join(root, 'dist'), path.join(appDir, 'dist'), { recursive: true });
fs.cpSync(path.join(root, 'electron'), path.join(appDir, 'electron'), { recursive: true });
fs.mkdirSync(path.join(appDir, 'build'), { recursive: true });
fs.copyFileSync(path.join(root, 'build', 'icon.png'), path.join(appDir, 'build', 'icon.png'));
fs.writeFileSync(
  path.join(appDir, 'package.json'),
  JSON.stringify(
    {
      name: packageJson.name,
      productName: 'Screenwriter Studio',
      version,
      private: true,
      main: 'electron/main.cjs',
    },
    null,
    2,
  ) + '\n',
);

if (!skipZip) {
  const zipName = `screenwriter-studio-${version}-win32-x64-portable.zip`;
  const zipPath = path.join(releaseDir, zipName);
  fs.rmSync(zipPath, { force: true });

  const systemTar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  execFileSync(systemTar, ['-a', '-cf', zipPath, '-C', releaseDir, folderName], { stdio: 'inherit' });

  const zipBytes = fs.readFileSync(zipPath);
  const hash = crypto.createHash('sha256').update(zipBytes).digest('hex');
  const hashPath = `${zipPath}.sha256`;
  fs.writeFileSync(hashPath, `${hash}  ${zipName}\n`);

  console.log(`Created ${zipPath}`);
  console.log(`SHA256 ${hash}`);
  console.log(`Size ${(zipBytes.length / 1024 / 1024).toFixed(1)} MB`);
} else {
  console.log(`Created ${outputDir}`);
}
