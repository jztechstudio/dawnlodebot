# Video Downloader Bot

Downloads videos from Facebook, Instagram, YouTube, TikTok, and Twitter/X via Telegram.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and set `BOT_TOKEN`
3. `npm start`

## Notes
- Uses `yt-dlp-exec` (auto-downloads the yt-dlp binary on install).
- Max video size: 48MB (Telegram Bot API upload limit is 50MB).
- Downloaded files are auto-deleted from `/temp` after sending.

## Deploy (Render/Railway)
- Build command: `npm install`
- Start command: `npm start`
- Environment variables: `BOT_TOKEN`, `PORT` (auto-set by host)
- Make sure the host allows outbound internet access (needed to fetch videos).
