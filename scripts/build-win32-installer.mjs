import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = packageJson.version;
const localAppData = process.env.LOCALAPPDATA || '';
const candidates = [
  process.env.ISCC,
  path.join(root, '.build-tools', 'InnoSetup7', 'ISCC.exe'),
  'C:\\Program Files\\Inno Setup 7\\ISCC.exe',
  'C:\\Program Files (x86)\\Inno Setup 7\\ISCC.exe',
  localAppData ? path.join(localAppData, 'Programs', 'Inno Setup 7', 'ISCC.exe') : '',
  'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
].filter(Boolean);

const iscc = candidates.find((candidate) => fs.existsSync(candidate));
if (!iscc) {
  throw new Error('Inno Setup ISCC.exe was not found. Install Inno Setup 7 or set the ISCC environment variable.');
}

const scriptPath = path.join(root, 'installer', 'win32.iss');
const result = spawnSync(
  iscc,
  [`--define=MyAppVersion=${version}`, '-qp', scriptPath],
  { cwd: root, stdio: 'inherit', windowsHide: true },
);

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const installerName = `screenwriter-studio-${version}-win32-x64-setup.exe`;
const installerPath = path.join(root, 'release', installerName);
if (!fs.existsSync(installerPath)) {
  throw new Error(`Expected installer was not created: ${installerPath}`);
}

const installerBytes = fs.readFileSync(installerPath);
const hash = crypto.createHash('sha256').update(installerBytes).digest('hex');
fs.writeFileSync(`${installerPath}.sha256`, `${hash}  ${installerName}\n`);
console.log(`Created ${installerPath}`);
console.log(`SHA256 ${hash}`);
console.log(`Size ${(installerBytes.length / 1024 / 1024).toFixed(1)} MB`);
