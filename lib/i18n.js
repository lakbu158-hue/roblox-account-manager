/**
 * Internationalization module for Roblox Account Manager.
 * Supports English (en) and Ukrainian (ua) languages.
 */

const translations = {
  en: {
    // App
    appTitle: 'Roblox Account Manager',
    
    // Header
    addAccount: 'Add Account',
    settings: 'Settings',
    
    // Account cards
    launch: 'Launch',
    remove: 'Remove',
    refresh: 'Refresh',
    lastUsed: 'Last used',
    never: 'Never',
    
    // Context menu
    ctxLaunch: 'Launch Game',
    ctxRefresh: 'Refresh Data',
    ctxCopyCookie: 'Copy Cookie',
    ctxSetGroup: 'Set Group/Tag',
    ctxRelogin: 'Re-login / Update Cookie',
    ctxRemove: 'Remove Account',
    
    // Login modal
    loginTitle: 'Add Roblox Account',
    loginDescription: 'Log in to your Roblox account in the window that opens. Your session will be captured automatically.',
    loginButton: 'Open Roblox Login',
    loginManualTitle: 'Or paste cookie manually',
    loginManualPlaceholder: 'Paste .ROBLOSECURITY cookie here...',
    loginManualButton: 'Add with Cookie',
    loginLoading: 'Logging in...',
    loginSuccess: 'Account added successfully!',
    loginError: 'Failed to add account',
    
    // Confirm dialog
    confirmRemoveTitle: 'Remove Account',
    confirmRemoveMessage: 'Are you sure you want to remove this account?',
    confirmYes: 'Remove',
    confirmNo: 'Cancel',
    
    // Settings modal
    settingsTitle: 'Settings',
    settingsLanguage: 'Language',
    settingsTheme: 'Theme',
    settingsDark: 'Dark',
    settingsLight: 'Light',
    settingsMultiInstance: 'Multi-Instance Launching',
    settingsMultiInstanceDesc: 'Allows running multiple Roblox clients at once',
    settingsClose: 'Close',

    // Group prompt / input
    groupPromptTitle: 'Set Group Tag',
    groupPromptDesc: 'Enter a group name for this account (e.g. Mains, Alts, Bots) or leave blank to remove.',
    groupPromptSave: 'Save Tag',
    groupPromptCancel: 'Cancel',
    groupPromptPlaceholder: 'Group name...',

    // Re-login Modal
    reloginTitle: 'Session Expired',
    reloginDesc: 'Your session for this account has expired. Please paste a new .ROBLOSECURITY cookie to restore it.',
    reloginButton: 'Update Cookie',
    reloginSuccess: 'Session restored successfully!',

    // Filters
    searchAccountsPlaceholder: 'Search accounts...',
    filterAllGroups: 'All Groups',
    filterNoGroup: 'No Group',
    
    // Toasts
    toastAccountAdded: 'Account added successfully',
    toastAccountRemoved: 'Account removed',
    toastAccountRefreshed: 'Account data refreshed',
    toastLaunching: 'Launching Roblox...',
    toastLaunchError: 'Failed to launch game',
    toastInvalidCookie: 'Invalid or expired cookie',
    toastCookieCopied: 'Cookie copied to clipboard',
    toastAlreadyAdded: 'This account is already added',
    toastSoberNotFound: 'Sober is not installed. Install it with: flatpak install flathub org.vinegarhq.Sober',
    
    // Empty state
    emptyTitle: 'No accounts yet',
    emptyDescription: 'Click "Add Account" to get started',
    
    // Status
    statusOnline: 'Online',
    statusOffline: 'Offline',
    statusInGame: 'In Game',
    statusInStudio: 'In Studio',

    // ─── Dashboard ──────────────────────────────────────────
    dashboardBack: 'Back',
    dashboardRobux: 'Robux',
    dashboardFriends: 'Friends',
    dashboardMessages: 'Notifications',
    dashboardSearchPlaceholder: 'Search experiences...',
    dashboardRecentGames: 'Continue Playing',
    dashboardNoRecentGames: 'No recently played games',
    dashboardSearchResults: 'Search Results',
    dashboardSearchEmpty: 'No games found',
    dashboardSearchHint: 'Search for games to play',
    dashboardPlaying: 'Playing',
    dashboardPlayers: 'players',
    dashboardActive: 'active',

    // ─── Server Browser ─────────────────────────────────────
    serverBrowserTitle: 'Select Server',
    serverTabPublic: 'Public',
    serverTabFriends: 'Friends',
    serverTabVIP: 'VIP',
    serverQuickJoin: 'Quick Join',
    serverJoin: 'Join',
    serverPlayers: 'players',
    serverFps: 'FPS',
    serverPing: 'ms',
    serverEmpty: 'No servers available',
    serverLoading: 'Loading servers...',
    serverLoadMore: 'Load More',
    serverSlotsFull: 'Full',

    // ─── Friend Profile ─────────────────────────────────────
    profileTitle: 'Profile',
    profileJoinGame: 'Join Game',
    profileFriends: 'Friends',
    profileFollowers: 'Followers',
    profileBadges: 'Badges',
    profileCreatedGames: 'Experiences',
    profileJoined: 'Joined',
    profileDescription: 'About',
    profileNoBadges: 'No badges to show',
    profileNoGames: 'No experiences created',
    profileNoDescription: 'No description',
    profileCurrentlyPlaying: 'Currently Playing',
    profileViewOnRoblox: 'View on Roblox',

    // ─── Friends List ───────────────────────────────────────
    friendsListTitle: 'Friends List',
    friendsOnline: 'Online',
    friendsOffline: 'Offline',
    friendsInGame: 'In Game',
    friendsInStudio: 'In Studio',
    friendsAll: 'All',
    friendsEmpty: 'No friends to show',
    friendsSearch: 'Search friends...',
    friendsViewProfile: 'View Profile',
    friendsJoinGame: 'Join',

    // ─── Toasts (Dashboard) ─────────────────────────────────
    toastJoiningGame: 'Joining game...',
    toastJoinError: 'Failed to join game',
    toastJoinSuccess: 'Launching game...',
    toastLoadingProfile: 'Loading profile...',
  },
  
  ua: {
    // App
    appTitle: 'Менеджер акаунтів Roblox',
    
    // Header
    addAccount: 'Додати акаунт',
    settings: 'Налаштування',
    
    // Account cards
    launch: 'Запустити',
    remove: 'Видалити',
    refresh: 'Оновити',
    lastUsed: 'Останній раз',
    never: 'Ніколи',
    
    // Context menu
    ctxLaunch: 'Запустити гру',
    ctxRefresh: 'Оновити дані',
    ctxCopyCookie: 'Копіювати Cookie',
    ctxSetGroup: 'Встановити групу/тег',
    ctxRelogin: 'Оновити Cookie/Перевхід',
    ctxRemove: 'Видалити акаунт',
    
    // Login modal
    loginTitle: 'Додати акаунт Roblox',
    loginDescription: 'Увійдіть у свій акаунт Roblox у вікні, що відкриється. Ваша сесія буде захоплена автоматично.',
    loginButton: 'Відкрити вхід Roblox',
    loginManualTitle: 'Або вставте cookie вручну',
    loginManualPlaceholder: 'Вставте .ROBLOSECURITY cookie тут...',
    loginManualButton: 'Додати за Cookie',
    loginLoading: 'Входимо...',
    loginSuccess: 'Акаунт успішно додано!',
    loginError: 'Не вдалося додати акаунт',
    
    // Confirm dialog
    confirmRemoveTitle: 'Видалити акаунт',
    confirmRemoveMessage: 'Ви впевнені, що хочете видалити цей акаунт?',
    confirmYes: 'Видалити',
    confirmNo: 'Скасувати',
    
    // Settings modal
    settingsTitle: 'Налаштування',
    settingsLanguage: 'Мова',
    settingsTheme: 'Тема',
    settingsDark: 'Темна',
    settingsLight: 'Світла',
    settingsMultiInstance: 'Запуск кількох копій гри',
    settingsMultiInstanceDesc: 'Дозволяє запускати декілька клієнтів Roblox одночасно',
    settingsClose: 'Закрити',

    // Group prompt / input
    groupPromptTitle: 'Встановити тег групи',
    groupPromptDesc: 'Введіть назву групи для цього акаунту (наприклад: Mains, Alts, Bots) або залиште порожнім, щоб видалити.',
    groupPromptSave: 'Зберегти тег',
    groupPromptCancel: 'Скасувати',
    groupPromptPlaceholder: 'Назва групи...',

    // Re-login Modal
    reloginTitle: 'Сесія закінчилася',
    reloginDesc: 'Ваша сесія для цього акаунта застаріла. Будь ласка, вставте новий .ROBLOSECURITY cookie, щоб відновити її.',
    reloginButton: 'Оновити Cookie',
    reloginSuccess: 'Сесію успішно відновлено!',

    // Filters
    searchAccountsPlaceholder: 'Пошук акаунтів...',
    filterAllGroups: 'Усі групи',
    filterNoGroup: 'Без групи',
    
    // Toasts
    toastAccountAdded: 'Акаунт успішно додано',
    toastAccountRemoved: 'Акаунт видалено',
    toastAccountRefreshed: 'Дані акаунту оновлено',
    toastLaunching: 'Запускаємо Roblox...',
    toastLaunchError: 'Не вдалося запустити гру',
    toastInvalidCookie: 'Невалідний або застарілий cookie',
    toastCookieCopied: 'Cookie скопійовано',
    toastAlreadyAdded: 'Цей акаунт вже додано',
    toastSoberNotFound: 'Sober не встановлено. Встановіть: flatpak install flathub org.vinegarhq.Sober',
    
    // Empty state
    emptyTitle: 'Акаунтів ще немає',
    emptyDescription: 'Натисніть "Додати акаунт" щоб почати',
    
    // Status
    statusOnline: 'Онлайн',
    statusOffline: 'Офлайн',
    statusInGame: 'У грі',
    statusInStudio: 'У Studio',

    // ─── Dashboard ──────────────────────────────────────────
    dashboardBack: 'Назад',
    dashboardRobux: 'Робукси',
    dashboardFriends: 'Друзі',
    dashboardMessages: 'Сповіщення',
    dashboardSearchPlaceholder: 'Пошук ігор...',
    dashboardRecentGames: 'Продовжити гру',
    dashboardNoRecentGames: 'Немає нещодавніх ігор',
    dashboardSearchResults: 'Результати пошуку',
    dashboardSearchEmpty: 'Ігор не знайдено',
    dashboardSearchHint: 'Шукайте ігри для гри',
    dashboardPlaying: 'Грає',
    dashboardPlayers: 'гравців',
    dashboardActive: 'активних',

    // ─── Server Browser ─────────────────────────────────────
    serverBrowserTitle: 'Вибір сервера',
    serverTabPublic: 'Публічні',
    serverTabFriends: 'Друзі',
    serverTabVIP: 'VIP',
    serverQuickJoin: 'Швидкий вхід',
    serverJoin: 'Увійти',
    serverPlayers: 'гравців',
    serverFps: 'FPS',
    serverPing: 'мс',
    serverEmpty: 'Немає доступних серверів',
    serverLoading: 'Завантаження серверів...',
    serverLoadMore: 'Завантажити ще',
    serverSlotsFull: 'Повний',

    // ─── Friend Profile ─────────────────────────────────────
    profileTitle: 'Профіль',
    profileJoinGame: 'Приєднатися до гри',
    profileFriends: 'Друзі',
    profileFollowers: 'Підписники',
    profileBadges: 'Значки',
    profileCreatedGames: 'Досвіди',
    profileJoined: 'Приєднався',
    profileDescription: 'Про себе',
    profileNoBadges: 'Немає значків',
    profileNoGames: 'Немає створених ігор',
    profileNoDescription: 'Немає опису',
    profileCurrentlyPlaying: 'Зараз грає',
    profileViewOnRoblox: 'Переглянути на Roblox',

    // ─── Friends List ───────────────────────────────────────
    friendsListTitle: 'Список друзів',
    friendsOnline: 'Онлайн',
    friendsOffline: 'Офлайн',
    friendsInGame: 'У грі',
    friendsInStudio: 'У Studio',
    friendsAll: 'Всі',
    friendsEmpty: 'Немає друзів для показу',
    friendsSearch: 'Пошук друзів...',
    friendsViewProfile: 'Переглянути профіль',
    friendsJoinGame: 'Увійти',

    // ─── Toasts (Dashboard) ─────────────────────────────────
    toastJoiningGame: 'Приєднуємося до гри...',
    toastJoinError: 'Не вдалося приєднатися до гри',
    toastJoinSuccess: 'Запускаємо гру...',
    toastLoadingProfile: 'Завантаження профілю...',
  }
};

class I18n {
  constructor(defaultLocale = 'en') {
    this.locale = defaultLocale;
  }

  setLocale(locale) {
    if (translations[locale]) {
      this.locale = locale;
    }
  }

  getLocale() {
    return this.locale;
  }

  getAvailableLocales() {
    return Object.keys(translations);
  }

  t(key) {
    const trans = translations[this.locale];
    if (trans && trans[key] !== undefined) {
      return trans[key];
    }
    // Fallback to English
    const fallback = translations['en'];
    if (fallback && fallback[key] !== undefined) {
      return fallback[key];
    }
    return key;
  }

  getAllTranslations() {
    return translations[this.locale] || translations['en'];
  }
}

module.exports = { I18n, translations };
