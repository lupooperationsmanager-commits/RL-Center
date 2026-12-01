import { contextBridge, ipcRenderer } from 'electron'

const api = {
  bootstrap: () => ipcRenderer.invoke('bootstrap'),
  listCareers: () => ipcRenderer.invoke('careers:list'),
  createCareer: (input: unknown) => ipcRenderer.invoke('careers:create', input),
  deleteCareer: (id: string) => ipcRenderer.invoke('careers:delete', id),
  getCareer: (id: string) => ipcRenderer.invoke('careers:get', id),
  advanceDay: (id: string) => ipcRenderer.invoke('careers:advance', id),
  renameCareer: (id: string, name: string) => ipcRenderer.invoke('careers:rename', id, name),
  saveCareer: (id: string) => ipcRenderer.invoke('careers:save', id),
  getFinance: (id: string) => ipcRenderer.invoke('finance:get', id),
  listPeople: (id: string) => ipcRenderer.invoke('people:list', id),
  setStarter: (careerId: string, personId: string, slot: number) => ipcRenderer.invoke('people:setStarter', careerId, personId, slot),
  setOvr: (careerId: string, personId: string, ovr: number) => ipcRenderer.invoke('people:setOvr', careerId, personId, ovr),
  setPortrait: (careerId: string, personId: string, encoded: string) => ipcRenderer.invoke('people:portrait', careerId, personId, encoded),
  listFixtures: (id: string) => ipcRenderer.invoke('fixtures:list', id),
  simulateFixture: (id: string) => ipcRenderer.invoke('fixtures:simulate', id),
  listNotices: (id: string) => ipcRenderer.invoke('notices:list', id),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setLauncher: (launcher: string) => ipcRenderer.invoke('settings:launcher', launcher),
  quit: () => ipcRenderer.invoke('app:quit'),
}

contextBridge.exposeInMainWorld('rlCenter', api)
