const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  openFileDialog: () => ipcRenderer.invoke('dialog:open-pdf'),
  saveFileDialog: (defaultName) => ipcRenderer.invoke('dialog:save-file', defaultName),
  selectFolderDialog: (defaultPath) => ipcRenderer.invoke('dialog:select-folder', defaultPath),
  showItemInFolder: (fullPath) => ipcRenderer.invoke('shell:show-item', fullPath),
  launchUpdateInstaller: (installerPath) => ipcRenderer.invoke('update:launch-installer', installerPath),
  previewPdf: (docTitle) => ipcRenderer.invoke('print:preview-pdf', docTitle),
  savePdf: (defaultName) => ipcRenderer.invoke('print:save-pdf', defaultName)
});
