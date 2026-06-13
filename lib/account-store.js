/**
 * Encrypted account storage using electron-store.
 * Manages CRUD operations for Roblox accounts with encrypted cookie storage.
 */

const Store = require('electron-store');

class AccountStore {
  constructor() {
    this.store = new Store({
      name: 'roblox-accounts',
      encryptionKey: 'roblox-account-manager-v1-key',
      defaults: {
        accounts: [],
        settings: {
          locale: 'en',
          theme: 'dark'
        }
      }
    });
  }

  /**
   * Get all stored accounts.
   * @returns {Array<object>} List of account objects.
   */
  getAccounts() {
    return this.store.get('accounts', []);
  }

  /**
   * Get a single account by its Roblox user ID.
   * @param {number} userId - The Roblox user ID.
   * @returns {object|null} The account object or null.
   */
  getAccount(userId) {
    const accounts = this.getAccounts();
    return accounts.find(a => Number(a.id) === Number(userId)) || null;
  }

  /**
   * Check if an account with the given user ID already exists.
   * @param {number} userId - The Roblox user ID.
   * @returns {boolean}
   */
  hasAccount(userId) {
    return this.getAccount(userId) !== null;
  }

  /**
   * Add a new account to the store.
   * @param {object} accountData - The account data.
   * @param {number} accountData.id - Roblox user ID.
   * @param {string} accountData.name - Roblox username.
   * @param {string} accountData.displayName - Roblox display name.
   * @param {string} accountData.avatarUrl - Avatar thumbnail URL.
   * @param {string} accountData.cookie - .ROBLOSECURITY cookie.
   * @returns {object} The stored account object.
   */
  addAccount(accountData) {
    const accounts = this.getAccounts();
    
    // Check for duplicate
    if (accounts.some(a => a.id === accountData.id)) {
      throw new Error('Account already exists');
    }

    const account = {
      id: accountData.id,
      username: accountData.name,
      displayName: accountData.displayName,
      avatarUrl: accountData.avatarUrl || null,
      cookie: accountData.cookie,
      group: null,
      status: 'valid',
      addedAt: new Date().toISOString(),
      lastUsed: null
    };

    accounts.push(account);
    this.store.set('accounts', accounts);
    
    return this.sanitizeAccount(account);
  }

  /**
   * Update an existing account's data.
   * @param {number} userId - The Roblox user ID.
   * @param {object} updates - Fields to update.
   * @returns {object|null} The updated account or null.
   */
  updateAccount(userId, updates) {
    const accounts = this.getAccounts();
    const index = accounts.findIndex(a => Number(a.id) === Number(userId));
    
    if (index === -1) return null;

    // Only allow updating specific fields
    const allowedFields = ['username', 'displayName', 'avatarUrl', 'cookie', 'lastUsed', 'group', 'status'];
    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        accounts[index][key] = updates[key];
      }
    }

    this.store.set('accounts', accounts);
    return this.sanitizeAccount(accounts[index]);
  }

  /**
   * Remove an account from the store.
   * @param {number} userId - The Roblox user ID.
   * @returns {boolean} Whether the account was found and removed.
   */
  removeAccount(userId) {
    const accounts = this.getAccounts();
    const filtered = accounts.filter(a => Number(a.id) !== Number(userId));
    
    if (filtered.length === accounts.length) return false;
    
    this.store.set('accounts', filtered);
    return true;
  }

  /**
   * Get the cookie for an account.
   * @param {number} userId - The Roblox user ID.
   * @returns {string|null} The cookie or null.
   */
  getCookie(userId) {
    const account = this.getAccount(userId);
    return account ? account.cookie : null;
  }

  /**
   * Mark an account as recently used.
   * @param {number} userId - The Roblox user ID.
   */
  markUsed(userId) {
    this.updateAccount(userId, { lastUsed: new Date().toISOString() });
  }

  /**
   * Get all accounts without sensitive data (cookies).
   * @returns {Array<object>} Sanitized account list.
   */
  getSanitizedAccounts() {
    return this.getAccounts().map(a => this.sanitizeAccount(a));
  }

  /**
   * Remove the cookie from an account object for safe display.
   * @param {object} account - The account object.
   * @returns {object} Account without cookie.
   */
  sanitizeAccount(account) {
    const { cookie, ...safe } = account;
    return safe;
  }

  // --- Recent Games ---

  /**
   * Get recently played games for an account.
   * @param {number} userId - The Roblox user ID.
   * @returns {Array} List of recent games (max 20).
   */
  getRecentGames(userId) {
    const key = `recentGames.${Number(userId)}`;
    return this.store.get(key, []);
  }

  /**
   * Add a game to the recent games list for an account.
   * @param {number} userId - The Roblox user ID.
   * @param {object} gameData - { placeId, universeId, name, thumbnailUrl }
   */
  addRecentGame(userId, gameData) {
    const key = `recentGames.${Number(userId)}`;
    let games = this.store.get(key, []);
    
    // Remove duplicate if exists
    games = games.filter(g => g.placeId !== gameData.placeId);
    
    // Add to front
    games.unshift({
      placeId: gameData.placeId,
      universeId: gameData.universeId,
      name: gameData.name,
      thumbnailUrl: gameData.thumbnailUrl || null,
      playedAt: new Date().toISOString()
    });
    
    // Keep max 20
    if (games.length > 20) games = games.slice(0, 20);
    
    this.store.set(key, games);
  }

  // --- Settings ---

  /**
   * Get the stored locale setting.
   * @returns {string} The locale code ('en' or 'ua').
   */
  getLocale() {
    return this.store.get('settings.locale', 'en');
  }

  /**
   * Set the locale.
   * @param {string} locale - The locale code.
   */
  setLocale(locale) {
    this.store.set('settings.locale', locale);
  }

  /**
   * Get all settings.
   * @returns {object}
   */
  getSettings() {
    return this.store.get('settings', { locale: 'en', theme: 'dark' });
  }

  /**
   * Update settings.
   * @param {object} settings - Settings to update.
   */
  updateSettings(settings) {
    const current = this.getSettings();
    this.store.set('settings', { ...current, ...settings });
  }
}

module.exports = { AccountStore };
