const ytdlp = require('yt-dlp-exec');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const TEMP_DIR = path.join(__dirname, '..', 'temp');

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

const urlPatterns = {
  youtube: /(youtube\.com|youtu\.be)/i,
  facebook: /(facebook\.com|fb\.watch)/i,
  instagram: /instagram\.com/i,
  tiktok: /tiktok\.com/i,
  twitter: /(twitter\.com|x\.com)/i,
  pinterest: /pinterest\.(com|[a-z]{2,3})/i,
  reddit: /reddit\.com/i,
  vimeo: /vimeo\.com/i,
  dailymotion: /dailymotion\.com/i,
  threads: /threads\.net/i,
  linkedin: /linkedin\.com/i,
};

// yt-dlp supports 1000+ sites (https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md).
// Instead of a whitelist, accept ANY valid http(s) URL and let yt-dlp attempt the download.
function detectPlatform(url) {
  for (const [platform, pattern] of Object.entries(urlPatterns)) {
    if (pattern.test(url)) return platform;
  }
  return 'other';
}

const genericUrlPattern = /^https?:\/\/[^\s]+/i;

function isSupportedUrl(url) {
  return genericUrlPattern.test(url.trim());
}

async function getVideoInfo(url) {
  const info = await ytdlp(url, {
    dumpSingleJson: true,
    noPlaylist: true,
    noWarnings: true,
  });
  return {
    title: info.title || 'Untitled',
    duration: info.duration || null,
  };
}

async function downloadVideo(url, quality = 'best') {
  const fileId = crypto.randomBytes(8).toString('hex');
  const isAudio = quality === 'audio';
  const outputPath = path.join(TEMP_DIR, `${fileId}.${isAudio ? 'mp3' : 'mp4'}`);

  const formatMap = {
    hd: 'best[filesize<48M][height<=1080][ext=mp4]/best[filesize<48M][ext=mp4]/best[ext=mp4]',
    sd: 'best[filesize<48M][height<=480][ext=mp4]/worst[ext=mp4]',
    audio: 'bestaudio[filesize<48M]/bestaudio',
    best: 'best[filesize<48M][ext=mp4]/best[ext=mp4]/best',
  };

  const options = {
    output: outputPath,
    format: formatMap[quality] || formatMap.best,
    noPlaylist: true,
    maxFilesize: '48M',
  };

  if (isAudio) {
    options.extractAudio = true;
    options.audioFormat = 'mp3';
  }

  await ytdlp(url, options);

  if (!fs.existsSync(outputPath)) {
    throw new Error('Download failed: output file not created');
  }

  const stats = fs.statSync(outputPath);
  return {
    filePath: outputPath,
    sizeMB: (stats.size / (1024 * 1024)).toFixed(1),
    isAudio,
  };
}

function cleanupFile(filePath) {
  fs.unlink(filePath, (err) => {
    if (err) console.error('Cleanup error:', err.message);
  });
}

module.exports = {
  detectPlatform,
  isSupportedUrl,
  getVideoInfo,
  downloadVideo,
  cleanupFile,
};
