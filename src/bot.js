const TelegramBot = require('node-telegram-bot-api');
const {
  detectPlatform,
  isSupportedUrl,
  getVideoInfo,
  downloadVideo,
  cleanupFile,
} = require('./downloader');

const sessions = new Map();

function getSession(chatId) {
  if (!sessions.has(chatId)) {
    sessions.set(chatId, {
      busy: false,
      pendingUrl: null,
      defaultQuality: 'ask', // 'ask' | 'hd' | 'sd' | 'audio'
    });
  }
  return sessions.get(chatId);
}

const mainMenuKeyboard = {
  reply_markup: {
    inline_keyboard: [
      [{ text: '📥 How to Download', callback_data: 'menu_howto' }],
      [
        { text: '🌐 Supported Sites', callback_data: 'menu_sites' },
        { text: 'ℹ️ Help', callback_data: 'menu_help' },
      ],
      [
        { text: '🎚️ Quality Settings', callback_data: 'menu_quality' },
        { text: '⚙️ About', callback_data: 'menu_about' },
      ],
    ],
  },
};

const backKeyboard = {
  reply_markup: {
    inline_keyboard: [[{ text: '⬅️ Back to Menu', callback_data: 'menu_back' }]],
  },
};

const persistentKeyboard = {
  reply_markup: {
    keyboard: [[{ text: '🏠 Menu' }, { text: '🌐 Supported Sites' }]],
    resize_keyboard: true,
  },
};

const platformEmoji = {
  youtube: '▶️ YouTube',
  facebook: '📘 Facebook',
  instagram: '📷 Instagram',
  tiktok: '🎵 TikTok',
  twitter: '🐦 Twitter/X',
  pinterest: '📌 Pinterest',
  reddit: '👽 Reddit',
  vimeo: '🎬 Vimeo',
  dailymotion: '📹 Dailymotion',
  threads: '🧵 Threads',
  linkedin: '💼 LinkedIn',
  other: '🌐 Other site',
};

const qualityLabel = {
  hd: '🎬 HD',
  sd: '📱 SD (small size)',
  audio: '🎧 Audio only',
  ask: '❓ Always ask',
};

function qualitySettingsKeyboard(current) {
  const mark = (key) => (current === key ? '✅ ' : '');
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: `${mark('ask')}❓ Always Ask`, callback_data: 'setquality_ask' }],
        [
          { text: `${mark('hd')}🎬 HD`, callback_data: 'setquality_hd' },
          { text: `${mark('sd')}📱 SD`, callback_data: 'setquality_sd' },
        ],
        [{ text: `${mark('audio')}🎧 Audio Only`, callback_data: 'setquality_audio' }],
        [{ text: '⬅️ Back', callback_data: 'menu_back' }],
      ],
    },
  };
}

function qualityPickerKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🎬 HD', callback_data: 'pick_hd' },
          { text: '📱 SD', callback_data: 'pick_sd' },
        ],
        [{ text: '🎧 Audio Only', callback_data: 'pick_audio' }],
        [{ text: '❌ Cancel', callback_data: 'pick_cancel' }],
      ],
    },
  };
}

async function runDownload(bot, chatId, session, statusMessageId, quality) {
  const url = session.pendingUrl;
  const platform = detectPlatform(url);
  session.busy = true;

  const editStatus = (text) =>
    bot.editMessageText(text, { chat_id: chatId, message_id: statusMessageId }).catch(() => {});

  try {
    await editStatus(`⏬ ${platformEmoji[platform] || 'Video'} থেকে ডাউনলোড হচ্ছে (${qualityLabel[quality]})...`);

    const { filePath, sizeMB, isAudio } = await downloadVideo(url, quality);

    const sendFn = isAudio ? bot.sendAudio.bind(bot) : bot.sendVideo.bind(bot);
    await sendFn(chatId, filePath, {
      caption: `✅ Downloaded from ${platformEmoji[platform] || 'source'}\n🎚️ Quality: ${qualityLabel[quality]}\n📦 Size: ${sizeMB}MB`,
      ...backKeyboard,
    });

    cleanupFile(filePath);
    bot.deleteMessage(chatId, statusMessageId).catch(() => {});
  } catch (err) {
    console.error('Download error:', err.message);
    await editStatus(
      '❌ ডাউনলোড করতে সমস্যা হয়েছে।\n\nসম্ভাব্য কারণ:\n• লিংকটি ভুল বা ভিডিও প্রাইভেট\n• ভিডিও সাইজ 48MB এর বেশি\n• এই সাইটটি এখনো সাপোর্টেড না'
    );
  } finally {
    session.busy = false;
    session.pendingUrl = null;
  }
}

