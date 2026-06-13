/**
 * Main renderer logic for Roblox Account Manager.
 * Handles UI interactions, account rendering, modals, context menu, toasts, dashboard, and i18n.
 */

// ─── State ───────────────────────────────────────────────────────
let accounts = [];
let translations = {};
let contextMenuTarget = null;

// Dashboard state
let activeAccount = null;
let currentSearchTimeout = null;
let currentFriendsList = [];
let selectedGame = null;
let serverType = 'Public';
let serverCursor = '';
let serversLoaded = [];
let serverLoadRequestId = 0;

// Virtual devices state
let runningDevices = new Set();
let controlModalActiveUserId = null;
let isControlMouseDown = false;

// ─── DOM References ──────────────────────────────────────────────
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const viewAccounts = $('#view-accounts');
const viewDashboard = $('#view-dashboard');
const viewFriends = $('#view-friends');

const accountsGrid = $('#accounts-grid');
const emptyState = $('#empty-state');
const accountCount = $('#account-count');

// Modals
const modalAdd = $('#modal-add');
const modalConfirm = $('#modal-confirm');
const modalSettings = $('#modal-settings');
const modalServers = $('#modal-servers');
const modalProfile = $('#modal-profile');
const modalLoading = $('#modal-loading');
const modalGroup = $('#modal-group');
const modalRelogin = $('#modal-relogin');
const modalLogs = $('#modal-logs');

const contextMenu = $('#context-menu');
const toastContainer = $('#toast-container');

// Log Panel State
let allLogs = [];
let activeLogFilter = 'all';


// ─── Init ────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);

async function init() {
  await loadTranslations();
  await loadAccounts();
  setupEventListeners();
  setupWindowControls();

  // Initialize virtual devices state
  runningDevices = new Set(await window.api.getActiveDevices());
  setupVirtualDevicesListeners();

  // Listen for background account updates
  window.api.onAccountsUpdated(async () => {
    await loadAccounts();
  });

  // Listen for real-time application logs
  window.api.onAppLog((entry) => {
    appendLogEntry(entry);
  });
}

// ─── i18n ────────────────────────────────────────────────────────
async function loadTranslations() {
  translations = await window.api.getTranslations();
  applyTranslations();
}

function applyTranslations() {
  $$('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (translations[key]) el.textContent = translations[key];
  });
  $$('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (translations[key]) el.placeholder = translations[key];
  });
}

// ─── Accounts ────────────────────────────────────────────────────
// ─── Accounts ────────────────────────────────────────────────────
async function loadAccounts() {
  accounts = await window.api.getAccounts();
  updateGroupFilterDropdown();
  filterAndRenderAccounts();
}

function updateGroupFilterDropdown() {
  const groupFilterSelect = document.getElementById('group-filter');
  if (!groupFilterSelect) return;
  const currentSelection = groupFilterSelect.value;
  const groups = new Set();
  accounts.forEach(a => {
    if (a.group) groups.add(a.group);
  });
  const sortedGroups = Array.from(groups).sort();
  groupFilterSelect.innerHTML = '';
  
  const optAll = document.createElement('option');
  optAll.value = 'all';
  optAll.textContent = translations.filterAllGroups || 'All Groups';
  groupFilterSelect.appendChild(optAll);

  const optNone = document.createElement('option');
  optNone.value = 'none';
  optNone.textContent = translations.filterNoGroup || 'No Group';
  groupFilterSelect.appendChild(optNone);

  sortedGroups.forEach(group => {
    const opt = document.createElement('option');
    opt.value = group;
    opt.textContent = group;
    groupFilterSelect.appendChild(opt);
  });

  if (Array.from(groupFilterSelect.options).some(o => o.value === currentSelection)) {
    groupFilterSelect.value = currentSelection;
  } else {
    groupFilterSelect.value = 'all';
  }
}

function filterAndRenderAccounts() {
  const searchQuery = (document.getElementById('accounts-search')?.value || '').toLowerCase().trim();
  const groupFilter = document.getElementById('group-filter')?.value || 'all';

  const filtered = accounts.filter(account => {
    const nameMatch = account.username.toLowerCase().includes(searchQuery) || 
                      account.displayName.toLowerCase().includes(searchQuery);
    let groupMatch = true;
    if (groupFilter === 'none') {
      groupMatch = !account.group;
    } else if (groupFilter !== 'all') {
      groupMatch = account.group === groupFilter;
    }
    return nameMatch && groupMatch;
  });

  accountCount.textContent = filtered.length;

  if (filtered.length === 0) {
    accountsGrid.style.display = 'none';
    if (accounts.length === 0) {
      emptyState.style.display = '';
    } else {
      accountsGrid.innerHTML = '';
      accountsGrid.style.display = '';
    }
    return;
  }

  emptyState.style.display = 'none';
  accountsGrid.style.display = '';
  accountsGrid.innerHTML = '';

  filtered.forEach((account, index) => {
    const card = createAccountCard(account, index);
    accountsGrid.appendChild(card);
  });
}

function renderAccounts() {
  filterAndRenderAccounts();
}

function createAccountCard(account, index) {
  const card = document.createElement('div');
  card.className = 'account-card';
  if (account.status === 'expired') {
    card.classList.add('expired');
  }
  card.dataset.userId = account.id;
  card.style.animationDelay = `${index * 0.05}s`;

  const avatarContent = account.avatarUrl
    ? `<img src="${account.avatarUrl}" alt="${account.displayName}" loading="lazy">`
    : `<div class="avatar-placeholder">${account.displayName.charAt(0).toUpperCase()}</div>`;

  const groupBadge = account.group 
    ? `<div class="account-group-badge">${account.group}</div>` 
    : '';

  const statusBadge = account.status === 'expired'
    ? `<div class="account-status-badge">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        Expired
       </div>`
    : '';

  const buttonText = account.status === 'expired'
    ? (translations.ctxRelogin || 'Re-login')
    : (translations.launch || 'Launch');

  const buttonIcon = account.status === 'expired'
    ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`
    : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>`;

  card.innerHTML = `
    ${groupBadge}
    ${statusBadge}
    <div class="account-avatar">${avatarContent}</div>
    <div class="account-display-name" title="${account.displayName}">${account.displayName}</div>
    <div class="account-username" title="@${account.username}">@${account.username}</div>
    <button class="account-launch-btn" data-action="launch">
      ${buttonIcon}
      ${buttonText}
    </button>
  `;

  // Attach error handler to avatar image
  const avatarImg = card.querySelector('.account-avatar img');
  if (avatarImg) {
    avatarImg.addEventListener('error', () => {
      const parent = avatarImg.parentElement;
      if (parent) {
        parent.innerHTML = `<div class="avatar-placeholder">${account.displayName.charAt(0).toUpperCase()}</div>`;
      }
    });
  }

  // Left click opens dashboard
  card.addEventListener('click', (e) => {
    if (e.target.closest('[data-action="launch"]')) return;
    openDashboard(account);
  });

  // Double click to launch/re-login
  card.addEventListener('dblclick', (e) => {
    e.preventDefault();
    if (account.status === 'expired') {
      showReloginModal(account);
    } else {
      launchAccount(account.id);
    }
  });

  // Launch button click
  card.querySelector('[data-action="launch"]').addEventListener('click', (e) => {
    e.stopPropagation();
    if (account.status === 'expired') {
      showReloginModal(account);
    } else {
      launchAccount(account.id);
    }
  });

  // Right-click context menu
  card.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showContextMenu(e, account);
  });

  return card;
}

