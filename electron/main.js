const { app, BrowserWindow, shell } = require("electron");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const http = require("http");

const PORT = 4587;

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) {
    return {};
  }

  const env = {};

  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    env[key] = value;
  }

  return env;
}

function getPaths() {
  if (!app.isPackaged) {
    return {
      standaloneDir: path.join(__dirname, "..", ".next", "standalone"),
      envFile: path.join(__dirname, "..", ".env.local"),
    };
  }

  return {
    standaloneDir: path.join(process.resourcesPath, "standalone"),
    envFile: path.join(process.resourcesPath, "app.env"),
  };
}

function waitForServer(url, maxAttempts = 120) {
  return new Promise((resolve, reject) => {
    let attempts = 0;

    const check = () => {
      attempts += 1;

      const request = http.get(url, (response) => {
        response.resume();
        resolve();
      });

      request.on("error", () => {
        if (attempts >= maxAttempts) {
          reject(new Error("Next.js server failed to start."));
          return;
        }

        setTimeout(check, 500);
      });
    };

    check();
  });
}

let serverProcess = null;
let mainWindow = null;

async function startServer() {
  const { standaloneDir, envFile } = getPaths();
  const serverPath = path.join(standaloneDir, "server.js");

  if (!fs.existsSync(serverPath)) {
    throw new Error(
      "Next.js standalone server not found. Run: npm run electron:prepare",
    );
  }

  const fileEnv = loadEnvFile(envFile);

  if (!fileEnv.NEXT_PUBLIC_SUPABASE_URL || !fileEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error(
      "Missing Supabase settings. Ensure .env.local exists before building the desktop app.",
    );
  }

  serverProcess = spawn(process.execPath, [serverPath], {
    cwd: standaloneDir,
    env: {
      ...process.env,
      ...fileEnv,
      ELECTRON_RUN_AS_NODE: "1",
      PORT: String(PORT),
      HOSTNAME: "127.0.0.1",
      NODE_ENV: "production",
    },
    stdio: "pipe",
  });

  serverProcess.stdout?.on("data", (chunk) => {
    console.log(String(chunk));
  });

  serverProcess.stderr?.on("data", (chunk) => {
    console.error(String(chunk));
  });

  serverProcess.on("error", (error) => {
    console.error("Failed to start Next.js server:", error);
  });

  await waitForServer(`http://127.0.0.1:${PORT}`);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: "منطقة الأتارب الطبية",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${PORT}`);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function stopServer() {
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill();
    serverProcess = null;
  }
}

app.whenReady().then(async () => {
  try {
    await startServer();
    createWindow();
  } catch (error) {
    console.error(error);
    app.quit();
  }
});

app.on("window-all-closed", () => {
  stopServer();
  app.quit();
});

app.on("before-quit", () => {
  stopServer();
});
