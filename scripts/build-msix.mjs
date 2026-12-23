import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = path.join(root, 'release');
const portableDir = path.join(releaseDir, 'ScreenwriterStudio-win32-x64');
const stagingDir = path.join(releaseDir, 'msix-staging');
const testIdentity = process.argv.includes('--test-identity');

function argumentValue(name) {
  const prefix = `--${name}=`;
  const inline = process.argv.find((argument) => argument.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function xmlEscape(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function requiredValue(argumentName, environmentName, testValue) {
  const value = argumentValue(argumentName) || process.env[environmentName] || (testIdentity ? testValue : '');
  if (!value) {
    throw new Error(
      `Missing ${environmentName}. Provide --${argumentName} or set ${environmentName}. ` +
        'Use the exact value from Partner Center > Product management > Product identity.',
    );
  }
  return value;
}

function findSdkTool(fileName, environmentName) {
  const candidates = [];
  if (process.env[environmentName]) candidates.push(process.env[environmentName]);
  const bundledRoot = path.join(root, '.build-tools', 'Microsoft.Windows.SDK.BuildTools', 'bin');
  if (fs.existsSync(bundledRoot)) {
    for (const version of fs.readdirSync(bundledRoot).sort().reverse()) {
      candidates.push(path.join(bundledRoot, version, 'x64', fileName));
    }
  }
  candidates.push(
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Windows Kits', '10', 'bin', '10.0.22621.0', 'x64', fileName),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Windows Kits', '10', 'bin', '10.0.19041.0', 'x64', fileName),
  );
  const tool = candidates.find((candidate) => fs.existsSync(candidate));
  if (!tool) throw new Error(`${fileName} was not found. Set ${environmentName} or restore .build-tools/Microsoft.Windows.SDK.BuildTools.`);
  return tool;
}

function run(tool, args, cwd = root) {
  const result = spawnSync(tool, args, { cwd, stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${path.basename(tool)} failed with exit code ${result.status}`);
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function linkDirectory(source, destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      linkDirectory(sourcePath, destinationPath);
    } else if (entry.isFile()) {
      fs.linkSync(sourcePath, destinationPath);
    }
  }
}

function packageMembers(packagePath) {
  const systemTar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  const result = spawnSync(systemTar, ['-tf', packagePath], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Unable to inspect MSIX contents: ${result.stderr}`);
  return new Set(result.stdout.split(/\r?\n/).filter(Boolean));
}

function streamSha256FromPackage(packagePath, memberName) {
  const systemTar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const child = spawn(systemTar, ['-xOf', packagePath, memberName], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stdout.on('data', (chunk) => hash.update(chunk));
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(hash.digest('hex'));
      else reject(new Error(`Unable to read ${memberName} from the MSIX: ${stderr}`));
    });
  });
}

if (!fs.existsSync(path.join(portableDir, 'Screenwriter Studio.exe'))) {
  throw new Error('Portable Win32 output is missing. Run "npm run dist:win" before building the MSIX package.');
}

const identityName = requiredValue('identity-name', 'MSIX_IDENTITY_NAME', 'ScreenwriterStudio.Test');
const publisher = requiredValue('publisher', 'MSIX_PUBLISHER', 'CN=ScreenwriterStudioTest');
const publisherDisplayName = requiredValue('publisher-display-name', 'MSIX_PUBLISHER_DISPLAY_NAME', 'Screenwriter Studio Test');
const displayName = requiredValue('display-name', 'MSIX_DISPLAY_NAME', 'Screenwriter Studio Test');
const version = argumentValue('version') || process.env.MSIX_VERSION || '1.0.0.0';
const versionParts = version.split('.').map(Number);
if (
  versionParts.length !== 4 ||
  versionParts.some((part) => !Number.isInteger(part) || part < 0 || part > 65535) ||
  versionParts[0] === 0 ||
  versionParts[3] !== 0
) {
  throw new Error('MSIX version must use Major.Minor.Build.0, with a nonzero major version and revision zero.');
}

const makeAppx = findSdkTool('makeappx.exe', 'MAKEAPPX');
const makePri = findSdkTool('makepri.exe', 'MAKEPRI');