async function launchAccount(userId) {
  const card = accountsGrid.querySelector(`[data-user-id="${userId}"]`);
  if (card) card.classList.add('launching');
  
  showToast(translations.toastLaunching || 'Launching Roblox...', 'info');

  const result = await window.api.launchAccount(userId);

  if (card) {
    setTimeout(() => card.classList.remove('launching'), 2000);
  }

  if (!result.success) {
    if (result.error === 'SOBER_NOT_FOUND') {
      showToast(translations.toastSoberNotFound || 'Sober not found', 'error');
    } else {
      showToast(`${translations.toastLaunchError || 'Launch failed'}: ${result.error}`, 'error');
    }
  }

  await loadAccounts();
}

// ─── Dashboard Logic ─────────────────────────────────────────────
async function openDashboard(account) {
  activeAccount = account;
  
  // Update dashboard header info
  const avatarEl = $('#dashboard-avatar');
  const avatarContent = account.avatarUrl
    ? `<img src="${account.avatarUrl}" alt="${account.displayName}">`
    : `<div class="avatar-placeholder">${account.displayName.charAt(0).toUpperCase()}</div>`;
  avatarEl.innerHTML = avatarContent;
  
  $('#dashboard-display-name').textContent = account.displayName;
  $('#dashboard-username').textContent = `@${account.username}`;
  $('#dashboard-robux-value').textContent = '...';
  
  // Clear search field
  $('#game-search-input').value = '';
  $('#game-search-section').style.display = 'none';
  $('#game-search-hint').style.display = '';

  // Switch view
  viewAccounts.style.display = 'none';
  viewDashboard.style.display = '';

  // Fetch dashboard stats in parallel
  loadDashboardData(account.id);
}

function closeDashboard() {
  activeAccount = null;
  viewDashboard.style.display = 'none';
  viewAccounts.style.display = '';
}

async function loadDashboardData(userId) {
  // Robux
  window.api.getRobuxBalance(userId).then(robux => {
    $('#dashboard-robux-value').textContent = robux.toLocaleString();
  });

  // Recent games
  loadRecentGames(userId);

  // Friends list
  loadFriendsList(userId);
}

async function loadRecentGames(userId) {
  const recentGrid = $('#recent-games-grid');
  const recentEmpty = $('#recent-games-empty');
  
  recentGrid.innerHTML = '';
  const games = await window.api.getRecentGames(userId);

  if (games.length === 0) {
    recentGrid.style.display = 'none';
    recentEmpty.style.display = '';
    return;
  }

  recentGrid.style.display = '';
  recentEmpty.style.display = 'none';

  games.forEach(game => {
    const card = createGameCard(game);
    recentGrid.appendChild(card);
  });
}

function createGameCard(game) {
  const card = document.createElement('div');
  card.className = 'game-card';
  
  const imgUrl = game.thumbnailUrl || 'https://images.roblox.com/placeholder.png';
  card.innerHTML = `
    <div class="game-thumbnail">
      <img src="${imgUrl}" alt="${game.name}" loading="lazy">
    </div>
    <div class="game-info">
      <div class="game-name" title="${game.name}">${game.name}</div>
      <div class="game-stats">
        <span class="game-players">${game.playerCount ? `${game.playerCount.toLocaleString()} ${translations.dashboardActive || 'active'}` : ''}</span>
      </div>
    </div>
  `;

  card.addEventListener('click', () => {
    openServerBrowser(game);
  });

  return card;
}

// ─── Game Search ─────────────────────────────────────────────────
function handleGameSearch() {
  const query = $('#game-search-input').value.trim();
  const searchSection = $('#game-search-section');
  const searchResults = $('#game-search-results');
  const searchHint = $('#game-search-hint');

  if (currentSearchTimeout) clearTimeout(currentSearchTimeout);

  if (!query) {
    searchSection.style.display = 'none';
    searchHint.style.display = '';
    return;
  }

  searchHint.style.display = 'none';
  
  currentSearchTimeout = setTimeout(async () => {
    searchResults.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 24px;"><div class="spinner spinner-sm"></div></div>';
    searchSection.style.display = '';

    const results = await window.api.searchGames(query);
    searchResults.innerHTML = '';

    if (results.length === 0) {
      searchResults.innerHTML = `<div style="grid-column: 1/-1;" class="game-empty">${translations.dashboardSearchEmpty || 'No games found'}</div>`;
      return;
    }

    results.forEach(game => {
      const card = createGameCard(game);
      searchResults.appendChild(card);
    });
  }, 400);
}

// ─── Friends & Presence ──────────────────────────────────────────
async function loadFriendsList(userId) {
  const friendsList = $('#friends-list');
  const friendsEmpty = $('#friends-empty');
  const friendsLoading = $('#friends-loading');

  friendsList.innerHTML = '';
  friendsEmpty.style.display = 'none';
  friendsLoading.style.display = '';

  try {
    const friends = await window.api.getFriends(userId);
    currentFriendsList = friends;

    if (friends.length === 0) {
      friendsLoading.style.display = 'none';
      friendsEmpty.style.display = '';
      return;
    }

    // Sort by presence type (InGame, InStudio, Online, Offline)
    // Get presence for all friends to guarantee accurate online status
    const friendIds = friends.map(f => f.id);
    let presenceMap = {};

    if (friendIds.length > 0) {
      // presence API accepts max 100 IDs per request
      for (let i = 0; i < friendIds.length; i += 100) {
        const batch = friendIds.slice(i, i + 100);
        const presences = await window.api.getFriendsPresence(userId, batch);
        presences.forEach(p => {
          presenceMap[p.userId] = p;
        });
      }
    }

    // Enrich friends list with presence information
    friends.forEach(f => {
      const presence = presenceMap[f.id];
      if (presence) {
        f.presenceType = presence.userPresenceType;
        f.lastLocation = presence.lastLocation;
        f.placeId = presence.placeId;
        f.universeId = presence.universeId;
        f.rootPlaceId = presence.rootPlaceId;
        f.gameId = presence.gameId; // Server Job ID
        f.isOnline = presence.userPresenceType !== 0;
      } else {
        f.presenceType = 0; // Offline
        f.isOnline = false;
      }
    });

    // Sort: 2 (InGame), 3 (InStudio), 1 (Online), 0 (Offline)
    friends.sort((a, b) => {
      if (a.presenceType !== b.presenceType) {
        // We want InGame (2) first, then Studio (3), then Online (1), then Offline (0)
        const priority = { 2: 4, 3: 3, 1: 2, 0: 1 };
        return (priority[b.presenceType] || 0) - (priority[a.presenceType] || 0);
      }
      return a.displayName.localeCompare(b.displayName);
    });

    friendsLoading.style.display = 'none';

    // Render top 10 on the dashboard sidebar
    friends.slice(0, 10).forEach(friend => {
      const el = createFriendItem(friend);
      friendsList.appendChild(el);
    });

  } catch (error) {
    friendsLoading.style.display = 'none';
    friendsEmpty.style.display = '';
  }
}

