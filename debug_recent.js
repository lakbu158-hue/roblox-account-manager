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

const recentGamesKey = (userId) => `recentGames.${userId}`;

accounts.forEach(async acc => {
  console.log(`\n========================================`);
  console.log(`Account: ${acc.username} (ID: ${acc.id})`);
  const localGames = store.get(recentGamesKey(acc.id), []);
  console.log(`Local games count:`, localGames.length);
  console.log(`Local games:`, JSON.stringify(localGames));

  try {
    const apiGames = await RobloxAPI.getContinuePlayingGames(acc.cookie);
    console.log(`API games count:`, apiGames.length);
    console.log(`API games:`, JSON.stringify(apiGames));
  } catch (err) {
    console.log(`API games fetch error:`, err.message);
  }
});
