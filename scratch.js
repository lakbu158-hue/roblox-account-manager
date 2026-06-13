const { app } = require('electron');
const path = require('path');

app.name = 'roblox-account-manager';
app.setPath('userData', path.join(app.getPath('appData'), 'roblox-account-manager'));

app.whenReady().then(async () => {
  try {
    const { AccountStore } = require('./lib/account-store');
    const { RobloxAPI } = require('./lib/roblox-api');
    
    const store = new AccountStore();
    const accounts = store.getAccounts();
    if (accounts.length === 0) {
      console.log('No accounts');
      app.quit();
      return;
    }
    
    const acc = accounts[0];
    const cookie = store.getCookie(acc.id);
    
    const url = 'https://games.roblox.com/v1/private-servers/my-private-servers';
    console.log(`Fetching private servers...`);
    const res = await RobloxAPI.authenticatedFetch(url, cookie);
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Response keys: ${Object.keys(data)}`);
    if (data.data) {
      console.log(`Found ${data.data.length} private servers.`);
      if (data.data.length > 0) {
        console.log('First private server details:', JSON.stringify(data.data[0], null, 2));
      }
    }
  } catch (error) {
    console.error('Error:', error);
  } finally {
    app.quit();
  }
});