function createFriendItem(friend) {
  const el = document.createElement('div');
  el.className = 'friend-item';
  
  const statusClasses = {
    0: 'friend-status-offline',
    1: 'friend-status-online',
    2: 'friend-status-ingame',
    3: 'friend-status-instudio'
  };
  const statusClass = statusClasses[friend.presenceType] || 'friend-status-offline';

  // Display status details if InGame
  let statusText = '';
  if (friend.presenceType === 2) {
    statusText = `<span class="friend-status-text" title="${friend.lastLocation}">${friend.lastLocation}</span>`;
  } else if (friend.presenceType === 3) {
    statusText = `<span class="friend-status-text" style="color:#ff7f00;">Studio</span>`;
  }

  const avatarSrc = friend.avatarUrl || 'https://images.roblox.com/placeholder-avatar.png';

  el.innerHTML = `
    <div class="friend-info">
      <div class="friend-avatar-wrap">
        <img class="friend-avatar" src="${avatarSrc}" alt="">
        <div class="friend-status-indicator ${statusClass}"></div>
      </div>
      <div class="friend-names">
        <span class="friend-display">${friend.displayName}</span>
        <span class="friend-user">@${friend.name}</span>
      </div>
    </div>
    ${statusText}
  `;

  el.addEventListener('click', () => {
    openFriendProfile(friend.id);
  });

  return el;
}

// ─── Friends Full List View ──────────────────────────────────────
function openFriendsFullView() {
  viewDashboard.style.display = 'none';
  viewFriends.style.display = '';
  renderFullFriendsList('all');
}

function closeFriendsFullView() {
  viewFriends.style.display = 'none';
  viewDashboard.style.display = '';
}

function renderFullFriendsList(filter = 'all', searchVal = '') {
  const listEl = $('#friends-full-list');
  listEl.innerHTML = '';

  let filtered = currentFriendsList;

  if (filter === 'online') {
    filtered = currentFriendsList.filter(f => f.presenceType === 1 || f.presenceType === 2 || f.presenceType === 3);
  } else if (filter === 'ingame') {
    filtered = currentFriendsList.filter(f => f.presenceType === 2);
  } else if (filter === 'offline') {
    filtered = currentFriendsList.filter(f => f.presenceType === 0);
  }

  if (searchVal) {
    const s = searchVal.toLowerCase();
    filtered = filtered.filter(f => f.displayName.toLowerCase().includes(s) || f.name.toLowerCase().includes(s));
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 40px;">${translations.friendsEmpty || 'No friends found'}</div>`;
    return;
  }

  filtered.forEach(friend => {
    const card = document.createElement('div');
    card.className = 'friend-card-full';

    const statusClasses = {
      0: 'friend-status-offline',
      1: 'friend-status-online',
      2: 'friend-status-ingame',
      3: 'friend-status-instudio'
    };
    const statusClass = statusClasses[friend.presenceType] || 'friend-status-offline';

    let joinBtn = '';
    if (friend.presenceType === 2 && friend.placeId) {
      joinBtn = `
        <button class="btn btn-sm btn-primary btn-join-friend" data-place-id="${friend.placeId}" data-job-id="${friend.gameId}">
          ${translations.friendsJoinGame || 'Join'}
        </button>
      `;
    }

    const avatarSrc = friend.avatarUrl || 'https://images.roblox.com/placeholder-avatar.png';

    card.innerHTML = `
      <div class="friend-info">
        <div class="friend-avatar-wrap">
          <img class="friend-avatar" src="${avatarSrc}" alt="">
          <div class="friend-status-indicator ${statusClass}"></div>
        </div>
        <div class="friend-names">
          <span class="friend-display">${friend.displayName}</span>
          <span class="friend-user">@${friend.name}</span>
          ${friend.presenceType === 2 ? `<span style="font-size: 11px; color: #00a2ff; margin-top:2px; font-weight:500;">${friend.lastLocation}</span>` : ''}
        </div>
      </div>
      <div class="friend-card-actions">
        <button class="btn btn-sm btn-ghost btn-view-profile" data-user-id="${friend.id}">${translations.friendsViewProfile || 'Profile'}</button>
        ${joinBtn}
      </div>
    `;

    card.querySelector('.btn-view-profile').addEventListener('click', () => {
      openFriendProfile(friend.id);
    });

    if (joinBtn) {
      card.querySelector('.btn-join-friend').addEventListener('click', () => {
        joinGameServer(friend.placeId, friend.gameId, {
          placeId: friend.placeId,
          name: friend.lastLocation || 'Game',
          universeId: friend.universeId || 0
        });
      });
    }

    listEl.appendChild(card);
  });
}

// ─── Server Browser Modal ────────────────────────────────────────
function openServerBrowser(game) {
  selectedGame = game;
  serverType = 'Public';
  serverCursor = '';
  serversLoaded = [];
  
  $('#server-game-name').textContent = game.name;
  
  // Set tab classes
  $$('.server-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.serverType === serverType);
  });

  showModal(modalServers);
  loadGameServers();
}

