window.APP_CONFIG = {
  API_BASE: 'https://usnayed-api.aleksejmaculin1.workers.dev',
  API: {
    login: 'https://usnayed-api.aleksejmaculin1.workers.dev/api/login',
    orders: 'https://usnayed-api.aleksejmaculin1.workers.dev/api/orders',
    reviews: 'https://usnayed-api.aleksejmaculin1.workers.dev/api/reviews',
    review: (id) => `https://usnayed-api.aleksejmaculin1.workers.dev/api/reviews/${encodeURIComponent(id)}`,
    logout: 'https://usnayed-api.aleksejmaculin1.workers.dev/api/logout',
    passwordForgot: 'https://usnayed-api.aleksejmaculin1.workers.dev/api/password/forgot',
    passwordReset: 'https://usnayed-api.aleksejmaculin1.workers.dev/api/password/reset',
  },
  FETCH_TIMEOUT: 10000,
  MIN_LUNCHES: 1,
};