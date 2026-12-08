
'use strict';

window.LearnSphereCloud = (() => {
  const API_URL = (
    window.LEARNSPHERE_CLOUD?.API_URL || ''
  ).replace(/\/+$/, '');

  const TOKEN_KEY = 'learnsphere_cloud_token';

  let currentUser = null;

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY);
  }

  function setToken(token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  }

  function logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    currentUser = null;
  }

  async function request(path, options = {}) {
    if (!API_URL) {
      throw new Error('Cloud API is not configured. Check config.js.');
    }

    const headers = {
      ...(options.body
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(getToken()
        ? { Authorization: `Bearer ${getToken()}` }
        : {}),
      ...options.headers
    };

    let response;

    try {
      response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers
      });
    } catch {
      throw new Error('Cannot connect to the cloud server. Please try again.');
    }

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 401) {
        logout();
      }

      throw new Error(result.error || 'Something went wrong.');
    }

    return result;
  }

  async function authenticate(action, email, password) {
    const result = await request(`/api/auth/${action}`, {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });

    setToken(result.token);
    currentUser = result.user;

    return result.user;
  }

  function register(email, password) {
    return authenticate('register', email, password);
  }

  function login(email, password) {
    return authenticate('login', email, password);
  }

  async function me() {
    if (!getToken()) {
      currentUser = null;
      return null;
    }

    try {
      const result = await request('/api/auth/me');
      currentUser = result.user;
      return currentUser;
    } catch (error) {
      if (!getToken()) {
        return null;
      }

      throw error;
    }
  }

  async function saveBackup() {
    if (!window.Store) {
      throw new Error('Local study data is not available.');
    }

    const data = JSON.parse(Store.exportText());

    return request('/api/backup', {
      method: 'PUT',
      body: JSON.stringify({ data })
    });
  }

  async function restoreBackup() {
    if (!window.Store) {
      throw new Error('Local study data is not available.');
    }

    const result = await request('/api/backup');

    if (!result.backup || !result.backup.data) {
      throw new Error('No cloud backup was found.');
    }

    Store.importText(JSON.stringify(result.backup.data));

    return result.backup;
  }

  async function getBackupInfo() {
    const result = await request('/api/backup/meta');
    return result.backup;
  }

  return {
    register,
    login,
    logout,
    me,
    saveBackup,
    restoreBackup,
    getBackupInfo,
    getCurrentUser: () => currentUser,
    isLoggedIn: () => !!getToken()
  };
})();