async function loadGameServers(loadMore = false) {
  if (!selectedGame || !selectedGame.placeId) return;

  const listEl = $('#server-list');
  const loadingEl = $('#server-loading');
  const emptyEl = $('#server-empty');
  const loadMoreBtn = $('#btn-load-more-servers');

  if (!loadMore) {
    serverLoadRequestId++;
    listEl.innerHTML = '';
    serversLoaded = [];
    serverCursor = '';
  }
  const currentRequestId = serverLoadRequestId;

  loadingEl.style.display = '';
  emptyEl.style.display = 'none';
  loadMoreBtn.style.display = 'none';

  try {
    let data = await window.api.getGameServers(activeAccount ? activeAccount.id : 0, selectedGame.placeId, serverType, serverCursor);
    
    if (currentRequestId !== serverLoadRequestId) return;

    if (serverType === 'Friend') {
      const friendServers = [];
      if (currentFriendsList) {
        currentFriendsList.forEach(friend => {
          if (friend.presenceType === 2 && friend.gameId) {
            const placeMatch = Number(friend.placeId) === Number(selectedGame.placeId);
            const universeMatch = friend.universeId && Number(friend.universeId) === Number(selectedGame.universeId);
            if (placeMatch || universeMatch) {
              friendServers.push({
                id: friend.gameId,
                placeId: friend.placeId,
                maxPlayers: 0,
                playing: 1,
                isFriendServer: true,
                friendName: friend.displayName,
                friendUsername: friend.name,
                friendAvatar: friend.avatarUrl
              });
            }
          }
        });
      }

      // Merge friendServers into data.servers, deduplicating by server ID (JobId)
      const mergedServers = [...data.servers];
      friendServers.forEach(fs => {
        const existing = mergedServers.find(s => s.id === fs.id);
        if (existing) {
          existing.friendName = fs.friendName;
          existing.friendUsername = fs.friendUsername;
          existing.friendAvatar = fs.friendAvatar;
          existing.isFriendServer = true;
          if (fs.placeId) {
            existing.placeId = fs.placeId;
          }
        } else {
          mergedServers.push(fs);
        }
      });
      data.servers = mergedServers;
    }

    loadingEl.style.display = 'none';

    if (!loadMore && data.servers.length === 0) {
      emptyEl.style.display = '';
      return;
    }

    serversLoaded = serversLoaded.concat(data.servers);
    serverCursor = data.nextCursor || '';

    data.servers.forEach(server => {
      const el = document.createElement('div');
      el.className = 'server-item';

      if (server.isPrivate) {
        el.innerHTML = `
          <div class="server-info">
            <span class="server-player-count" style="color: var(--primary-light); font-weight: 600;">${server.name}</span>
            <div class="server-details">
              <span>Owner: @${server.ownerName}</span>
            </div>
          </div>
          <button class="btn btn-sm btn-primary btn-join-server">
            ${translations.serverJoin || 'Join'}
          </button>
        `;
      } else if (serverType === 'Friend' || server.friendName) {
        const friendName = server.friendName || 'Friend';
        const friendUsername = server.friendUsername ? `@${server.friendUsername}` : '';
        const avatarSrc = server.friendAvatar || 'https://images.roblox.com/placeholder-avatar.png';
        
        el.innerHTML = `
          <div class="server-info">
            <div class="server-friend-profile">
              <img class="server-friend-avatar" src="${avatarSrc}" alt="">
              <div class="server-friend-details">
                <span class="server-friend-name">${friendName}</span>
                <span class="server-friend-username">${friendUsername}</span>
              </div>
            </div>
            ${server.playing && server.maxPlayers ? `
              <div class="server-details" style="margin-top: 4px;">
                <span>Players: ${server.playing}/${server.maxPlayers}</span>
              </div>
            ` : ''}
          </div>
          <button class="btn btn-sm btn-primary btn-join-server">
            ${translations.serverJoin || 'Join'}
          </button>
        `;
      } else {
        const current = server.playing || 0;
        const max = server.maxPlayers || 1;
        const fillPercent = Math.min((current / max) * 100, 100);
        const isFull = current >= max;

        el.innerHTML = `
          <div class="server-info">
            <span class="server-player-count">${current}/${max} ${translations.serverPlayers || 'players'}</span>
            <div class="server-bar-bg">
              <div class="server-bar-fill" style="width: ${fillPercent}%"></div>
            </div>
            <div class="server-details">
              ${server.ping ? `<span>Ping: ${server.ping}${translations.serverPing || 'ms'}</span>` : ''}
              ${server.fps ? `<span>FPS: ${Math.round(server.fps)}</span>` : ''}
            </div>
          </div>
          <button class="btn btn-sm btn-primary btn-join-server" ${isFull ? 'disabled' : ''}>
            ${isFull ? (translations.serverSlotsFull || 'Full') : (translations.serverJoin || 'Join')}
          </button>
        `;
      }

      el.querySelector('.btn-join-server').addEventListener('click', () => {
        const joinPlaceId = server.placeId || selectedGame.placeId;
        joinGameServer(joinPlaceId, server.id, selectedGame, server.isPrivate);
      });

      listEl.appendChild(el);
    });

    if (serverCursor) {
      loadMoreBtn.style.display = '';
    }

  } catch (error) {
    if (currentRequestId !== serverLoadRequestId) return;
    loadingEl.style.display = 'none';
    if (!loadMore) emptyEl.style.display = '';
  }
}

async function joinGameServer(placeId, jobId = null, gameData = null, isPrivate = false) {
  if (!activeAccount) return;

  showToast(translations.toastJoiningGame || 'Joining game...', 'info');

  const result = await window.api.joinGame(activeAccount.id, placeId, jobId, gameData, isPrivate);

  if (result.success) {
    showToast(translations.toastJoinSuccess || 'Launching game...', 'success');
    hideModal(modalServers);
    hideModal(modalProfile);
  } else {
    showToast(`${translations.toastJoinError || 'Failed to join'}: ${result.error}`, 'error');
  }

  // Refresh recent games grid
  if (activeAccount) {
    loadRecentGames(activeAccount.id);
  }
}

// ─── Friend Profile Modal ────────────────────────────────────────
async function openFriendProfile(friendId) {
  showModal(modalProfile);
  const content = $('#profile-content');
  content.innerHTML = '<div class="profile-loading"><div class="spinner"></div></div>';

  try {
    const profile = await window.api.getUserProfile(friendId, activeAccount ? activeAccount.id : null);
    if (!profile) {
      content.innerHTML = `<div class="profile-no-data">${translations.toastLoadingProfile || 'Error loading profile'}</div>`;
      return;
    }

    const presence = profile.presence;
    let presenceHtml = '';
    
    if (presence && presence.userPresenceType === 2) {
      presenceHtml = `
        <div class="profile-presence-box">
          <div class="profile-presence-info">
            <span class="profile-presence-label">${translations.profileCurrentlyPlaying || 'Currently Playing'}</span>
            <span class="profile-presence-game">${presence.lastLocation || 'Experience'}</span>
          </div>
          <button class="btn btn-sm btn-primary btn-profile-join" data-place-id="${presence.placeId}" data-job-id="${presence.gameId}">
            ${translations.profileJoinGame || 'Join Game'}
          </button>
        </div>
      `;
    }

    const avatarUrl = profile.fullBodyAvatar || profile.avatarUrl || 'https://images.roblox.com/placeholder-avatar.png';
    const description = profile.description ? profile.description : (translations.profileNoDescription || 'No description');
    
    // Created experiences
    let gamesHtml = '';
    if (profile.games && profile.games.length > 0) {
      profile.games.forEach(g => {
        gamesHtml += `
          <div class="profile-game-item">
            <div class="profile-game-info">
              <span class="profile-game-name">${g.name}</span>
              <span class="profile-game-visits">${g.visits.toLocaleString()} visits • ${g.playing} playing</span>
            </div>
            <button class="btn btn-sm btn-ghost btn-game-play" data-place-id="${g.placeId}">
              ${translations.launch || 'Play'}
            </button>
          </div>
        `;
      });
    } else {
      gamesHtml = `<div class="profile-no-data">${translations.profileNoGames || 'No experiences created'}</div>`;
    }

    // Badges list
    let badgesHtml = '';
    if (profile.badges && profile.badges.length > 0) {
      profile.badges.forEach(b => {
        const iconId = b.displayIconImageId || b.iconImageId;
        const iconUrl = iconId ? `https://tr.rbxcdn.com/1879ec36e65a58e2d46e27b952d76632/150/150/BadgeIcon/Png` : 'https://images.roblox.com/placeholder-badge.png';
        badgesHtml += `
          <div class="profile-badge-item" title="${b.description || b.name}">
            <img class="profile-badge-icon" src="${iconUrl}">
            <span class="profile-badge-name">${b.name}</span>
          </div>
        `;
      });
    } else {
      badgesHtml = `<div class="profile-no-data">${translations.profileNoBadges || 'No badges to show'}</div>`;
    }

    content.innerHTML = `
      <div class="profile-grid">
        <div class="profile-avatar-column">
          <div class="profile-avatar-large">
            <img src="${avatarUrl}" alt="">
          </div>
          <a href="https://www.roblox.com/users/${profile.id}/profile" target="_blank" class="btn btn-ghost btn-sm">
            ${translations.profileViewOnRoblox || 'View on Roblox'}
          </a>
        </div>
        <div class="profile-details-column">
          <div class="profile-name-section">
            <span class="profile-display">${profile.displayName}</span>
            <span class="profile-user">@${profile.name}</span>
          </div>
          
          ${presenceHtml}

          <div class="profile-stats-row">
            <div class="profile-stat-item">
              <span class="profile-stat-value">${profile.friendsCount}</span>
              <span class="profile-stat-label">${translations.profileFriends || 'Friends'}</span>
            </div>
            <div class="profile-stat-item">
              <span class="profile-stat-value">${profile.followersCount}</span>
              <span class="profile-stat-label">${translations.profileFollowers || 'Followers'}</span>
            </div>
          </div>

          <div class="profile-about">
            <span class="profile-about-title">${translations.profileDescription || 'About'}</span>
            <div class="profile-about-text">${description}</div>
          </div>

          <div class="profile-sub-section">
            <span class="profile-sub-title">${translations.profileCreatedGames || 'Experiences'}</span>
            <div class="profile-games-list">${gamesHtml}</div>
          </div>

          <div class="profile-sub-section">
            <span class="profile-sub-title">${translations.profileBadges || 'Badges'}</span>
            <div class="profile-badges-list">${badgesHtml}</div>
          </div>
        </div>
      </div>
    `;

    // Hook listeners
    if (presence && presence.userPresenceType === 2) {
      content.querySelector('.btn-profile-join').addEventListener('click', () => {
        joinGameServer(presence.placeId, presence.gameId, {
          placeId: presence.placeId,
          name: presence.lastLocation || 'Game',
          universeId: presence.universeId || 0
        });
      });
    }

    content.querySelectorAll('.btn-game-play').forEach(btn => {
      btn.addEventListener('click', () => {
        joinGameServer(btn.dataset.placeId);
      });
    });

    // Handle badge image load errors programmatically
    content.querySelectorAll('.profile-badge-icon').forEach(img => {
      img.addEventListener('error', () => {
        img.src = 'https://images.roblox.com/placeholder-badge.png';
      });
    });

    // Handle large profile avatar image load errors programmatically
    const largeAvatarImg = content.querySelector('.profile-avatar-large img');
    if (largeAvatarImg) {
      largeAvatarImg.addEventListener('error', () => {
        largeAvatarImg.src = 'https://images.roblox.com/placeholder-avatar.png';
      });
    }

  } catch (error) {
    content.innerHTML = `<div class="profile-no-data">${translations.toastLoadingProfile || 'Error loading profile'}</div>`;
  }
}

