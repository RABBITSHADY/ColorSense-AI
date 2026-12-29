// All scoring data comes from cases.json. Only transport faults and task IDs are simulated.
const drills = {
  shuffled: '乱序返回',
  duplicate: '重复行号',
  missing: '返回缺行',
  mismatch: '任务错配',
  partial: '单项超时',
};
const actions = {
  duplicate: ['按原任务号取回完整记录。不能按数组位置补行，或任取一条重复结果。', '重取整批并复测'],
  missing: ['重新读取已完成任务的全部行。缺失项不能补零，也不能直接按现有行交付。', '重取整批并复测'],
  mismatch: ['核对提交凭证，隔离其他任务的结果。用原任务号重新查询。', '按原任务号复测'],
  partial: ['保留已完成项。核对超时记录后，仅重试失败项，用原商品编号归位。', '仅复测失败项'],
};
const products = [
  ['CS02', 'coffee-01'],
  ['CS05', 'garden-02'],
];
const file = (s) => s.split('/').pop();
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const fail = (reason) => ({ state: 'blocked', reason, queue: [] });

// Keep the rejection rules in sync with examples/store.py. Nothing is released
// until the whole response has passed the identity and integrity checks.
export function inspectBatch(taskId, catalog, task) {
  const n = catalog.length;
  if (!taskId || n < 1 || n > 3 || task?.task_id !== taskId) return fail('返回的任务号与原提交不符');
  if (task.status !== 'done') return fail('任务尚未完成');
  const { total, success, failed, results } = task;
  if (
    ![total, success, failed].every((v) => Number.isInteger(v) && v >= 0) ||
    total !== n ||
    success + failed !== n ||
    !Array.isArray(results)
  )
    return fail('返回计数与提交总数不符');
  const queue = Array(n).fill(null);
  let errors = 0;
  for (const row of results) {
    const i = row?.index;
    if (!Number.isInteger(i) || i < 1 || i > n) return fail('返回行号超出提交范围');
    if (queue[i - 1]) return fail('第 ' + i + ' 行出现两次');
    const item = catalog[i - 1];
    const rec = { sku: item.sku, index: i, task_id: taskId };
    if (row.status === 'ok' && ['A', 'B', 'tie'].includes(row.winner) && !row.code) {
      rec.winner = row.winner;
      if (row.winner !== 'tie') rec.suggested_file = row.winner === 'A' ? item.image_a : item.image_b;
    } else if (row.status === 'failed' && typeof row.code === 'string' && row.code.trim()) {
      rec.code = row.code;
      errors++;
    } else return fail('第 ' + i + ' 行的状态或数据不完整');
    queue[i - 1] = rec;
  }
  if (queue.includes(null)) return fail('缺少第 ' + (queue.indexOf(null) + 1) + ' 行');
  if (errors !== failed) return fail('失败行数与统计不符');
  return {
    state: errors ? 'partial' : 'matched',
    reason: errors ? '失败项不生成建议文件' : '全部记录已按提交行号归位',
    queue,
  };
}

function envelope(task_id, results) {
  const failed = results.filter((row) => row.status === 'failed').length;
  return {
    task_id,
    status: 'done',
    total: results.length,
    success: results.length - failed,
    failed,
    results,
  };
}
function result(input, index) {
  const { winner, probability_a, probability_b } = input;
  return { index, status: 'ok', winner, probability_a, probability_b };
}
export function replay(cases, scenario, flipped = [false, false], taskId = 'LOCAL-01') {
  const pairs = products.map(([id, sku], i) => {
    const c = cases.find((candidate) => candidate.id === id),
      swap = flipped[i];
    if (!c || c.source !== 'precomputed' || (swap && !c.reverse)) throw Error('缺少预计算案例');
    const item = {
      sku,
      sample: id + (swap ? '-R' : ''),
      description: c.description,
      image_a: swap ? c.image_b : c.image_a,
      image_b: swap ? c.image_a : c.image_b,
    };
    return { item, row: result(swap ? c.reverse : c, i + 1) };
  });
  const catalog = pairs.map((p) => p.item);
  const task = envelope(taskId, pairs.map((p) => p.row).reverse());
  switch (scenario) {
    case 'duplicate':
      task.results[1] = { ...task.results[0] };
      break;
    case 'missing':
      task.results.pop();
      break;
    case 'mismatch':
      task.task_id = 'OTHER-00';
      break;
    case 'partial':
      task.results[1] = { index: 1, status: 'failed', code: 'CS504' };
      task.failed = 1;
      task.success = 1;
      break;
    case 'shuffled':
      break;
    default:
      throw Error('未知演练场景');
  }
  return { scenario, taskId, catalog, task, check: inspectBatch(taskId, catalog, task) };
}

