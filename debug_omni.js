const Store = require('electron-store');
const { RobloxAPI } = require('./lib/roblox-api');

// Initialize Store with the Electron app config path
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

const firstAccount = accounts[0];
console.log('Account name:', firstAccount.username);

RobloxAPI.getContinuePlayingGames(firstAccount.cookie)
  .then(async res => {
    console.log('Result length:', res.length);
    console.log('Result:', JSON.stringify(res, null, 2));

    // Let's also fetch raw omni response
    const crypto = require('crypto');
    const sessionId = crypto.randomUUID();
    const csrfToken = await RobloxAPI.getCsrfToken(firstAccount.cookie);
    const response = await RobloxAPI.authenticatedFetch(
      'https://apis.roblox.com/discovery-api/omni-recommendation',
      firstAccount.cookie,
      {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': csrfToken
        },
        body: JSON.stringify({
          pageType: 'Home',
          sessionId: sessionId
        })
      }
    );
    console.log('Raw status:', response.status);
    if (response.ok) {
      const data = await response.json();
      console.log('Raw sorts count:', data.sorts?.length);
      data.sorts?.forEach(s => {
        console.log(`Sort topicId: ${s.topicId}, topicLayout: ${s.topicLayout}, topicName: ${s.topicName}, topic: ${s.topic}, recommendationListCount: ${s.recommendationList?.length}`);
      });
    } else {
      console.log('Raw error body:', await response.text());
    }
  })
  .catch(console.error);
