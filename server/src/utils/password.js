const bcrypt = require('bcryptjs');

async function hashPassword(password) {
  return bcrypt.hash(String(password), 10);
}

async function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') {
    return false;
  }
  return bcrypt.compare(String(password), storedHash);
}

module.exports = { hashPassword, verifyPassword };