// ─── Context Menu ────────────────────────────────────────────────
function showContextMenu(e, account) {
  contextMenuTarget = account;
  contextMenu.style.display = 'block';

  const x = Math.min(e.clientX, window.innerWidth - 220);
  const y = Math.min(e.clientY, window.innerHeight - 200);
  contextMenu.style.left = `${x}px`;
  contextMenu.style.top = `${y}px`;
}

function hideContextMenu() {
  contextMenu.style.display = 'none';
  contextMenuTarget = null;
}

// ─── Modals ──────────────────────────────────────────────────────
function showModal(modal) {
  modal.style.display = '';
}

function hideModal(modal) {
  modal.style.display = 'none';
}

function showAddModal() {
  $('#input-cookie').value = '';
  modalLoading.style.display = 'none';
  showModal(modalAdd);
}

function showConfirmRemove(account) {
  const preview = $('#confirm-account-preview');
  const imgSrc = account.avatarUrl || '';
  const initial = account.displayName.charAt(0).toUpperCase();

  preview.innerHTML = `
    ${imgSrc ? `<img src="${imgSrc}" alt="">` : `<div class="avatar-placeholder" style="width:40px;height:40px;font-size:16px;border-radius:50;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:white;border-radius:50%;">${initial}</div>`}
    <div class="confirm-account-info">
      <span class="display-name">${account.displayName}</span>
      <span class="username">@${account.username}</span>
    </div>
  `;

  $('#btn-confirm-remove').onclick = async () => {
    await window.api.removeAccount(account.id);
    hideModal(modalConfirm);
    showToast(translations.toastAccountRemoved || 'Account removed', 'success');
    await loadAccounts();
  };

  showModal(modalConfirm);
}

let activeModalTargetAccount = null;

function showGroupModal(account) {
  activeModalTargetAccount = account;
  $('#input-group-tag').value = account.group || '';
  showModal(modalGroup);
}

async function saveGroupTag() {
  if (!activeModalTargetAccount) return;
  const newGroup = $('#input-group-tag').value.trim();
  const result = await window.api.setAccountGroup(activeModalTargetAccount.id, newGroup);
  if (result.success) {
    hideModal(modalGroup);
    await loadAccounts();
    showToast(translations.toastAccountRefreshed || 'Refreshed', 'success');
  }
}

function showReloginModal(account) {
  activeModalTargetAccount = account;
  $('#input-relogin-cookie').value = '';
  showModal(modalRelogin);
}

async function submitReloginCookie() {
  if (!activeModalTargetAccount) return;
  const cookie = $('#input-relogin-cookie').value.trim();
  if (!cookie) return;

  modalLoading.style.display = '';
  const result = await window.api.reloginAccount(activeModalTargetAccount.id, cookie);
  modalLoading.style.display = 'none';

  if (result.success) {
    hideModal(modalRelogin);
    showToast(translations.reloginSuccess || 'Session restored!', 'success');
    await loadAccounts();
  } else {
    if (result.error === 'INVALID_COOKIE') {
      showToast(translations.toastInvalidCookie || 'Invalid cookie', 'error');
    } else {
      showToast(result.error, 'error');
    }
  }
}

