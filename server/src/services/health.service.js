const mongoose = require('mongoose');

function getHealthStatus() {
  const isDbConnected = mongoose.connection.readyState === 1;
  return {
    status: isDbConnected ? 'UP' : 'DOWN',
    server: 'UP',
    database: isDbConnected ? 'UP' : 'DOWN',
    timestamp: new Date().toISOString(),
  };
}

module.exports = { getHealthStatus };
