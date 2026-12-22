# B1-9922 · VoltForge VF-X1 Pro 产品发布页基准仓（网站开发 · 产品发布页 · 困难）

本仓库为 Visual Coding 任务 `#9922` 的完整标准四件套基准实现，全部采用 100% 虚构合成硬件品牌 **VoltForge Studio (`voltforge.exam`)** 数据与原创矢量图形资产。

## 目录结构

- `01_prompt/prompt_evolution.md`：三轮递进式发布页开发需求（核心英雄区、参数探索、选配器、预售矩阵与合规）
- `02_assets/`：设计令牌、`PROVENANCE_AND_LICENSE.md`、6 个原创 SVG 矢量工程图与 3 份结构化合成 JSON 数据
- `03_reference_solution/`：React 19 + TypeScript + Vite 6 可独立运行发布页参考实现（4 路由 + 双语 + JSON 下载 + 预售校验）
- `04_rubric/`：`RUBRIC.md`、`rubric.json`、`traceability_matrix.md` 与 `evaluate.mjs`（36 项全实测脚本）
- `docs/screenshots/`：自动化渲染核验截图（桌面 `1440px` 与移动端 `390px`）

## 本地运行与验收

```bash
cd 03_reference_solution
npm ci
npm run typecheck
npm run build
cd ..
node 04_rubric/evaluate.mjs
```
