const { app, BrowserWindow, dialog, ipcMain, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const http = require('http');
const { startServer } = require('./server.cjs');

let mainWindow = null;
const API_PORT = 4321;

// Single instance lock: prevent duplicate ghost processes
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function checkServerReady(port, retries = 20) {
  return new Promise((resolve) => {
    let attempt = 0;
    const interval = setInterval(() => {
      attempt++;
      const req = http.get(`http://localhost:${port}/api/data`, (res) => {
        clearInterval(interval);
        resolve(true);
      });
      req.on('error', () => {
        if (attempt >= retries) {
          clearInterval(interval);
          resolve(false);
        }
      });
      req.setTimeout(300, () => req.destroy());
    }, 150);
  });
}

async function createWindow() {
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 920,
    minWidth: 1080,
    minHeight: 720,
    title: 'Shrisaimotor AutoStation — Shop Operating System',
    icon: iconPath,
    show: true,
    autoHideMenuBar: true,
    backgroundColor: '#09090b',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // Ensure window is shown and focused
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  // Load from local server (which serves dist and API)
  const appUrl = `http://localhost:${API_PORT}`;
  try {
    await checkServerReady(API_PORT, 25);
    await mainWindow.loadURL(appUrl);
  } catch (e) {
    console.log('Falling back to direct dist/index.html file:', e.message);
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    mainWindow.loadFile(indexPath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  ipcMain.removeHandler('dialog:open-pdf');
  ipcMain.handle('dialog:open-pdf', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Supplier Price List (PDF, Excel, CSV)',
      filters: [{ name: 'Price Lists (PDF, Excel, CSV)', extensions: ['pdf', 'xlsx', 'xls', 'csv'] }],
      properties: ['openFile']
    });
    if (!result.canceled && result.filePaths.length > 0) {
      return result.filePaths[0];
    }
    return null;
  });

  ipcMain.removeHandler('dialog:save-file');
  ipcMain.handle('dialog:save-file', async (event, defaultName) => {
    if (!mainWindow) return null;
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Price List Export',
      defaultPath: defaultName || 'Selling_Price_List.xlsx',
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
    });
    if (!result.canceled) {
      return result.filePath;
    }
    return null;
  });

  ipcMain.removeHandler('dialog:select-folder');
  ipcMain.handle('dialog:select-folder', async (event, defaultPath) => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Backup Mirror Folder (OneDrive, Drive, or USB)',
      defaultPath: defaultPath || undefined,
      properties: ['openDirectory', 'createDirectory']
    });
    if (!result.canceled && result.filePaths.length > 0) {
      return result.filePaths[0];
    }
    return null;
  });

  ipcMain.removeHandler('shell:show-item');
  ipcMain.handle('shell:show-item', async (event, fullPath) => {
    if (fullPath) {
      shell.showItemInFolder(fullPath);
    }
  });

  ipcMain.removeHandler('update:launch-installer');
  ipcMain.handle('update:launch-installer', async (event, installerPath) => {
    if (!installerPath || !fs.existsSync(installerPath)) {
      return { success: false, error: 'Downloaded installer file not found.' };
    }
    const openErr = await shell.openPath(installerPath);
    if (openErr) {
      return { success: false, error: openErr };
    }
    // Quit Electron cleanly after spawning installer so NSIS can replace app files smoothly without touching %APPDATA% data
    setTimeout(() => {
      app.quit();
    }, 900);
    return { success: true };
  });

  ipcMain.removeHandler('print:preview-pdf');
  ipcMain.handle('print:preview-pdf', async (event, docTitle) => {
    if (!mainWindow) return { success: false, error: 'Window unavailable' };
    try {
      const pdfBuffer = await mainWindow.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        preferCSSPageSize: true,
        scale: 1,
        margins: { top: 0.2, bottom: 0.2, left: 0.2, right: 0.2 }
      });

      const safeTitle = String(docTitle || 'Print_Preview').replace(/[^a-zA-Z0-9_\-\s]/g, '').trim() || 'Print_Preview';
      const tmpPdfPath = path.join(os.tmpdir(), `${safeTitle.replace(/\s+/g, '_')}_${Date.now()}.pdf`);
      fs.writeFileSync(tmpPdfPath, pdfBuffer);

      const previewWin = new BrowserWindow({
        width: 1020,
        height: 820,
        title: `Print Preview — ${docTitle || 'Document'}`,
        parent: mainWindow,
        autoHideMenuBar: false,
        backgroundColor: '#1e293b',
        webPreferences: {
          plugins: true
        }
      });

      const previewMenu = Menu.buildFromTemplate([
        {
          label: 'File',
          submenu: [
            {
              label: 'Print Document...',
              accelerator: 'CmdOrCtrl+P',
              click: () => {
                previewWin.webContents.print({ silent: false, printBackground: true });
              }
            },
            {
              label: 'Save as PDF...',
              accelerator: 'CmdOrCtrl+S',
              click: async () => {
                const saveRes = await dialog.showSaveDialog(previewWin, {
                  title: 'Save Document as PDF',
                  defaultPath: `${safeTitle.replace(/\s+/g, '_')}.pdf`,
                  filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
                });
                if (!saveRes.canceled && saveRes.filePath) {
                  fs.copyFileSync(tmpPdfPath, saveRes.filePath);
                  shell.showItemInFolder(saveRes.filePath);
                }
              }
            },
            {
              label: 'Close Preview',
              accelerator: 'Escape',
              click: () => previewWin.close()
            }
          ]
        }
      ]);
      previewWin.setMenu(previewMenu);

      previewWin.on('closed', () => {
        try {
          if (fs.existsSync(tmpPdfPath)) fs.unlinkSync(tmpPdfPath);
        } catch (_) {}
      });

      await previewWin.loadURL(pathToFileURL(tmpPdfPath).toString());
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.removeHandler('print:save-pdf');
  ipcMain.handle('print:save-pdf', async (event, defaultName) => {
    if (!mainWindow) return { success: false, error: 'Window unavailable' };
    try {
      const safeDefault = String(defaultName || 'Shrisaimotor_Document.pdf').replace(/[^a-zA-Z0-9_\-\.]/g, '_');
      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Save Document as PDF',
        defaultPath: safeDefault.endsWith('.pdf') ? safeDefault : `${safeDefault}.pdf`,
        filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
      });
      if (result.canceled || !result.filePath) {
        return { success: false, canceled: true };
      }

      const pdfBuffer = await mainWindow.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        preferCSSPageSize: true,
        scale: 1,
        margins: { top: 0.2, bottom: 0.2, left: 0.2, right: 0.2 }
      });
      fs.writeFileSync(result.filePath, pdfBuffer);
      shell.showItemInFolder(result.filePath);
      return { success: true, filePath: result.filePath };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });
}

app.whenReady().then(async () => {
  if (typeof startServer === 'function') {
    try {
      await startServer(API_PORT);
    } catch (err) {
      console.log('API Server startup note:', err.message);
    }
  }

  registerIpcHandlers();
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
