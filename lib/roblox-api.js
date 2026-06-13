/**
 * Roblox API wrapper for account management.
 * Handles user info, avatar thumbnails, and authentication tickets.
 */

const USERS_API = 'https://users.roblox.com';
const THUMBNAILS_API = 'https://thumbnails.roblox.com';
const AUTH_API = 'https://auth.roblox.com';
const ECONOMY_API = 'https://economy.roblox.com';
const GAMES_API = 'https://games.roblox.com';
const FRIENDS_API = 'https://friends.roblox.com';
const PRESENCE_API = 'https://presence.roblox.com';
const SEARCH_API = 'https://apis.roblox.com/search-api';
const BADGES_API = 'https://badges.roblox.com';

class RobloxAPI {
  /**
   * Make an authenticated request to the Roblox API.
   * @param {string} url - The API endpoint URL.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @param {object} options - Additional fetch options.
   * @returns {Promise<Response>}
   */
  static async authenticatedFetch(url, cookie, options = {}) {
    const headers = {
      'Cookie': `.ROBLOSECURITY=${cookie}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      ...options.headers
    };

    return fetch(url, {
      ...options,
      headers
    });
  }

  /**
   * Get the CSRF token needed for POST requests.
   * Roblox returns it in response headers when a POST fails with 403.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @returns {Promise<string>} The X-CSRF-TOKEN.
   */
  static async getCsrfToken(cookie) {
    try {
      const response = await this.authenticatedFetch(
        `${AUTH_API}/v2/logout`,
        cookie,
        { method: 'POST' }
      );
      
      const csrfToken = response.headers.get('x-csrf-token');
      if (csrfToken) {
        return csrfToken;
      }
      throw new Error('No CSRF token in response headers');
    } catch (error) {
      // If the request itself fails but we got headers, try to extract token
      if (error.response && error.response.headers) {
        const token = error.response.headers.get('x-csrf-token');
        if (token) return token;
      }
      throw new Error(`Failed to get CSRF token: ${error.message}`);
    }
  }

  /**
   * Validate a .ROBLOSECURITY cookie by checking if it can authenticate.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @returns {Promise<boolean>} Whether the cookie is valid.
   */
  static async validateCookie(cookie) {
    try {
      const response = await this.authenticatedFetch(
        `${USERS_API}/v1/users/authenticated`,
        cookie
      );
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Get the authenticated user's information.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @returns {Promise<{id: number, name: string, displayName: string}>}
   */
  static async getUserInfo(cookie) {
    const response = await this.authenticatedFetch(
      `${USERS_API}/v1/users/authenticated`,
      cookie
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      throw new Error(`Failed to get user info (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    return {
      id: data.id,
      name: data.name,
      displayName: data.displayName
    };
  }

  /**
   * Get the avatar headshot URL for a user.
   * This is a public endpoint and doesn't require authentication.
   * @param {number} userId - The Roblox user ID.
   * @param {string} size - Image size (e.g., '420x420', '150x150').
   * @returns {Promise<string|null>} The avatar URL or null.
   */
  static async getAvatarUrl(userId, size = '420x420') {
    try {
      const url = `${THUMBNAILS_API}/v1/users/avatar-headshot?userIds=${userId}&size=${size}&format=Png&isCircular=false`;
      const response = await fetch(url, {
        headers: { 'Accept': 'application/json' }
      });

      if (!response.ok) {
        return null;
      }

      const data = await response.json();
      if (data.data && data.data.length > 0 && data.data[0].state === 'Completed') {
        return data.data[0].imageUrl;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Get full-body avatar thumbnail URL for a user.
   * @param {number} userId - The Roblox user ID.
   * @param {string} size - Image size (e.g., '352x352').
   * @returns {Promise<string|null>} The avatar URL or null.
   */
  static async getFullBodyAvatar(userId, size = '352x352') {
    try {
      const url = `${THUMBNAILS_API}/v1/users/avatar?userIds=${userId}&size=${size}&format=Png&isCircular=false`;
      const response = await fetch(url, {
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return null;
      const data = await response.json();
      if (data.data && data.data.length > 0 && data.data[0].state === 'Completed') {
        return data.data[0].imageUrl;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Get an authentication ticket for launching the Roblox game client.
   * The ticket is one-time use and short-lived.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @returns {Promise<string>} The authentication ticket.
   */
  static async getAuthTicket(cookie) {
    // First, get the CSRF token
    const csrfToken = await this.getCsrfToken(cookie);

    const response = await this.authenticatedFetch(
      `${AUTH_API}/v1/authentication-ticket`,
      cookie,
      {
        method: 'POST',
        headers: {
          'X-CSRF-TOKEN': csrfToken,
          'Referer': 'https://www.roblox.com/'
        }
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      throw new Error(`Failed to get auth ticket (${response.status}): ${errorText}`);
    }

    const ticket = response.headers.get('rbx-authentication-ticket');
    if (!ticket) {
      throw new Error('No authentication ticket in response headers');
    }

    return ticket;
  }

  /**
   * Get full account data (user info + avatar) for a cookie.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @returns {Promise<{id: number, name: string, displayName: string, avatarUrl: string|null}>}
   */
  static async getFullAccountData(cookie) {
    const userInfo = await this.getUserInfo(cookie);
    const avatarUrl = await this.getAvatarUrl(userInfo.id);
    
    return {
      ...userInfo,
      avatarUrl
    };
  }

  // ─── Dashboard API Methods ─────────────────────────────────────

  /**
   * Get the Robux balance for the authenticated user.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @param {number} userId - The user ID.
   * @returns {Promise<number>} The Robux balance.
   */
  static async getRobuxBalance(cookie, userId) {
    try {
      const response = await this.authenticatedFetch(
        `${ECONOMY_API}/v1/users/${userId}/currency`,
        cookie
      );
      if (!response.ok) return 0;
      const data = await response.json();
      return data.robux || 0;
    } catch {
      return 0;
    }
  }

  /**
   * Search for games/experiences using the omni-search API.
   * @param {string} query - The search query.
   * @returns {Promise<Array>} List of game results.
   */
  static async searchGames(query) {
    try {
      const sessionId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      const url = `${SEARCH_API}/omni-search?searchQuery=${encodeURIComponent(query)}&sessionId=${sessionId}&pageType=games`;
      const response = await fetch(url, {
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return [];
      const data = await response.json();
      
      const sections = data.searchResults || [];
      const gameItems = [];
      const seenUniverses = new Set();
      
      sections.forEach(section => {
        if (section.contents) {
          section.contents.forEach(item => {
            const universeId = item.universeId || item.contentId;
            if (universeId && !seenUniverses.has(universeId)) {
              seenUniverses.add(universeId);
              gameItems.push({
                universeId: Number(universeId),
                name: item.name || item.contentTitle || 'Unknown Game',
                placeId: Number(item.placeId || item.rootPlaceId),
                playerCount: item.playerCount || 0,
                totalUpVotes: item.totalUpVotes || 0,
                totalDownVotes: item.totalDownVotes || 0,
                thumbnailUrl: null
              });
            }
          });
        }
      });
      
      if (gameItems.length > 0) {
        const universeIds = gameItems.map(g => g.universeId);
        try {
          const thumbnails = await this.getGameThumbnails(universeIds);
          gameItems.forEach(g => {
            g.thumbnailUrl = thumbnails[g.universeId] || null;
          });
        } catch {}
      }
      
      return gameItems;
    } catch {
      return [];
    }
  }

  /**
   * Get detailed information for specific games.
   * @param {Array<number>} universeIds - List of universe IDs.
   * @returns {Promise<Array>} Game details.
   */
  static async getGameDetails(universeIds) {
    try {
      const ids = universeIds.join(',');
      const response = await fetch(`${GAMES_API}/v1/games?universeIds=${ids}`, {
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return [];
      const data = await response.json();
      return data.data || [];
    } catch {
      return [];
    }
  }

  /**
   * Get game icon thumbnails.
   * @param {Array<number>} universeIds - List of universe IDs.
   * @param {string} size - Image size (e.g., '256x256', '512x512').
   * @returns {Promise<Object>} Map of universeId -> thumbnailUrl.
   */
  static async getGameThumbnails(universeIds, size = '256x256') {
    try {
      const ids = universeIds.join(',');
      const url = `${THUMBNAILS_API}/v1/games/icons?universeIds=${ids}&returnPolicy=PlaceHolder&size=${size}&format=Png&isCircular=false`;
      const response = await fetch(url, {
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return {};
      const data = await response.json();
      const map = {};
      if (data.data) {
        data.data.forEach(item => {
          if (item.state === 'Completed') {
            map[item.targetId] = item.imageUrl;
          }
        });
      }
      return map;
    } catch {
      return {};
    }
  }

  /**
   * Get game servers for a specific place.
   * @param {number} placeId - The place ID.
   * @param {string} serverType - 'Public' or 'Friend' or 'VIP'.
   * @param {string} cursor - Pagination cursor.
   * @returns {Promise<{servers: Array, nextCursor: string|null}>}
   */
  static async getGameServers(placeId, serverType = 'Public', cursor = '', cookie = null) {
    try {
      let url = `${GAMES_API}/v1/games/${placeId}/servers/${serverType}?sortOrder=Desc&excludeFullGames=false&limit=25`;
      if (cursor) url += `&cursor=${cursor}`;
      const response = cookie
        ? await this.authenticatedFetch(url, cookie)
        : await fetch(url, { headers: { 'Accept': 'application/json' } });
      if (!response.ok) return { servers: [], nextCursor: null };
      const data = await response.json();
      return {
        servers: (data.data || []).map(s => ({
          id: s.id,
          maxPlayers: s.maxPlayers,
          playing: s.playing,
          fps: s.fps,
          ping: s.ping,
          playerTokens: s.playerTokens || [],
        })),
        nextCursor: data.nextPageCursor || null
      };
    } catch {
      return { servers: [], nextCursor: null };
    }
  }

  /**
   * Get user's private servers filtered by placeId.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @param {number} placeId - The place ID to filter.
   * @param {string} cursor - Pagination cursor.
   * @returns {Promise<{servers: Array, nextCursor: string|null}>}
   */
  static async getPrivateServers(cookie, placeId, cursor = '') {
    try {
      let url = `${GAMES_API}/v1/games/${placeId}/private-servers?limit=100`;
      if (cursor) url += `&cursor=${cursor}`;
      const response = await this.authenticatedFetch(url, cookie);
      if (!response.ok) return { servers: [], nextCursor: null };
      const data = await response.json();
      
      return {
        servers: (data.data || []).map(s => ({
          id: s.accessCode,
          name: s.name,
          maxPlayers: s.maxPlayers || 0,
          playing: s.playing || 0,
          isPrivate: true,
          ownerName: s.owner ? s.owner.name : '',
          vipServerId: s.vipServerId || s.id
        })),
        nextCursor: data.nextPageCursor || null
      };
    } catch {
      return { servers: [], nextCursor: null };
    }
  }

  /**
   * Get user profiles in bulk.
   * @param {Array<number>} userIds - List of user IDs.
   * @returns {Promise<Array>} List of user profiles.
   */
  static async getUserProfiles(userIds) {
    try {
      const response = await fetch(`${USERS_API}/v1/users`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          userIds,
          excludeBannedUsers: false
        })
      });
      if (!response.ok) return [];
      const data = await response.json();
      return data.data || [];
    } catch {
      return [];
    }
  }

  /**
   * Get the friends list for a user.
   * @param {number} userId - The user ID.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @returns {Promise<Array>} List of friends.
   */
  static async getFriends(userId, cookie) {
    try {
      const response = await this.authenticatedFetch(
        `${FRIENDS_API}/v1/users/${userId}/friends`,
        cookie
      );
      if (!response.ok) return [];
      const data = await response.json();
      const rawFriends = data.data || [];
      if (rawFriends.length === 0) return [];

      const friendIds = rawFriends.map(f => f.id);
      const profileMap = {};

      // Fetch profiles in batches of 100
      for (let i = 0; i < friendIds.length; i += 100) {
        const batch = friendIds.slice(i, i + 100);
        const profiles = await this.getUserProfiles(batch);
        profiles.forEach(p => {
          profileMap[p.id] = p;
        });
      }

      return rawFriends.map(f => {
        const profile = profileMap[f.id] || {};
        return {
          id: f.id,
          name: profile.name || '',
          displayName: profile.displayName || '',
          isOnline: f.isOnline || false,
          presenceType: f.presenceType || 0,
          isBanned: f.isBanned || profile.isBanned || false,
        };
      });
    } catch {
      return [];
    }
  }

  /**
   * Get continue playing games list.
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @returns {Promise<Array>} List of continue playing games.
   */
  static async getContinuePlayingGames(cookie) {
    try {
      const crypto = require('crypto');
      const sessionId = crypto.randomUUID();
      const csrfToken = await this.getCsrfToken(cookie);
      const response = await this.authenticatedFetch(
        'https://apis.roblox.com/discovery-api/omni-recommendation',
        cookie,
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
      if (!response.ok) return [];
      const data = await response.json();
      if (!data.sorts) return [];
      
      const continueSort = data.sorts.find(s => s.topicId === 100000003 || s.topic === 'Continue');
      if (!continueSort || !continueSort.recommendationList) return [];
      
      const universeIds = continueSort.recommendationList
        .filter(r => r.contentType === 'Game')
        .map(r => r.contentId);
      
      if (universeIds.length === 0) return [];
      
      const details = await this.getGameDetails(universeIds);
      const thumbnails = await this.getGameThumbnails(universeIds);
      
      return details.map(d => ({
        universeId: d.id,
        placeId: d.rootPlaceId,
        name: d.name,
        thumbnailUrl: thumbnails[d.id] || null,
        playerCount: d.playing || 0
      }));
    } catch {
      return [];
    }
  }

  /**
   * Get presence information for a list of users (what game they're playing, etc).
   * @param {string} cookie - The .ROBLOSECURITY cookie.
   * @param {Array<number>} userIds - List of user IDs.
   * @returns {Promise<Array>} Presence data.
   */
  static async getFriendsPresence(cookie, userIds) {
    try {
      const csrfToken = await this.getCsrfToken(cookie);
      const response = await this.authenticatedFetch(
        `${PRESENCE_API}/v1/presence/users`,
        cookie,
        {
          method: 'POST',
          headers: { 'X-CSRF-TOKEN': csrfToken },
          body: JSON.stringify({ userIds })
        }
      );
      if (!response.ok) return [];
      const data = await response.json();
      return (data.userPresences || []).map(p => ({
        userId: p.userId,
        userPresenceType: p.userPresenceType, // 0=Offline, 1=Online, 2=InGame, 3=InStudio
        lastLocation: p.lastLocation,
        placeId: p.placeId,
        rootPlaceId: p.rootPlaceId,
        universeId: p.universeId,
        gameId: p.gameId, // This is the server jobId
      }));
    } catch {
      return [];
    }
  }

  /**
   * Get friend count for a user.
   * @param {number} userId - The user ID.
   * @returns {Promise<number>}
   */
  static async getFriendsCount(userId) {
    try {
      const response = await fetch(`${FRIENDS_API}/v1/users/${userId}/friends/count`, {
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return 0;
      const data = await response.json();
      return data.count || 0;
    } catch {
      return 0;
    }
  }

  /**
   * Get followers count for a user.
   * @param {number} userId - The user ID.
   * @returns {Promise<number>}
   */
  static async getFollowersCount(userId) {
    try {
      const response = await fetch(`${FRIENDS_API}/v1/users/${userId}/followers/count`, {
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return 0;
      const data = await response.json();
      return data.count || 0;
    } catch {
      return 0;
    }
  }

  /**
   * Get public profile info for a user.
   * @param {number} userId - The user ID.
   * @returns {Promise<Object|null>}
   */
  static async getUserProfile(userId) {
    try {
      const response = await fetch(`${USERS_API}/v1/users/${userId}`, {
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return null;
      const data = await response.json();
      return {
        id: data.id,
        name: data.name,
        displayName: data.displayName,
        description: data.description || '',
        created: data.created,
        isBanned: data.isBanned || false,
      };
    } catch {
      return null;
    }
  }

  /**
   * Get badges for a user.
   * @param {number} userId - The user ID.
   * @param {number} limit - Max badges to return.
   * @returns {Promise<Array>}
   */
  static async getUserBadges(userId, limit = 20) {
    try {
      const response = await fetch(
        `${BADGES_API}/v1/users/${userId}/badges?limit=${limit}&sortOrder=Desc`,
        { headers: { 'Accept': 'application/json' } }
      );
      if (!response.ok) return [];
      const data = await response.json();
      return (data.data || []).map(b => ({
        id: b.id,
        name: b.name,
        description: b.description,
        iconImageId: b.iconImageId,
        displayIconImageId: b.displayIconImageId,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Get games created by a user.
   * @param {number} userId - The user ID.
   * @param {number} limit - Max games to return.
   * @returns {Promise<Array>}
   */
  static async getUserGames(userId, limit = 10) {
    try {
      const response = await fetch(
        `${GAMES_API}/v2/users/${userId}/games?sortOrder=Desc&limit=${limit}`,
        { headers: { 'Accept': 'application/json' } }
      );
      if (!response.ok) return [];
      const data = await response.json();
      return (data.data || []).map(g => ({
        id: g.id,
        name: g.name,
        placeId: g.rootPlace?.id || g.rootPlaceId,
        playing: g.playing || 0,
        visits: g.visits || 0,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Get avatar headshot URLs for multiple users at once.
   * @param {Array<number>} userIds - List of user IDs.
   * @param {string} size - Image size.
   * @returns {Promise<Object>} Map of userId -> avatarUrl.
   */
  static async getBulkAvatarUrls(userIds, size = '150x150') {
    try {
      const ids = userIds.join(',');
      const url = `${THUMBNAILS_API}/v1/users/avatar-headshot?userIds=${ids}&size=${size}&format=Png&isCircular=false`;
      const response = await fetch(url, {
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return {};
      const data = await response.json();
      const map = {};
      if (data.data) {
        data.data.forEach(item => {
          if (item.state === 'Completed') {
            map[item.targetId] = item.imageUrl;
          }
        });
      }
      return map;
    } catch {
      return {};
    }
  }
}

module.exports = { RobloxAPI };
