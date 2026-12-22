const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const { startEscalationScheduler } = require('./services/escalation.service');

async function start() {
  await connectDB(env.mongoUri);
  startEscalationScheduler();
  app.listen(env.port, () => {
    console.log(`Server listening on port ${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
