/**
 * Centralized application logger.
 * Captures events and forwards them to the renderer for the live log panel.
 */

class AppLogger {
  constructor(maxEntries = 500) {
    this.entries = [];
    this.maxEntries = maxEntries;
    this.mainWindow = null;
    this._originalConsoleLog = console.log;
    this._originalConsoleError = console.error;
    this._originalConsoleWarn = console.warn;
  }

  /**
   * Set the main window reference for IPC forwarding.
   * @param {BrowserWindow} win
   */
  setWindow(win) {
    this.mainWindow = win;
  }

  /**
   * Add a log entry.
   * @param {'info'|'warn'|'error'|'success'|'debug'} level
   * @param {string} source - Component name (e.g. 'Launcher', 'DisplayManager')
   * @param {string} message
   */
  log(level, source, message) {
    const entry = {
      id: Date.now() + Math.random(),
      timestamp: new Date().toISOString(),
      level,
      source,
      message
    };

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }

    // Forward to renderer
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      try {
        this.mainWindow.webContents.send('app-log', entry);
      } catch (_) {}
    }

    // Also print to stdout for debugging
    const prefix = `[${entry.timestamp.slice(11, 19)}] [${source}]`;
    if (level === 'error') {
      this._originalConsoleError.call(console, prefix, message);
    } else if (level === 'warn') {
      this._originalConsoleWarn.call(console, prefix, message);
    } else {
      this._originalConsoleLog.call(console, prefix, message);
    }
  }

  info(source, message)    { this.log('info', source, message); }
  warn(source, message)    { this.log('warn', source, message); }
  error(source, message)   { this.log('error', source, message); }
  success(source, message) { this.log('success', source, message); }
  debug(source, message)   { this.log('debug', source, message); }

  /**
   * Get all stored entries.
   * @returns {Array}
   */
  getAll() {
    return [...this.entries];
  }

  /**
   * Clear all entries.
   */
  clear() {
    this.entries = [];
  }
}

// Singleton
const logger = new AppLogger();

module.exports = { logger };
