# 授权接入

先用 GET /api/health 核对进程，再用 GET /api/ready 核对模型，GET /api/version 确认产品版本。仅连接可信 HTTPS 入口或本机回环。授权码由演示人单独提供。禁止将凭据提交到代码库。

向 POST /api/v1/compare 提交 multipart/form-data。image_a 和 image_b 各一张静态 JPEG 或 PNG，单图不超过 5 MiB、1600 万像素。description 为 1 到 500 字共同描述。查看[真实历史响应](../frontend/example.json)。

```sh
# Bash，避免把真实凭据写进命令历史
read -rp "Origin: " origin
read -rsp "Invite: " invite
printf 'Authorization: Bearer %s\n' "$invite" | curl --fail-with-body -H @- \
  -F image_a=@frontend/images/CS01a.jpg -F image_b=@frontend/images/CS01b.jpg \
  -F 'description=The first light of dawn behind a rocky mountain range.' "$origin/api/v1/compare"
unset invite
```

winner 是 A、B 或 tie，score_a/b 是原始分，probability_a/b 是本图对偏好概率。inference_ms 只计模型调用。request_id 用于关联维护记录。图对分数不能用于跨场景排序。

私有端 POST /api/v1/batch 按组重复相同字段 1–3 次。返回 202 与 task_id。GET /api/v1/tasks/{task_id} 获取 status（queued、running、done）、total、success、failed、results。index 从 1 开始，失败组含 code。完成后查询串加 format=csv 或 format=xlsx 导出。任务在约 15 分钟内查询，进程重启后失效。详情见 [SDK](../sdk/colorsense.py) 和 [模拟联调](../examples/store.py)。

失败响应含 code、detail、request_id。400 检查字段或图像，401 更新访问码，403 检查来源，404 核对任务，413 缩小图像，415 改用表单，429 等待限额重置，500、503、504 提交编号给维护人。仅对幂等查询有限次退避重试。代理层报错时可能没有应用编号。
