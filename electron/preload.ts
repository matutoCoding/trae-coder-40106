import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('rentalAPI', {
  readData: () => ipcRenderer.invoke('data:read'),
  writeData: (data: any) => ipcRenderer.invoke('data:write', data),
  initSampleData: () => ipcRenderer.invoke('data:initSample')
});
