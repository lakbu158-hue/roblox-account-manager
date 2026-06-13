/**
 * Electron Main Process for Roblox Account Manager.
 * Handles window creation, IPC communication, login flow, and platform detection.
 */

// Disable sandbox on Linux to avoid SUID chrome-sandbox permission issues
if (process.platform === 'linux') {
  const { app: earlyApp } = require('electron');
  earlyApp.commandLine.appendSwitch('no-sandbox');
}

const { app, BrowserWindow, ipcMain, session, nativeTheme, clipboard, Menu } = require('electron');
const path = require('path');
const { RobloxAPI } = require('./lib/roblox-api');
const { AccountStore } = require('./lib/account-store');
const { Launcher } = require('./lib/launcher');
const { I18n } = require('./lib/i18n');
const { DisplayManager } = require('./lib/display-manager');
const { logger } = require('./lib/app-logger');

// Single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

let mainWindow = null;
let loginWindow = null;
const store = new AccountStore();
const i18n = new I18n(store.getLocale());
const displayManager = new DisplayManager();

/**
 * Validate all stored Roblox account sessions.
 * @returns {Promise<boolean>} True if any session status changed.
 */
async function validateAllSessions() {
  try {
    const accounts = store.getAccounts();
    let changed = false;
    for (const account of accounts) {
      const isValid = await RobloxAPI.validateCookie(account.cookie);
      const currentStatus = account.status || 'valid';
      const newStatus = isValid ? 'valid' : 'expired';
      if (currentStatus !== newStatus) {
        store.updateAccount(account.id, { status: newStatus });
        changed = true;
      }
    }
    return changed;
  } catch (error) {
    console.error('Error validating sessions:', error);
    return false;
  }
}

let multiInstanceProcess = null;

/**
 * Enable or disable the Windows multi-instance Roblox mutex bypass.
 */
function applyMultiInstanceSettings() {
  const settings = store.getSettings();
  const isWindows = process.platform === 'win32';
  
  if (settings.multiInstance && isWindows) {
    if (!multiInstanceProcess) {
      try {
        const { spawn } = require('child_process');
        const psCmd = `
          $mutex = New-Object System.Threading.Mutex($true, 'ROBLOX_singletonMutex');
          $event = New-Object System.Threading.EventWaitHandle($false, [System.Threading.EventResetMode]::ManualReset, 'ROBLOX_singletonEvent');
          while ($true) { Start-Sleep -Seconds 1 }
        `;
        multiInstanceProcess = spawn('powershell', ['-NoProfile', '-Command', psCmd]);
        
        multiInstanceProcess.on('error', (err) => {
          console.error('Failed to start multi-instance PowerShell:', err);
          multiInstanceProcess = null;
        });

        multiInstanceProcess.on('close', (code) => {
          console.log(`PowerShell multi-instance helper closed with code ${code}`);
          multiInstanceProcess = null;
        });
      } catch (err) {
        console.error('Error spawning multi-instance PowerShell helper:', err);
      }
    }
  } else {
    if (multiInstanceProcess) {
      try {
        multiInstanceProcess.kill();
      } catch (err) {
        // Ignore kill errors
      }
      multiInstanceProcess = null;
    }
  }
}

