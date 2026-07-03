require('dotenv').config();

const createServer = require('./src/server');
const createBot = require('./src/bot');

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN;

if (!BOT_TOKEN) {
  console.error('ERROR: BOT_TOKEN is missing in .env file');
  process.exit(1);
}

const app = createServer();

app.listen(PORT, () => {
  console.log(`Web server running on port ${PORT}`);
});

createBot(BOT_TOKEN);
console.log('Telegram bot is running (polling mode)...');
