const vscode = acquireVsCodeApi();
const byId = id => document.getElementById(id);
const viewport = byId('viewport');
const paragraphs = byId('paragraphs');
const speed = byId('speed');
const article = byId('chapter');
const auto = byId('auto');
const status = byId('status');
const buttons = [...document.querySelectorAll('[data-action]')];
const chapterActions = new Set(['toggleAutoScroll', 'toggleBookmark', 'reload', 'openOriginal']);
let chapter;
let settings;
let revision;
let loading = false;
let visible = !document.hidden;
let frame = 0;
let lastTime = 0;
let desiredTop;
let lastRange = 0;
let lastProgress = 0;
let error = '';

function send(type, data = {}) {
  vscode.postMessage({ type, ...data });
}

function range() {
  return Math.max(0, viewport.scrollHeight - viewport.clientHeight);
}

function updatePosition(save = true) {
  const scrollRange = range();
  const scrollTop = Math.min(scrollRange, Math.max(0, viewport.scrollTop));
  const progress = scrollRange ? scrollTop / scrollRange : Number(Boolean(chapter));
  lastRange = scrollRange;
  lastProgress = progress;
  const percentage = Math.round(progress * 100);
  byId('percentage').textContent = percentage + '%';
  byId('bar').value = percentage;
  if (chapter && save) send('position', { revision, scrollRange, scrollTop, progress });
}

function setBookmark(active) {
  const bookmark = byId('bookmark');
  bookmark.textContent = active ? '★' : '☆';
  bookmark.setAttribute('aria-pressed', String(active));
  bookmark.setAttribute('aria-label', active ? 'Remove chapter bookmark' : 'Bookmark chapter');
}

function updateControls() {
  for (const button of buttons) {
    const action = button.dataset.action;
    if (action === 'previousChapter') button.disabled = loading || !chapter?.previousUrl;
    if (action === 'nextChapter') button.disabled = loading || !chapter?.nextUrl;
    if (chapterActions.has(action)) button.disabled = loading || !chapter;
  }
  status.textContent = loading ? 'Loading chapter…' : error;
}

function applySettings(value, preserve = true) {
  const progress = lastRange ? lastProgress : 0;
  settings = value;
  const style = byId('content').style;
  style.fontFamily = '';
  if (value.fontFamily) style.fontFamily = value.fontFamily;
  style.fontSize = value.fontSize ? value.fontSize + 'px' : '';
  style.lineHeight = String(value.lineHeight);
  style.maxWidth = value.maxContentWidth + 'px';
  style.setProperty('--paragraph-spacing', value.paragraphSpacing + 'px');
  paragraphs.classList.toggle('numbered', value.paragraphNumbers);
  byId('bar').hidden = !value.progressBar;
  speed.value = value.autoScrollSpeed;
  if (preserve && chapter) {
    viewport.scrollTop = progress * range();
    desiredTop = undefined;
    updatePosition();
  }
}

function stopAuto() {
  cancelAnimationFrame(frame);
  frame = 0;
  lastTime = 0;
  desiredTop = undefined;
  auto.textContent = '▶ Auto';
  auto.setAttribute('aria-pressed', 'false');
}

function step(time) {
  const scrollRange = range();
  if (lastTime) {
    if (desiredTop === undefined || Math.abs(desiredTop - viewport.scrollTop) > 2) desiredTop = viewport.scrollTop;
    desiredTop += Math.min(time - lastTime, 50) * settings.autoScrollSpeed / 1000;
    viewport.scrollTop = Math.min(scrollRange, desiredTop);
  }
  lastTime = time;
  if (scrollRange - viewport.scrollTop <= 1) {
    viewport.scrollTop = scrollRange;
    stopAuto();
    updatePosition();
    if (settings.autoAdvance && chapter.nextUrl) send('advance', { revision });
    return;
  }
  frame = requestAnimationFrame(step);
}

function startAuto() {
  if (!chapter || !visible || frame || document.hidden) return;
  auto.setAttribute('aria-pressed', 'true');
  auto.textContent = 'Ⅱ Pause';
  frame = requestAnimationFrame(step);
}

function render(message) {
  stopAuto();
  chapter = message.chapter;
  revision = message.revision;
  error = '';
  updateControls();
  applySettings(message.settings, false);
  byId('novel').textContent = chapter.novelTitle;
  byId('title').textContent = chapter.chapterTitle;
  byId('chapter-label').textContent = 'Chapter ' + chapter.chapterNumber;
  const fragment = document.createDocumentFragment();
  for (const text of chapter.paragraphs) {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    fragment.append(paragraph);
  }
  paragraphs.replaceChildren(fragment);
  article.hidden = false;
  setBookmark(message.bookmarked);
  const position = message.position;
  const scrollRange = range();
  viewport.scrollTop = settings.restorePosition && !message.continueAuto
    ? Math.abs(scrollRange - position.scrollRange) < 2 ? position.scrollTop : position.progress * scrollRange
    : 0;
  updatePosition();
  if (message.continueAuto) startAuto();
}

for (const button of buttons) {
  button.addEventListener('click', () => send('action', { action: button.dataset.action }));
}

speed.addEventListener('change', () => {
  if (speed.validity.valid && Number.isInteger(speed.valueAsNumber)) send('speed', { value: speed.valueAsNumber });
  else speed.value = settings.autoScrollSpeed;
});

const shortcuts = {
  ArrowLeft: 'previousChapter', ArrowRight: 'nextChapter', KeyS: 'toggleAutoScroll',
  Equal: 'increaseFontSize', Minus: 'decreaseFontSize',
};
document.addEventListener('keydown', event => {
  if (!chapter || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey
    || event.target.closest('input, textarea, select, [contenteditable]')) return;
  const action = shortcuts[event.code];
  if (action) {
    event.preventDefault();
    send('action', { action });
  }
});
viewport.addEventListener('scroll', () => updatePosition());
const resize = new ResizeObserver(() => {
  if (!visible || !viewport.clientHeight) return;
  const scrollRange = range();
  if (scrollRange === lastRange) return;
  if (chapter) viewport.scrollTop = (lastRange ? lastProgress : 0) * scrollRange;
  desiredTop = undefined;
  updatePosition();
});
resize.observe(byId('content'));
resize.observe(viewport);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopAuto();
});

window.addEventListener('message', ({ data: message }) => {
  switch (message.type) {
    case 'chapter':
      render(message);
      break;
    case 'settings':
      applySettings(message.settings);
      break;
    case 'loading':
      loading = message.active;
      if (loading) {
        error = '';
        stopAuto();
      }
      updateControls();
      break;
    case 'error':
      error = message.text;
      updateControls();
      break;
    case 'visibility':
      visible = message.visible;
      if (!visible) stopAuto();
      break;
    case 'bookmark':
      setBookmark(message.active);
      break;
    case 'toggleAuto':
      if (frame) stopAuto();
      else if (!loading) startAuto();
      break;
  }
});

send('ready');
