
'use strict';

window.LearnSphereCloud = (() => {
  const API_URL = window.LEARNSPHERE_CLOUD.API_URL.replace(/\/+$/, '');
  const TOKEN_KEY = 'learnsphere_cloud_token';

  const getToken = () => sessionStorage.getItem(TOKEN_KEY);

  async function request(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      ...options.headers
    };

    const response = await fetch(API_URL + path, {
      ...options,
      headers
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.error || 'Something went wrong.');
    }

    return result;
  }

  async function authenticate(action, email, password) {
    const result = await request(`/api/auth/${action}`, {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });

    sessionStorage.setItem(TOKEN_KEY, result.token);
    return result.user;
  }

  function register(email, password) {
    return authenticate('register', email, password);
  }

  function login(email, password) {
    return authenticate('login', email, password);
  }

  function logout() {
    sessionStorage.removeItem(TOKEN_KEY);
  }

  async function me() {
    return request('/api/auth/me');
  }

  async function saveBackup() {
    const data = JSON.parse(Store.exportText());

    return request('/api/backup', {
      method: 'PUT',
      body: JSON.stringify({ data })
    });
  }

  async function restoreBackup() {
    const result = await request('/api/backup');
    Store.importText(JSON.stringify(result.backup.data));
    return result.backup;
  }

  return {
    register,
    login,
    logout,
    me,
    saveBackup,
    restoreBackup,
    isLoggedIn: () => !!getToken()
  };
})();
