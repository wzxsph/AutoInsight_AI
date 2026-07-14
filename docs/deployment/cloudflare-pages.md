# Cloudflare Pages 部署

公开体验使用 `app/` 作为静态资源目录，`functions/api/` 提供确定性 Mock 分析接口。部署环境不需要、也不应配置任何 LLM API Key。

部署前先执行：

```bash
npm run check:release
```

## 首次创建

```bash
npm run build:public
npx wrangler pages project create autoinsight-ai --production-branch main
npx wrangler pages deploy --project-name autoinsight-ai --branch main
```

## 后续更新

```bash
npm run build:public
npx wrangler pages deploy --project-name autoinsight-ai --branch main
```

`build:public` 只从 `app/` 复制公开运行所需文件，并强制排除本地 `app/assets/open-data/`。不要绕过该步骤直接部署工作区中的 `app/`。

## 上线检查

```bash
curl https://autoinsight-ai.pages.dev/api/status
```

响应必须满足：

- `mode` 为 `mock`；
- `transport` 为 `deterministic`；
- 不包含 API Key、内部路径或开放数据文件；
- 无效问题返回 4xx 与明确错误，不生成分析结论。

随后在 1440×900 和 1920×1080 视口各走通一次“选 Case → 运行 Mock → 人工决策 → 任务包”。
