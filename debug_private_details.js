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

// Let's query details for the first active private server in our previous list
// "privateServerId": 1781865651 for placeId 16146832113 (Anime Vanguards)
const privateServerId = 1781865651;

RobloxAPI.authenticatedFetch(`https://games.roblox.com/v1/private-servers/${privateServerId}`, noldor.cookie)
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