/**
 * Create the main application window.
 */
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#0a0a0f',
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'win32' ? {
      color: '#0a0a0f',
      symbolColor: '#ffffff',
      height: 40
    } : undefined,
    frame: process.platform !== 'win32',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    },
    icon: path.join(__dirname, 'src', 'assets', 'icon.png'),
    show: false
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  // Show window when ready to prevent visual flash
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    logger.setWindow(mainWindow);
    logger.info('App', 'Roblox Account Manager started');
    logger.info('App', `Platform: ${process.platform}, Electron: ${process.versions.electron}`);
  });

  // Remove menu bar on Linux
  if (process.platform === 'linux') {
    mainWindow.setMenuBarVisibility(false);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/**
 * Open the Roblox login window for automatic cookie extraction.
 * @returns {Promise<string>} The extracted .ROBLOSECURITY cookie.
 */
function openLoginWindow() {
  return new Promise((resolve, reject) => {
    // Create a separate session for login to avoid conflicts
    const loginSession = session.fromPartition('persist:roblox-login');

    // Clear any previous session data
    loginSession.clearStorageData();

    loginWindow = new BrowserWindow({
      width: 480,
      height: 700,
      parent: mainWindow,
      modal: true,
      resizable: true,
      backgroundColor: '#1a1a2e',
      webPreferences: {
        session: loginSession,
        contextIsolation: true,
        nodeIntegration: false
      },
      icon: path.join(__dirname, 'src', 'assets', 'icon.png'),
      title: 'Roblox Login',
      autoHideMenuBar: true
    });

    loginWindow.loadURL('https://www.roblox.com/login');

    let cookieFound = false;

    // Monitor cookie changes
    const checkForCookie = async () => {
      try {
        const cookies = await loginSession.cookies.get({
          domain: '.roblox.com',
          name: '.ROBLOSECURITY'
        });

        if (cookies.length > 0 && !cookieFound) {
          cookieFound = true;
          const cookie = cookies[0].value;
          
          // Small delay to let the login complete
          setTimeout(() => {
            if (loginWindow && !loginWindow.isDestroyed()) {
              loginWindow.close();
            }
            resolve(cookie);
          }, 1500);
        }
      } catch (err) {
        // Ignore errors during checking
      }
    };

    // Check cookies on every navigation and periodically
    loginSession.cookies.on('changed', () => {
      checkForCookie();
    });

    // Also poll as a fallback
    const pollInterval = setInterval(() => {
      if (cookieFound || !loginWindow || loginWindow.isDestroyed()) {
        clearInterval(pollInterval);
        return;
      }
      checkForCookie();
    }, 1000);

    loginWindow.on('closed', () => {
      clearInterval(pollInterval);
      loginWindow = null;
      if (!cookieFound) {
        reject(new Error('Login window closed without logging in'));
      }
    });
  });
}

// ─── IPC Handlers ────────────────────────────────────────────────

/**
 * Open the login window and add the account.
 */
ipcMain.handle('add-account-login', async () => {
  try {
    const cookie = await openLoginWindow();
    
    // Validate and get user info
    const accountData = await RobloxAPI.getFullAccountData(cookie);
    
    // Check for duplicates
    if (store.hasAccount(accountData.id)) {
      return { success: false, error: 'ALREADY_EXISTS' };
    }

    // Store account
    const saved = store.addAccount({ ...accountData, cookie });
    return { success: true, account: saved };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

/**
 * Add an account using a manually provided cookie.
 */
ipcMain.handle('add-account-cookie', async (_event, cookie) => {
  try {
    // Clean cookie input
    let cleanCookie = cookie.trim();
    if (cleanCookie.startsWith('_|WARNING:-DO-NOT-SHARE-THIS.--Sharing-this-will-allow-someone-to-log-in-to-your-account.|_')) {
      // Cookie is in full format, keep as is
    } else if (cleanCookie.startsWith('.ROBLOSECURITY=')) {
      cleanCookie = cleanCookie.replace('.ROBLOSECURITY=', '');
    }

    // Validate
    const isValid = await RobloxAPI.validateCookie(cleanCookie);
    if (!isValid) {
      return { success: false, error: 'INVALID_COOKIE' };
    }

    // Get user info
    const accountData = await RobloxAPI.getFullAccountData(cleanCookie);
    
    // Check for duplicates
    if (store.hasAccount(accountData.id)) {
      return { success: false, error: 'ALREADY_EXISTS' };
    }

    // Store account
    const saved = store.addAccount({ ...accountData, cookie: cleanCookie });
    return { success: true, account: saved };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

/**
 * Get all accounts (without cookies).
 */
ipcMain.handle('get-accounts', async () => {
  return store.getSanitizedAccounts();
});

/**
 * Remove an account.
 */
ipcMain.handle('remove-account', async (_event, userId) => {
  const removed = store.removeAccount(userId);
  return { success: removed };
});

/**
 * Re-login / update cookie for an account.
 */
ipcMain.handle('relogin-account', async (_event, userId, cookie) => {
  try {
    let cleanCookie = cookie.trim();
    if (cleanCookie.startsWith('.ROBLOSECURITY=')) {
      cleanCookie = cleanCookie.replace('.ROBLOSECURITY=', '');
    }

    const isValid = await RobloxAPI.validateCookie(cleanCookie);
    if (!isValid) {
      return { success: false, error: 'INVALID_COOKIE' };
    }

    const accountData = await RobloxAPI.getFullAccountData(cleanCookie);

    store.updateAccount(userId, {
      cookie: cleanCookie,
      status: 'valid',
      username: accountData.name,
      displayName: accountData.displayName,
      avatarUrl: accountData.avatarUrl || null
    });

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

/**
 * Set group for an account.
 */
ipcMain.handle('set-account-group', async (_event, userId, group) => {
  store.updateAccount(userId, { group: group || null });
  return { success: true };
});

/**
 * Validate sessions and return updated sanitized accounts.
 */
ipcMain.handle('validate-sessions', async () => {
  await validateAllSessions();
  return store.getSanitizedAccounts();
});

/**
 * Launch the game with a specific account.
 */
ipcMain.handle('launch-account', async (_event, userId) => {
  try {
    const cookie = store.getCookie(userId);
    if (!cookie) {
      return { success: false, error: 'Account not found' };
    }

    store.markUsed(userId);
    const settings = store.getSettings();
    const result = await Launcher.launch(cookie, userId, settings);
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

/**
 * Start a headless virtual device for Roblox.
 */
ipcMain.handle('start-virtual-device', async (_event, userId) => {
  try {
    const cookie = store.getCookie(userId);
    if (!cookie) {
      return { success: false, error: 'Account not found' };
    }

    store.markUsed(userId);
    const settings = store.getSettings();
    
    const result = await displayManager.startDevice(userId, cookie, settings, (base64Frame) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('device-frame', { userId, frame: base64Frame });
      }
    });

    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

/**
 * Stop a headless virtual device.
 */
ipcMain.handle('stop-virtual-device', async (_event, userId) => {
  const stopped = displayManager.stopDevice(userId);
  return { success: stopped };
});

/**
 * Forward mouse/keyboard input events to virtual display.
 */
ipcMain.handle('send-device-input', async (_event, userId, event) => {
  displayManager.injectInput(userId, event);
  return { success: true };
});

/**
 * Get active virtual device user IDs.
 */
ipcMain.handle('get-active-devices', async () => {
  return Array.from(displayManager.activeDevices.keys());
});

/**
 * Get all stored log entries.
 */
ipcMain.handle('get-logs', async () => {
  return logger.getAll();
});

/**
 * Clear all stored log entries.
 */
ipcMain.handle('clear-logs', async () => {
  logger.clear();
  return { success: true };
});

/**
 * Refresh an account's data (avatar, name).
 */
ipcMain.handle('refresh-account', async (_event, userId) => {
  try {
    const cookie = store.getCookie(userId);
    if (!cookie) {
      return { success: false, error: 'Account not found' };
    }

    const accountData = await RobloxAPI.getFullAccountData(cookie);
    const updated = store.updateAccount(userId, {
      username: accountData.name,
      displayName: accountData.displayName,
      avatarUrl: accountData.avatarUrl
    });

    return { success: true, account: updated };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

/**
 * Copy cookie to clipboard.
 */
ipcMain.handle('copy-cookie', async (_event, userId) => {
  const cookie = store.getCookie(userId);
  if (cookie) {
    clipboard.writeText(cookie);
    return { success: true };
  }
  return { success: false };
});

/**
 * Get current platform.
 */
ipcMain.handle('get-platform', () => {
  return Launcher.getPlatform();
});

/**
 * Get locale.
 */
ipcMain.handle('get-locale', () => {
  return store.getLocale();
});

/**
 * Set locale.
 */
ipcMain.handle('set-locale', (_event, locale) => {
  store.setLocale(locale);
  i18n.setLocale(locale);
  return { success: true };
});

/**
 * Get all settings.
 */
ipcMain.handle('get-settings', () => {
  return store.getSettings();
});

/**
 * Update settings.
 */
ipcMain.handle('update-settings', (_event, settings) => {
  store.updateSettings(settings);
  applyMultiInstanceSettings();
  return { success: true };
});

/**
 * Get translations for current locale.
 */
ipcMain.handle('get-translations', () => {
  return i18n.getAllTranslations();
});

// ─── Dashboard IPC Handlers ──────────────────────────────────────

/**
 * Search for games.
 */
ipcMain.handle('search-games', async (_event, query) => {
  try {
    const results = await RobloxAPI.searchGames(query);
    if (results.length > 0) {
      const universeIds = results.map(r => r.universeId).filter(Boolean);
      if (universeIds.length > 0) {
        const [thumbnails, details] = await Promise.all([
          RobloxAPI.getGameThumbnails(universeIds),
          RobloxAPI.getGameDetails(universeIds)
        ]);
        results.forEach(r => {
          r.thumbnailUrl = thumbnails[r.universeId] || null;
          const detail = details.find(d => d.id === r.universeId);
          if (detail) {
            r.placeId = r.placeId || detail.rootPlaceId;
            r.playerCount = detail.playing || r.playerCount;
            r.name = r.name || detail.name;
          }
        });
      }
    }
    return results;
  } catch (error) {
    return [];
  }
});

/**
 * Get game servers for a place.
 */
ipcMain.handle('get-game-servers', async (_event, userId, placeId, serverType, cursor) => {
  const cookie = store.getCookie(userId);
  if (serverType === 'VIP') {
    if (!cookie) return { servers: [], nextCursor: null };
    return RobloxAPI.getPrivateServers(cookie, placeId, cursor);
  }
  return RobloxAPI.getGameServers(placeId, serverType, cursor, cookie);
});

/**
 * Get friends list with avatar URLs.
 */
ipcMain.handle('get-friends', async (_event, userId) => {
  const cookie = store.getCookie(userId);
  if (!cookie) return [];
  
  const friends = await RobloxAPI.getFriends(userId, cookie);
  if (friends.length > 0) {
    const friendIds = friends.map(f => f.id);
    // Get avatars in batches of 100
    const avatarMap = {};
    for (let i = 0; i < friendIds.length; i += 100) {
      const batch = friendIds.slice(i, i + 100);
      const batchAvatars = await RobloxAPI.getBulkAvatarUrls(batch);
      Object.assign(avatarMap, batchAvatars);
    }
    friends.forEach(f => {
      f.avatarUrl = avatarMap[f.id] || null;
    });
  }
  return friends;
});

/**
 * Get friends presence data.
 */
ipcMain.handle('get-friends-presence', async (_event, userId, friendIds) => {
  const cookie = store.getCookie(userId);
  if (!cookie) return [];
  return RobloxAPI.getFriendsPresence(cookie, friendIds);
});

/**
 * Get Robux balance for an account.
 */
ipcMain.handle('get-robux-balance', async (_event, userId) => {
  const cookie = store.getCookie(userId);
  if (!cookie) return 0;
  return RobloxAPI.getRobuxBalance(cookie, userId);
});

/**
 * Get recent games for an account (merges local storage and Roblox API continue playing).
 */
ipcMain.handle('get-recent-games', async (_event, userId) => {
  const localGames = store.getRecentGames(userId) || [];
  try {
    const cookie = store.getCookie(userId);
    if (!cookie) return localGames;

    const apiGames = await RobloxAPI.getContinuePlayingGames(cookie);
    if (apiGames.length === 0) return localGames;

    // Merge lists, prioritizing API games, removing duplicates by placeId
    const merged = [...apiGames];
    const seenPlaceIds = new Set(apiGames.map(g => Number(g.placeId)));

    localGames.forEach(g => {
      if (!seenPlaceIds.has(Number(g.placeId))) {
        merged.push(g);
        seenPlaceIds.add(Number(g.placeId));
      }
    });

    return merged;
  } catch (error) {
    return localGames;
  }
});

/**
 * Join a specific game server.
 */
ipcMain.handle('join-game', async (_event, userId, placeId, jobId, gameData, isPrivate) => {
  try {
    const cookie = store.getCookie(userId);
    if (!cookie) return { success: false, error: 'Account not found' };
    
    store.markUsed(userId);
    if (gameData) {
      store.addRecentGame(userId, gameData);
    }
    
    const settings = store.getSettings();
    const result = await Launcher.launchToPlace(cookie, placeId, jobId, isPrivate, userId, settings);
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

/**
 * Quick join a game (Roblox picks the server).
 */
ipcMain.handle('quick-join-game', async (_event, userId, placeId, gameData) => {
  try {
    const cookie = store.getCookie(userId);
    if (!cookie) return { success: false, error: 'Account not found' };
    
    store.markUsed(userId);
    if (gameData) {
      store.addRecentGame(userId, gameData);
    }
    
    const settings = store.getSettings();
    const result = await Launcher.launchToPlace(cookie, placeId, null, false, userId, settings);
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

/**
 * Get full user profile (for friend profile modal).
 */
ipcMain.handle('get-user-profile', async (_event, targetUserId, requestingUserId) => {
  try {
    const [profile, avatarUrl, fullBodyAvatar, friendsCount, followersCount, badges, games] = await Promise.all([
      RobloxAPI.getUserProfile(targetUserId),
      RobloxAPI.getAvatarUrl(targetUserId),
      RobloxAPI.getFullBodyAvatar(targetUserId),
      RobloxAPI.getFriendsCount(targetUserId),
      RobloxAPI.getFollowersCount(targetUserId),
      RobloxAPI.getUserBadges(targetUserId, 20),
      RobloxAPI.getUserGames(targetUserId, 10)
    ]);
    
    // Get presence if we have a cookie
    let presence = null;
    if (requestingUserId) {
      const cookie = store.getCookie(requestingUserId);
      if (cookie) {
        const presenceData = await RobloxAPI.getFriendsPresence(cookie, [targetUserId]);
        presence = presenceData[0] || null;
      }
    }
    
    return {
      ...profile,
      avatarUrl,
      fullBodyAvatar,
      friendsCount,
      followersCount,
      badges,
      games,
      presence
    };
  } catch (error) {
    return null;
  }
});

/**
 * Get game thumbnails.
 */
ipcMain.handle('get-game-thumbnails', async (_event, universeIds) => {
  return RobloxAPI.getGameThumbnails(universeIds);
});

/**
 * Window control handlers (for custom title bar).
 */
ipcMain.handle('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.handle('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.handle('window-close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.handle('window-is-maximized', () => {
  return mainWindow ? mainWindow.isMaximized() : false;
});

// ─── App Lifecycle ───────────────────────────────────────────────

app.whenReady().then(() => {
  // Force dark theme
  nativeTheme.themeSource = 'dark';
  createMainWindow();

  // Apply multi-instance helper if enabled
  applyMultiInstanceSettings();

  // Validate sessions on startup (3 seconds delay to let UI load)
  setTimeout(async () => {
    const changed = await validateAllSessions();
    if (changed && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('accounts-updated');
    }
  }, 3000);

  // Periodically validate sessions every 5 minutes
  setInterval(async () => {
    const changed = await validateAllSessions();
    if (changed && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('accounts-updated');
    }
  }, 5 * 60 * 1000);
});

app.on('will-quit', () => {
  try {
    displayManager.stopAll();
  } catch (err) {}

  if (multiInstanceProcess) {
    try {
      multiInstanceProcess.kill();
    } catch (err) {}
    multiInstanceProcess = null;
  }
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) {
    createMainWindow();
  }
});

// Handle second instance
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});
