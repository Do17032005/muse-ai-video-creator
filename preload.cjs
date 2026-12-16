const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('creatorDesktop', {
  call: async (name, arg) => ipcRenderer.invoke('muse-creator', name, arg),
});
