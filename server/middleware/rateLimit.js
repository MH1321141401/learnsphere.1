'use strict';
const rateLimit = require('express-rate-limit');

const make = (windowMs, limit, message) => rateLimit({
  windowMs, limit, standardHeaders: true, legacyHeaders: false, message: { error: message }
});

const apiLimiter = make(15 * 60 * 1000, 300, 'Too many requests. Please slow down and try again later.');
const authLimiter = make(15 * 60 * 1000, 10, 'Too many login or sign-up attempts. Please wait 15 minutes and try again.');
const backupLimiter = make(15 * 60 * 1000, 40, 'Too many backup requests. Please wait a few minutes and try again.');

module.exports = { apiLimiter, authLimiter, backupLimiter };
