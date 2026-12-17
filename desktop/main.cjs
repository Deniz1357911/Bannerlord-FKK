const { app, BrowserWindow, dialog } = require("electron");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");

let server;
let closing = false;

async function openApp() {
  const dataDirectory = app.getPath("userData");
  process.env.CAMPAIGN_DB =
    process.env.CAMPAIGN_DB || join(dataDirectory, "campaign.sqlite");
  process.env.CAMPAIGN_BACKUPS =
    process.env.CAMPAIGN_BACKUPS || join(dataDirectory, "backups");

  const serverModule = await import(
    pathToFileURL(join(app.getAppPath(), "scripts", "serve.mjs")).href
  );
  server = await serverModule.startServer({
    host: "0.0.0.0",
    port: Number(process.env.PORT || 3000),
    handleSignals: false,
  });

  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 960,
    minHeight: 640,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.once("ready-to-show", () => window.show());
  await window.loadURL(`http://127.0.0.1:${server.port}`);
}

app.whenReady().then(openApp).catch((error) => {
  dialog.showErrorBox(
    "Bannerlord FKK başlatılamadı",
    error instanceof Error ? error.message : String(error),
  );
  app.quit();
});

app.on("before-quit", (event) => {
  if (!server || closing) return;
  event.preventDefault();
  closing = true;
  server.close().finally(() => app.quit());
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
