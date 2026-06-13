const Store = require('electron-store');
const { RobloxAPI } = require('./lib/roblox-api');

const store = new Store({
  name: 'roblox-accounts',
  encryptionKey: 'roblox-account-manager-v1-key',
  cwd: '/home/anoubios/.config/roblox-account-manager'
});

const accounts = store.get('accounts', []);

if (accounts.length === 0) {
  console.log('No accounts stored.');
  process.exit(0);
}

const noldor = accounts.find(a => a.username === 'noldor2008');
if (!noldor) {
  console.log('noldor2008 not found.');
  process.exit(0);
}

RobloxAPI.authenticatedFetch('https://games.roblox.com/v1/private-servers/my-private-servers?limit=100', noldor.cookie)
  .then(async res => {
    console.log('Status:', res.status);
    if (res.ok) {
      const data = await res.json();
      console.log('Raw JSON:', JSON.stringify(data, null, 2));
    } else {
      console.log('Error:', await res.text());
    }
  })
  .catch(console.error);
