# Komari Next Plus

A clean, minimal theme for [Komari Monitor](https://github.com/komari-monitor/komari).

基于 [tonyliuzj/komari-next](https://github.com/tonyliuzj/komari-next) 的简约外观，并参考 [WAOR/Komari-Theme-SAO](https://github.com/WAOR/Komari-Theme-SAO) 补充了更实用的数据展示与交互细节。

![预览](./preview.png)

## 主要特性

- **硬件规格一目了然**：CPU 圆环下显示核心数，内存 / 磁盘显示「已用 / 总量」（如 `24.7 / 64 GB`）；悬停或轻点圆环可查看 CPU 型号、负载、Swap 与剩余磁盘空间。
- **24h 延迟 / 丢包历史条**：五档跨国友好配色（欧美日常 200ms 不再整条飘红），悬停或轻点色块查看该时段详情；多个 Ping 任务时可在卡片上切换「全部 / 电信 / 联通 / 移动」等线路。
- **一键防窥**：顶栏眼睛按钮临时隐藏所有价格与到期信息，方便截图分享（仅当前标签页有效，关闭后自动恢复）。
- **节点排序**：默认权重、运行时长、实时网速、累计流量、剩余到期、月均价格、名称；实时类排序每 30 秒刷新一次，卡片不会频繁跳动。
- **配色方案**：默认、云雾抹茶、极光青、暖金、海洋、日落、森林、午夜、玫瑰，均支持深浅色模式。
- 保留 komari-next 的卡片布局、图表样式、背景图 / 毛玻璃、地图、剩余价值计算器等全部功能。

## 安装

1. 在 [Releases](https://github.com/AtomBoyC/komari-theme-next-plus/releases) 下载最新的 `komari-theme-next-plus-v*.zip`。
2. Komari 管理后台 → 主题管理 → 上传主题，选择该 zip 并设为当前主题。

## 开发与构建

需要 Node.js 22+。

```bash
npm install
npm run dev        # 本地开发，需在 .env.local 中设置 NEXT_PUBLIC_API_TARGET 指向 Komari 后端
npm run typecheck  # 类型检查
npm run package    # 构建静态站点并打包为 komari-theme-next-plus-v<版本>.zip
```

发布新版本时，修改 `komari-theme.json` 中的 `version`，然后在 GitHub 创建 Release，Actions 会自动构建并把 zip 附加到 Release。

## 致谢与许可

- [tonyliuzj/komari-next](https://github.com/tonyliuzj/komari-next)（MIT）— 本主题的基础代码
- [WAOR/Komari-Theme-SAO](https://github.com/WAOR/Komari-Theme-SAO)（MIT）— 交互与数据展示设计参考

本项目以 [MIT License](./LICENSE) 发布，并保留原作者的版权声明。
