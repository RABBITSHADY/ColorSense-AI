const scenarios = [
  [
    '电商商品摄影',
    '同款商品的两版白底图需要上架前定稿。',
    '摄影师在聊天中多轮发图，运营难以确认哪个版本对应最终意见。',
    '按 SKU 成对导入',
    '商品图片管理系统',
    '登记 SKU 与版本号，固定机位和曝光，先盲选再比对实物与品牌色卡，将 PDF 附在商品记录。',
    '同一 SKU 的两版与报告可追溯，错配被人工拦截，每次分歧都有复核人。',
    '屏幕偏色和材质反光可能影响判断。商品色准仍以实物及校色流程为准。',
  ],
  [
    '商业摄影后期',
    '同组拍摄需要统一交付风格。',
    '摄影师在文件夹切换预设，逐张记下意见容易漏项。',
    '按底片编号配对',
    '后期选片台',
    '按底片编号对齐两套预设，每批最多三组，筛出错误项重试。导出表格，制片人逐组确认。',
    '输入组数与成功加失败数相符，错误可定位，交付清单保留人工定稿列。',
    '创作意图可能要求偏色。客户风格参考优先，禁止自动淘汰。',
  ],
  [
    '手机影像白平衡测试',
    '实验人员需要比较两套白平衡输出。',
    '不同光源下反复组织看图，版本与场景记录分散。',
    '按光源与场景配对',
    '影像测试平台',
    '固定曝光和构图，记录固件、场景、A/B 顺序。SDK 提交后按光源分组统计 A、B 与平局，抽取分歧做主观测试。',
    '每个场景能回溯到两份固件，分组计数与有效样本数相等，平局单列。',
    '单一偏好分布无法代替白平衡误差测试。运动、曝光变化和顺序效应需单独控制。',
  ],
];
const scenes = [1, 2, 4];
const repo = 'https://github.com/RABBITSHADY/ColorSense-AI/blob/main';
export function solutions() {
  return `<div class="eyebrow">试点设计　/　模拟场景</div>
 <h1>在不同的交付环节比较两版调色</h1>
 <p>从商品定稿到设备测试，先明确版本如何配对、哪些分歧需要复核，再确定项目验收条件。</p>
 <div class="scenario-list">${scenarios
   .map(
     ([t, b, , step], i) => `<a href="#solutions/${i}">
  <img src="images/CS0${scenes[i] + 1}a.jpg" alt=""><div><small>0${i + 1}　${step}</small><h2>${t}</h2><p>${b}</p></div><span>流程与验收 →</span></a>`,
   )
   .join('')}</div>
 <p><a href="${repo}/docs/FIELD_GUIDE.md">查看试点与交付指南 ↗</a></p>`;
}
function handoff(cases, reverse) {
  const c = cases[1],
    pair = reverse ? c.reverse : c;
  const files = reverse ? [c.image_b, c.image_a] : [c.image_a, c.image_b];
  const votes = [pair.probability_a, pair.probability_b];
  return `<article class="handoff">
 <div class="between"><h2>01　核对输入顺序</h2><a class="btn" href="${reverse ? '#api' : '#api/reverse'}">交换 A / B</a></div>
 <p>${c.title}　·　${c.id}${reverse ? '-R' : ''}　·　${reverse ? '反序' : '正序'}预计算记录</p>
 <div class="handoff-images">${files.map((file, i) => `<figure><img src="${file}" alt="版本 ${'AB'[i]}"><figcaption>${'AB'[i]}　${file.split('/').pop()}<strong>${(votes[i] * 100).toFixed(2)}%</strong></figcaption></figure>`).join('')}</div>
 <p>${pair.winner === 'tie' ? '模型给出平局' : '模型偏好版本 ' + pair.winner + '，对应文件 ' + files[Number(pair.winner === 'B')].split('/').pop()}。换位后读取另一次评估，核对文件名和模型偏好是否对应。概率仅在本组内有效。</p>
 <a href="#play/1">用这组样片盲选 →</a></article>
 <article><h2>02　把结果写回商品记录</h2>
 <p>以下 Python SDK 片段用两个模拟 SKU 演示授权批处理，按原始文件顺序提交。返回的 index 从 1 起算，失败项保留错误码，最终版本由人工确认。整批校验通过后才显示建议文件，错单、重复或缺失行均会中止处理。</p>
 <pre>from examples.store import CATALOG, reconcile

pairs = [(r.image_a, r.image_b, r.description) for r in CATALOG]
task_id = client.batch(pairs)
rows = reconcile(task_id, CATALOG, client.wait(task_id))
for row in rows:
    print(row["sku"], row.get("suggested_file", "人工复核"))</pre>
 <div class="row"><a href="#delivery">现场演练联调验收 →</a><a href="${repo}/examples/store.py">查看完整 SDK 示例 ↗</a><a href="${repo}/docs/FIELD_GUIDE.md">查看交付与排查步骤 ↗</a></div></article>`;
}
const faq = [
  [
    '如何快速体验？',
    '在选片台按 A 或 B 盲选，再点击「查看 AI 选择」。左右方向键可切换样片。在「复核清单」中查看本轮总结、采纳版本或退回样片。切换页面保留本轮记录，刷新或开启新一轮会清空记录。交换版本会清空当前选择。首页首张采用固定顺序，其余样片随机换位，两个方向均经过模型评估。',
  ],
  [
    '图片与描述有什么要求？',
    '同构图、同曝光、仅调色不同。每图 5 MiB、1600 万像素以内，静态 JPEG 或 PNG。描述 1–500 字，简短英文描述共同主体、环境和光线，避免“更好”等引导词。',
  ],
  [
    '偏好概率能说明什么？',
    '仅表达当前输入下的模型倾向。分数受画面、顺序和文字影响，不代表准确率、实测色温、跨场景排名或真实用户选择比例。平局应交由人决定。',
  ],
  [
    '上传和选择如何处理？',
    '静态选择留在当前页面。实时上传仅用于处理，结束清理，超时中的任务清理可能延后。任务结果短期在内存中。临时链接经过第三方网络，请勿上传敏感图。自行保管下载的报告。',
  ],
  [
    '实时服务不可用怎么办？',
    '静态页不主动探测私有地址。请使用提供的同源工作台和临时访问码。401 重新取得访问码，413 缩小图像，429 等待额度恢复。503 或超时请联系维护人，附请求编号。',
  ],
  [
    '部署后没有图片怎么办？',
    '检查发布根是否为 frontend 内容、大小写、相对路径和 JSON 响应，使用 HTTP 服务打开。刷新时保留 # 后的页面标识。',
  ],
  [
    '人工标注在哪里？',
    '本组公开图片没有数据集投票。页面只记录你自己和模型的选择。照片为许可素材的模拟冷暖版本，没有对应的实测开尔文值。',
  ],
];
export async function docs(route, sub, mode, cases) {
  if (route === 'solutions') {
    const s = scenarios[sub];
    if (!Array.isArray(s))
      return (
        solutions() +
        '<h2>系统部署架构</h2><img class="wide" src="system.svg" alt="静态展示与独立私有推理">'
      );
    const [t, b, p, step, sys, plan, accept, risk] = s;
    return `<div class="eyebrow">模拟场景　 /　PoC</div><h1>${t}</h1><p>${b}${p}</p><article><h2>从候选版本到人工定稿</h2><div class="flow"><b>${step}</b><span>→</span><b>AI 比较</b><span>→</span><b>人工复核</b><span>→</span><b>导出归档</b></div><p>${plan}</p><h3>接入架构与资源</h3><p>${sys}通过受控 HTTPS 接入。试点使用一台已有 CPU 主机，建议预留 2 核与 4 GiB 内存，单路串行处理。先在隔离环境跑通单组，再提交小批次。</p><div class="flow"><b>${sys}</b><span>→</span><b>REST API</b><span>→</span><b>私有推理服务</b><span>→</span><b>JSON 与报告</b></div><p></p><h3>验收条件</h3><p>${accept}</p><h3>风险与边界</h3><p>${risk}</p><div class="row"><a href="#play/${scenes[sub]}">体验相关样片 →</a><a href="#api">核对接入顺序 →</a><a href="${repo}/docs/FIELD_GUIDE.md">试点指南 ↗</a></div></article><a href="#solutions">返回全部方案</a>`;
  }
  if (route === 'api') {
    const d = await (await fetch('example.json')).json();
    return `<div class="eyebrow">开发者中心　 /　REST v1</div><h1>将偏好比较接入选片流程</h1><p>${mode === 'static' ? '公开页只读取预计算记录和历史响应，接口调用需要单独授权。' : '使用工作台上传并展开 API 返回，即可测试当前同源接口。'}　${mode === 'static' ? '<a href="#video">查看操作演示 →</a>' : '<a href="#live">实时体验 →</a>'}</p>${handoff(cases, sub === 'reverse')}<article><h2>03　接口与鉴权</h2><p>先检查 ready。推理与任务接口须由授权调用方发送 Bearer 临时码，私有网络使用 HTTPS。前端与 API 同源，避免开放跨域。</p>
 <pre>GET   /api/health           存活
GET   /api/ready            模型就绪
GET   /api/version          产品版本
POST  /api/v1/compare       单组评估
POST  /api/v1/batch         1–3 组，返回 202 和 task_id
GET   /api/v1/tasks/{id}    查询进度，完成后可加 ?format=csv 或 xlsx</pre>
 <p>使用 multipart/form-data，必填 image_a、image_b（各一张静态 JPEG 或 PNG，≤5 MiB，≤1600 万像素）和 description（1–500 字）。批量按同一顺序重复三字段，仅私有工作台支持。任务约 15 分钟内查询。</p>
 <h3>实际样例　CS01</h3><p><a href="images/CS01a.jpg" download>下载 A</a>　<a href="images/CS01b.jpg" download>下载 B</a>　在可信的授权环境中使用 Bash 或 Python，按提示读取临时凭据。</p>
 <pre>read -rp "Origin: " BASE
read -rsp "Invite: " INVITE
printf 'Authorization: Bearer %s\n' "$INVITE" | curl --fail-with-body -H @- "$BASE/api/v1/compare" &#92;
  -F image_a=@CS01a.jpg -F image_b=@CS01b.jpg &#92;
  -F 'description=${cases[0].description}'
unset INVITE</pre>
 <pre>import requests
from getpass import getpass
base = input("Service origin: ").rstrip("/")
headers = {"Authorization": "Bearer " + getpass()}
with open("CS01a.jpg","rb") as a, open("CS01b.jpg","rb") as b:
    r = requests.post(base + "/api/v1/compare", headers=headers,
        files={"image_a":a,"image_b":b}, timeout=35,
        data={"description":"${cases[0].description}"})
    r.raise_for_status()
    print(r.json()["winner"])</pre>
 <h3>历史响应　 /　单次记录</h3><pre>${JSON.stringify(d, null, 2)}</pre>
 <p>score 是图对内原始分，probability 为偏好概率，winner 取 A、B 或 tie，inference_ms 仅计模型调用，request_id 用于排查。其他调用的耗时和编号会不同。</p>
 <h3>异常处理</h3><p>错误包含 code、detail 与 request_id。400 核对字段和图片内容，401 核对访问码，403 检查来源，404 检查任务有效期，413 压缩图片，415 改用表单，429 降低频率，500 / 503 / 504 保留请求编号并检查服务状态。响应丢失时避免自动重复提交。</p></article><img class="wide" src="system.svg" alt="部署说明">`;
  }
  if (route === 'video')
    return '<h1>产品操作演示</h1><p>早期版本实录，展示案例盲选、授权上传、批量导出与系统接入。界面以当前站点为准。</p><video class="wide" controls playsinline preload="metadata" poster="cover.jpg" src="demo.mp4"></video><p><a href="demo.mp4" download>下载视频</a>　<a href="#play">亲自体验 →</a></p>';
  if (route === 'project')
    return '<h1>ColorSense AI 项目</h1><p>公开部分仅包含案例前端、SDK 与集成说明。核心算法和权重因学术研究暂不公开。</p><img class="wide" src="system.svg" alt="应用系统架构"><p><a href="https://github.com/RABBITSHADY/ColorSense-AI">查看 GitHub 项目↗</a></p>';
  return `<h1>帮助中心</h1>${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}<h2>照片来源</h2><p>全景照片选取局部视角，再生成同画面的冷暖版本。人物仅作公共领域示例，无代言关系。</p>${cases.map((c) => `<p>${c.id}　${c.title}　<a href="${c.origin}" rel="noreferrer">${c.credit}　${c.license} ↗</a></p>`).join('')}<a href="#project">GitHub 项目 →</a>`;
}