// ─── Toasts ──────────────────────────────────────────────────────
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('toast-out');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ─── Event Listeners ─────────────────────────────────────────────
function setupEventListeners() {
  // Add account buttons
  $('#btn-add-account').addEventListener('click', showAddModal);
  $('#btn-add-empty')?.addEventListener('click', showAddModal);

  // Modal close buttons
  $('#modal-add-close').addEventListener('click', () => hideModal(modalAdd));
  $('#modal-settings-close').addEventListener('click', () => hideModal(modalSettings));
  $('#modal-servers-close').addEventListener('click', () => hideModal(modalServers));
  $('#modal-profile-close').addEventListener('click', () => hideModal(modalProfile));
  $('#btn-confirm-cancel').addEventListener('click', () => hideModal(modalConfirm));
  $('#modal-group-close').addEventListener('click', () => hideModal(modalGroup));
  $('#btn-group-cancel').addEventListener('click', () => hideModal(modalGroup));
  $('#modal-relogin-close').addEventListener('click', () => hideModal(modalRelogin));
  $('#btn-relogin-cancel').addEventListener('click', () => hideModal(modalRelogin));
  $('#modal-logs-close').addEventListener('click', () => hideModal(modalLogs));

  // Save/Submit buttons
  $('#btn-group-save').addEventListener('click', saveGroupTag);
  $('#btn-relogin-submit').addEventListener('click', submitReloginCookie);

  // Search & Filter listeners
  $('#accounts-search').addEventListener('input', filterAndRenderAccounts);
  $('#group-filter').addEventListener('change', filterAndRenderAccounts);

  // Settings multi-instance checkbox
  $('#setting-multi-instance').addEventListener('change', async (e) => {
    await window.api.updateSettings({ multiInstance: e.target.checked });
  });

  // Dashboard back button
  $('#btn-dashboard-back').addEventListener('click', closeDashboard);

  // Search input listeners
  $('#game-search-input').addEventListener('input', handleGameSearch);

  // Server browser tab buttons
  $$('.server-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      serverType = tab.dataset.serverType;
      $$('.server-tab').forEach(t => t.classList.toggle('active', t === tab));
      loadGameServers();
    });
  });

  // Server Load More button
  $('#btn-load-more-servers').addEventListener('click', () => {
    loadGameServers(true);
  });

  // Server Quick Join
  $('#btn-quick-join').addEventListener('click', async () => {
    if (!selectedGame || !activeAccount) return;
    showToast(translations.toastJoiningGame || 'Joining game...', 'info');
    const result = await window.api.quickJoinGame(activeAccount.id, selectedGame.placeId, selectedGame);
    if (result.success) {
      showToast(translations.toastJoinSuccess || 'Launching game...', 'success');
      hideModal(modalServers);
    } else {
      showToast(`${translations.toastJoinError || 'Failed to join'}: ${result.error}`, 'error');
    }
    loadRecentGames(activeAccount.id);
  });

  // View All Friends
  $('#btn-view-all-friends').addEventListener('click', openFriendsFullView);
  $('#btn-friends-back').addEventListener('click', closeFriendsFullView);

  // Friends List filters
  $$('.friends-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.friends-filter').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderFullFriendsList(btn.dataset.filter, $('#friends-search-input').value.trim());
    });
  });

  // Friends list search
  $('#friends-search-input').addEventListener('input', () => {
    const activeFilter = $('.friends-filter.active').dataset.filter;
    renderFullFriendsList(activeFilter, $('#friends-search-input').value.trim());
  });

  // Close modals on overlay click
  [modalAdd, modalConfirm, modalSettings, modalServers, modalProfile, modalLogs].forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) hideModal(modal);
    });
  });

  // Login via Roblox button
  $('#btn-login-roblox').addEventListener('click', async () => {
    modalLoading.style.display = '';
    $('#btn-login-roblox').disabled = true;
    
    const result = await window.api.addAccountLogin();
    
    modalLoading.style.display = 'none';
    $('#btn-login-roblox').disabled = false;

    if (result.success) {
      hideModal(modalAdd);
      showToast(translations.toastAccountAdded || 'Account added', 'success');
      await loadAccounts();
    } else {
      if (result.error === 'ALREADY_EXISTS') {
        showToast(translations.toastAlreadyAdded || 'Account already added', 'error');
      } else if (result.error !== 'Login window closed without logging in') {
        showToast(`${translations.loginError || 'Error'}: ${result.error}`, 'error');
      }
    }
  });

  // Manual cookie add
  $('#btn-add-cookie').addEventListener('click', async () => {
    const cookie = $('#input-cookie').value.trim();
    if (!cookie) return;

    modalLoading.style.display = '';
    const result = await window.api.addAccountCookie(cookie);
    modalLoading.style.display = 'none';

    if (result.success) {
      hideModal(modalAdd);
      showToast(translations.toastAccountAdded || 'Account added', 'success');
      await loadAccounts();
    } else {
      if (result.error === 'ALREADY_EXISTS') {
        showToast(translations.toastAlreadyAdded || 'Already added', 'error');
      } else if (result.error === 'INVALID_COOKIE') {
        showToast(translations.toastInvalidCookie || 'Invalid cookie', 'error');
      } else {
        showToast(result.error, 'error');
      }
    }
  });

  // Enter key in cookie input
  $('#input-cookie').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('#btn-add-cookie').click();
  });

  // Settings button
  $('#btn-settings').addEventListener('click', () => {
    updateSettingsUI();
    showModal(modalSettings);
  });

  // Logs button
  $('#btn-logs').addEventListener('click', openLogsModal);

  // Clear logs button
  $('#btn-clear-logs').addEventListener('click', clearLogs);

  // Log filter buttons
  $$('.log-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.log-filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeLogFilter = btn.dataset.logFilter;
      renderLogs();
    });
  });

  // Language toggles
  $$('.settings-toggle[data-locale]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const locale = btn.dataset.locale;
      await window.api.setLocale(locale);
      translations = await window.api.getTranslations();
      applyTranslations();
      updateSettingsUI();
      renderAccounts(); // Re-render cards with new language
    });
  });

  // Context menu items
  $('#ctx-launch').addEventListener('click', () => {
    if (contextMenuTarget) launchAccount(contextMenuTarget.id);
    hideContextMenu();
  });

  // Dashboard context launch
  $('#ctx-refresh').addEventListener('click', async () => {
    if (contextMenuTarget) {
      const result = await window.api.refreshAccount(contextMenuTarget.id);
      if (result.success) {
        showToast(translations.toastAccountRefreshed || 'Refreshed', 'success');
        await loadAccounts();
      }
    }
    hideContextMenu();
  });

  $('#ctx-copy-cookie').addEventListener('click', async () => {
    if (contextMenuTarget) {
      await window.api.copyCookie(contextMenuTarget.id);
      showToast(translations.toastCookieCopied || 'Cookie copied', 'success');
    }
    hideContextMenu();
  });

  $('#ctx-remove').addEventListener('click', () => {
    if (contextMenuTarget) showConfirmRemove(contextMenuTarget);
    hideContextMenu();
  });

  $('#ctx-set-group').addEventListener('click', () => {
    if (contextMenuTarget) showGroupModal(contextMenuTarget);
    hideContextMenu();
  });

  $('#ctx-relogin').addEventListener('click', () => {
    if (contextMenuTarget) showReloginModal(contextMenuTarget);
    hideContextMenu();
  });

  // Hide context menu on click outside
  document.addEventListener('click', hideContextMenu);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideContextMenu();
      // Close all other modals if open
      [modalAdd, modalConfirm, modalSettings, modalServers, modalProfile, modalGroup, modalRelogin, modalLogs].forEach(m => hideModal(m));
      closeDeviceController();
    }
  });
}

function updateSettingsUI() {
  window.api.getLocale().then(locale => {
    $$('.settings-toggle[data-locale]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.locale === locale);
    });
  });
  window.api.getSettings().then(settings => {
    const multiCheckbox = $('#setting-multi-instance');
    if (multiCheckbox && settings) {
      multiCheckbox.checked = !!settings.multiInstance;
    }
  });
}

// ─── Window Controls ─────────────────────────────────────────────
function setupWindowControls() {
  $('#btn-minimize')?.addEventListener('click', () => window.api.windowMinimize());
  $('#btn-maximize')?.addEventListener('click', () => window.api.windowMaximize());
  $('#btn-close')?.addEventListener('click', () => window.api.windowClose());
}

