# <img src="frontend/logo.svg" width="32" alt=""> ColorSense AI

同一张商品照，两版调色。先看图做决定，再对照模型偏好，最后把选片意见交给品牌审核人。

**[打开选片台](https://rabbitshady.github.io/ColorSense-AI/)**　[联调验收](https://rabbitshady.github.io/ColorSense-AI/#delivery)　[12 组样片](https://rabbitshady.github.io/ColorSense-AI/#library)　[电商试点与排障](docs/FIELD_GUIDE.md)　[API 接入](docs/API.md)　[English](README_EN.md)

[![ColorSense AI 选片台，拖动分界线比较冷暖变化](assets/home1440.png)](https://rabbitshady.github.io/ColorSense-AI/)

## 30 秒体验一次选片

1. 打开[午后咖啡](https://rabbitshady.github.io/ColorSense-AI/#play/1)，并排查看杯身和木桌。切到滑动对比，拖动分界线看看同一处细节。
2. 选择 A 或 B，点击「查看 AI 选择」。下载 PDF，核对报告中的图片顺序和模型建议。
3. 进入「复核清单」，筛出有分歧的样片。放大两张原图对照，采纳一个版本或整组退回，写下理由后导出 CSV 或 JSON。

切换页面或分类会保留已揭晓的记录。重新盲选同一组会更新原记录，刷新页面或开启新一轮会清空本轮记录。请先导出。

公开站使用真实模型预计算结果，不接收上传。两种输入顺序分别计算，换位后读取对应结果。浏览器只在本页内存中保留选择，并在本地生成报告。

<details>
<summary>查看揭晓页和移动端截图</summary>

![偏好对照与报告下载](assets/compare1440.png)

<img src="assets/home390.png" width="300" alt="手机上的色温盲选">

</details>

[观看早期界面实录（MP4）](frontend/demo.mp4)　[摄影素材来源与许可](docs/RIGHTS.md)

## 把选图意见交给品牌审核

![演示操作，人工检查咖啡样片的文件和版本](assets/review1440.png)

复核时同时保留盲选文件、模型偏好文件和人工定稿文件。待复核或退回的记录不会填入定稿文件。图中选择与意见来自演示操作。

## 批量结果错位时，怎样防止发错图？

[![模拟重复行号导致整批拦截](assets/delivery.png)](https://rabbitshady.github.io/ColorSense-AI/#delivery)

打开[联调验收](https://rabbitshady.github.io/ColorSense-AI/#delivery)，先看两组商品如何从乱序结果回到原 SKU。然后选择「重复行号」，核对整批拦截原因。最后切到「单项超时」，仅复测失败项，下载验收记录查看两次任务的对应关系。

样片与双向概率来自已公开的预计算记录。任务号、错单及复测过程是本地演练。网页不会访问客户系统，也不会写入真实商品库。


运营说「选 B」，但摄影师刚刚交换了左右图。若交接单只记下字母，最终上架的可能是另一张。试点需要把界面位置还原成具体的文件版本。

| 业务要求 | 接入方式 | 验收动作 |
|---|---|---|
| 换序后仍能找到原文件 | 保留两张图片的版本号和输入顺序 | 对照[双向结果](frontend/cases.json)检查 PDF 中的图片、编号和建议 |
| 批量结果回到正确的 SKU | 按任务号保存清单，用从 1 开始的返回行号匹配商品 | 调换两行结果，核对 [Python 示例](examples/store.py)能否还原商品编号 |
| 部分样片失败时避免误用 | 区分成功、失败和平局，保留错误码 | 核对成功数加失败数等于提交数，失败项不写推荐，平局交人工复核 |

[电商试点走查](docs/FIELD_GUIDE.md)给出顺序核对表、异常恢复步骤和复核单样例。另见[商品摄影、商业后期与手机白平衡测试](docs/USE_CASES.md)三种模拟场景。

## 系统接入

![公开案例与授权推理的系统架构](frontend/system.svg)

**公开站**使用原生 JavaScript、CSS 和 Canvas，从 GitHub Pages 读取图片与 JSON。**授权工作台**通过 Flask 和 Waitress 调用 PyTorch CPU 推理服务，支持自有图片、每批 1–3 组的任务及 CSV、Excel 导出。部署方案涵盖 Docker Compose 与 Nginx。

以下示例需要可信的授权服务和 Python 依赖 `requests`。在仓库根目录运行，按提示输入服务地址和访问码。请勿将 Pages 地址用作 API 地址。

```python
from getpass import getpass
from sdk.colorsense import Client

client = Client(input("Service origin: "), getpass("Invite: "))
if not client.ready():
    raise SystemExit("Service is not ready")

result = client.compare(
    "frontend/images/CS02a.jpg",
    "frontend/images/CS02b.jpg",
    "A white coffee cup on a wooden table.",
)
print(result["request_id"], result["winner"])
```

[接口说明](docs/API.md)　[Python SDK](sdk/colorsense.py)　[历史响应示例](frontend/example.json)　[模拟商品目录](examples/store.py)

## 本地预览与发布

在仓库根目录运行以下命令，用浏览器打开终端显示的地址。只需 Python 3，无需模型服务或前端依赖安装。

```sh
python3 -m http.server 8000 --bind localhost --directory frontend
```

在没有 `dist/` 的工作目录执行 `python3 build.py`，构建脚本会校验[文件清单](frontend.sha256)，再写入新目录。[发布工作流](.github/workflows/pages.yml)只将 `dist/` 部署到 GitHub Pages。

## 实测范围与使用边界

一次本机短测使用 Apple M6、32 GiB 内存，单进程串行提交 CS01。首个 HTTP 请求耗时 314.14 ms，随后 12 次均成功，平均 184.69 ms，P95 为 201.42 ms。按最近秩法，12 次样本的 P95 等于最大值。该结果仅描述这次短测，无法推算并发容量或生产可用性。

公开样片没有人工投票标签。偏好概率只用于当前图对，不能解释为用户选择率、物理色温或跨场景排名。商品色准仍须对照实物与品牌色卡确认。公开范围包括产品前端、预计算案例、调用示例与方案文档，研究算法和模型权重保持私有。