export function retest(cases, before) {
  const { taskId, catalog, check } = before;
  const flipped = catalog.map((c) => c.sample.endsWith('-R'));
  const clean = replay(cases, 'shuffled', flipped, taskId);
  if (check.state !== 'partial') return { ...clean, scenario: 'requery' };
  // A retry creates a new task whose indices start at one. Restore the
  // original positions only in the local queue, retaining both task IDs.
  const retryId = taskId + '-R';
  const failed = check.queue.filter((r) => r.code);
  const subset = failed.map((r) => catalog[r.index - 1]);
  const rows = failed.map((r, i) => ({
    ...clean.task.results.find((x) => x.index === r.index),
    index: i + 1,
  }));
  const task = envelope(retryId, rows);
  const checked = inspectBatch(retryId, subset, task);
  if (checked.state !== 'matched') throw Error('复测记录不完整');
  const queue = check.queue.slice();
  failed.forEach((r, i) => {
    queue[r.index - 1] = { ...checked.queue[i], original_index: r.index };
  });
  return {
    scenario: 'retry',
    taskId: retryId,
    catalog: subset,
    task,
    check: { ...checked, queue, reason: '失败项已复测，保留原批次的成功项' },
  };
}

function connectors(rows, invalid) {
  const paths = rows.map((r, n) => {
    const y1 = r.index === 1 ? 25 : 75,
      y2 = n === 0 ? 25 : 75;
    const hue = invalid || r.code ? '#ec9b88' : r.index === 1 ? '#a8cce8' : '#ffbf73';
    return `<path d="M 2 ${y1} C 56 ${y1},44 ${y2},98 ${y2}" fill="none" stroke="${hue}" vector-effect="non-scaling-stroke" stroke-width="1.6" ${invalid || r.code ? 'stroke-dasharray="4 3"' : ''}/>`;
  });
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${paths.join('')}</svg>`;
}
const countLabel = (n) => String(n).padStart(2, '0');
function pictures(catalog) {
  return catalog
    .map(
      (item, n) => `<div class="d-input">
    <div class="d-item"><i class="d-index" data-index-no="${n + 1}">${countLabel(n + 1)}</i><div><b>${item.sku}</b><small>${item.sample}</small></div></div>
    <div class="d-pair">${['A', 'B']
      .map((k) => {
        const url = esc(item['image_' + k.toLowerCase()]);
        return `<figure><img src="${url}" alt="${k} · ${file(url)}"><figcaption>${k}</figcaption><small>${file(url)}</small></figure>`;
      })
      .join('')}</div>
    <button data-switch="${n + 1}" title="交换 ${item.sku} 的 A / B" aria-label="交换 ${item.sku} 的 A / B">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 7h17l-4-4M21 17H4l4 4"/></svg></button>
  </div>`,
    )
    .join('');
}
function responseRows(task, retested) {
  return [0, 1]
    .map((n) => {
      const r = task.results[n];
      if (!r) return '<div class="d-output d-empty">未收到第二条记录</div>';
      const problem = r.status === 'failed';
      return `<div class="d-output">
      <i class="d-index" data-index-no="${r.index}">${countLabel(r.index)}</i>
      <div><b>${problem ? '单项超时' : '偏好 ' + r.winner}</b><small>${problem ? r.code : 'index = ' + r.index}</small></div>
      ${problem ? `<span class="d-alert">${retested ? '已单独复测' : '等待复测'}</span>` : `<div class="d-scale"><div><span>A　${(100 * r.probability_a).toFixed(2)}%</span><span>B　${(100 * r.probability_b).toFixed(2)}%</span></div><div><span style="width:${100 * r.probability_a}%"></span></div></div>`}
    </div>`;
    })
    .join('');
}

export function mountDelivery(main, cases) {
  let scenario = 'shuffled',
    flipped = [false, false],
    attempt = 0,
    run;
  main.innerHTML = `<section class="d-lab">
    <div class="eyebrow">联调验收　 /　 本地演练</div>
    <div class="d-heading"><h1>核对商品与返回文件</h1><button id="delivery-export">下载验收记录 ↓</button></div>
    <p>模拟两组样片乱序返回。切换故障，检查哪些文件可以交给审核人。</p>
    <div class="d-tabs" role="group" aria-label="选择演练情境">${Object.entries(drills)
      .map(([id, label]) => `<button data-drill="${id}">${label}</button>`)
      .join('')}</div>
    <div id="delivery-body"></div>
    <p class="d-source">样片偏好来自公开的双向预计算记录。商品编号、批次和故障为演练数据，页面不调用推理服务，不写入真实商品库。下载的 JSON 包含本次提交、响应、判定及复测记录。</p>
    <a href="#api">查看接口与字段说明 →</a>
  </section>`;
  const root = main.querySelector('.d-lab');
  const body = root.querySelector('#delivery-body');
  function start() {
    const taskId = 'LOCAL-' + countLabel(++attempt);
    run = {
      type: 'ColorSense AI / 本地联调演练',
      notice: '示例 SKU 与模拟任务。使用真实预计算偏好，无实时推理及商品写入。',
      scenario: drills[scenario],
      initial: replay(cases, scenario, flipped, taskId),
    };
    draw();
  }
  function draw() {
    root
      .querySelectorAll('[data-drill]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.drill === scenario));
    const { taskId, catalog, task, check } = run.initial;
    const current = run.retest?.check || check;
    const blocked = current.state === 'blocked';
    const intro = blocked
      ? '整批拦截'
      : current.state === 'partial'
        ? '部分失败'
        : run.retest
          ? '复测完成'
          : '核对通过';
    const action = actions[scenario];
    const explanation = run.retest
      ? run.retest.scenario === 'retry'
        ? '复测任务 ' +
          run.retest.taskId +
          ' 仅包含 ' +
          run.retest.catalog[0].sku +
          '。首次响应保留在上方。'
        : '已按任务号 ' + taskId + ' 重新核对完整记录。首次响应保留在上方。'
      : action
        ? action[0]
        : '按任务号和行号匹配原文件。点击图片旁的交换键，观察字母变化后文件名是否一致。';
    const queue = current.queue
      .map(
        (r) =>
          `<span>${r.sku}　→　<b>${r.suggested_file ? esc(file(r.suggested_file)) : r.code || '人工判断'}</b></span>`,
      )
      .join('');
    body.innerHTML = `<div class="d-compare">
      <section class="d-sent"><h2>原始提交 <code>${taskId}</code></h2>${pictures(catalog)}</section>
      <div class="d-lines">${connectors(task.results, check.state === 'blocked')}</div>
      <section class="d-received"><h2>首次返回 <code class="${task.task_id !== taskId ? 'd-alert' : ''}">${task.task_id}</code></h2>${responseRows(task, Boolean(run.retest))}</section>
    </div>
    <div id="delivery-verdict" role="status" data-state="${current.state}">
      <div class="d-diagnosis"><h2>${intro}</h2><span>${current.reason}</span></div>
      <div class="d-queue">${blocked ? '暂停交付，整组不生成建议文件。' : queue}</div>
      <div class="d-next"><p>${explanation}</p>
      ${run.retest ? '<button id="delivery-again">重新演练</button>' : action ? `<button id="delivery-retest" class="primary">${action[1]}</button>` : ''}</div>
    </div>
    <details class="d-trace"><summary>查看提交与响应 JSON</summary><pre></pre></details>`;
    body.querySelector('pre').textContent = JSON.stringify(run, null, 2);
  }
  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { drill, switch: position } = button.dataset;
    if (drill) {
      scenario = drill;
      start();
    }
    if (position) {
      flipped[position - 1] = !flipped[position - 1];
      start();
      root.querySelector(`[data-switch="${position}"]`).focus({ preventScroll: true });
    }
    if (button.id === 'delivery-retest') {
      run.retest = retest(cases, run.initial);
      draw();
      root.querySelector('#delivery-again').focus({ preventScroll: true });
    }
    if (button.id === 'delivery-again') {
      start();
      root.querySelector('#delivery-retest').focus({ preventScroll: true });
    }
    if (button.id === 'delivery-export') {
      const data = { ...run, exported_at: new Date().toISOString() };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      a.download = 'ColorSense-' + run.initial.taskId + '-' + scenario + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
  });
  start();
}