// ─── Virtual Devices & Canvas Interaction ───────────────────────
function setupVirtualDevicesListeners() {
  const tabAccounts = $('#tab-accounts');
  const tabVirtualDevices = $('#tab-virtual-devices');
  const panelAccounts = $('#panel-accounts');
  const panelVirtualDevices = $('#panel-virtual-devices');

  if (tabAccounts && tabVirtualDevices) {
    tabAccounts.addEventListener('click', () => {
      tabAccounts.classList.add('active');
      tabVirtualDevices.classList.remove('active');
      panelAccounts.style.display = '';
      panelVirtualDevices.style.display = 'none';
    });

    tabVirtualDevices.addEventListener('click', async () => {
      tabVirtualDevices.classList.add('active');
      tabAccounts.classList.remove('active');
      panelAccounts.style.display = 'none';
      panelVirtualDevices.style.display = '';
      
      runningDevices = new Set(await window.api.getActiveDevices());
      renderVirtualDevices();
    });
  }

  const modalDeviceControl = $('#modal-device-control');
  const modalDeviceControlClose = $('#modal-device-control-close');
  
  if (modalDeviceControlClose) {
    modalDeviceControlClose.addEventListener('click', closeDeviceController);
  }
  
  if (modalDeviceControl) {
    modalDeviceControl.addEventListener('click', (e) => {
      if (e.target === modalDeviceControl) closeDeviceController();
    });
  }

  const btnTypeText = $('#btn-device-type-text');
  if (btnTypeText) {
    btnTypeText.addEventListener('click', () => {
      if (!controlModalActiveUserId) return;
      const text = prompt('Enter text to type:');
      if (text) {
        window.api.sendDeviceInput(controlModalActiveUserId, { type: 'type', text });
      }
    });
  }

  const btnControlStop = $('#btn-device-control-stop');
  if (btnControlStop) {
    btnControlStop.addEventListener('click', async () => {
      if (!controlModalActiveUserId) return;
      const userId = controlModalActiveUserId;
      closeDeviceController();
      await stopVirtualDevice(userId);
    });
  }

  const canvas = $('#interactive-canvas');
  const keyboardFocus = $('#keyboard-focus-indicator');

  if (canvas && keyboardFocus) {
    keyboardFocus.addEventListener('focus', () => {
      keyboardFocus.textContent = 'Keyboard controls active. Click away to disable.';
    });
    keyboardFocus.addEventListener('blur', () => {
      keyboardFocus.textContent = 'Click here to enable keyboard controls';
    });

    canvas.addEventListener('mousedown', (e) => {
      if (!controlModalActiveUserId) return;
      isControlMouseDown = true;
      keyboardFocus.focus(); // Automatically focus key capture on click
      const pos = getCanvasRelativeCoords(canvas, e);
      window.api.sendDeviceInput(controlModalActiveUserId, { type: 'mousedown', x: pos.x, y: pos.y });
    });

    canvas.addEventListener('mouseup', (e) => {
      if (!controlModalActiveUserId) return;
      isControlMouseDown = false;
      keyboardFocus.focus();
      const pos = getCanvasRelativeCoords(canvas, e);
      window.api.sendDeviceInput(controlModalActiveUserId, { type: 'mouseup', x: pos.x, y: pos.y });
    });

    let lastMoveTime = 0;
    canvas.addEventListener('mousemove', (e) => {
      if (!controlModalActiveUserId) return;
      const now = Date.now();
      if (now - lastMoveTime < 50) return; // 50ms throttle (~20 FPS)
      lastMoveTime = now;
      const pos = getCanvasRelativeCoords(canvas, e);
      window.api.sendDeviceInput(controlModalActiveUserId, { type: 'mousemove', x: pos.x, y: pos.y });
    });

    canvas.addEventListener('wheel', (e) => {
      if (!controlModalActiveUserId) return;
      e.preventDefault();
      const direction = e.deltaY > 0 ? 'down' : 'up';
      window.api.sendDeviceInput(controlModalActiveUserId, { type: 'wheel', direction });
    });

    keyboardFocus.addEventListener('keydown', (e) => {
      if (!controlModalActiveUserId) return;
      e.preventDefault();
      window.api.sendDeviceInput(controlModalActiveUserId, { type: 'keydown', key: e.key });
    });

    keyboardFocus.addEventListener('keyup', (e) => {
      if (!controlModalActiveUserId) return;
      e.preventDefault();
      window.api.sendDeviceInput(controlModalActiveUserId, { type: 'keyup', key: e.key });
    });
  }

  // Bind frame stream
  window.api.onDeviceFrame(({ userId, frame }) => {
    const gridCanvas = document.getElementById(`canvas-${userId}`);
    if (gridCanvas) {
      drawBase64ToCanvas(gridCanvas, frame);
    }
    
    if (controlModalActiveUserId === userId) {
      const modalCanvas = document.getElementById('interactive-canvas');
      if (modalCanvas) {
        drawBase64ToCanvas(modalCanvas, frame);
      }
    }
  });
}

function getCanvasRelativeCoords(canvas, e) {
  const rect = canvas.getBoundingClientRect();
  
  // Account for CSS object-fit: contain letterboxing.
  // The canvas bitmap may not fill the entire CSS box — it is centered
  // with empty padding on the sides (pillarbox) or top/bottom (letterbox).
  const canvasAspect = canvas.width / canvas.height;
  const boxAspect = rect.width / rect.height;
  
  let renderedWidth, renderedHeight, offsetX, offsetY;
  
  if (canvasAspect > boxAspect) {
    // Canvas is wider than box → pillarboxed (empty space top & bottom)
    renderedWidth = rect.width;
    renderedHeight = rect.width / canvasAspect;
    offsetX = 0;
    offsetY = (rect.height - renderedHeight) / 2;
  } else {
    // Canvas is taller than box → letterboxed (empty space left & right)
    renderedHeight = rect.height;
    renderedWidth = rect.height * canvasAspect;
    offsetX = (rect.width - renderedWidth) / 2;
    offsetY = 0;
  }
  
  // Map mouse position relative to the rendered content area
  const relX = e.clientX - rect.left - offsetX;
  const relY = e.clientY - rect.top - offsetY;
  
  const x = Math.round((relX / renderedWidth) * canvas.width);
  const y = Math.round((relY / renderedHeight) * canvas.height);
  
  // Clamp to canvas bounds
  return {
    x: Math.max(0, Math.min(canvas.width, x)),
    y: Math.max(0, Math.min(canvas.height, y))
  };
}

function drawBase64ToCanvas(canvas, base64Frame) {
  const ctx = canvas.getContext('2d');
  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  };
  img.src = 'data:image/jpeg;base64,' + base64Frame;
}

function renderVirtualDevices() {
  const devicesGrid = $('#devices-grid');
  const emptyState = $('#devices-empty-state');
  
  if (!devicesGrid) return;
  devicesGrid.innerHTML = '';
  
  if (accounts.length === 0) {
    emptyState.style.display = '';
    return;
  }
  
  emptyState.style.display = 'none';
  
  accounts.forEach((account, index) => {
    const card = createVirtualDeviceCard(account, index);
    devicesGrid.appendChild(card);
  });
}

