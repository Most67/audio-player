const $ = id => document.getElementById(id);
const audio = $('audio'), seek = $('seek'), play = $('play'), status = $('status');

const format = s => {
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  const sec = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

function render() {
  const percent = audio.duration ? audio.currentTime / audio.duration * 100 : 0;
  seek.value = percent;
  seek.style.setProperty('--p', percent + '%');
  $('current').textContent = format(audio.currentTime);
}

function ready() {
  if (!Number.isFinite(audio.duration)) return;
  $('duration').textContent = format(audio.duration);
  seek.disabled = false;
  status.textContent = 'جاهز للتشغيل';
}

function setPlaying(on) {
  document.body.classList.toggle('playing', on);
  play.ariaLabel = play.title = on ? 'إيقاف مؤقت' : 'تشغيل';
  if (on) status.textContent = 'قيد التشغيل';
}

const showError = () => status.textContent = current === null
  ? 'اضغط «إضافة ملف صوتي» لاختيار ملف'
  : 'تعذّر تشغيل هذا الملف';

let current = null, url = null, db;

// يفتح مساحة التخزين داخل المتصفح
const openDB = () => new Promise((ok, fail) => {
  const r = indexedDB.open('audio-player', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('tracks', { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => fail(r.error);
});
const run = (mode, action) => new Promise((ok, fail) => {
  const t = db.transaction('tracks', mode);
  const r = action(t.objectStore('tracks'));
  t.oncomplete = () => ok(r.result);
  t.onabort = () => fail(t.error);
});

function load(track) {
  if (url) URL.revokeObjectURL(url);
  current = track ? track.id : null;
  url = track ? URL.createObjectURL(track.blob) : null;
  $('title').textContent = track ? track.name : 'المقطع الصوتي';
  $('duration').textContent = '--:--';
  seek.disabled = true;
  audio.src = url || 'audio.mp3';
  render();
}

async function refresh() {
  const tracks = await run('readonly', s => s.getAll());
  if (!tracks.some(t => t.id === current)) load(tracks[0]);
  $('list').replaceChildren(...tracks.map(track => {
    const li = document.createElement('li');
    const name = document.createElement('button');
    name.className = 'name';
    name.dir = 'auto';
    name.textContent = track.name;
    if (track.id === current) name.setAttribute('aria-current', 'true');
    name.onclick = () => { load(track); refresh(); };
    const del = document.createElement('button');
    del.className = 'del';
    del.textContent = 'حذف';
    del.onclick = async () => {
      if (del.textContent === 'حذف') {
        del.textContent = 'تأكيد؟';
        setTimeout(() => del.textContent = 'حذف', 3000);
        return;
      }
      await run('readwrite', s => s.delete(track.id));
      refresh();
    };
    li.append(name, del);
    return li;
  }));
}

$('file').onchange = async e => {
  try {
    for (const file of e.target.files) {
      await run('readwrite', s => s.add({ name: file.name, blob: file }));
    }
    await refresh();
  } catch {
    status.textContent = 'تعذّر حفظ الملف. قد تكون مساحة المتصفح ممتلئة';
  }
  e.target.value = '';
};

audio.addEventListener('loadedmetadata', ready);
audio.addEventListener('durationchange', ready);
audio.addEventListener('timeupdate', render);
audio.addEventListener('play', () => setPlaying(true));
audio.addEventListener('pause', () => { setPlaying(false); status.textContent = 'متوقف مؤقتًا'; });
audio.addEventListener('ended', () => status.textContent = 'انتهى المقطع');
audio.addEventListener('error', showError);
openDB().then(d => { db = d; return refresh(); })
  .catch(() => status.textContent = 'المتصفح لا يسمح بحفظ الملفات');

play.onclick = () => audio.paused ? audio.play().catch(showError) : audio.pause();
$('stop').onclick = () => {
  audio.pause();
  audio.currentTime = 0;
  render();
  status.textContent = 'تم الإيقاف';
};
seek.oninput = () => { audio.currentTime = seek.value / 100 * audio.duration; render(); };

let installPrompt;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installPrompt = e;
  $('install').hidden = false;
});
$('install').onclick = async () => {
  await installPrompt.prompt();
  $('install').hidden = true;
};
addEventListener('appinstalled', () => $('install').hidden = true);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
