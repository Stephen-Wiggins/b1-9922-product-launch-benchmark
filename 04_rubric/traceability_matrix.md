# 需求—实现—Rubric 双向溯源矩阵（#9922）

| 需求轮次 | 能力点 | 实现位置 | 验证条项 |
| :--- | :--- | :--- | :--- |
| Turn 1 | 炭黑顶栏 + 熔岩橙主 CTA + 4 路由 | `src/App.tsx`, `src/styles.css` | `V-01, V-02, V-12` |
| Turn 1 | 首页检索跳转 `?q=...` 与标签快捷跳转 | `src/App.tsx` (`/`) | `F-01, F-02` |
| Turn 1 | 12 项规格搜索/分类/档位及 URL 刷新持久化 | `src/App.tsx` (`/specs`), `modules.json` | `F-03, F-04, Q-02, Q-03` |
| Turn 1 | 模态详情 + 复制反馈 + 加入配置单 + 三路关闭 | `src/App.tsx` | `F-05, F-06, F-07` |
| Turn 2 | ROI 测算 + SVG 虚线基线 + 10 节点 + JSON 下载全字段核验 | `src/roi.ts`, `src/App.tsx` | `V-06, V-07, F-08, F-09, Q-04, Q-07` |
| Turn 2 | 3 档预售矩阵 (`Pro` 2px 边框) + 85 折切换 | `src/App.tsx` (`/reserve`), `editions.json` | `V-08, F-10, Q-05, Q-06` |
| Turn 3 | 空姓名/非法邮箱/非正数台数拦截 + `VF-2026-` 回执 | `src/App.tsx` (`submitReservation`) | `F-11, F-12` |
| Turn 3 | ZH/EN 持久化 + 打印隐藏导航 + 1440/390 零溢出 | `src/App.tsx`, `src/styles.css` | `V-09, V-10, V-11, F-13, F-14, Q-08, Q-09, Q-10` |
