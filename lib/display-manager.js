/**
 * Virtual Display and Process Manager for Roblox Headless Instances.
 * Spawns Xvfb and ffmpeg, streams MJPEG frames, and injects input via xdotool.
 */

const { spawn, exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const { Launcher } = require('./launcher');
const { logger } = require('./app-logger');

class DisplayManager {
  constructor() {
    this.activeDevices = new Map();
    // Serialize Sober launches to prevent race conditions during
    // singleton detection initialization. Each launch waits for the
    // previous one to complete before starting.
    this._launchQueue = Promise.resolve();
  }

  /**
   * Find an available X11 display number starting from 99.
   * @returns {number} Free display number.
   */
  getFreeDisplayId() {
    let id = 99;
    while (
      fs.existsSync(`/tmp/.X${id}-lock`) || 
      fs.existsSync(`/tmp/.X11-unix/X${id}`)
    ) {
      id++;
    }
    return id;
  }

  /**
   * Check if a display socket is ready.
   * @param {number} displayId
   * @returns {Promise<boolean>}
   */
  waitForDisplay(displayId) {
    const socketPath = `/tmp/.X11-unix/X${displayId}`;
    return new Promise((resolve) => {
      const start = Date.now();
      const interval = setInterval(() => {
        if (fs.existsSync(socketPath)) {
          clearInterval(interval);
          resolve(true);
        } else if (Date.now() - start > 3000) {
          clearInterval(interval);
          resolve(false);
        }
      }, 50);
    });
  }

  /**
   * Start a headless Roblox device for an account.
   * @param {string} userId - Roblox user ID.
   * @param {string} cookie - .ROBLOSECURITY cookie.
   * @param {object} settings - Application settings.
   * @param {function} onFrame - Callback triggered for every captured JPEG frame (base64).
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async startDevice(userId, cookie, settings, onFrame) {
    if (this.activeDevices.has(userId)) {
      return { success: true };
    }

    // Chain through launch queue so Sober instances start sequentially.
    // This avoids race conditions in singleton detection during startup.
    logger.info('DisplayManager', `Queueing device start for user ${userId}`);
    const result = await new Promise((resolve) => {
      this._launchQueue = this._launchQueue
        .then(() => this._startDeviceImpl(userId, cookie, settings, onFrame))
        .then(async (res) => {
          // Give Sober time to fully initialize before launching the next instance
          if (res.success) await new Promise(r => setTimeout(r, 2000));
          resolve(res);
          return res;
        })
        .catch((err) => {
          const res = { success: false, error: err.message };
          resolve(res);
          return res;
        });
    });
    return result;
  }

  /**
   * Internal implementation: start a headless Roblox device for an account.
   * @private
   */
  async _startDeviceImpl(userId, cookie, settings, onFrame) {
    const displayId = this.getFreeDisplayId();
    logger.info('DisplayManager', `Starting Xvfb on :${displayId} for user ${userId}`);

    // 1. Spawn Xvfb
    const xvfbProcess = spawn('Xvfb', [
      `:${displayId}`,
      '-screen', '0', '1024x768x24',
      '-ac', // Disable access control restrictions
      '-nolisten', 'tcp'
    ], {
      detached: true,
      stdio: 'ignore'
    });

    xvfbProcess.unref();

    xvfbProcess.on('error', (err) => {
      console.error(`Xvfb error for user ${userId}:`, err);
    });

    // Wait for Xvfb display socket to be created
    const displayReady = await this.waitForDisplay(displayId);
    if (!displayReady) {
      xvfbProcess.kill('SIGKILL');
      logger.error('DisplayManager', `Xvfb failed to start on :${displayId}`);
      return { success: false, error: 'Xvfb failed to start within timeout.' };
    }

    logger.info('DisplayManager', `Xvfb ready on :${displayId}, starting ffmpeg capture`);
    // 2. Spawn ffmpeg to capture the display as MJPEG stream
    const ffmpegProcess = spawn('ffmpeg', [
      '-f', 'x11grab',
      '-framerate', '10', // Low framerate to minimize CPU usage
      '-video_size', '1024x768',
      '-i', `:${displayId}.0`,
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-'
    ], {
      detached: true,
      stdio: ['ignore', 'pipe', 'ignore']
    });

    ffmpegProcess.unref();

    // Stream JPEG parser from stdout
    let buffer = Buffer.alloc(0);
    ffmpegProcess.stdout.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      let eoiIndex;
      // Search for JPEG EOI (End of Image) marker: 0xFF, 0xD9
      while ((eoiIndex = buffer.indexOf(Buffer.from([0xFF, 0xD9]))) !== -1) {
        const frame = buffer.subarray(0, eoiIndex + 2);
        buffer = buffer.subarray(eoiIndex + 2);

        // Send base64 frame back
        const base64Frame = frame.toString('base64');
        onFrame(base64Frame);
      }
    });

    ffmpegProcess.on('error', (err) => {
      console.error(`ffmpeg process error for user ${userId}:`, err);
    });

    // 3. Spawn Sober on the virtual display
    logger.info('DisplayManager', `Launching Sober on :${displayId} for user ${userId}`);
    let soberResult;
    try {
      soberResult = await Launcher.launchLinux(cookie, userId, settings, displayId);
    } catch (err) {
      soberResult = { success: false, error: err.message };
    }

    if (!soberResult.success) {
      logger.error('DisplayManager', `Sober failed on :${displayId}: ${soberResult.error}`);
      console.error(`Sober failed to launch on virtual display :${displayId}:`, soberResult.error);
      // Clean up Xvfb and ffmpeg
      ffmpegProcess.kill('SIGKILL');
      xvfbProcess.kill('SIGKILL');
      return { success: false, error: `Sober launch error: ${soberResult.error}` };
    }

    logger.success('DisplayManager', `Device active for user ${userId} on :${displayId}`);

    // Store active device details
    this.activeDevices.set(userId, {
      displayId,
      xvfbProcess,
      ffmpegProcess
    });

    return { success: true };
  }

  /**
   * Stop the headless Roblox device and clean up processes.
   * @param {string} userId - Roblox user ID.
   * @returns {boolean} True if successfully stopped.
   */
  stopDevice(userId) {
    const device = this.activeDevices.get(userId);
    if (!device) return false;

    logger.info('DisplayManager', `Stopping device :${device.displayId} for user ${userId}`);

    try {
      device.ffmpegProcess.kill('SIGKILL');
    } catch (e) {}

    try {
      device.xvfbProcess.kill('SIGKILL');
    } catch (e) {}

    // Clean up locks
    try {
      fs.unlinkSync(`/tmp/.X${device.displayId}-lock`);
    } catch (e) {}

    this.activeDevices.delete(userId);
    return true;
  }

  /**
   * Stop all active virtual devices.
   */
  stopAll() {
    for (const userId of this.activeDevices.keys()) {
      this.stopDevice(userId);
    }
  }

  /**
   * Inject user interaction into the virtual display using xdotool.
   * @param {string} userId - Roblox user ID.
   * @param {object} event - Input event details.
   */
  injectInput(userId, event) {
    const device = this.activeDevices.get(userId);
    if (!device) return;

    const displayEnv = `DISPLAY=:${device.displayId}`;
    let command = '';

    switch (event.type) {
      case 'click':
        command = `${displayEnv} xdotool mousemove ${event.x} ${event.y} click 1`;
        break;
      case 'mousemove':
        command = `${displayEnv} xdotool mousemove ${event.x} ${event.y}`;
        break;
      case 'mousedown':
        command = `${displayEnv} xdotool mousemove ${event.x} ${event.y} mousedown 1`;
        break;
      case 'mouseup':
        command = `${displayEnv} xdotool mousemove ${event.x} ${event.y} mouseup 1`;
        break;
      case 'keydown':
        // xdotool keydown
        command = `${displayEnv} xdotool keydown "${this.mapKey(event.key)}"`;
        break;
      case 'keyup':
        command = `${displayEnv} xdotool keyup "${this.mapKey(event.key)}"`;
        break;
      case 'wheel':
        const button = event.direction === 'up' ? 4 : 5;
        command = `${displayEnv} xdotool click ${button}`;
        break;
      case 'type':
        command = `${displayEnv} xdotool type --delay 10 "${event.text}"`;
        break;
    }

    if (command) {
      exec(command, (err) => {
        if (err) {
          console.error(`Failed to inject input for user ${userId}:`, err);
        }
      });
    }
  }

  /**
   * Map JS keyboard event key to xdotool key name.
   */
  mapKey(key) {
    switch (key) {
      case ' ': return 'space';
      case 'ArrowUp': return 'Up';
      case 'ArrowDown': return 'Down';
      case 'ArrowLeft': return 'Left';
      case 'ArrowRight': return 'Right';
      case 'Enter': return 'Return';
      case 'Backspace': return 'BackSpace';
      case 'Escape': return 'Escape';
      case 'Tab': return 'Tab';
      case 'Shift': return 'Shift_L';
      case 'Control': return 'Control_L';
      case 'Alt': return 'Alt_L';
      default:
        // Lowercase alphanumeric keys work directly
        return key.length === 1 ? key : key;
    }
  }
}

module.exports = { DisplayManager };
