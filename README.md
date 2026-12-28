# hm-symbol

由于华为开发者联盟官网的图标资源非常不齐全，而 DevEco Studio 中甚至没有图标预览，因此有了这个网站。

纯 AI 编写，用于便捷查找 HM Symbol 中的图标，方便鸿蒙开发者使用。

## 别名机制

部分 HM Symbol 图标采用物理描述性命名（例如复制图标名为 `plus_square_on_square`）。你可以在 [`src/overrides.json`](src/overrides.json) 中为图标添加别名，运行 `pnpm extract-symbols` 后会合并到 [`public/symbols.json`](public/symbols.json) 中供 Fuse.js 搜索匹配：

```json
[
  {
    "name": "plus_square_on_square",
    "aliases": ["copy", "duplicate"]
  }
]
```

## 常用命令

- `pnpm dev`：启动本地开发服务器
- `pnpm build`：类型检查并构建静态站点
- `pnpm extract-symbols`：从上游 `symbol.json` 和 `src/overrides.json` 生成 `public/symbols.json`，并压缩生成 `public/HMSymbolVF.woff2`
- `pnpm sync-symbols`：检查上游 AtomGit 仓库的 `HMSymbolVF.ttf` 与 `symbol.json` 是否有更新，有更新时自动下载校验并重新生成（GitHub Action 定时自动执行）