function createVirtualDeviceCard(account, index) {
  const card = document.createElement('div');
  card.className = 'device-card';
  const isRunning = runningDevices.has(account.id);
  
  if (isRunning) {
    card.classList.add('running');
  }
  card.dataset.userId = account.id;
  card.style.animationDelay = `${index * 0.05}s`;

  const avatarSrc = account.avatarUrl || 'https://images.roblox.com/placeholder-avatar.png';
  const statusClass = isRunning ? 'online' : '';
  const statusText = isRunning ? 'Running' : 'Offline';

  card.innerHTML = `
    <div class="device-screen-wrapper">
      <div class="device-screen-placeholder">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/>
          <line x1="12" y1="18" x2="12.01" y2="18"/>
        </svg>
        <span>Offline</span>
      </div>
      <canvas class="device-canvas" id="canvas-${account.id}" width="640" height="360"></canvas>
    </div>
    <div class="device-info-row">
      <img class="device-avatar" src="${avatarSrc}" alt="">
      <div class="device-meta">
        <div class="device-name">${account.displayName}</div>
        <div class="device-status ${statusClass}" id="status-text-${account.id}">${statusText}</div>
      </div>
    </div>
    <div class="device-actions">
      <button class="device-btn ${isRunning ? 'device-btn-danger' : 'device-btn-primary'}" data-action="toggle-device">
        ${isRunning ? 'Stop Device' : 'Start Device'}
      </button>
      <button class="device-btn device-btn-secondary" data-action="control-device" ${isRunning ? '' : 'disabled'}>
        Control
      </button>
    </div>
  `;

  const toggleBtn = card.querySelector('[data-action="toggle-device"]');
  const controlBtn = card.querySelector('[data-action="control-device"]');

  toggleBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (runningDevices.has(account.id)) {
      await stopVirtualDevice(account.id);
    } else {
      await startVirtualDevice(account.id);
    }
  });

  controlBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openDeviceController(account);
  });

  return card;
}

async function startVirtualDevice(userId) {
  const card = document.querySelector(`.device-card[data-user-id="${userId}"]`);
  const statusText = document.getElementById(`status-text-${userId}`);
  const toggleBtn = card?.querySelector('[data-action="toggle-device"]');
  const controlBtn = card?.querySelector('[data-action="control-device"]');

  if (statusText) {
    statusText.textContent = 'Starting...';
    statusText.className = 'device-status starting';
  }
  if (toggleBtn) {
    toggleBtn.disabled = true;
  }

  showToast('Initializing Virtual Device...', 'info');

  const result = await window.api.startVirtualDevice(userId);

  if (result.success) {
    runningDevices.add(userId);
    showToast('Virtual Device active', 'success');
    if (card) {
      card.classList.add('running');
    }
    if (statusText) {
      statusText.textContent = 'Running';
      statusText.className = 'device-status online';
    }
    if (toggleBtn) {
      toggleBtn.textContent = 'Stop Device';
      toggleBtn.className = 'device-btn device-btn-danger';
      toggleBtn.disabled = false;
    }
    if (controlBtn) {
      controlBtn.disabled = false;
    }
  } else {
    showToast(`Initialization failed: ${result.error}`, 'error');
    if (statusText) {
      statusText.textContent = 'Offline';
      statusText.className = 'device-status';
    }
    if (toggleBtn) {
      toggleBtn.disabled = false;
    }
  }
}

async function stopVirtualDevice(userId) {
  const card = document.querySelector(`.device-card[data-user-id="${userId}"]`);
  const statusText = document.getElementById(`status-text-${userId}`);
  const toggleBtn = card?.querySelector('[data-action="toggle-device"]');
  const controlBtn = card?.querySelector('[data-action="control-device"]');

  if (toggleBtn) toggleBtn.disabled = true;

  showToast('Stopping Virtual Device...', 'info');
  const result = await window.api.stopVirtualDevice(userId);

  if (result.success) {
    runningDevices.delete(userId);
    showToast('Virtual Device stopped', 'success');
    if (card) {
      card.classList.remove('running');
      const canvas = document.getElementById(`canvas-${userId}`);
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    if (statusText) {
      statusText.textContent = 'Offline';
      statusText.className = 'device-status';
    }
    if (toggleBtn) {
      toggleBtn.textContent = 'Start Device';
      toggleBtn.className = 'device-btn device-btn-primary';
      toggleBtn.disabled = false;
    }
    if (controlBtn) {
      controlBtn.disabled = true;
    }
  } else {
    showToast('Failed to stop device', 'error');
    if (toggleBtn) toggleBtn.disabled = false;
  }
}

function openDeviceController(account) {
  controlModalActiveUserId = account.id;
  
  $('#device-control-title').textContent = `Control: ${account.displayName}`;
  
  const focusIndicator = $('#keyboard-focus-indicator');
  if (focusIndicator) {
    focusIndicator.blur();
    focusIndicator.textContent = 'Click here to enable keyboard controls';
  }

  const canvas = document.getElementById('interactive-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  showModal($('#modal-device-control'));
}

function closeDeviceController() {
  controlModalActiveUserId = null;
  isControlMouseDown = false;
  hideModal($('#modal-device-control'));
}

// ─── Logs UI Panel Helpers ─────────────────────────────────────────
async function openLogsModal() {
  allLogs = await window.api.getLogs();
  renderLogs();
  showModal(modalLogs);
  scrollLogsToBottom();
}

function renderLogs() {
  const container = $('#log-entries');
  const countBadge = $('#log-count-badge');
  if (!container) return;
  container.innerHTML = '';

  const filtered = activeLogFilter === 'all'
    ? allLogs
    : allLogs.filter(entry => entry.level === activeLogFilter);

  if (countBadge) {
    countBadge.textContent = filtered.length;
  }

  if (filtered.length === 0) {
    container.innerHTML = '<div style="color: var(--text-muted); text-align: center; padding: 20px;">No logs to display</div>';
    return;
  }

  filtered.forEach(entry => {
    const el = createLogEntryElement(entry);
    container.appendChild(el);
  });
}

function createLogEntryElement(entry) {
  const el = document.createElement('div');
  el.className = `log-entry log-entry-${entry.level}`;

  const timeSpan = document.createElement('span');
  timeSpan.className = 'log-entry-time';
  const timeStr = entry.timestamp ? new Date(entry.timestamp).toLocaleTimeString() : '';
  timeSpan.textContent = timeStr;

  const sourceSpan = document.createElement('span');
  sourceSpan.className = 'log-entry-source';
  sourceSpan.textContent = entry.source || 'App';

  const messageSpan = document.createElement('span');
  messageSpan.className = 'log-entry-message';
  messageSpan.textContent = entry.message;

  el.appendChild(timeSpan);
  el.appendChild(sourceSpan);
  el.appendChild(messageSpan);
  return el;
}

function appendLogEntry(entry) {
  allLogs.push(entry);
  if (allLogs.length > 500) allLogs.shift();

  // If the modal is currently open, we should append in real-time
  if (modalLogs && modalLogs.style.display !== 'none') {
    if (activeLogFilter === 'all' || activeLogFilter === entry.level) {
      const container = $('#log-entries');
      if (container) {
        // If there was a "No logs to display" text, clear it
        if (container.querySelector('div[style*="text-align: center"]')) {
          container.innerHTML = '';
        }
        const el = createLogEntryElement(entry);
        container.appendChild(el);
        scrollLogsToBottom();
      }
      
      // Update count badge
      const countBadge = $('#log-count-badge');
      if (countBadge) {
        const filteredCount = activeLogFilter === 'all'
          ? allLogs.length
          : allLogs.filter(e => e.level === activeLogFilter).length;
        countBadge.textContent = filteredCount;
      }
    }
  }
}

function scrollLogsToBottom() {
  const body = $('#log-entries');
  if (body) {
    body.scrollTop = body.scrollHeight;
  }
}

async function clearLogs() {
  await window.api.clearLogs();
  allLogs = [];
  renderLogs();
}

