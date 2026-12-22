const { cp, mkdir, mkdtemp, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Arch, Platform, build } = require('electron-builder');
const sharp = require('sharp');
const { name, version } = require('./package.json');

const productName = 'Screenwriter Studio';
const electronVersion = '45.8.2';
const preview = process.argv.includes('--preview');
const output = path.join(__dirname, 'dist', 'windows');

function storeIdentity() {
  const identityName = process.env.STORE_IDENTITY_NAME;
  const publisher = process.env.STORE_PUBLISHER;
  const publisherDisplayName = process.env.STORE_PUBLISHER_DISPLAY_NAME;
  const displayName = process.env.STORE_DISPLAY_NAME || productName;
  const packageVersion = process.env.STORE_PACKAGE_VERSION || '1.0.0.0';

  if (!identityName || !publisher || !publisherDisplayName) {
    throw new Error('Set STORE_IDENTITY_NAME, STORE_PUBLISHER, and STORE_PUBLISHER_DISPLAY_NAME from Partner Center.');
  }
  const versionParts = packageVersion.split('.');
  if (!/^[1-9]\d*\.(0|[1-9]\d*)\.(0|[1-9]\d*)\.0$/.test(packageVersion)
      || versionParts.some((part) => Number(part) > 65535)) {
    throw new Error('Use a four-part Store version such as 1.0.0.0, with each part at most 65535.');
  }

  return { appx: { identityName, publisher, publisherDisplayName, displayName }, version: versionParts.slice(0, 3).join('.') };
}

async function writeBrandAssets(resources) {
  const appxAssets = path.join(resources, 'appx');
  await mkdir(appxAssets, { recursive: true });
  const images = [
    [path.join(resources, 'icon.png'), 256, 256],
    [path.join(appxAssets, 'StoreLogo.png'), 50, 50],
    [path.join(appxAssets, 'Square44x44Logo.png'), 44, 44],
    [path.join(appxAssets, 'Square150x150Logo.png'), 150, 150],
    [path.join(appxAssets, 'Wide310x150Logo.png'), 310, 150],
  ];

  await Promise.all(images.map(([destination, width, height]) => {
    const markSize = height * 0.86;
    const mark = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <g transform="translate(${(width - markSize) / 2} ${(height - markSize) / 2}) scale(${markSize / 100})">
        <rect width="100" height="100" rx="24" fill="#2563eb"/>
        <path d="M67 35c-4-6-10-9-18-9-10 0-17 6-17 13 0 17 36 7 36 25 0 8-7 14-19 14-8 0-15-3-20-9" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
      </g>
    </svg>`;
    return sharp(Buffer.from(mark)).png().toFile(destination);
  }));
}

async function buildWindows() {
  const identity = preview ? null : storeIdentity();
  if (!preview && process.platform !== 'win32') {
    throw new Error('Build the AppX on Windows or use the Windows Store GitHub workflow.');
  }

  const stage = await mkdtemp(path.join(os.tmpdir(), 'screenwriter-package-'));
  try {
    const appDir = path.join(stage, 'app');
    const resources = path.join(stage, 'resources');
    const renderer = path.join(appDir, 'dist');
    await mkdir(renderer, { recursive: true });
    await Promise.all([
      cp(path.join(__dirname, 'electron-main.cjs'), path.join(appDir, 'electron-main.cjs')),
      cp(path.join(__dirname, 'dist', 'index.html'), path.join(renderer, 'index.html')),
      cp(path.join(__dirname, 'dist', 'assets'), path.join(renderer, 'assets'), { recursive: true }),
      writeFile(path.join(appDir, 'package.json'), JSON.stringify({
        name,
        version: identity?.version ?? version,
        description: 'An offline screenplay editor with structured scenes, templates and local project storage.',
        author: { name: 'Paul Swann' },
        main: 'electron-main.cjs',
        private: true,
      })),
      writeBrandAssets(resources),
    ]);

    await build({
      projectDir: appDir,
      targets: Platform.WINDOWS.createTarget(preview ? 'dir' : 'appx', Arch.x64),
      publish: 'never',
      config: {
        appId: 'com.paulswann.screenwriterstudio',
        productName,
        electronVersion,
        directories: { buildResources: resources, output },
        win: {
          executableName: 'ScreenwriterStudio',
          signExecutable: false,
          // Cross-built previews skip Windows executable resource editing.
          signAndEditExecutable: process.platform === 'win32',
        },
        ...(identity && {
          appx: {
            ...identity.appx,
            applicationId: 'ScreenwriterStudio',
            artifactName: 'ScreenwriterStudio-${version}-${arch}.${ext}',
            capabilities: ['runFullTrust'],
            languages: ['en-GB', 'en-US'],
            minVersion: '10.0.19041.0',
            maxVersionTested: '10.0.26100.0',
          },
        }),
      },
    });
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

buildWindows().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
