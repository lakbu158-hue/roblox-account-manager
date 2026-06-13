/**
 * Preload script for Roblox Account Manager.
 * Provides a secure bridge between the renderer and main process.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Account operations
  addAccountLogin: () => ipcRenderer.invoke('add-account-login'),
  addAccountCookie: (cookie) => ipcRenderer.invoke('add-account-cookie', cookie),
  getAccounts: () => ipcRenderer.invoke('get-accounts'),
  removeAccount: (userId) => ipcRenderer.invoke('remove-account', userId),
  launchAccount: (userId) => ipcRenderer.invoke('launch-account', userId),
  refreshAccount: (userId) => ipcRenderer.invoke('refresh-account', userId),
  copyCookie: (userId) => ipcRenderer.invoke('copy-cookie', userId),
  reloginAccount: (userId, cookie) => ipcRenderer.invoke('relogin-account', userId, cookie),
  setAccountGroup: (userId, group) => ipcRenderer.invoke('set-account-group', userId, group),
  validateSessions: () => ipcRenderer.invoke('validate-sessions'),
  onAccountsUpdated: (callback) => ipcRenderer.on('accounts-updated', (_event, ...args) => callback(...args)),

  // Platform
  getPlatform: () => ipcRenderer.invoke('get-platform'),

  // Settings & i18n
  getLocale: () => ipcRenderer.invoke('get-locale'),
  setLocale: (locale) => ipcRenderer.invoke('set-locale', locale),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (settings) => ipcRenderer.invoke('update-settings', settings),
  getTranslations: () => ipcRenderer.invoke('get-translations'),

  // Dashboard APIs
  searchGames: (query) => ipcRenderer.invoke('search-games', query),
  getGameServers: (userId, placeId, serverType, cursor) => ipcRenderer.invoke('get-game-servers', userId, placeId, serverType, cursor),
  getFriends: (userId) => ipcRenderer.invoke('get-friends', userId),
  getFriendsPresence: (userId, friendIds) => ipcRenderer.invoke('get-friends-presence', userId, friendIds),
  getRobuxBalance: (userId) => ipcRenderer.invoke('get-robux-balance', userId),
  getRecentGames: (userId) => ipcRenderer.invoke('get-recent-games', userId),
  joinGame: (userId, placeId, jobId, gameData, isPrivate) => ipcRenderer.invoke('join-game', userId, placeId, jobId, gameData, isPrivate),
  quickJoinGame: (userId, placeId, gameData) => ipcRenderer.invoke('quick-join-game', userId, placeId, gameData),
  getUserProfile: (targetUserId, requestingUserId) => ipcRenderer.invoke('get-user-profile', targetUserId, requestingUserId),
  getGameThumbnails: (universeIds) => ipcRenderer.invoke('get-game-thumbnails', universeIds),

  // Window controls
  windowMinimize: () => ipcRenderer.invoke('window-minimize'),
  windowMaximize: () => ipcRenderer.invoke('window-maximize'),
  windowClose: () => ipcRenderer.invoke('window-close'),
  windowIsMaximized: () => ipcRenderer.invoke('window-is-maximized'),

  // Virtual device (UGPhone) operations
  getActiveDevices: () => ipcRenderer.invoke('get-active-devices'),
  startVirtualDevice: (userId) => ipcRenderer.invoke('start-virtual-device', userId),
  stopVirtualDevice: (userId) => ipcRenderer.invoke('stop-virtual-device', userId),
  sendDeviceInput: (userId, event) => ipcRenderer.invoke('send-device-input', userId, event),
  onDeviceFrame: (callback) => ipcRenderer.on('device-frame', (_event, ...args) => callback(...args)),

  // Application logs
  getLogs: () => ipcRenderer.invoke('get-logs'),
  clearLogs: () => ipcRenderer.invoke('clear-logs'),
  onAppLog: (callback) => ipcRenderer.on('app-log', (_event, entry) => callback(entry)),
});
