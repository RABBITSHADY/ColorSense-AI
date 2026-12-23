<img src="frontend/logo.svg" width="58" alt="ColorSense AI">

# ColorSense AI

**同一幅画面，你选哪种色温？** 在两种调色之间先做自己的选择，再查看模型偏好，最后导出可复核的报告。

[English](README_EN.md)　[体验入口（Pages 发布后生效）](https://rabbitshady.github.io/ColorSense-AI/)　[实机演示 MP4](frontend/demo.mp4)　[接入指南](docs/API.md)　[方案](docs/USE_CASES.md)

![ColorSense 产品首页](assets/home1440.png)

## 可以试什么

1. 在 12 组授权素材中选择一类，滑动对比、交换顺序或放大细节。每个方向单独预评估。个人选择仅驻留页面内存。
2. 揭晓 AI 偏好，查看原始分和图对内偏好概率。下载 PDF，继续下一组或查看个人总结。公开案例没有人工投票。
3. 授权工作台提供真实上传与推理、批量任务、CSV 和 Excel 导出。结果需要人工确认，无法测量物理色温或给出跨场景绝对排名。

![揭晓页](assets/compare1440.png)

## 在本机运行公开版

使用 Python 3，在本目录运行以下命令。打开终端提示的本机地址。前端无需安装 JS 依赖。

```sh
python3 -m http.server 8000 --bind localhost --directory frontend
```

独立构建使用 `python3 build.py`，校验前端清单并写入新目录 dist。使用 hash 路由与相对资源路径。GitHub Actions 仅将 dist 作为 Pages 站点发布。公开版无需后台，不接受自定义上传。

## 工程设计

![系统架构](frontend/system.svg)

我把研究推理封装为可按需启动的服务，设计了案例交互、移动布局、报告和接入示例，搭建了离线于模型的静态展示路径，并以浏览器和 HTTP 回归验证交付。前端使用原生 JavaScript、CSS、Canvas 和浏览器文件接口。私有端使用 Flask、Waitress 与 PyTorch CPU，部署方案包含 Docker Compose 与 Nginx。

```python
from getpass import getpass
from sdk.colorsense import Client
client = Client(input("Service origin: "), getpass())
print(client.compare("A.jpg", "B.jpg", "A cup beside a window.")["winner"])
```

SDK 依赖 requests。查看[模拟选片系统](examples/store.py)、[移动版](assets/home390.png)、[素材来源及许可](docs/RIGHTS.md)。

## 可复核的边界

Apple M6，32 GiB，单进程串行，案例 CS01，首个本机 HTTP 请求 314.14 ms，后续 12 次全部成功，平均 184.69 ms，P95 201.42 ms。P95 按最近秩取值，在本样本中等于最大值。此记录仅描述一次短测，不能外推并发能力、生产可用性或用户收益。

本项目提供产品体验、前端实现、接口调用示例及相关解决方案文档。核心算法和模型权重涉及尚未完成的学术研究，当前阶段暂不对外公开。公开版本支持基于真实模型预计算结果的交互体验，实时推理功能通过授权的私有推理服务提供。

后续优先验证不同部署平台的数值一致性、完善无障碍操作，并在受控条件下开展人工复核研究。
