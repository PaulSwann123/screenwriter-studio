import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const toolsRoot = path.join(root, '.build-tools');
const extractDir = path.join(toolsRoot, 'Microsoft.Windows.SDK.BuildTools');
const nupkgPath = path.join(toolsRoot, 'windows-sdk-buildtools.nupkg');
const sdkVersion = '10.0.22621.0';
const packageUrl = `https://www.nuget.org/api/v2/package/Microsoft.Windows.SDK.BuildTools/${sdkVersion}`;
const expectedSha256 = '333109862e342aa04c217c91ebb2d550d8a5decdcb0a7e8b83f115623c830e0b';
const requiredTools = [
  path.join(extractDir, 'bin', sdkVersion, 'x64', 'makeappx.exe'),
  path.join(extractDir, 'bin', sdkVersion, 'x64', 'makepri.exe'),
];

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

if (requiredTools.every((tool) => fs.existsSync(tool))) {
  console.log('MSIX packaging tools are already available.');
  process.exit(0);
}

fs.mkdirSync(toolsRoot, { recursive: true });

if (!fs.existsSync(nupkgPath) || sha256(nupkgPath) !== expectedSha256) {
  console.log(`Downloading Microsoft.Windows.SDK.BuildTools ${sdkVersion}...`);
  const response = await fetch(packageUrl);
  if (!response.ok) throw new Error(`Unable to download Windows SDK BuildTools: HTTP ${response.status}`);
  fs.writeFileSync(nupkgPath, Buffer.from(await response.arrayBuffer()));
}

const actualSha256 = sha256(nupkgPath);
if (actualSha256 !== expectedSha256) {
  fs.rmSync(nupkgPath, { force: true });
  throw new Error(`Windows SDK BuildTools hash mismatch: expected ${expectedSha256}, received ${actualSha256}`);
}

fs.rmSync(extractDir, { recursive: true, force: true });
fs.mkdirSync(extractDir, { recursive: true });
const systemTar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
execFileSync(systemTar, ['-xf', nupkgPath, '-C', extractDir], { stdio: 'inherit' });

for (const tool of requiredTools) {
  if (!fs.existsSync(tool)) throw new Error(`Windows SDK BuildTools extraction did not produce ${tool}`);
}

console.log('MSIX packaging tools are ready.');
