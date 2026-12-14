(() => {
    'use strict';

    const STORAGE_KEY = 'ytm_pulse_stats_v1';
    let currentPeriod = 'week';
    let isOverlayOpen = false;

    let activeTrackKey = '';
    let listenedSecondsForTrack = 0;
    let lastVideoTime = 0;
    let playCountedForSession = false;

    let boundVideo = null;
    let isSeeking = false;
    let hoverSeekRatio = null;
    let isVolDragging = false;
    let volBadgeTimer = null;

    const SVG = {
        stats: `<svg viewBox="0 0 24 24"><path d="M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z"/></svg>`,
        shuffle: `<svg viewBox="0 0 24 24"><path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/></svg>`,
        prev: `<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>`,
        next: `<svg viewBox="0 0 24 24"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>`,
        play: `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`,
        pause: `<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`,
        repeat: `<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>`,
        like: `<svg viewBox="0 0 24 24"><path d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></svg>`,
        dislike: `<svg viewBox="0 0 24 24"><path d="M15 3H6c-.83 0-1.54.5-1.84 1.22l-3.02 7.05c-.09.23-.14.47-.14.73v2c0 1.1.9 2 2 2h6.31l-.95 4.57-.03.32c0 .41.17.79.44 1.06L9.83 23l6.59-6.59c.36-.36.58-.86.58-1.41V5c0-1.1-.9-2-2-2zm4 0v12h4V3h-4z"/></svg>`,
        volHigh: `<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`,
        volMute: `<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`,
        expand: `<svg viewBox="0 0 24 24"><path d="M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z"/></svg>`
    };

    function esc(str) {
        const div = document.createElement('div');
        div.textContent = str || '';
        return div.innerHTML;
    }

    function formatTime(sec) {
        if (!Number.isFinite(sec) || sec < 0) return '0:00';
        const total = Math.floor(sec);
        const m = Math.floor(total / 60);
        const s = String(total % 60).padStart(2, '0');
        return `${m}:${s}`;
    }

    function formatDuration(totalSeconds) {
        const sec = Math.floor(totalSeconds);
        if (sec < 60) return `${sec} сек`;
        const mins = Math.floor(sec / 60);
        if (mins < 60) {
            const remSec = sec % 60;
            return remSec > 0 ? `${mins} мин ${remSec} сек` : `${mins} мин`;
        }
        const hours = Math.floor(mins / 60);
        const remMins = mins % 60;
        return `${hours} ч ${remMins} мин`;
    }

    function getTodayKey(dateObj = new Date()) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    async function loadStats() {
        return new Promise((resolve) => {
            chrome.storage.local.get([STORAGE_KEY], (res) => {
                const data = res[STORAGE_KEY] || {
                    plays: [],
                    dailySeconds: {},
                    hourlyPlays: new Array(24).fill(0)
                };
                if (!Array.isArray(data.hourlyPlays) || data.hourlyPlays.length !== 24) {
                    data.hourlyPlays = new Array(24).fill(0);
                }
                resolve(data);
            });
        });
    }

    async function saveStats(data) {
        return new Promise((resolve) => {
            chrome.storage.local.set({ [STORAGE_KEY]: data }, resolve);
        });
    }

    function getCurrentTrackMeta() {
        let videoId = '';
        try {
            const urlParams = new URLSearchParams(window.location.search);
            videoId = urlParams.get('v') || '';
        } catch (_) {}

        if (!videoId) {
            const titleLink = document.querySelector('ytmusic-player-bar .title a[href*="v="]');
            if (titleLink) {
                const m = titleLink.href.match(/[?&]v=([^&]+)/);
                if (m) videoId = m[1];
            }
        }

        const ms = navigator.mediaSession && navigator.mediaSession.metadata;
        if (ms && ms.title) {
            const art = ms.artwork && ms.artwork.length
                ? ms.artwork[ms.artwork.length - 1].src
                : '';
            return {
                title: ms.title.trim(),
                artist: (ms.artist || 'Неизвестный исполнитель').trim(),
                artwork: art,
                videoId
            };
        }

        const titleEl = document.querySelector('ytmusic-player-bar .title.ytmusic-player-bar');
        const artistEl = document.querySelector('ytmusic-player-bar .byline.ytmusic-player-bar a');
        const imgEl = document.querySelector('ytmusic-player-bar #img');

        if (titleEl && titleEl.textContent.trim()) {
            return {
                title: titleEl.textContent.trim(),
                artist: artistEl ? artistEl.textContent.trim() : 'Неизвестный исполнитель',
                artwork: imgEl ? imgEl.src : '',
                videoId
            };
        }
        return null;
    }

    function playTrackFromStats(title, artist, videoId) {
        toggleStatsOverlay(false);
        const targetUrl = videoId
            ? `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`
            : `https://music.youtube.com/search?q=${encodeURIComponent(`${title} ${artist}`)}`;

        if (videoId) {
            const app = document.querySelector('ytmusic-app');
            if (app) {
                const ev = new CustomEvent('yt-navigate', {
                    bubbles: true,
                    composed: true,
                    detail: {
                        endpoint: {
                            watchEndpoint: { videoId }
                        }
                    }
                });
                app.dispatchEvent(ev);
                setTimeout(() => {
                    if (!window.location.href.includes(videoId)) {
                        window.location.href = targetUrl;
                    }
                }, 300);
                return;
            }
        }
        window.location.href = targetUrl;
    }

    // === КАСТОМНЫЙ ПЛЕЕР В СТИЛЕ SPOTIFY ===
    function ensureCustomPlayerBar() {
        if (document.getElementById('ytm-pulse-player-bar')) return;

        const bar = document.createElement('div');
        bar.id = 'ytm-pulse-player-bar';
        bar.innerHTML = `
      <div class="ytmp-pb-left">
        <img class="ytmp-pb-art" id="ytmp-pb-art" src="" alt="">
        <div class="ytmp-pb-meta">
          <div class="ytmp-pb-title" id="ytmp-pb-title">Не воспроизводится</div>
          <div class="ytmp-pb-artist" id="ytmp-pb-artist">YouTube Music</div>
        </div>
      </div>

      <div class="ytmp-pb-center">
        <div class="ytmp-pb-controls">
          <button class="ytmp-icon-btn" id="ytmp-btn-shuffle" title="Перемешать">${SVG.shuffle}</button>
          <button class="ytmp-icon-btn" id="ytmp-btn-prev" title="Предыдущий трек">${SVG.prev}</button>
          <button class="ytmp-play-btn" id="ytmp-btn-play" title="Воспроизвести / Пауза">${SVG.play}</button>
          <button class="ytmp-icon-btn" id="ytmp-btn-next" title="Следующий трек">${SVG.next}</button>
          <button class="ytmp-icon-btn" id="ytmp-btn-repeat" title="Повтор">
            ${SVG.repeat}
            <span class="ytmp-repeat-one" id="ytmp-repeat-one" style="display:none;">1</span>
          </button>
        </div>

        <div class="ytmp-pb-timeline">
          <span class="ytmp-pb-time cur" id="ytmp-pb-cur">0:00</span>
          <div class="ytmp-seek-wrap" id="ytmp-seek-wrap">
            <div class="ytmp-seek-tooltip" id="ytmp-seek-tooltip">0:00</div>
            <div class="ytmp-seek-bg">
              <div class="ytmp-seek-hover" id="ytmp-seek-hover"></div>
              <div class="ytmp-seek-fill" id="ytmp-seek-fill"></div>
              <div class="ytmp-seek-thumb" id="ytmp-seek-thumb"></div>
            </div>
          </div>
          <span class="ytmp-pb-time dur" id="ytmp-pb-dur">0:00</span>
        </div>
      </div>

      <div class="ytmp-pb-right">
        <div class="ytmp-rate-group">
          <button class="ytmp-icon-btn ytmp-rate-btn" id="ytmp-btn-like" title="Нравится">${SVG.like}</button>
          <button class="ytmp-icon-btn ytmp-rate-btn" id="ytmp-btn-dislike" title="Не нравится">${SVG.dislike}</button>
        </div>

        <div class="ytmp-vol-box">
          <span class="ytmp-vol-badge" id="ytmp-vol-badge">100%</span>
          <button class="ytmp-icon-btn" id="ytmp-btn-mute" title="Выключить / включить звук">${SVG.volHigh}</button>
          <div class="ytmp-vol-wrap" id="ytmp-vol-wrap">
            <div class="ytmp-vol-bg">
              <div class="ytmp-vol-fill" id="ytmp-vol-fill"></div>
              <div class="ytmp-vol-thumb" id="ytmp-vol-thumb"></div>
            </div>
          </div>
        </div>

        <button class="ytmp-icon-btn" id="ytmp-btn-expand" title="Открыть / свернуть плеер">${SVG.expand}</button>
      </div>
    `;

        document.body.appendChild(bar);
        bindPlayerControls(bar);
    }

    function clickNative(selectors) {
        for (const sel of selectors) {
            const el = document.querySelector(sel);
            if (el) {
                el.click();
                return true;
            }
        }
        return false;
    }

    function flashVolumeBadge(vol) {
        const badge = document.getElementById('ytmp-vol-badge');
        if (!badge) return;
        badge.textContent = `${Math.round(vol * 100)}%`;
        badge.classList.add('show');
        clearTimeout(volBadgeTimer);
        volBadgeTimer = setTimeout(() => badge.classList.remove('show'), 1100);
    }

    function updateSeekHoverBar() {
        const hoverEl = document.getElementById('ytmp-seek-hover');
        const v = document.querySelector('video');
        if (!hoverEl) return;

        if (hoverSeekRatio === null || isSeeking || !v || !Number.isFinite(v.duration) || v.duration <= 0) {
            hoverEl.style.width = '0%';
            return;
        }

        const curRatio = Math.max(0, Math.min(1, (v.currentTime || 0) / v.duration));
        const startRatio = Math.min(curRatio, hoverSeekRatio);
        const widthRatio = Math.abs(hoverSeekRatio - curRatio);

        hoverEl.style.left = `${(startRatio * 100).toFixed(2)}%`;
        hoverEl.style.width = `${(widthRatio * 100).toFixed(2)}%`;
    }

    function bindPlayerControls(bar) {
        document.getElementById('ytmp-btn-play').addEventListener('click', () => {
            if (!clickNative(['ytmusic-player-bar #play-pause-button'])) {
                const v = document.querySelector('video');
                if (v) v.paused ? v.play() : v.pause();
            }
            setTimeout(syncPlayerUI, 60);
        });

        document.getElementById('ytmp-btn-prev').addEventListener('click', () => {
            clickNative(['ytmusic-player-bar .previous-button']);
        });

        document.getElementById('ytmp-btn-next').addEventListener('click', () => {
            clickNative(['ytmusic-player-bar .next-button']);
        });

        document.getElementById('ytmp-btn-shuffle').addEventListener('click', () => {
            clickNative(['ytmusic-player-bar .shuffle', 'ytmusic-player-bar [aria-label*="Перемеш"]', 'ytmusic-player-bar [aria-label*="Shuffle"]']);
            setTimeout(syncPlayerUI, 80);
        });

        document.getElementById('ytmp-btn-repeat').addEventListener('click', () => {
            clickNative(['ytmusic-player-bar .repeat', 'ytmusic-player-bar [aria-label*="Повтор"]', 'ytmusic-player-bar [aria-label*="Repeat"]']);
            setTimeout(syncPlayerUI, 80);
        });

        document.getElementById('ytmp-btn-like').addEventListener('click', () => {
            clickNative([
                'ytmusic-player-bar ytmusic-like-button-renderer #button-shape-like button',
                'ytmusic-player-bar ytmusic-like-button-renderer .like',
                'ytmusic-player-bar [aria-label*="Нравится"]',
                'ytmusic-player-bar [aria-label*="Like"]'
            ]);
            setTimeout(syncPlayerUI, 100);
        });

        document.getElementById('ytmp-btn-dislike').addEventListener('click', () => {
            clickNative([
                'ytmusic-player-bar ytmusic-like-button-renderer #button-shape-dislike button',
                'ytmusic-player-bar ytmusic-like-button-renderer .dislike',
                'ytmusic-player-bar [aria-label*="Не нравится"]',
                'ytmusic-player-bar [aria-label*="Dislike"]'
            ]);
            setTimeout(syncPlayerUI, 100);
        });

        document.getElementById('ytmp-btn-expand').addEventListener('click', () => {
            clickNative(['ytmusic-player-bar .toggle-player-page-button']);
        });

        document.getElementById('ytmp-pb-art').addEventListener('click', () => {
            clickNative(['ytmusic-player-bar .toggle-player-page-button']);
        });

        document.getElementById('ytmp-pb-title').addEventListener('click', () => {
            clickNative(['ytmusic-player-bar .toggle-player-page-button']);
        });

        // Перемотка + белая полоска предпросмотра
        const seekWrap = document.getElementById('ytmp-seek-wrap');
        const seekTooltip = document.getElementById('ytmp-seek-tooltip');

        function getSeekRatio(clientX) {
            const rect = seekWrap.getBoundingClientRect();
            return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        }

        function applySeek(clientX, commitTime) {
            const v = document.querySelector('video');
            if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
            const ratio = getSeekRatio(clientX);
            const pct = `${(ratio * 100).toFixed(2)}%`;

            document.getElementById('ytmp-seek-fill').style.width = pct;
            document.getElementById('ytmp-seek-thumb').style.left = pct;
            document.getElementById('ytmp-pb-cur').textContent = formatTime(ratio * v.duration);
            seekTooltip.style.left = pct;
            seekTooltip.textContent = formatTime(ratio * v.duration);

            if (commitTime) {
                v.currentTime = ratio * v.duration;
            }
        }

        seekWrap.addEventListener('mousemove', (e) => {
            const v = document.querySelector('video');
            if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
            hoverSeekRatio = getSeekRatio(e.clientX);
            seekTooltip.style.left = `${(hoverSeekRatio * 100).toFixed(2)}%`;
            seekTooltip.textContent = formatTime(hoverSeekRatio * v.duration);
            updateSeekHoverBar();
        });

        seekWrap.addEventListener('mouseleave', () => {
            hoverSeekRatio = null;
            updateSeekHoverBar();
        });

        seekWrap.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            isSeeking = true;
            seekWrap.classList.add('dragging');
            updateSeekHoverBar();
            applySeek(e.clientX, false);
        });

        // Громкость
        const volWrap = document.getElementById('ytmp-vol-wrap');

        function applyVolumeFromX(clientX) {
            const v = document.querySelector('video');
            if (!v) return;
            const rect = volWrap.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
            v.muted = ratio === 0;
            v.volume = ratio;
            flashVolumeBadge(ratio);
            syncVolumeUI();
        }

        volWrap.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            isVolDragging = true;
            volWrap.classList.add('dragging');
            applyVolumeFromX(e.clientX);
        });

        document.getElementById('ytmp-btn-mute').addEventListener('click', () => {
            const v = document.querySelector('video');
            if (v) {
                v.muted = !v.muted;
                flashVolumeBadge(v.muted ? 0 : v.volume);
                syncVolumeUI();
            }
        });

        // Громкость колёсиком по всему бару
        bar.addEventListener('wheel', (e) => {
            e.preventDefault();
            const v = document.querySelector('video');
            if (!v) return;
            const step = 0.04;
            const delta = e.deltaY < 0 ? step : -step;
            const nextVol = Math.max(0, Math.min(1, Number((v.volume + delta).toFixed(2))));
            v.muted = nextVol === 0;
            v.volume = nextVol;
            flashVolumeBadge(nextVol);
            syncVolumeUI();
        }, { passive: false });

        window.addEventListener('mousemove', (e) => {
            if (isSeeking) applySeek(e.clientX, false);
            if (isVolDragging) applyVolumeFromX(e.clientX);
        });

        window.addEventListener('mouseup', (e) => {
            if (isSeeking) {
                applySeek(e.clientX, true);
                isSeeking = false;
                seekWrap.classList.remove('dragging');
                updateSeekHoverBar();
            }
            if (isVolDragging) {
                isVolDragging = false;
                volWrap.classList.remove('dragging');
            }
        });
    }

    function syncVolumeUI() {
        const v = document.querySelector('video');
        if (!v) return;
        const effectiveVol = v.muted ? 0 : v.volume;
        const pct = `${Math.round(effectiveVol * 100)}%`;

        const fill = document.getElementById('ytmp-vol-fill');
        const thumb = document.getElementById('ytmp-vol-thumb');
        const muteBtn = document.getElementById('ytmp-btn-mute');

        if (fill) fill.style.width = pct;
        if (thumb) thumb.style.left = pct;
        if (muteBtn) muteBtn.innerHTML = effectiveVol === 0 ? SVG.volMute : SVG.volHigh;
    }

    function syncTimelineUI() {
        if (isSeeking) return;
        const v = document.querySelector('video');
        if (!v) return;

        const cur = v.currentTime || 0;
        const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
        const pct = dur > 0 ? `${Math.min(100, (cur / dur) * 100).toFixed(2)}%` : '0%';

        const curEl = document.getElementById('ytmp-pb-cur');
        const durEl = document.getElementById('ytmp-pb-dur');
        const fill = document.getElementById('ytmp-seek-fill');
        const thumb = document.getElementById('ytmp-seek-thumb');

        if (curEl) curEl.textContent = formatTime(cur);
        if (durEl) durEl.textContent = formatTime(dur);
        if (fill) fill.style.width = pct;
        if (thumb) thumb.style.left = pct;

        updateSeekHoverBar();
    }

    function syncPlayerUI() {
        ensureCustomPlayerBar();
        const v = document.querySelector('video');

        if (v && v !== boundVideo) {
            boundVideo = v;
            v.addEventListener('timeupdate', syncTimelineUI);
            v.addEventListener('loadedmetadata', syncTimelineUI);
            v.addEventListener('play', syncPlayerUI);
            v.addEventListener('pause', syncPlayerUI);
            v.addEventListener('volumechange', syncVolumeUI);
        }

        const playBtn = document.getElementById('ytmp-btn-play');
        if (playBtn && v) {
            playBtn.innerHTML = v.paused ? SVG.play : SVG.pause;
        }

        const meta = getCurrentTrackMeta();
        if (meta) {
            const titleEl = document.getElementById('ytmp-pb-title');
            const artistEl = document.getElementById('ytmp-pb-artist');
            const artEl = document.getElementById('ytmp-pb-art');

            if (titleEl && titleEl.textContent !== meta.title) titleEl.textContent = meta.title;
            if (artistEl && artistEl.textContent !== meta.artist) artistEl.textContent = meta.artist;
            if (artEl && meta.artwork && artEl.src !== meta.artwork) artEl.src = meta.artwork;
        }

        const nativeBar = document.querySelector('ytmusic-player-bar');
        if (nativeBar) {
            const shuffleBtn = document.getElementById('ytmp-btn-shuffle');
            const nativeShuffle = nativeBar.querySelector('.shuffle, [aria-label*="Перемеш"], [aria-label*="Shuffle"]');
            const isShuffleOn = nativeBar.hasAttribute('shuffle-on') ||
                (nativeShuffle && nativeShuffle.getAttribute('aria-pressed') === 'true');
            if (shuffleBtn) shuffleBtn.classList.toggle('active', Boolean(isShuffleOn));

            const repeatBtn = document.getElementById('ytmp-btn-repeat');
            const repeatOneBadge = document.getElementById('ytmp-repeat-one');
            const repeatMode = (nativeBar.getAttribute('repeat-mode') || '').toUpperCase();
            const nativeRepeat = nativeBar.querySelector('.repeat, [aria-label*="Повтор"], [aria-label*="Repeat"]');
            const repeatLabel = nativeRepeat ? (nativeRepeat.getAttribute('aria-label') || '') : '';

            const isRepeatOne = repeatMode === 'ONE' || (/один|one|трек/i.test(repeatLabel) && repeatMode !== 'NONE');
            const isRepeatActive = (repeatMode && repeatMode !== 'NONE') ||
                (nativeRepeat && nativeRepeat.getAttribute('aria-pressed') === 'true');

            if (repeatBtn) repeatBtn.classList.toggle('active', Boolean(isRepeatActive));
            if (repeatOneBadge) repeatOneBadge.style.display = isRepeatOne ? 'block' : 'none';

            const likeNative = nativeBar.querySelector('ytmusic-like-button-renderer #button-shape-like button, ytmusic-like-button-renderer .like');
            const dislikeNative = nativeBar.querySelector('ytmusic-like-button-renderer #button-shape-dislike button, ytmusic-like-button-renderer .dislike');

            const likeBtn = document.getElementById('ytmp-btn-like');
            const dislikeBtn = document.getElementById('ytmp-btn-dislike');
            if (likeBtn) likeBtn.classList.toggle('liked', likeNative?.getAttribute('aria-pressed') === 'true');
            if (dislikeBtn) dislikeBtn.classList.toggle('disliked', dislikeNative?.getAttribute('aria-pressed') === 'true');
        }

        syncTimelineUI();
        syncVolumeUI();
    }

    // === ТРЕКЕР СТАТИСТИКИ ===
    async function trackPlaybackTick() {
        const youThereBtn = document.querySelector('ytmusic-you-there-renderer tp-yt-paper-button, ytmusic-you-there-renderer button');
        if (youThereBtn && youThereBtn.offsetParent !== null) {
            youThereBtn.click();
        }

        syncPlayerUI();

        const video = document.querySelector('video');
        if (!video || video.paused || video.readyState < 2) return;

        const meta = getCurrentTrackMeta();
        if (!meta || !meta.title) return;

        const key = `${meta.title}__${meta.artist}`;

        if (key !== activeTrackKey || (lastVideoTime > 20 && video.currentTime < 3)) {
            activeTrackKey = key;
            listenedSecondsForTrack = 0;
            playCountedForSession = false;
        }

        lastVideoTime = video.currentTime;
        listenedSecondsForTrack += 1;

        const stats = await loadStats();
        const today = getTodayKey();
        stats.dailySeconds[today] = (stats.dailySeconds[today] || 0) + 1;

        const threshold = video.duration > 0 ? Math.min(25, Math.floor(video.duration * 0.5)) : 25;
        if (!playCountedForSession && listenedSecondsForTrack >= Math.max(5, threshold)) {
            playCountedForSession = true;
            const now = new Date();
            stats.plays.push({
                ts: now.getTime(),
                title: meta.title,
                artist: meta.artist,
                artwork: meta.artwork,
                videoId: meta.videoId
            });
            stats.hourlyPlays[now.getHours()] = (stats.hourlyPlays[now.getHours()] || 0) + 1;

            if (stats.plays.length > 25000) {
                stats.plays = stats.plays.slice(-25000);
            }
        }

        await saveStats(stats);
        if (isOverlayOpen && listenedSecondsForTrack % 3 === 0) {
            renderStatsContent();
        }
    }

    // === ЛЕВОЕ МЕНЮ И ОКНО СТАТИСТИКИ ===
    function updateLayoutOffset() {
        const overlay = document.getElementById('ytm-pulse-overlay');
        if (!overlay) return;

        const drawer = document.querySelector('tp-yt-app-drawer#guide');
        const miniGuide = document.querySelector('ytmusic-mini-guide-renderer');

        let leftPx = 0;
        if (drawer && drawer.hasAttribute('opened')) {
            const rect = drawer.getBoundingClientRect();
            if (rect.width > 100) leftPx = Math.round(rect.width);
        } else if (miniGuide) {
            const rect = miniGuide.getBoundingClientRect();
            if (rect.width > 0) leftPx = Math.round(rect.width);
        }

        overlay.style.setProperty('--ytm-pulse-left', `${leftPx}px`);
    }

    function createNavButton(id) {
        const btn = document.createElement('div');
        btn.id = id;
        btn.setAttribute('role', 'button');
        btn.setAttribute('tabindex', '0');
        btn.innerHTML = `${SVG.stats}<span>Статистика</span>`;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleStatsOverlay(!isOverlayOpen);
        });
        return btn;
    }

    function ensureSidebarButtons() {
        const fullSection = document.querySelector('ytmusic-guide-section-renderer #items');
        if (fullSection && !document.getElementById('ytm-pulse-nav-full')) {
            const fullBtn = createNavButton('ytm-pulse-nav-full');
            const entries = fullSection.querySelectorAll('ytmusic-guide-entry-renderer');
            if (entries.length >= 3 && entries[2].nextSibling) {
                fullSection.insertBefore(fullBtn, entries[2].nextSibling);
            } else {
                fullSection.appendChild(fullBtn);
            }
        }

        const miniSection = document.querySelector('ytmusic-mini-guide-renderer #items');
        if (miniSection && !document.getElementById('ytm-pulse-nav-mini')) {
            const miniBtn = createNavButton('ytm-pulse-nav-mini');
            const miniEntries = miniSection.querySelectorAll('ytmusic-mini-guide-entry-renderer');
            if (miniEntries.length >= 3 && miniEntries[2].nextSibling) {
                miniSection.insertBefore(miniBtn, miniEntries[2].nextSibling);
            } else {
                miniSection.appendChild(miniBtn);
            }
        }

        document.querySelectorAll('ytmusic-guide-entry-renderer, ytmusic-mini-guide-entry-renderer').forEach((entry) => {
            if (!entry.dataset.ytmpBound) {
                entry.dataset.ytmpBound = '1';
                entry.addEventListener('click', () => {
                    if (isOverlayOpen) toggleStatsOverlay(false);
                });
            }
        });

        updateLayoutOffset();
    }

    function ensureOverlay() {
        let overlay = document.getElementById('ytm-pulse-overlay');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'ytm-pulse-overlay';
        document.body.appendChild(overlay);
        return overlay;
    }

    function toggleStatsOverlay(open) {
        isOverlayOpen = open;
        const overlay = ensureOverlay();
        const fullBtn = document.getElementById('ytm-pulse-nav-full');
        const miniBtn = document.getElementById('ytm-pulse-nav-mini');

        overlay.classList.toggle('open', open);
        if (fullBtn) fullBtn.classList.toggle('active', open);
        if (miniBtn) miniBtn.classList.toggle('active', open);

        if (open) {
            updateLayoutOffset();
            renderStatsContent();
        }
    }

    async function renderStatsContent() {
        const overlay = ensureOverlay();
        const stats = await loadStats();
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

        let cutoff = 0;
        if (currentPeriod === 'today') cutoff = startOfToday;
        else if (currentPeriod === 'week') cutoff = now.getTime() - 7 * 86400 * 1000;
        else if (currentPeriod === 'month') cutoff = now.getTime() - 30 * 86400 * 1000;

        const filteredPlays = stats.plays.filter((p) => p.ts >= cutoff);

        let periodSeconds = 0;
        Object.entries(stats.dailySeconds).forEach(([dateStr, secs]) => {
            const dTs = new Date(dateStr + 'T00:00:00').getTime();
            if (dTs >= cutoff) periodSeconds += secs;
        });

        const trackMap = new Map();
        const artistMap = new Map();

        filteredPlays.forEach((p) => {
            const tKey = `${p.title}__${p.artist}`;
            const existingT = trackMap.get(tKey) || {
                title: p.title,
                artist: p.artist,
                artwork: p.artwork,
                videoId: p.videoId || '',
                count: 0
            };
            existingT.count += 1;
            if (p.artwork) existingT.artwork = p.artwork;
            if (p.videoId) existingT.videoId = p.videoId;
            trackMap.set(tKey, existingT);

            const aKey = p.artist;
            const existingA = artistMap.get(aKey) || {
                artist: p.artist,
                artwork: p.artwork,
                count: 0
            };
            existingA.count += 1;
            if (p.artwork) existingA.artwork = p.artwork;
            artistMap.set(aKey, existingA);
        });

        const topTracks = Array.from(trackMap.values())
            .sort((a, b) => b.count - a.count)
            .slice(0, 10);

        const topArtists = Array.from(artistMap.values())
            .sort((a, b) => b.count - a.count)
            .slice(0, 10);

        let peakHour = 0;
        let peakVal = 0;
        stats.hourlyPlays.forEach((val, h) => {
            if (val > peakVal) {
                peakVal = val;
                peakHour = h;
            }
        });

        const dayNames = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
        const last7Days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date(now.getTime() - i * 86400 * 1000);
            const key = getTodayKey(d);
            const mins = Math.round((stats.dailySeconds[key] || 0) / 60);
            last7Days.push({ label: dayNames[d.getDay()], mins });
        }
        const maxDayMins = Math.max(1, ...last7Days.map((d) => d.mins));

        const maxTrackCount = topTracks.length ? topTracks[0].count : 1;
        const maxArtistCount = topArtists.length ? topArtists[0].count : 1;

        overlay.innerHTML = `
      <div class="ytmp-container">
        <div class="ytmp-header">
          <div>
            <h1 class="ytmp-title">Статистика прослушиваний</h1>
            <div class="ytmp-subtitle">Клик по треку в топе сразу запускает его • Засчитываются треки от 25 сек</div>
          </div>
          <div class="ytmp-tabs">
            <button class="ytmp-tab ${currentPeriod === 'today' ? 'active' : ''}" data-period="today">Сегодня</button>
            <button class="ytmp-tab ${currentPeriod === 'week' ? 'active' : ''}" data-period="week">Неделя</button>
            <button class="ytmp-tab ${currentPeriod === 'month' ? 'active' : ''}" data-period="month">Месяц</button>
            <button class="ytmp-tab ${currentPeriod === 'all' ? 'active' : ''}" data-period="all">Всё время</button>
          </div>
        </div>

        <div class="ytmp-kpi-grid">
          <div class="ytmp-card">
            <div class="ytmp-kpi-label">Треков прослушано</div>
            <div class="ytmp-kpi-value">${filteredPlays.length}</div>
            <div class="ytmp-kpi-hint">За выбранный период</div>
          </div>
          <div class="ytmp-card">
            <div class="ytmp-kpi-label">Время в музыке</div>
            <div class="ytmp-kpi-value">${formatDuration(periodSeconds)}</div>
            <div class="ytmp-kpi-hint">Точное время воспроизведения</div>
          </div>
          <div class="ytmp-card">
            <div class="ytmp-kpi-label">Уникальных артистов</div>
            <div class="ytmp-kpi-value">${artistMap.size}</div>
            <div class="ytmp-kpi-hint">Исполнителей в ротации</div>
          </div>
          <div class="ytmp-card">
            <div class="ytmp-kpi-label">Пик активности</div>
            <div class="ytmp-kpi-value">${peakVal > 0 ? `${String(peakHour).padStart(2, '0')}:00` : '—'}</div>
            <div class="ytmp-kpi-hint">Любимый час для музыки</div>
          </div>
        </div>

        <div class="ytmp-card ytmp-chart-card">
          <h3 class="ytmp-section-title">Активность за последние 7 дней (минуты)</h3>
          <div class="ytmp-bars">
            ${last7Days.map((d) => `
              <div class="ytmp-bar-col">
                <div class="ytmp-bar-val">${d.mins > 0 ? d.mins : ''}</div>
                <div class="ytmp-bar-fill" style="height: ${Math.max(4, Math.round((d.mins / maxDayMins) * 90))}px"></div>
                <div class="ytmp-bar-lbl">${d.label}</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="ytmp-lists-grid">
          <div class="ytmp-card">
            <h3 class="ytmp-section-title">Топ треков</h3>
            <div class="ytmp-list">
              ${topTracks.length ? topTracks.map((t, idx) => `
                <div class="ytmp-row clickable" data-title="${esc(t.title)}" data-artist="${esc(t.artist)}" data-vid="${esc(t.videoId)}" title="Нажми, чтобы включить трек">
                  <div class="ytmp-rank">${idx + 1}</div>
                  <img class="ytmp-cover" src="${esc(t.artwork)}" alt="">
                  <div class="ytmp-info">
                    <div class="ytmp-name">${esc(t.title)}</div>
                    <div class="ytmp-sub">${esc(t.artist)}</div>
                    <div class="ytmp-progress-wrap">
                      <div class="ytmp-progress-bar" style="width: ${Math.round((t.count / maxTrackCount) * 100)}%"></div>
                    </div>
                  </div>
                  <div class="ytmp-count">${t.count}×</div>
                </div>
              `).join('') : '<div class="ytmp-empty">Пока пусто — включи любой трек на 25+ секунд</div>'}
            </div>
          </div>

          <div class="ytmp-card">
            <h3 class="ytmp-section-title">Топ исполнителей</h3>
            <div class="ytmp-list">
              ${topArtists.length ? topArtists.map((a, idx) => `
                <div class="ytmp-row">
                  <div class="ytmp-rank">${idx + 1}</div>
                  <img class="ytmp-cover" src="${esc(a.artwork)}" alt="">
                  <div class="ytmp-info">
                    <div class="ytmp-name">${esc(a.artist)}</div>
                    <div class="ytmp-progress-wrap">
                      <div class="ytmp-progress-bar" style="width: ${Math.round((a.count / maxArtistCount) * 100)}%"></div>
                    </div>
                  </div>
                  <div class="ytmp-count">${a.count} трек.</div>
                </div>
              `).join('') : '<div class="ytmp-empty">Здесь появятся твои главные артисты</div>'}
            </div>
          </div>
        </div>

        <div class="ytmp-footer">
          <button class="ytmp-btn" id="ytmp-export-btn">Экспорт JSON</button>
          <button class="ytmp-btn" id="ytmp-reset-btn">Сбросить статистику</button>
        </div>
      </div>
    `;

        overlay.querySelectorAll('.ytmp-tab').forEach((tab) => {
            tab.addEventListener('click', () => {
                currentPeriod = tab.dataset.period;
                renderStatsContent();
            });
        });

        overlay.querySelectorAll('.ytmp-row.clickable').forEach((row) => {
            row.addEventListener('click', () => {
                playTrackFromStats(row.dataset.title, row.dataset.artist, row.dataset.vid);
            });
        });

        const exportBtn = document.getElementById('ytmp-export-btn');
        if (exportBtn) {
            exportBtn.addEventListener('click', async () => {
                const current = await loadStats();
                const blob = new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `ytm-pulse-stats-${getTodayKey()}.json`;
                a.click();
                URL.revokeObjectURL(url);
            });
        }

        const resetBtn = document.getElementById('ytmp-reset-btn');
        if (resetBtn) {
            resetBtn.addEventListener('click', async () => {
                if (confirm('Точно очистить всю накопленную статистику?')) {
                    await saveStats({ plays: [], dailySeconds: {}, hourlyPlays: new Array(24).fill(0) });
                    renderStatsContent();
                }
            });
        }
    }

    ensureCustomPlayerBar();
    syncPlayerUI();
    setInterval(trackPlaybackTick, 1000);
    setInterval(ensureSidebarButtons, 1000);
    window.addEventListener('resize', updateLayoutOffset);
    window.addEventListener('yt-navigate-finish', () => {
        if (isOverlayOpen) toggleStatsOverlay(false);
        setTimeout(syncPlayerUI, 150);
    });
    ensureSidebarButtons();
})();