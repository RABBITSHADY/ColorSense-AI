import { makeRecord, reviewSession } from './session.js';
import { report } from './report.js';
import { docs } from './docs.js';
const $ = (s) => document.querySelector(s),
  main = $('main'),
  mode = document.documentElement.dataset.mode;
const safe = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
let cases = [],
  route = '',
  gen = 0,
  key = '',
  urls = [],
  round = [],
  ix = 0,
  votes = [],
  flipped = false,
  split = false,
  vote = '',
  locked = false;
const pct = (p) => (100 * p).toFixed(2) + '%';
const choice = (x) => (x === 'tie' ? '平局' : '版本 ' + x);
const resetUrls = () => {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
};
const object = (f) => {
  const u = URL.createObjectURL(f);
  urls.push(u);
  return u;
};
function error(e) {
  const el = $('#error') || main;
  el.textContent = e.message || e;
  el.scrollIntoView({ block: 'nearest' });
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function read(url, opt = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(35000), ...opt });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw Error([res.status, d.detail || '资源暂不可用，请重试', d.request_id].join(' '));
  }
  return res;
}
async function status() {
  if (mode === 'static') return false;
  let ok = false;
  try {
    ok = (await (await read('api/ready', { signal: AbortSignal.timeout(2500) })).json()).ready;
  } catch {}
  $('#state').textContent = ok ? '实时服务就绪' : '实时服务离线';
  $('.live').classList.toggle('online', ok);
  return ok;
}
const icons = {
  swipe: '<path d="M12 2v20M8 9l-3 3 3 3m8-6 3 3-3 3"/><path d="M8 5H2v14h6M16 5h6v14h-6"/>',
  pair: '<rect x="2" y="4" width="8" height="16" rx="1"/><rect x="14" y="4" width="8" height="16" rx="1"/>',
  swap: '<path d="M3 7h17l-4-4m5 14H4l4 4"/>',
  full: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  drag: '<path d="m7 8-4 4 4 4m10-8 4 4-4 4"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  prev: '<path d="m15 5-7 7 7 7"/>',
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.65" fill="none" stroke-linejoin="round" stroke-linecap="round">${icons[k]}</svg>`;
function slider(a, b) {
  return `<figure class="photo"><img src="${b}" fetchpriority="high" alt="版本 B"><img class="front" src="${a}" fetchpriority="high" alt="版本 A"><span class="tag">A</span><span class="tagb">B</span><div class="divider"><span>${icon('drag')}</span></div><input type="range" min="1" max="99" value="50" aria-label="拖动对比两版色温"></figure>`;
}
const dlg = $('dialog');
document.addEventListener('input', (e) => {
  if (e.target.matches('.photo input'))
    e.target.parentNode.style.setProperty('--x', e.target.value + '%');
});
main.addEventListener('click', (e) => {
  const z = e.target.closest('[data-zoom]');
  if (z) {
    $('dialog img').src = z.dataset.zoom;
    dlg.showModal();
  }
});
dlg.querySelector('.close').onclick = () => dlg.close();
dlg.onclick = (e) => {
  if (e.target === dlg) dlg.close();
};
dlg.onclose = () => {
  dlg.classList.remove('swipe');
  dlg.querySelector('.full').replaceChildren();
  dlg.querySelector('img').removeAttribute('src');
};
const categories = () => ['全部', ...new Set(cases.map((c) => c.category))];
function filter(cat) {
  return `<select id="category" aria-label="选择分类">${categories()
    .map((k) => `<option ${k === cat ? 'selected' : ''}>${k}</option>`)
    .join('')}</select>`;
}
function library(cat = '全部') {
  main.innerHTML = `<div class="between"><h1>样片库</h1>${filter(cat)}</div>
 <p>每组都是同一张照片的两种模拟调色。选择起始样片，比较后再查看模型的预计算结果。</p>
 <div class="gallery">${cases.map((c, i) => (cat === '全部' || c.category === cat ? `<a href="#play/${i}" class="thumb"><img src="${c.image_a}" alt=""><span class="between">${c.title}<small>${c.id}　${c.category}</small></span></a>` : '')).join('')}</div>`;
  $('#category').onchange = (e) => library(e.target.value);
}
function result(c, extra = '') {
  const source =
    c.source === 'live' ? '实时推理 · ' + c.inference_ms + ' ms' : '当前结果来自模型对该案例的预先评估。';
  return `<section class="summary" id="result"><div class="between"><h2>AI 偏好　${choice(c.winner)}</h2><button id="report">下载 PDF 报告 ↓</button></div><p>${extra}${source}</p><div class="between metrics"><b>A　${pct(c.probability_a)}</b><b>B　${pct(c.probability_b)}</b></div><div class="track"><div style="width:${100 * c.probability_a}%"></div></div><div class="between code">${['a', 'b'].map((k) => `<span>原始分 ${c['score_' + k].toPrecision(7)}</span>`).join('')}</div>
 ${c.source === 'precomputed' ? `<p>文件顺序　A · ${c.image_a.split('/').pop()}　 B · ${c.image_b.split('/').pop()}</p>` : ''}
 <p>图对偏好概率仅用于本次比较，未经人群选择率校准。原始分不适用于跨场景排名。请人工复核。</p><small>${c.model}　${c.request_id || c.id}　未提供人工标注</small></section>`;
}
function bindReport(c) {
  $('#report').onclick = async (e) => {
    let b = e.currentTarget;
    b.disabled = true;
    try {
      download(await report(c), (c.id || c.request_id) + '.pdf');
    } catch {
      error('报告生成失败，请检查图像后重试。');
    } finally {
      b.disabled = false;
    }
  };
}
function frame(src, k) {
  return `<div class="frame"><img src="${src}" alt="候选 ${k}"><span class="tag">${k}</span><button type="button" class="zoom" data-zoom="${src}" aria-label="放大 ${k}">放大 ↗</button></div>`;
}
let category = '全部';
const pad = (n) => String(n).padStart(2, '0');
function startRound(cat = '全部', index = 0, home = false) {
  category = cat;
  round = cases.filter((c) => cat === '全部' || c.category === cat);
  ix = index >= 0 && index < round.length && Number.isInteger(index) ? index : 0;
  beginShot(home);
}
function beginShot(home = false) {
  flipped = home ? false : Math.random() < 0.5;
  vote = '';
  locked = false;
  split = home;
  show();
}
function move(index) {
  ix = (index + round.length) % round.length;
  flipped = Math.random() < 0.5;
  vote = '';
  locked = false;
  show();
  scrollTo(0, 0);
}
function refreshCount() {
  $('#reviewCount').textContent = votes.length;
}
function allSeen() {
  return round.every((sample) => votes.some((v) => v.id.replace(/-R$/, '') === sample.id));
}
function show() {
  refreshCount();
  const orig = round[ix],
    c = flipped
      ? { ...orig, ...orig.reverse, image_a: orig.image_b, image_b: orig.image_a, id: orig.id + '-R' }
      : orig;
  const answered = votes.some((v) => v.id.replace(/-R$/, '') === orig.id);
  main.innerHTML = `<section class="desk">
 <div class="toolbar">
  <div class="identity"><span class="sample-no">${orig.id}</span><h1>${c.title}</h1><span class="annotation">${c.category}摄影</span><span class="source">预计算样片</span></div>
  <div class="controls">
   <div class="modes"><button id="split" aria-pressed="${split}">${icon('swipe')}滑动对比</button><button id="pair" aria-pressed="${!split}">${icon('pair')}并排查看</button></div>
   <button id="swap" title="交换两图顺序" ${locked ? 'disabled' : ''}>${icon('swap')}交换</button>
   <button id="full" aria-label="全图对比" title="全图对比">${icon('full')}</button>
  </div>
 </div>
 <div class="viewer ${split ? 'wipe' : 'side'}">${split ? slider(c.image_a, c.image_b) : frame(c.image_a, 'A') + frame(c.image_b, 'B')}</div>
 <div class="actions">
  ${['A', 'B'].map((k) => `<button class="choice ${vote === k ? 'selected' : ''}" aria-pressed="${vote === k}" ${locked ? 'disabled' : ''} data-vote="${k}"><span>${vote === k ? '已选' : '选择'} ${k}</span><kbd>${k}</kbd></button>`).join('')}
  <div class="prompt">${locked ? `<span>你的选择 <strong>${vote}</strong>　模型偏好 <strong>${c.winner === 'tie' ? '持平' : c.winner}</strong></span>` : vote ? `<button class="primary" id="reveal">查看 AI 选择 ${icon('next')}</button>` : `<strong>你更喜欢哪种色温？</strong><span>${split ? '拖动分界线，' : ''}选好后再看模型偏好</span>`}</div>
 </div>
 <div id="error" role="alert" class="error"></div>
 ${
   locked
     ? result(c, '你选了 ' + vote + '，与 AI ' + (vote === c.winner ? '一致' : '有分歧') + '。') +
       `<div class="between notice"><span>本轮盲选 ${votes.length} 组　与 AI 一致 ${votes.filter((x) => x.match).length} 组</span><div class="row"><button id="finish">复核与定稿</button><button class="primary" id="next">${!allSeen() ? '下一组 →' : '查看总结'}</button></div></div>`
     : ''
 }
 ${answered && !locked ? '<div class="repeat">该组已有记录。再次揭晓将替换原选择和复核意见。<a href="#review">查看清单 →</a></div>' : ''}
 <div class="film">
  <div class="rack">
   <div class="row">${filter(category)}<span class="count"><b>${pad(ix + 1)}</b> / ${pad(round.length)}</span></div>
   <div class="row"><a href="#library">样片库</a><button id="prev" aria-label="上一张样片">${icon('prev')}</button><button id="forward" aria-label="下一张样片">${icon('next')}</button></div>
  </div>
  <div class="strips" aria-label="切换样片">${round.map((img, n) => `<button class="shot" data-index="${n}" aria-label="${img.title}" title="${img.title}" aria-pressed="${ix === n}"><img src="${img.image_a.replace('images/', 'thumbs/')}" fetchpriority="low" alt="">${votes.some((v) => v.id.replace(/-R$/, '') === img.id) ? '<b>✓</b>' : ''}</button>`).join('')}</div>
 </div>
 <div class="metadata"><span>${locked ? c.id : orig.id}　${c.description}</span><span>摄影　${c.credit}　<a href="${c.origin}" target="_blank" rel="noreferrer">${c.license} ↗</a></span></div>
 ${votes.length && !locked ? `<button id="finish">复核清单（${votes.length} 组）</button>` : ''}
 </section>
 <div class="footnote"><strong>色温偏好评估</strong><p>每组样片由同一原图调色而成。模型按两种输入顺序分别预先评估，换位后会读取对应结果。这里比较的是调色偏好，不能据此测量开尔文值或判断色彩还原是否准确。</p>
 <p>「复核清单」按样片编号保存本轮选择，切换页面与分类不会丢失。重复揭晓同一组会替换原记录。请在刷新或开启新一轮前导出。</p>
 <div class="row"><a href="#solutions">查看行业试点方案 →</a><a href="#api">核对系统接入 →</a><a href="#help">使用帮助 →</a></div></div>`;
  const viewer = $('.viewer');
  const pictures = Array.from(viewer.querySelectorAll('img'));
  if (pictures.some((img) => !img.complete || !img.naturalWidth)) {
    const notice = document.createElement('div');
    notice.className = 'picture-status';
    notice.setAttribute('role', 'status');
    notice.textContent = '正在载入两版样片…';
    viewer.append(notice);
    const choices = Array.from(main.querySelectorAll('[data-vote]'));
    if (!locked) choices.forEach((btn) => (btn.disabled = true));
    Promise.all(pictures.map((img) => img.decode())).then(
      () => {
        if (!notice.isConnected) return;
        notice.remove();
        if (!locked) choices.forEach((btn) => (btn.disabled = false));
      },
      () => {
        if (!notice.isConnected) return;
        notice.textContent = '样片未能完整载入。';
        const retry = document.createElement('button');
        retry.textContent = '重新载入';
        retry.onclick = show;
        notice.append(retry);
      },
    );
  }
  const active = $('.shot[aria-pressed=true]'),
    strip = $('.strips');
  strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.clientWidth) / 2;
  $('#category').onchange = (e) => {
    startRound(e.target.value, 0, split);
    scrollTo(0, 0);
  };
  $('#split').onclick = () => {
    if (!split) {
      split = true;
      show();
    }
  };
  $('#pair').onclick = () => {
    if (split) {
      split = false;
      show();
    }
  };
  $('#swap').onclick = () => {
    flipped = !flipped;
    vote = '';
    show();
  };
  $('#full').onclick = () => {
    dlg.classList.add('swipe');
    dlg.querySelector('.full').innerHTML = slider(c.image_a, c.image_b);
    dlg.querySelector('.photo').style.aspectRatio = orig.id === 'CS09' ? '1' : '1.5';
    dlg.showModal();
  };
  $('#prev').onclick = () => move(ix - 1);
  $('#forward').onclick = () => move(ix + 1);
  for (const t of document.querySelectorAll('.shot'))
    t.onclick = () => {
      if (+t.dataset.index !== ix) move(+t.dataset.index);
    };
  if ($('#finish')) $('#finish').onclick = () => finish(c.id);
  if (!locked) {
    for (const b of document.querySelectorAll('[data-vote]'))
      b.onclick = () => {
        const range = $('.photo input'),
          val = range?.value;
        vote = b.dataset.vote;
        show();
        if (range) {
          $('.photo input').value = val;
          $('.photo').style.setProperty('--x', val + '%');
        }
        $('#reveal').focus({ preventScroll: true });
      };
    if ($('#reveal'))
      $('#reveal').onclick = () => {
        if (!vote) return;
        locked = true;
        const record = makeRecord(c, vote);
        if (answered) votes[votes.findIndex((v) => v.id.replace(/-R$/, '') === orig.id)] = record;
        else votes.push(record);
        show();
        $('.notice').scrollIntoView({ block: 'nearest' });
      };
  } else {
    bindReport(c);
    $('#next').onclick = () => {
      if (allSeen()) return finish(c.id);
      let dest = ix;
      do {
        dest = (dest + 1) % round.length;
      } while (votes.some((v) => v.id.replace(/-R$/, '') === round[dest].id));
      move(dest);
    };
  }
}
document.addEventListener('keydown', (e) => {
  if (
    dlg.open ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.repeat ||
    e.target.matches('select,input:not([type=range]),textarea') ||
    !$('.desk')
  )
    return;
  const k = e.key.toUpperCase();
  if (['A', 'B'].includes(k)) $(`[data-vote="${k}"]`).click();
  if (e.target.matches('[type=range]')) return;
  if (e.key === 'ArrowLeft') $('#prev').click();
  if (e.key === 'ArrowRight') $('#forward').click();
});
function finish(focusID) {
  if (location.hash !== '#review') history.pushState(null, '', '#review');
  main.dataset.page = 'review';
  document.querySelectorAll('nav a').forEach((a) => a.classList.remove('active'));
  $('.review-link').classList.add('active');
  const play = (index, home) => {
    const hash = home ? '#home' : '#play/' + index;
    history.replaceState(null, '', hash);
    routeChange();
  };
  reviewSession(
    main,
    votes,
    download,
    () => {
      votes = [];
      refreshCount();
      play(9, true);
    },
    () => {
      const next = cases.findIndex((sample) => !votes.some((v) => v.id.replace(/-R$/, '') === sample.id));
      play(next < 0 ? 9 : next, next < 0);
    },
    focusID,
  );
  scrollTo(0, 0);
}
async function live(batch = false) {
  if (mode === 'static') {
    main.innerHTML = `<div class="eyebrow">案例服务可用　 /　实时入口未配置</div><h1>在授权工作台评估自己的照片</h1><article><p>此页面只提供预先评估的案例，不会连接你的设备或上传文件。实时演示期间，请从演示人提供的临时链接进入，输入单独收到的访问码。</p><p>准备两张同场景 JPEG 或 PNG，每张不超过 5 MiB、1600 万像素。请勿提交敏感图像。</p><div class="row"><a class="btn primary" href="#play">体验真实案例</a><a href="#video">观看演示 →</a></div></article>`;
    return;
  }
  if (batch && mode === 'guest') return live();
  const current = gen;
  main.innerHTML = `<div class="between"><h1>${batch ? '批量评估' : '实时图像对评估'}</h1><div class="row"><a href="#play">案例体验</a>${mode === 'live' ? `<a href="#${batch ? 'live' : 'batch'}">${batch ? '单组评估' : '批量评估'} →</a>` : ''}</div></div><p>每张静态 JPEG / PNG ≤ 5 MiB、1600 万像素。仅提交有权使用的图片，服务器处理后清理原图。${mode === 'guest' ? '临时代理转发，访客共享 3 次/分钟、20 次/日。' : '本机模式，每批最多 3 组。'}</p>
 <div class="row"><input type="password" autocomplete="off" id="key" placeholder="临时访问码" aria-label="访问码"><button id="example">载入案例</button><span id="health">正在检查服务…</span></div><div id="groups"></div><div id="error" class="error" role="alert"></div><div class="row">${batch ? '<button id="add">＋ 添加一组</button>' : '<button id="slide">滑动对比</button>'}<button class="primary" id="submit">开始评估 →</button><button id="clear">重置</button></div><div id="output"></div>`;
  $('#key').value = key;
  $('#key').oninput = (e) => (key = e.target.value.trim());
  let entries = [],
    busy = false,
    last = [],
    index = 0;
  const auth = () => ({ Authorization: 'Bearer ' + key });
  function clear() {
    $('#output').replaceChildren();
    $('#error').textContent = '';
    last = [];
  }
  function draw() {
    $('#groups').innerHTML = entries
      .map(
        (
          x,
          i,
        ) => `<div class="pairs">${['a', 'b'].map((k) => `<div>${x[k] ? frame(x[k].url, k.toUpperCase()) : `<label class="drop">＋ 拖入或选择图片 ${k.toUpperCase()}<input type="file" aria-label="上传 ${k}" data-i="${i}" data-k="${k}" accept="image/jpeg,image/png"></label>`}${x[k] ? `<button class="mini" data-remove="${i}${k}">移除 ${k.toUpperCase()}</button>` : ''}</div>`).join('')}</div>
 <div class="between"><label for="desc${i}">${i + 1}　共同场景描述</label><div class="row"><button class="mini" data-swap="${i}">⇄ 交换</button>${entries.length > 1 ? `<button class="mini" data-del="${i}">删除组</button>` : ''}</div></div><textarea id="desc${i}" data-desc="${i}" rows="2" maxlength="500" placeholder="简要描述共同主体、场景和光线">${safe(x.d)}</textarea>`,
      )
      .join('');
    for (const el of document.querySelectorAll('[data-desc]'))
      el.oninput = () => {
        entries[+el.dataset.desc].d = el.value;
        clear();
      };
    for (const el of document.querySelectorAll('[data-swap]'))
      el.onclick = () => {
        let x = entries[el.dataset.swap];
        [x.a, x.b] = [x.b, x.a];
        clear();
        draw();
      };
    for (const el of document.querySelectorAll('[data-del]'))
      el.onclick = () => {
        entries.splice(+el.dataset.del, 1);
        clear();
        draw();
      };
    for (const el of document.querySelectorAll('[data-remove]'))
      el.onclick = () => {
        const [i, k] = el.dataset.remove;
        URL.revokeObjectURL(entries[i][k].url);
        entries[i][k] = null;
        clear();
        draw();
      };
    for (const el of document.querySelectorAll('input[type=file]')) {
      const x = entries[el.dataset.i],
        k = el.dataset.k;
      async function pick(files) {
        if (busy) return;
        clear();
        const f = files[0];
        el.value = '';
        if (
          files.length !== 1 ||
          !f ||
          !['image/jpeg', 'image/png'].includes(f.type) ||
          !f.size ||
          f.size > 5242880
        )
          return error('请选择一张不超过 5 MiB 的 JPEG 或 PNG。');
        const img = new Image();
        img.src = object(f);
        try {
          await img.decode();
          if (img.naturalWidth * img.naturalHeight > 16000000) throw Error();
          if (gen === current && !busy) {
            x[k] = { file: f, url: img.src };
            clear();
            draw();
          }
        } catch {
          error('图片损坏或像素超出限制。');
        }
      }
      el.onchange = () => pick([...el.files]);
      el.parentNode.ondragover = (e) => e.preventDefault();
      el.parentNode.ondrop = (e) => {
        e.preventDefault();
        pick([...e.dataTransfer.files]);
      };
    }
    if (batch) $('#add').disabled = entries.length >= 3;
  }
  function lock(value) {
    busy = value;
    $('#groups').inert = value;
    $('#submit').textContent = value ? '正在评估…' : '开始评估 →';
    for (let el of document.querySelectorAll('#key,#example,#submit,#clear,#slide,#add'))
      el.disabled = value || (el.id === 'add' && entries.length >= 3);
  }
  $('#example').onclick = async () => {
    if (busy) return;
    clear();
    lock(true);
    try {
      const list = [];
      for (let c of cases.slice(0, batch ? 2 : 1)) {
        let x = { d: c.description };
        for (let k of ['a', 'b']) {
          let url = c['image_' + k];
          let blob = await (await read(url)).blob();
          x[k] = { file: new File([blob], k + '.jpg', { type: 'image/jpeg' }), url };
        }
        list.push(x);
      }
      if (gen === current) {
        resetUrls();
        entries = list;
        draw();
      }
    } catch {
      if (gen === current) error('案例载入失败，请重试。');
    } finally {
      if (gen === current) lock(false);
    }
  };
  $('#clear').onclick = () => {
    resetUrls();
    clear();
    entries = [{ d: '' }];
    draw();
  };
  $('#clear').click();
  if (batch)
    $('#add').onclick = () => {
      if (entries.length < 3) {
        entries.push({ d: '' });
        clear();
        draw();
      }
    };
  else
    $('#slide').onclick = () => {
      const x = entries[0];
      if (x.a && x.b) $('#output').innerHTML = slider(x.a.url, x.b.url);
      else error('请先载入两张图。');
    };
  async function send(list) {
    if (!key) return error('请先填写访问码。');
    const form = new FormData();
    for (let x of list) {
      if (!x.a || !x.b || !x.d.trim()) return error('请为每组补齐两张图片和一条场景描述。');
      for (let k of ['a', 'b']) form.append('image_' + k, x[k].file, 'input');
      form.append('description', x.d.trim());
    }
    clear();
    lock(true);
    try {
      const d = await (
        await read('api/v1/' + (batch ? 'batch' : 'compare'), {
          method: 'POST',
          headers: auth(),
          body: form,
        })
      ).json();
      if (current !== gen) return;
      if (!batch) {
        const x = list[0],
          c = { ...d, image_a: x.a.url, image_b: x.b.url, description: x.d.trim() };
        $('#output').innerHTML =
          result(c) +
          `<details><summary>查看 API 返回</summary><pre>${safe(JSON.stringify(d, null, 2))}</pre></details>`;
        bindReport(c);
      } else {
        const url = 'api/v1/tasks/' + d.task_id;
        let t;
        for (let i = 0; i < 200; i++) {
          t = await (await read(url, { headers: auth() })).json();
          if (current !== gen) return;
          $('#output').textContent = '已处理 ' + t.results.length + ' / ' + t.total;
          if (t.status === 'done') break;
          await new Promise((done) => setTimeout(done, 500));
        }
        if (t.status !== 'done') throw Error('等待任务超时');
        const render = (filter = '全部') => {
          $('#output').innerHTML =
            `<article><h2>成功 ${t.success} 组，失败 ${t.failed} 组</h2><p>实时推理　${t.task_id}</p><div class="row"><select id="filter" aria-label="筛选状态">${['全部', '成功', '失败'].map((k) => `<option ${k === filter ? 'selected' : ''}>${k}</option>`).join('')}</select><button id="retry" ${t.failed ? '' : 'disabled'}>重试失败组</button><button data-format="csv">导出 CSV</button><button data-format="xlsx">导出 Excel</button></div><div class="scroll"><table><tr><th>序号</th><th>状态</th><th>AI 偏好</th><th>A 概率</th><th>耗时 ms</th></tr>${t.results
              .filter((r) => filter === '全部' || (r.status === 'ok') === (filter === '成功'))
              .map(
                (r) =>
                  `<tr><td>${entries.indexOf(list[r.index - 1]) + 1}</td><td>${r.code || '成功'}</td><td>${r.winner || '—'}</td><td>${r.status === 'ok' ? pct(r.probability_a) : '—'}</td><td>${r.inference_ms ?? '—'}</td></tr>`,
              )
              .join('')}</table></div></article>`;
          $('#filter').onchange = (e) => render(e.target.value);
          $('#retry').onclick = () =>
            send(t.results.filter((x) => x.status !== 'ok').map((r) => list[r.index - 1]));
          document.querySelectorAll('[data-format]').forEach(
            (b) =>
              (b.onclick = async () => {
                try {
                  let ext = b.dataset.format;
                  download(
                    await (await read(url + '?format=' + ext, { headers: auth() })).blob(),
                    'ColorSense.' + ext,
                  );
                } catch (e) {
                  error(e);
                }
              }),
          );
        };
        render();
      }
      $('#output').scrollIntoView({ block: 'nearest' });
    } catch (e) {
      if (current === gen) {
        error(
          e.name === 'TimeoutError'
            ? '等待服务超时，请稍后重试。'
            : e instanceof TypeError
              ? '无法连接服务，请检查网络或切换案例体验。'
              : e,
        );
        status();
      }
    } finally {
      if (current === gen) lock(false);
    }
  }
  $('#submit').onclick = () => send(entries);
  const ok = await status();
  if (current === gen) $('#health').textContent = ok ? '已就绪' : '服务离线，请切换案例体验';
}
async function go() {
  const id = ++gen;
  resetUrls();
  scrollTo(0, 0);
  const [r, sub] = (location.hash.slice(1) || 'home').split('/');
  route = r;
  $('.review-link').classList.toggle('active', r === 'review');
  main.dataset.page = ['play', 'home'].includes(r) ? 'desk' : r;
  dlg.close();
  document
    .querySelectorAll('nav a')
    .forEach((a) => a.classList.toggle('active', a.hash === '#' + (route === 'play' ? 'home' : route)));
  if (!cases.length) cases = await (await read('cases.json')).json();
  if (id !== gen) return;
  if (r === 'home') startRound('全部', 9, true);
  else if (r === 'review') finish();
  else if (r === 'delivery') {
    main.textContent = '正在载入联调验收…';
    const { mountDelivery } = await import('./delivery.js');
    if (id === gen) mountDelivery(main, cases);
  } else if (r === 'library') library();
  else if (r === 'play') startRound('全部', Number(sub) || 0);
  else if (r === 'live' || r === 'batch') await live(r === 'batch');
  else {
    const html = await docs(r, sub, mode, cases);
    if (id === gen) main.innerHTML = html;
  }
}
function routeChange() {
  go().catch(() => {
    main.innerHTML = '<p role="alert">页面载入失败，请刷新重试或返回首页。</p>';
  });
}
window.addEventListener('hashchange', routeChange);
document.querySelector('header').addEventListener('click', (e) => {
  const link = e.target.closest('a[href="#home"]');
  if (link && location.hash === '#home' && !$('.desk')) routeChange();
});
$('.live').hidden = mode === 'static';
routeChange();
status();
