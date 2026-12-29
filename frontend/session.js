// The position A/B is meaningful only for the recorded input order.
const positions = ['A', 'B'];
const file = (v, key) => (positions.includes(key) ? v.files[key] : '');
const state = (v) => (!v.final ? '待复核' : v.final === 'return' ? '已退回' : '已定稿');
const same = (v) => (v.match ? '一致' : v.winner === 'tie' ? '平局' : '分歧');

export function makeRecord(c, vote) {
  return {
    id: c.id,
    title: c.title,
    vote,
    winner: c.winner,
    match: vote === c.winner,
    files: { A: c.image_a.split('/').pop(), B: c.image_b.split('/').pop() },
    model: c.model,
    source: c.source,
    probability_a: c.probability_a,
    probability_b: c.probability_b,
    final: null,
    note: '',
  };
}

const rows = (votes) =>
  votes.map((v) => ({
    ...v,
    initial_file: file(v, v.vote),
    suggested_file: file(v, v.winner),
    final_file: file(v, v.final),
    status: state(v),
  }));

// Spreadsheet consumers may evaluate untrusted first characters as formulas.
function cell(value) {
  const s = String(value ?? '');
  return '"' + (/^\s*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
}
function csv(votes) {
  const data = [
    [
      '样片编号',
      '标题',
      'A 文件',
      'B 文件',
      '盲选文件',
      '模型偏好文件',
      '初选对照',
      '复核状态',
      '定稿文件',
      '复核意见',
      '模型版本',
      '数据来源',
    ],
    ...rows(votes).map((v) => [
      v.id,
      v.title,
      v.files.A,
      v.files.B,
      v.initial_file,
      v.suggested_file,
      same(v),
      v.status,
      v.final_file,
      v.note,
      v.model,
      '预计算样片',
    ]),
  ];
  return new Blob(['\ufeff', data.map((r) => r.map(cell).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
}

export function reviewSession(main, votes, download, restart, resume, focusID) {
  const get = (s) => main.querySelector(s);
  const pending = () => votes.filter((v) => !v.final);
  const filters = [
    ['all', '全部', () => true],
    ['diff', '有分歧', (v) => !v.match && v.winner !== 'tie'],
    ['open', '待复核', (v) => !v.final],
  ];
  const count = votes.filter((v) => v.match).length;
  let active = votes.find((v) => v.id === focusID) || pending()[0] || votes[0];
  let tab = filters[0];
  main.innerHTML = `<div class="session">
   <div class="between reviewhead">
    <div><div class="eyebrow">本轮总结　/　预计算样片</div><h1>选片复核清单</h1></div>
    <div class="row"><button id="resume">继续盲选</button>${votes.length ? `<button id="save">保存 JSON</button><button id="exportCsv" class="primary">导出清单 CSV ↓</button>` : ''}</div>
   </div>
   ${
     !votes.length
       ? `<div class="empty-review">
   <img src="images/CS02a.jpg" alt="午后咖啡样片"><div><h2>从第一组盲选开始</h2>
   <p>选 A 或 B，再查看 AI 的选择。每组结果都会加入本轮清单，方便核对文件、改选或退回。</p><a href="#play/1">试选「午后咖啡」 →</a></div></div>`
       : `<div class="reviewtotal"><div><b>${votes.length}</b> 组盲选　<span>初选与 AI 一致 ${count} 组</span></div>
    <div class="reviewprogress"><progress max="${votes.length}" aria-label="复核进度"></progress><span id="progressText" role="status"></span></div>
    </div>
    <div class="reviewbody"><section class="queue"><div id="reviewTabs" aria-label="筛选本轮记录"></div>
    <table><thead><tr><th>样片</th><th>初选对照</th><th>定稿</th></tr></thead><tbody></tbody></table><p id="none" hidden>没有符合条件的样片。</p></section>
    <section id="sheet" aria-label="核对与定稿"></section></div>
    <div class="between reviewfoot"><small>切换页面保留本轮记录。刷新或开启新一轮前请导出。导出包含全部记录，待复核与退回项无定稿文件。</small><button id="again">新一轮</button></div>`
   }
    <p class="muted">本轮对照仅记录你的选择，无法推断人群偏好或模型准确率。<a href="#delivery">演练商品目录联调 →</a></p>
 </div>`;
  get('#resume').onclick = resume;
  if (!votes.length) return;
  function draw(scroll = false) {
    const visible = votes.filter(tab[2]);
    if (!visible.includes(active)) active = visible[0];
    get('#progressText').textContent =
      '已复核 ' + (votes.length - pending().length) + ' / ' + votes.length;
    get('progress').value = votes.length - pending().length;
    get('#reviewTabs').innerHTML = filters
      .map(
        ([key, name, test]) =>
          `<button data-filter="${key}" aria-pressed="${key === tab[0]}">${name} <span>${votes.filter(test).length}</span></button>`,
      )
      .join('');
    for (const btn of main.querySelectorAll('[data-filter]'))
      btn.onclick = () => {
        tab = filters.find((t) => t[0] === btn.dataset.filter);
        draw();
        get('[data-filter="' + tab[0] + '"]').focus({ preventScroll: true });
      };
    get('#none').hidden = !!visible.length;
    get('tbody').innerHTML = visible
      .map(
        (
          v,
        ) => `<tr data-row="${v.id}" class="${v === active ? 'chosen' : ''}"><td><button aria-pressed="${v === active}"><img alt="" src="thumbs/${v.id.replace(/-R$/, '')}a.jpg"><span>${v.title}<small>${v.id}</small></span></button></td>
   <td class="${v.match ? '' : 'difference'}">${same(v)}</td><td>${v.final === 'return' ? '退回' : v.final || '待复核'}</td></tr>`,
      )
      .join('');
    for (const item of main.querySelectorAll('[data-row]'))
      item.onclick = () => {
        active = visible.find((v) => v.id === item.dataset.row);
        draw(true);
      };
    const v = active,
      panel = get('#sheet');
    if (!v) {
      panel.innerHTML =
        '<h2>当前筛选没有记录</h2><p>可返回全部记录查看其它选片结果。</p><button id="showAll">查看全部</button>';
      get('#showAll').onclick = () => {
        tab = filters[0];
        draw();
      };
      return;
    }
    panel.innerHTML = `<div class="between"><h2 tabindex="-1">${v.title}</h2><span class="code">${v.id}</span></div>
   <div class="proofs">${positions
     .map(
       (
         k,
       ) => `<figure><button data-zoom="images/${v.files[k]}" aria-label="放大版本 ${k}"><img src="images/${v.files[k]}" alt="${v.files[k]}"><span>${k}</span></button>
   <figcaption>${v.files[k]}<div>${v.vote === k ? '你的初选' : ''}${v.vote === k && v.winner === k ? ' · ' : ''}${v.winner === k ? 'AI 偏好' : ''}</div></figcaption></figure>`,
     )
     .join('')}</div>
   <div class="decision" role="group" aria-label="人工决定">${['A', 'B', 'return'].map((k) => `<button data-final="${k}" aria-pressed="${v.final === k}">${k === 'return' ? '整组退回' : '采用 ' + k}</button>`).join('')}</div>
   <div class="between latest" role="status"><strong>${state(v)} ${file(v, v.final)}</strong>${v.final ? '<button id="undo">撤销决定</button>' : ''}</div>
   <label for="reviewNote">复核意见</label>
   <textarea id="reviewNote" maxlength="240" rows="2" placeholder="记录改选或退回的原因，仅在本页保留。"></textarea>
   <div class="between"><small>决定自动计入本轮清单</small><button id="nextOpen" ${pending().length && !pending().every((t) => t === v) ? '' : 'disabled'}>下一条待复核 →</button></div>`;
    const note = get('#reviewNote');
    note.value = v.note;
    note.oninput = () => {
      v.note = note.value;
    };
    for (const btn of main.querySelectorAll('[data-final]'))
      btn.onclick = () => {
        v.final = btn.dataset.final;
        // Keep the reviewed item in focus so a note cannot land on the next photo.
        if (!tab[2](v)) tab = filters[0];
        draw();
        get('[data-final="' + v.final + '"]').focus({ preventScroll: true });
      };
    if (get('#undo'))
      get('#undo').onclick = () => {
        v.final = null;
        draw();
      };
    get('#nextOpen').onclick = () => {
      const index = votes.indexOf(v);
      active = [...votes.slice(index + 1), ...votes.slice(0, index)].find((t) => !t.final);
      if (!tab[2](active)) tab = filters[2];
      draw(true);
    };
    if (scroll) {
      get('#sheet h2').focus({ preventScroll: true });
      if (matchMedia('(max-width: 880px)').matches) panel.scrollIntoView({ block: 'start' });
    }
  }
  get('#again').onclick = restart;
  get('#save').onclick = () =>
    download(
      new Blob([JSON.stringify(rows(votes), null, 2)], { type: 'application/json' }),
      'preferences.json',
    );
  get('#exportCsv').onclick = () => download(csv(votes), 'ColorSense-review.csv');
  draw();
}
