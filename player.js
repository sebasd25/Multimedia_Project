const video = document.getElementById('video');
const player = document.querySelector('.player');

const progress = document.querySelector('.progress');
const timelineCanvas = document.getElementById('timeline');
const timelineCtx = timelineCanvas ? timelineCanvas.getContext('2d') : null;

const playButton = document.querySelector('[data-play]');
const muteButton = document.querySelector('[data-mute]');
const volumeSlider = document.querySelector('[data-volume]');
const meterFill = document.querySelector('[data-meter-fill]');
const speedSelect = document.querySelector('[data-speed]');
const fullscreenButton = document.querySelector('[data-fullscreen]');

const audioCanvas = document.getElementById('audioviz');
const audioCtx2d = audioCanvas ? audioCanvas.getContext('2d') : null;

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function getCssVar(name, fallback) {
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function drawRoundedRect(ctx, x, y, width, height, radius, fillStyle, strokeStyle) {
  const r = Math.min(radius, height / 2, width / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function resizeTimelineCanvas() {
  if (!timelineCanvas || !progress || !timelineCtx) return;
  const rect = progress.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  timelineCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
  timelineCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
  timelineCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  drawTimeline();
}

function drawTimeline() {
  if (!timelineCanvas || !progress || !timelineCtx) return;

  const rect = progress.getBoundingClientRect();
  const width = rect.width;
  const height = rect.height;
  const radius = height / 2;

  timelineCtx.clearRect(0, 0, width, height);
  drawRoundedRect(timelineCtx, 0, 0, width, height, radius, '#1d2a4e', '#1a2647');

  const duration = video.duration || 0;
  const currentTime = video.currentTime || 0;
  const ratio = duration ? currentTime / duration : 0;
  const playedWidth = width * ratio;

  if (playedWidth > 0) {
    const gradient = timelineCtx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, '#7a7fff');
    gradient.addColorStop(1, '#4cc9f0');
    drawRoundedRect(timelineCtx, 0, 0, playedWidth, height, radius, gradient, null);
  }

  if (duration) {
    const knobRadius = height * 0.45;
    const knobX = Math.min(width - knobRadius, Math.max(knobRadius, playedWidth));
    const knobY = height / 2;
    timelineCtx.beginPath();
    timelineCtx.arc(knobX, knobY, knobRadius, 0, Math.PI * 2);
    timelineCtx.fillStyle = '#f4f7fb';
    timelineCtx.fill();
  }

  const percent = duration ? (currentTime / duration) * 100 : 0;
  progress.setAttribute('aria-valuenow', String(Math.round(percent)));
}

function seekFromClientX(clientX) {
  if (!progress || !video.duration) return;
  const rect = progress.getBoundingClientRect();
  const x = clientX - rect.left;
  const ratio = clamp(x / rect.width, 0, 1);
  video.currentTime = ratio * video.duration;
}

let isScrubbing = false;
let resumeAfterScrub = false;

async function onScrubStart(e) {
  if (!video.duration) return;

  isScrubbing = true;
  resumeAfterScrub = !video.paused;
  if (resumeAfterScrub) video.pause();

  progress.setPointerCapture?.(e.pointerId);
  seekFromClientX(e.clientX);
  drawTimeline();
}

function onScrubMove(e) {
  if (!isScrubbing) return;
  seekFromClientX(e.clientX);
  drawTimeline();
}

async function onScrubEnd(e) {
  if (!isScrubbing) return;
  isScrubbing = false;
  progress.releasePointerCapture?.(e.pointerId);

  if (resumeAfterScrub) {
    await ensureAudioGraphRunning();
    video.play().catch(() => { });
  }
}

video.addEventListener('timeupdate', drawTimeline);
video.addEventListener('seeked', drawTimeline);
video.addEventListener('loadedmetadata', () => {
  resizeTimelineCanvas();
  drawTimeline();
});

window.addEventListener('resize', () => {
  resizeTimelineCanvas();
  resizeAudioCanvas();
});

if (progress) {
  progress.addEventListener('pointerdown', onScrubStart);
  progress.addEventListener('pointermove', onScrubMove);
  progress.addEventListener('pointerup', onScrubEnd);
  progress.addEventListener('pointercancel', onScrubEnd);

  progress.addEventListener('keydown', (event) => {
    if (!video.duration) return;

    const step = video.duration / 20;
    let handled = false;

    switch (event.key) {
      case 'ArrowLeft':
        video.currentTime = Math.max(0, video.currentTime - step);
        handled = true;
        break;
      case 'ArrowRight':
        video.currentTime = Math.min(video.duration, video.currentTime + step);
        handled = true;
        break;
      case 'Home':
        video.currentTime = 0;
        handled = true;
        break;
      case 'End':
        video.currentTime = video.duration;
        handled = true;
        break;
    }

    if (handled) {
      event.preventDefault();
      drawTimeline();
    }
  });
}

function toggleFullscreen() {
  if (!player) return;

  if (video.webkitEnterFullscreen && /iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    video.webkitEnterFullscreen();
    return;
  }

  const isFs = !!document.fullscreenElement;

  if (!isFs) {
    const req = player.requestFullscreen || player.webkitRequestFullscreen || player.mozRequestFullScreen || player.msRequestFullscreen;
    if (req) req.call(player);
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
    if (exit) exit.call(document);
  }
}

function syncFullscreenClass() {
  const isFs = !!document.fullscreenElement;
  player?.classList.toggle('is-fullscreen', isFs);

  resizeTimelineCanvas();
  resizeAudioCanvas();
  drawTimeline();
  drawAudioFrame();
}

document.addEventListener('fullscreenchange', syncFullscreenClass);
document.addEventListener('webkitfullscreenchange', syncFullscreenClass);

if (fullscreenButton) fullscreenButton.addEventListener('click', toggleFullscreen);

const audioEngine = {
  context: null,
  source: null,
  gain: null,
  analyser: null,
  timeData: null,
  rafId: null,
  ready: false
};

let lastNonZeroVolume = 1;

function initAudioOnce() {
  if (audioEngine.ready) return;

  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCtor) return;

  const ctxAudio = new AudioContextCtor();
  const source = ctxAudio.createMediaElementSource(video);

  const gain = ctxAudio.createGain();
  gain.gain.value = 1;

  const analyser = ctxAudio.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.85;

  source.connect(gain);
  gain.connect(analyser);
  analyser.connect(ctxAudio.destination);

  audioEngine.context = ctxAudio;
  audioEngine.source = source;
  audioEngine.gain = gain;
  audioEngine.analyser = analyser;
  audioEngine.timeData = new Uint8Array(analyser.fftSize);
  audioEngine.ready = true;

  video.muted = false;

  if (volumeSlider) volumeSlider.value = '1';
  setGainFromSlider();
  updateMuteVisual();

  resizeAudioCanvas();
  drawAudioFrame();
}

async function ensureAudioGraphRunning() {
  initAudioOnce();
  if (!audioEngine.context) return;

  if (audioEngine.context.state === 'suspended') {
    try {
      await audioEngine.context.resume();
    } catch (_) { }
  }
}

function setGain(value01) {
  if (!audioEngine.gain) return;
  audioEngine.gain.gain.value = clamp(value01, 0, 1);
}

function getGain() {
  if (audioEngine.gain) return audioEngine.gain.gain.value;
  return video.muted ? 0 : (video.volume ?? 1);
}

function setGainFromSlider() {
  const v = volumeSlider ? parseFloat(volumeSlider.value) : 1;
  const vol = Number.isFinite(v) ? clamp(v, 0, 1) : 1;

  if (vol > 0) lastNonZeroVolume = vol;

  if (audioEngine.gain) {
    setGain(vol);
  } else {
    video.volume = vol;
    video.muted = vol === 0;
  }
}

function updateMuteVisual() {
  if (!muteButton) return;
  const muted = getGain() === 0;
  muteButton.classList.toggle('is-muted', muted);
  muteButton.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
}

async function toggleMute() {
  await ensureAudioGraphRunning();

  const current = getGain();
  if (current > 0) {
    if (audioEngine.gain) setGain(0);
    else video.muted = true;
    if (volumeSlider) volumeSlider.value = '0';
  } else {
    const restore = clamp(lastNonZeroVolume || 1, 0, 1);
    if (audioEngine.gain) setGain(restore);
    else {
      video.muted = false;
      video.volume = restore;
    }
    if (volumeSlider) volumeSlider.value = String(restore);
  }

  updateMuteVisual();
}

if (muteButton) muteButton.addEventListener('click', () => { toggleMute(); });

if (volumeSlider) {
  volumeSlider.addEventListener('input', async () => {
    await ensureAudioGraphRunning();
    setGainFromSlider();
    updateMuteVisual();
  });
}

async function togglePlay() {
  await ensureAudioGraphRunning();

  if (video.paused || video.ended) {
    video.play().catch(() => { });
  } else {
    video.pause();
  }
}

function updatePlayButton() {
  if (!playButton) return;
  const iconPath = playButton.querySelector('path');
  if (!iconPath) return;

  if (video.paused || video.ended) {
    iconPath.setAttribute('d', 'M8 5v14l11-7-11-7z');
    playButton.setAttribute('aria-label', 'Play');
  } else {
    iconPath.setAttribute('d', 'M8 5h3v14H8zm5 0h3v14h-3z');
    playButton.setAttribute('aria-label', 'Pause');
  }
}

if (playButton) playButton.addEventListener('click', () => { togglePlay(); });
video.addEventListener('click', () => { togglePlay(); });

video.addEventListener('play', updatePlayButton);
video.addEventListener('pause', updatePlayButton);
updatePlayButton();

if (speedSelect) {
  speedSelect.addEventListener('change', (event) => {
    const numeric = parseFloat(event.target.value);
    video.playbackRate = Number.isFinite(numeric) ? numeric : 1;
  });
}

document.addEventListener('pointerdown', () => {
  ensureAudioGraphRunning();
}, { passive: true });

function resizeAudioCanvas() {
  if (!audioCanvas || !audioCtx2d) return;
  const rect = audioCanvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  audioCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
  audioCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
}

function computeRmsLevel(timeData) {
  let sum = 0;
  for (let i = 0; i < timeData.length; i++) {
    const v = (timeData[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / timeData.length);
}

function drawAudioFrame() {
  if (!audioCanvas || !audioCtx2d) return;

  const w = audioCanvas.width;
  const h = audioCanvas.height;

  audioCtx2d.clearRect(0, 0, w, h);

  if (!audioEngine.analyser || !audioEngine.timeData) return;

  audioEngine.analyser.getByteTimeDomainData(audioEngine.timeData);

  const accent = getCssVar('--accent', '#7a7fff');
  const accent2 = getCssVar('--accent-2', '#4cc9f0');
  const grad = audioCtx2d.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, accent);
  grad.addColorStop(1, accent2);

  const bars = 64;
  const gap = Math.max(2, Math.floor(w / 320));
  const barW = Math.max(2, Math.floor((w - (bars - 1) * gap) / bars));
  const step = Math.floor(audioEngine.timeData.length / bars);
  const mid = h / 2;

  let x = 0;
  for (let i = 0; i < bars; i++) {
    const idx = i * step;
    const v = (audioEngine.timeData[idx] - 128) / 128;
    const amp = Math.abs(v);
    const barH = Math.max(2, Math.floor(amp * (h * 0.9)));
    const y = Math.floor(mid - barH / 2);

    audioCtx2d.fillStyle = grad;
    audioCtx2d.fillRect(x, y, barW, barH);
    x += barW + gap;
  }

  if (meterFill) {
    const rms = computeRmsLevel(audioEngine.timeData);
    const pct = clamp(rms, 0, 1) * 100;
    meterFill.style.width = `${pct}%`;
  }
}

function startVisualizer() {
  if (audioEngine.rafId) return;

  const tick = () => {
    drawAudioFrame();
    audioEngine.rafId = requestAnimationFrame(tick);
  };
  audioEngine.rafId = requestAnimationFrame(tick);
}

function stopVisualizer() {
  if (!audioEngine.rafId) return;
  cancelAnimationFrame(audioEngine.rafId);
  audioEngine.rafId = null;
  drawAudioFrame();
}

video.addEventListener('play', async () => {
  await ensureAudioGraphRunning();
  startVisualizer();
});

video.addEventListener('pause', stopVisualizer);
video.addEventListener('ended', stopVisualizer);

if (video.readyState >= 1) {
  resizeTimelineCanvas();
  resizeAudioCanvas();
  drawTimeline();
  drawAudioFrame();
  updateMuteVisual();
} else {
  video.addEventListener('loadedmetadata', () => {
    resizeTimelineCanvas();
    resizeAudioCanvas();
    drawTimeline();
    drawAudioFrame();
    updateMuteVisual();
  });
}

const qualitySelect = document.querySelector('[data-quality]');
const qualityBadge = document.querySelector('[data-quality-badge]');

const qualitySources = {
  'auto': 'assets/video/sample.mp4',
  '1080': 'assets/video/sample.mp4',
  '720': 'assets/video/sample.mp4',
  '480': 'assets/video/sample.mp4',
  '360': 'assets/video/sample.mp4'
};

let currentQuality = 'auto';
let qualityBadgeTimeout = null;
let qualityOverlay = null;

function getQualityOverlay() {
  if (qualityOverlay) return qualityOverlay;
  if (!player) return null;

  const overlay = document.createElement('div');
  overlay.className = 'quality-overlay';
  overlay.innerHTML = '<div class="quality-overlay__text"><div class="quality-spinner"></div><span>Switching quality...</span></div>';
  player.appendChild(overlay);
  qualityOverlay = overlay;
  return overlay;
}

function showQualityBadge(quality) {
  if (!qualityBadge) return;

  const label = quality === 'auto' ? 'AUTO' : quality + 'p';
  qualityBadge.textContent = label;
  qualityBadge.classList.add('visible');

  if (qualityBadgeTimeout) clearTimeout(qualityBadgeTimeout);
  qualityBadgeTimeout = setTimeout(() => {
    qualityBadge.classList.remove('visible');
  }, 2500);
}

async function switchQuality(newQuality) {
  if (newQuality === currentQuality) return;

  const overlay = getQualityOverlay();
  const wasPlaying = !video.paused;
  const savedTime = video.currentTime;
  const savedVolume = volumeSlider ? parseFloat(volumeSlider.value) : 1;
  const newSource = qualitySources[newQuality] || qualitySources['auto'];

  if (overlay) overlay.classList.add('visible');

  video.pause();

  await new Promise(resolve => setTimeout(resolve, 400));

  video.src = newSource;

  await new Promise((resolve, reject) => {
    const onLoaded = () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
      resolve();
    };
    const onError = () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
      reject(new Error('Failed to load video'));
    };
    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('error', onError);
    video.load();
  });

  video.currentTime = savedTime;

  await new Promise(resolve => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
  });

  video.muted = false;
  await ensureAudioGraphRunning();

  if (audioEngine.gain) {
    audioEngine.gain.gain.value = savedVolume;
  } else {
    video.volume = savedVolume;
  }

  if (overlay) overlay.classList.remove('visible');

  currentQuality = newQuality;
  showQualityBadge(newQuality);

  if (wasPlaying) {
    video.play().catch(() => { });
  }

  drawTimeline();
}

if (qualitySelect) {
  qualitySelect.addEventListener('change', (event) => {
    switchQuality(event.target.value);
  });
}

video.addEventListener('loadedmetadata', () => {
  setTimeout(() => showQualityBadge(currentQuality), 500);
}, { once: true });
