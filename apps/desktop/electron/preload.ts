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
  listContracts: (id: string) => ipcRenderer.invoke('contracts:list', id),
  offerContract: (careerId: string, personId: string, terms: unknown) => ipcRenderer.invoke('contracts:offer', careerId, personId, terms),
  requestOwnContract: (id: string) => ipcRenderer.invoke('contracts:request', id),
  respondToContract: (careerId: string, contractId: string, action: string, monthlyCents?: number) =>
    ipcRenderer.invoke('contracts:respond', careerId, contractId, action, monthlyCents),
  releaseContract: (careerId: string, contractId: string) => ipcRenderer.invoke('contracts:release', careerId, contractId),
  renewContract: (careerId: string, contractId: string, terms: unknown) => ipcRenderer.invoke('contracts:renew', careerId, contractId, terms),
  hireStaff: (careerId: string, name: string) => ipcRenderer.invoke('staff:hire', careerId, name),
  listPayments: (id: string) => ipcRenderer.invoke('payments:list', id),
  listStandings: (id: string) => ipcRenderer.invoke('standings:list', id),
  listDecisions: (id: string) => ipcRenderer.invoke('board:list', id),
  askCeo: (id: string, kind: string, amountCents: number) => ipcRenderer.invoke('board:ask', id, kind, amountCents),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setLauncher: (launcher: string) => ipcRenderer.invoke('settings:launcher', launcher),
  quit: () => ipcRenderer.invoke('app:quit'),
}

contextBridge.exposeInMainWorld('rlCenter', api)
