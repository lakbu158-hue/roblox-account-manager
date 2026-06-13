/**
 * Cross-platform Roblox game launcher.
 * Supports Windows (native Roblox) and Linux (Sober flatpak).
 */

const { shell } = require('electron');
const { exec, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { RobloxAPI } = require('./roblox-api');
const { logger } = require('./app-logger');

const SOBER_COOKIES_PATH = path.join(
  os.homedir(), '.var', 'app', 'org.vinegarhq.Sober', 'data', 'sober', 'cookies'
);

class Launcher {
  static getPlatform() {
    switch (process.platform) {
      case 'win32': return 'windows';
      case 'linux': return 'linux';
      default: return 'unsupported';
    }
  }

  static async isSoberInstalled() {
    return new Promise((resolve) => {
      exec('flatpak info org.vinegarhq.Sober', (error) => resolve(!error));
    });
  }

  static getSoberCookiesPath(userId, settings) {
    if (settings && settings.multiInstance && userId) {
      return path.join(
        os.homedir(), '.var', 'app', `org.vinegarhq.Sober-account-${userId}`,
        '.var', 'app', 'org.vinegarhq.Sober', 'data', 'sober', 'cookies'
      );
    }
    return SOBER_COOKIES_PATH;
  }

  static async replaceSoberCookie(newCookie, userId, settings) {
    try {
      const cookiesPath = this.getSoberCookiesPath(userId, settings);
      const parentDir = path.dirname(cookiesPath);
      if (!fs.existsSync(parentDir)) fs.mkdirSync(parentDir, { recursive: true });

      if (!fs.existsSync(cookiesPath)) {
        fs.writeFileSync(cookiesPath, `.ROBLOSECURITY=${newCookie}`, 'utf-8');
        return true;
      }

      let content = fs.readFileSync(cookiesPath, 'utf-8');
      if (content.includes('.ROBLOSECURITY=')) {
        content = content.replace(/\.ROBLOSECURITY=[^;]*/, `.ROBLOSECURITY=${newCookie}`);
      } else {
        content = content.trimEnd();
        if (content && !content.endsWith(';')) content += '; ';
        content += `.ROBLOSECURITY=${newCookie}`;
      }
      fs.writeFileSync(cookiesPath, content, 'utf-8');
      logger.info('Launcher', `Cookie set for user ${userId}`);
      return true;
    } catch (error) {
      logger.error('Launcher', `Failed to replace Sober cookie: ${error.message}`);
      console.error('Failed to replace Sober cookie:', error);
      return false;
    }
  }

  static buildPlaceLaunchUri(authTicket, placeId, resolvedUrl) {
    const timestamp = Date.now();
    const browserTrackerId = Math.floor(Math.random() * 1e18);
    const params = [
      '1', 'launchmode:play', `gameinfo:${authTicket}`, `launchtime:${timestamp}`,
      `browsertrackerid:${browserTrackerId}`, `placelauncherurl:${encodeURIComponent(resolvedUrl)}`,
      'robloxLocale:en_us', 'gameLocale:en_us', 'channel:'
    ];
    return `roblox-player:${params.join('+')}`;
  }

  static async launchWindows(cookie) {
    try {
      const authTicket = await RobloxAPI.getAuthTicket(cookie);
      await shell.openExternal(this.buildLaunchUri(authTicket));
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Remove stale Sober lock files from an isolated home directory.
   * Prevents "An instance of Sober is already running" on next launch.
   */
  static cleanSoberLocks(userId) {
    logger.info('Launcher', `Cleaning locks & runtime dir for user ${userId}`);
    const isolatedDataDir = path.join(
      os.homedir(), '.var', 'app', `org.vinegarhq.Sober-account-${userId}`,
      '.var', 'app', 'org.vinegarhq.Sober', 'data', 'sober'
    );
    for (const f of ['lock', 'singleton_lock', '.lock', '.singleton']) {
      try { fs.unlinkSync(path.join(isolatedDataDir, f)); } catch (_) {}
    }
    // Nuke the entire XDG runtime dir to remove stale D-Bus proxy sockets,
    // Flatpak metadata, and any other leftover state from previous runs.
    // Using unlinkSync on individual entries fails silently on directories
    // like .dbus-proxy/, .flatpak/, app/, etc.
    const runtimeDir = `/tmp/sober-runtime-${userId}`;
    try {
      fs.rmSync(runtimeDir, { recursive: true, force: true });
      logger.debug('Launcher', `Removed runtime dir ${runtimeDir}`);
    } catch (_) {}
  }

  /**
   * Spawn Sober via flatpak with proper env + D-Bus isolation.
   *
   * Root cause of "An instance of Sober is already running":
   * Sober is a GApplication (GTK/GLib) app which registers the D-Bus name
   * "org.vinegarhq.Sober" for singleton detection. All flatpak instances
   * share the same user D-Bus session, so the second instance detects the
   * first and refuses to start.
   *
   * Fix: wrap each flatpak run in `dbus-run-session` which spawns a private
   * D-Bus daemon for that process tree, making GApplication's singleton
   * check invisible across instances.
   */
  static spawnSober(isolatedHome, realSoberData, userId, displayId) {
    const xdgRuntimeDir = `/tmp/sober-runtime-${userId}`;
    const env = {
      ...process.env,
      HOME: isolatedHome,
      XDG_RUNTIME_DIR: xdgRuntimeDir,
    };
    if (displayId !== null) env.DISPLAY = `:${displayId}`;

    // dbus-run-session creates an isolated D-Bus daemon for this child,
    // preventing GApplication singleton detection from seeing other instances.
    // NOTE: Do NOT use --unshare=ipc — Sober needs shared IPC with Xvfb
    // for X11 MIT-SHM rendering. Singleton is prevented by runtime dir
    // cleanup (rmSync recursive) and sequential launch delays.
    return spawn(
      'dbus-run-session',
      ['--', 'flatpak', 'run', 'org.vinegarhq.Sober'],
      { env, detached: true, stdio: 'ignore' }
    );
  }

  static async launchLinux(cookie, userId, settings, displayId = null) {
    try {
      logger.info('Launcher', `Launching Linux instance for user ${userId}${displayId !== null ? ` on display :${displayId}` : ''}`);
      const soberInstalled = await this.isSoberInstalled();
      if (!soberInstalled) {
        logger.error('Launcher', 'Sober flatpak not found');
        return { success: false, error: 'SOBER_NOT_FOUND' };
      }

      const multiInstance = (displayId !== null) || (settings && settings.multiInstance);

      if (multiInstance && userId) {
        logger.info('Launcher', `Preparing isolated home for user ${userId}`);
        await this.prepareIsolatedHome(userId);
        this.cleanSoberLocks(userId);
        try {
          fs.mkdirSync(`/tmp/sober-runtime-${userId}`, { recursive: true, mode: 0o700 });
        } catch (_) {}
      }

      const replaced = await this.replaceSoberCookie(cookie, userId, settings);
      if (!replaced) {
        logger.error('Launcher', 'Failed to set account cookie');
        return { success: false, error: 'Failed to set account cookie' };
      }

      return new Promise((resolve) => {
        let resolved = false;
        const done = (result) => {
          if (!resolved) {
            resolved = true;
            if (result.success) {
              logger.success('Launcher', `Sober process started for user ${userId}`);
            } else {
              logger.error('Launcher', `Sober failed for user ${userId}: ${result.error}`);
            }
            resolve(result);
          }
        };

        let child;
        if (multiInstance && userId) {
          const isolatedHome = path.join(os.homedir(), '.var', 'app', `org.vinegarhq.Sober-account-${userId}`);
          const realSoberData = path.join(os.homedir(), '.var', 'app', 'org.vinegarhq.Sober');
          logger.info('Launcher', `Spawning dbus-run-session → flatpak run org.vinegarhq.Sober`);
          child = this.spawnSober(isolatedHome, realSoberData, userId, displayId);
        } else {
          logger.info('Launcher', 'Spawning flatpak run org.vinegarhq.Sober (single instance)');
          child = spawn('flatpak', ['run', 'org.vinegarhq.Sober'], { detached: true, stdio: 'ignore' });
        }

        child.on('error', (err) => done({ success: false, error: err.message }));
        child.on('exit', (code) => {
          done(code === 0 || code === null
            ? { success: true }
            : { success: false, error: `Sober exited with code ${code}` }
          );
        });
        child.unref();

        // If process is still alive after 1.5s, consider it a success
        setTimeout(() => done({ success: true }), 1500);
      });
    } catch (error) {
      logger.error('Launcher', `Launch exception: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  static ensureSymlink(target, linkPath) {
    try {
      let isSymlink = false;
      try {
        const stat = fs.lstatSync(linkPath);
        isSymlink = stat.isSymbolicLink();
        if (isSymlink) {
          if (fs.readlinkSync(linkPath) === target) return;
          fs.unlinkSync(linkPath);
        } else {
          fs.rmSync(linkPath, { recursive: true, force: true });
        }
      } catch (_) {}
      fs.symlinkSync(target, linkPath);
    } catch (err) {
      console.error(`Failed to symlink ${target} -> ${linkPath}:`, err.message);
    }
  }

  /** Recursively create real directories but symlink leaf files only. */
  static symlinkRecursive(targetDir, linkDir) {
    try {
      if (!fs.existsSync(linkDir)) fs.mkdirSync(linkDir, { recursive: true });
      for (const entry of fs.readdirSync(targetDir)) {
        const t = path.join(targetDir, entry);
        const l = path.join(linkDir, entry);
        fs.lstatSync(t).isDirectory() ? this.symlinkRecursive(t, l) : this.ensureSymlink(t, l);
      }
    } catch (err) {
      console.error(`symlinkRecursive ${targetDir} -> ${linkDir}:`, err.message);
    }
  }

  static async prepareIsolatedHome(userId) {
    const realSoberData = path.join(os.homedir(), '.var', 'app', 'org.vinegarhq.Sober');
    const isolatedHome = path.join(os.homedir(), '.var', 'app', `org.vinegarhq.Sober-account-${userId}`);
    const isolatedSoberDir = path.join(isolatedHome, '.var', 'app', 'org.vinegarhq.Sober');
    const isolatedDataDir = path.join(isolatedSoberDir, 'data', 'sober');
    const realDataDir = path.join(realSoberData, 'data', 'sober');

    fs.mkdirSync(path.join(isolatedSoberDir, 'data'), { recursive: true });
    fs.mkdirSync(path.join(isolatedSoberDir, 'config'), { recursive: true });
    fs.mkdirSync(path.join(isolatedSoberDir, 'cache'), { recursive: true });

    // Clean up any existing Flatpak overrides to prevent sandbox access to the host Sober dir
    const overrideFile = path.join(isolatedHome, '.local', 'share', 'flatpak', 'overrides', 'org.vinegarhq.Sober');
    try { fs.unlinkSync(overrideFile); } catch (_) {}

    // config/sober — real dir, copy config.json
    const isolatedConfigDir = path.join(isolatedSoberDir, 'config', 'sober');
    const isolatedCacheDir = path.join(isolatedSoberDir, 'cache', 'sober');
    fs.mkdirSync(isolatedConfigDir, { recursive: true });
    fs.mkdirSync(isolatedCacheDir, { recursive: true });

    const realConfigJson = path.join(realSoberData, 'config', 'sober', 'config.json');
    const isolatedConfigJson = path.join(isolatedConfigDir, 'config.json');
    if (fs.existsSync(realConfigJson) && !fs.existsSync(isolatedConfigJson)) {
      try { fs.copyFileSync(realConfigJson, isolatedConfigJson); } catch (_) {}
    }

    fs.mkdirSync(isolatedDataDir, { recursive: true });

    // Clean up any old symlinks from previous versions to ensure clean copying and isolation
    const toClean = ['packages', 'assets', '706d494674354b747939547a3839354b4e43626776773d3d', 'fTjs9rArCiJEVX', 'if9rflTffx'];
    for (const name of toClean) {
      const p = path.join(isolatedDataDir, name);
      try {
        fs.rmSync(p, { recursive: true, force: true });
      } catch (_) {}
    }

    // Real dirs for runtime-written data
    fs.mkdirSync(path.join(isolatedDataDir, 'sober_logs'), { recursive: true });
    fs.mkdirSync(path.join(isolatedDataDir, 'appData'), { recursive: true });
    fs.mkdirSync(path.join(isolatedDataDir, 'assets'), { recursive: true }); // Real empty assets dir, recreated on start

    // Copy 'state' file (JSON, not a directory)
    const realState = path.join(realDataDir, 'state');
    const isoState = path.join(isolatedDataDir, 'state');
    try {
      const st = fs.lstatSync(realState);
      if (st.isFile() && !fs.existsSync(isoState)) fs.copyFileSync(realState, isoState);
    } catch (_) {}

    // Copy packages recursively if not already copied (instead of symlinking to host)
    const realPackages = path.join(realDataDir, 'packages');
    const isoPackages = path.join(isolatedDataDir, 'packages');
    if (fs.existsSync(realPackages) && !fs.existsSync(isoPackages)) {
      try {
        fs.cpSync(realPackages, isoPackages, { recursive: true });
      } catch (err) {
        console.error('Failed to copy packages:', err.message);
      }
    }
  }

  static async launch(cookie, userId, settings, displayId = null) {
    const platform = this.getPlatform();
    switch (platform) {
      case 'windows': return this.launchWindows(cookie);
      case 'linux':   return this.launchLinux(cookie, userId, settings, displayId);
      default:        return { success: false, error: 'Unsupported platform' };
    }
  }

  static async launchToPlace(cookie, placeId, jobId = null, isPrivate = false, userId = null, settings = null, displayId = null) {
    const platform = this.getPlatform();
    try {
      const multiInstance = (displayId !== null) || (settings && settings.multiInstance);

      if (platform === 'linux') {
        const soberInstalled = await this.isSoberInstalled();
        if (!soberInstalled) return { success: false, error: 'SOBER_NOT_FOUND' };

        if (multiInstance && userId) {
          await this.prepareIsolatedHome(userId);
          this.cleanSoberLocks(userId);
          try { fs.mkdirSync(`/tmp/sober-runtime-${userId}`, { recursive: true, mode: 0o700 }); } catch (_) {}
        }

        const replaced = await this.replaceSoberCookie(cookie, userId, settings);
        if (!replaced) return { success: false, error: 'Failed to set account cookie' };
      }

      const browserTrackerId = Math.floor(Math.random() * 1e18);
      let resolvedUrl;
      if (isPrivate) {
        resolvedUrl = `https://assetgame.roblox.com/game/PlaceLauncher.ashx?request=RequestPrivateGame&browserTrackerId=${browserTrackerId}&placeId=${placeId}&accessCode=${jobId}`;
      } else if (jobId) {
        resolvedUrl = `https://assetgame.roblox.com/game/PlaceLauncher.ashx?request=RequestGameJob&browserTrackerId=${browserTrackerId}&placeId=${placeId}&gameId=${jobId}&isPlayTogetherGame=false`;
      } else {
        resolvedUrl = `https://assetgame.roblox.com/game/PlaceLauncher.ashx?request=RequestGame&browserTrackerId=${browserTrackerId}&placeId=${placeId}&isPlayTogetherGame=false`;
      }

      const authTicket = await RobloxAPI.getAuthTicket(cookie);
      const launchUri = this.buildPlaceLaunchUri(authTicket, placeId, resolvedUrl);

      if (platform === 'windows') {
        await shell.openExternal(launchUri);
        return { success: true };
      }

      if (platform === 'linux') {
        const multiInstance = (displayId !== null) || (settings && settings.multiInstance);
        const realSoberData = path.join(os.homedir(), '.var', 'app', 'org.vinegarhq.Sober');

        return new Promise((resolve) => {
          let resolved = false;
          const done = (result) => { if (!resolved) { resolved = true; resolve(result); } };

          let child;
          if (multiInstance && userId) {
            const isolatedHome = path.join(os.homedir(), '.var', 'app', `org.vinegarhq.Sober-account-${userId}`);
            const xdgRuntimeDir = `/tmp/sober-runtime-${userId}`;
            const env = { ...process.env, HOME: isolatedHome, XDG_RUNTIME_DIR: xdgRuntimeDir };
            if (displayId !== null) env.DISPLAY = `:${displayId}`;

            // Use dbus-run-session to give this instance its own D-Bus daemon,
            // then pass the launch URI directly to flatpak (Sober handles roblox-player:// URIs).
            // This avoids the GApplication singleton check that causes "already running".
            child = spawn(
              'dbus-run-session',
              ['--', 'flatpak', 'run', 'org.vinegarhq.Sober', launchUri],
              { env, detached: true, stdio: 'ignore' }
            );

            child.on('exit', (code) => {
              done({ success: true });
            });
          } else {
            child = spawn('xdg-open', [launchUri], { detached: true, stdio: 'ignore' });
            child.on('exit', () => done({ success: true }));
          }

          child.on('error', (err) => done({ success: false, error: err.message }));
          child.unref();
          setTimeout(() => done({ success: true }), 1500);
        });
      }

      return { success: false, error: 'Unsupported platform' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

module.exports = { Launcher };