fs.rmSync(stagingDir, { recursive: true, force: true });
fs.mkdirSync(stagingDir, { recursive: true });
linkDirectory(portableDir, stagingDir);
fs.renameSync(path.join(stagingDir, 'Screenwriter Studio.exe'), path.join(stagingDir, 'ScreenwriterStudio.exe'));
fs.cpSync(path.join(root, 'msix-assets'), path.join(stagingDir, 'Assets'), { recursive: true });

const manifest = `<?xml version="1.0" encoding="utf-8"?>
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:uap10="http://schemas.microsoft.com/appx/manifest/uap/windows10/10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap uap10 rescap">
  <Identity Name="${xmlEscape(identityName)}" Version="${version}" Publisher="${xmlEscape(publisher)}" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>${xmlEscape(displayName)}</DisplayName>
    <PublisherDisplayName>${xmlEscape(publisherDisplayName)}</PublisherDisplayName>
    <Description>Local-first professional screenwriting workspace.</Description>
    <Logo>Assets\\StoreLogo.png</Logo>
  </Properties>
  <Resources>
    <Resource Language="en-US" />
  </Resources>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.22621.0" />
  </Dependencies>
  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
  </Capabilities>
  <Applications>
    <Application Id="ScreenwriterStudio" Executable="ScreenwriterStudio.exe" uap10:RuntimeBehavior="packagedClassicApp" uap10:TrustLevel="mediumIL">
      <uap:VisualElements
        DisplayName="${xmlEscape(displayName)}"
        Description="Local-first professional screenwriting workspace."
        Square150x150Logo="Assets\\Square150x150Logo.png"
        Square44x44Logo="Assets\\Square44x44Logo.png"
        BackgroundColor="#172554">
        <uap:DefaultTile
          Square71x71Logo="Assets\\Square71x71Logo.png"
          Square310x310Logo="Assets\\Square310x310Logo.png"
          Wide310x150Logo="Assets\\Wide310x150Logo.png" />
      </uap:VisualElements>
    </Application>
  </Applications>
</Package>
`;
fs.writeFileSync(path.join(stagingDir, 'AppxManifest.xml'), manifest, 'utf8');

const priConfig = path.join(stagingDir, 'priconfig.xml');
const priFile = path.join(stagingDir, 'resources.pri');
run(makePri, ['createconfig', '/cf', priConfig, '/dq', 'en-US', '/pv', '10.0.0', '/o']);
run(makePri, ['new', '/pr', stagingDir, '/cf', priConfig, '/mn', path.join(stagingDir, 'AppxManifest.xml'), '/of', priFile, '/o']);
fs.rmSync(priConfig, { force: true });

const packageName = `${testIdentity ? 'ScreenwriterStudio.Test' : 'ScreenwriterStudio'}_${version}_x64.msix`;
const packagePath = path.join(releaseDir, packageName);
fs.rmSync(packagePath, { force: true });
run(makeAppx, ['pack', '/v', '/o', '/h', 'SHA256', '/d', stagingDir, '/p', packagePath]);

const stagedExeHash = sha256(path.join(stagingDir, 'ScreenwriterStudio.exe'));
const members = packageMembers(packagePath);
for (const requiredMember of ['AppxManifest.xml', 'resources.pri', 'ScreenwriterStudio.exe']) {
  if (!members.has(requiredMember)) throw new Error(`MSIX verification failed: ${requiredMember} is missing.`);
}
const packagedExeHash = await streamSha256FromPackage(packagePath, 'ScreenwriterStudio.exe');
if (stagedExeHash !== packagedExeHash) throw new Error('MSIX verification failed: executable hash changed during packaging.');

const packageHash = sha256(packagePath);
fs.writeFileSync(`${packagePath}.sha256`, `${packageHash}  ${packageName}\n`);
const receipt = {
  packageName,
  packagePath,
  sha256: packageHash,
  identityName,
  publisher,
  publisherDisplayName,
  displayName,
  version,
  architecture: 'x64',
  unsigned: true,
  testIdentity,
  executableSha256: stagedExeHash,
};
fs.writeFileSync(path.join(releaseDir, `${packageName}.receipt.json`), JSON.stringify(receipt, null, 2) + '\n');

console.log(`Created ${packagePath}`);
console.log(`SHA256 ${packageHash}`);
console.log(`Size ${(fs.statSync(packagePath).size / 1024 / 1024).toFixed(1)} MB`);
