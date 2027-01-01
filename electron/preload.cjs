const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('electronDesktop', {
  isElectron: true,
  platform: process.platform
});