function createBot(token) {
  const bot = new TelegramBot(token, { polling: true });

  bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    bot.sendMessage(
      chatId,
      '👋 স্বাগতম Video Downloader Bot এ!\n\nযেকোনো ভিডিও লিংক পাঠান (YouTube, Facebook, Instagram, TikTok, Twitter/X, Pinterest, Reddit, Vimeo — এবং আরও হাজারো সাইট) — ভিডিও ডাউনলোড হয়ে যাবে।\n\n🎚️ Quality Settings থেকে HD/SD/Audio পছন্দ সেট করে রাখতে পারো, তাহলে প্রতিবার জিজ্ঞেস করবে না।',
      mainMenuKeyboard
    );
    bot.sendMessage(chatId, 'Quick access:', persistentKeyboard);
  });

  bot.onText(/\/help/, (msg) => {
    bot.sendMessage(
      msg.chat.id,
      'ℹ️ শুধু ভিডিও লিংক পাঠান। বট quality জিজ্ঞেস করবে (HD/SD/Audio), বেছে নিলেই ডাউনলোড শুরু হবে।',
      mainMenuKeyboard
    );
  });

  bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;
    if (!text) return;

    const session = getSession(chatId);

    if (text === '🏠 Menu') {
      return bot.sendMessage(chatId, 'মেইন মেনু 👇', mainMenuKeyboard);
    }

    if (text === '🌐 Supported Sites') {
      return bot.sendMessage(
        chatId,
        '🌐 জনপ্রিয় সাপোর্টেড সাইট:\n\n' +
          Object.entries(platformEmoji)
            .filter(([key]) => key !== 'other')
            .map(([, v]) => v)
            .join('\n') +
          '\n\n➕ এছাড়াও yt-dlp সাপোর্ট করা ১০০০+ সাইট',
        backKeyboard
      );
    }

    if (text.startsWith('/')) return;

    if (!isSupportedUrl(text)) {
      return bot.sendMessage(
        chatId,
        '❌ এটা একটা valid লিংক মনে হচ্ছে না। http:// বা https:// দিয়ে শুরু হওয়া ভিডিও লিংক পাঠান।',
        mainMenuKeyboard
      );
    }

    if (session.busy) {
      return bot.sendMessage(chatId, '⏳ আগের ভিডিওটা এখনো প্রসেস হচ্ছে, একটু অপেক্ষা করুন।');
    }

    session.pendingUrl = text;

    // Smart behavior: if user already set a default quality, skip the picker entirely
    if (session.defaultQuality !== 'ask') {
      const statusMsg = await bot.sendMessage(chatId, '⏬ প্রসেসিং শুরু হচ্ছে...');
      return runDownload(bot, chatId, session, statusMsg.message_id, session.defaultQuality);
    }

    let title = '';
    try {
      const info = await getVideoInfo(text);
      title = `🎬 ${info.title}\n\n`;
    } catch {
      title = '';
    }

    bot.sendMessage(chatId, `${title}কোন কোয়ালিটিতে ডাউনলোড করতে চাও?`, qualityPickerKeyboard());
  });

  bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;
    const data = query.data;
    const session = getSession(chatId);

    const edit = (text, keyboard) =>
      bot.editMessageText(text, { chat_id: chatId, message_id: messageId, ...keyboard });

    try {
      if (data.startsWith('pick_')) {
        const choice = data.replace('pick_', '');

        if (choice === 'cancel') {
          session.pendingUrl = null;
          await edit('❌ বাতিল করা হয়েছে।', mainMenuKeyboard);
        } else if (session.pendingUrl && !session.busy) {
          await edit(`⏬ প্রসেসিং শুরু হচ্ছে...`);
          runDownload(bot, chatId, session, messageId, choice);
        } else {
          await edit('⚠️ লিংক পাওয়া যায়নি, আবার পাঠান।', mainMenuKeyboard);
        }
        bot.answerCallbackQuery(query.id);
        return;
      }

      if (data.startsWith('setquality_')) {
        const choice = data.replace('setquality_', '');
        session.defaultQuality = choice;
        await edit(
          `✅ Default quality সেট হয়েছে: ${qualityLabel[choice]}\n\n${
            choice === 'ask' ? 'প্রতিবার জিজ্ঞেস করা হবে।' : 'এখন থেকে সরাসরি এই কোয়ালিটিতে ডাউনলোড হবে।'
          }`,
          qualitySettingsKeyboard(choice)
        );
        bot.answerCallbackQuery(query.id);
        return;
      }

      switch (data) {
        case 'menu_back':
          await edit('মেইন মেনু 👇', mainMenuKeyboard);
          break;

        case 'menu_howto':
          await edit(
            '📥 কীভাবে ডাউনলোড করবেন:\n\n1️⃣ যেকোনো সাইট থেকে ভিডিও লিংক কপি করুন\n2️⃣ এখানে পাঠান\n3️⃣ কোয়ালিটি বেছে নিন (অথবা Settings এ default সেট করে রাখুন)\n4️⃣ ভিডিও পেয়ে যাবেন',
            backKeyboard
          );
          break;

        case 'menu_sites':
          await edit(
            '🌐 জনপ্রিয় সাপোর্টেড সাইট:\n\n' +
              Object.entries(platformEmoji)
                .filter(([key]) => key !== 'other')
                .map(([, v]) => v)
                .join('\n') +
              '\n\n➕ এছাড়াও yt-dlp সাপোর্ট করা ১০০০+ সাইট',
            backKeyboard
          );
          break;

        case 'menu_quality':
          await edit(
            `🎚️ বর্তমান default: ${qualityLabel[session.defaultQuality]}\n\nপছন্দ বেছে নিন:`,
            qualitySettingsKeyboard(session.defaultQuality)
          );
          break;

        case 'menu_help':
          await edit(
            'ℹ️ শুধু ভিডিও লিংক পাঠান। কোয়ালিটি বেছে নিলে ডাউনলোড শুরু হবে।\n\n⚠️ Max size: 48MB',
            backKeyboard
          );
          break;

        case 'menu_about':
          await edit('🤖 Video Downloader Bot\nBuilt with Node.js + Express + yt-dlp', backKeyboard);
          break;

        default:
          break;
      }
    } catch (err) {
      console.error('Callback error:', err.message);
    }

    bot.answerCallbackQuery(query.id);
  });

  bot.on('polling_error', (err) => {
    console.error('Polling error:', err.message);
  });

  return bot;
}

module.exports = createBot;
