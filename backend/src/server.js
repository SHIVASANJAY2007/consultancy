const app = require('./app');
const env = require('./config/env');
const prisma = require('./config/db');

async function start() {
  try {
    await prisma.$connect();
    app.listen(env.port, () => {
      console.log(`SmartMart API server listening on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Failed to connect to database:', err);
    process.exit(1);
  }
}

start();
