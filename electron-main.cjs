const { app, BrowserWindow, Menu, net, protocol, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const scheme = 'screenwriter';
const appUrl = `${scheme}://studio/`;
const rendererPath = path.join(__dirname, 'dist');

protocol.registerSchemesAsPrivileged([
  { scheme, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

async function serveRenderer(request) {
  const url = new URL(request.url);
  if (url.host !== 'studio' || request.method !== 'GET') {
    return new Response(null, { status: 404 });
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return new Response(null, { status: 400 });
  }

  // Vite serves the production bundle from /assets. Restrict file reads to it.
  if (pathname !== '/' && !/^\/assets\/[a-z0-9_.-]+$/i.test(pathname)) {
    return new Response(null, { status: 404 });
  }

  const filePath = path.join(rendererPath, pathname === '/' ? 'index.html' : pathname.slice(1));
  return net.fetch(pathToFileURL(filePath).href);
}

async function openStudio() {
  const window = new BrowserWindow({
    width: 1440,
    height: 950,
    minWidth: 768,
    minHeight: 580,
    show: false,
    backgroundColor: '#111827',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(({ url }) => (
    url === 'about:blank' ? { action: 'allow' } : { action: 'deny' }
  ));
  window.once('ready-to-show', () => window.show());
  await window.loadURL(appUrl);
}

app.whenReady().then(async () => {
  protocol.handle(scheme, serveRenderer);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  Menu.setApplicationMenu(null);
  await openStudio();
}).catch((error) => {
  console.error('Screenwriter Studio could not start:', error);
  app.exit(1);
});

app.on('window-all-closed', () => app.quit());
