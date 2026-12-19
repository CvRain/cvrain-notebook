# 多题库刷题与模拟考试系统（NestJS + React + SQLite）

本系统采用 **NestJS + React (Vite + TypeScript) + SQLite** 一体化单项目架构，现包含两套相互独立的题库：

| 题库 | 内容 | 题量 |
| --- | --- | --- |
| 湖南农业大学考研题库 | 341 农业知识综合三、842 信息化概论，含 55 套练习/模拟卷、628 张术语闪卡、46 套知识地图与 25 份历年真题 | 1,477 |
| 信息系统适配验证师（三级） | 源工作簿导入，按 9 个能力模块组织，支持按范围、题型和题量智能组卷 | 1,200（单选 600 / 判断 300 / 多选 300） |

两套题库共享 SQLite 记录体系，但科目、练习进度、智能组卷和模考记录均按题库独立统计。系统会保存每次交卷的整卷作答、得分、用时和逐题结果，可在「模拟卷复盘」中查看答案、定位错题并重新组卷。

所有刷题记录、错题本、收藏、个人笔记、闪卡掌握度与作答流水均实时写入本地 SQLite 文件 `data/study_progress.db`，**无论用 `localhost`、`127.0.0.1`、`0.0.0.0`、局域网手机/平板，还是更换 Chrome / Edge / Firefox，数据 100% 同步**。

---

## 一、快速启动（日常刷题）

在仓库根目录执行：

```bash
./考研刷题系统/start.sh
```

默认监听 `0.0.0.0:8765`（可传端口参数如 `./考研刷题系统/start.sh 9000`）：
- 本机访问：`http://localhost:8765`
- 同局域网手机/平板：访问终端输出的 `http://<局域网IP>:8765`

> **旧版记录无痛迁移**：如果你之前在 `http://localhost:8765` 上用旧版刷过题，升级后第一次用同一浏览器访问 `http://localhost:8765` 时，顶部会自动弹出提示条，点击 **「一键合并导入 SQLite」** 即可把旧记录全部导入数据库，一题不丢。

---

## 二、开发模式（后续扩展新功能）

```bash
cd 考研刷题系统
pnpm dev          # 同时启动 NestJS 后端 (:8765) + Vite React 热更新前端 (:5173)
pnpm build        # 编译 NestJS 后端 (dist/server) + React 前端 (dist/public)
pnpm start        # 启动生产一体化服务（NestJS 托管 API + React 静态产物）
```

---

## 三、项目结构

```text
考研刷题系统/
├── package.json              # 统一管理 NestJS 后端与 React 前端依赖
├── tsconfig.json             # NestJS TypeScript 配置
├── vite.config.ts            # Vite 配置（开发代理 /api -> :8765，构建至 dist/public）
├── build_bank.py             # 解析仓库 .tex 试卷与真题 -> data/bank_data.json
├── start.sh                  # 一键构建并启动服务
├── data/
│   ├── bank_data.json        # 2,677 题 + 628 术语 + 46 知识地图 + 25 历年真题
│   ├── imported_banks.json   # 独立 xlsx 题库登记表
│   ├── sources/              # 独立题库源工作簿
│   └── study_progress.db     # SQLite 持久化数据库（WAL 模式，自动创建）
├── import_xlsx_bank.py       # 分层 xlsx 理论题库解析与导入器
├── src/                      # NestJS 后端源码
│   ├── main.ts               # 启动服务 & 托管编译后的 React SPA
│   ├── app.module.ts
│   ├── database/             # node:sqlite 连接、WAL 模式、表结构初始化
│   ├── bank/                 # /api/bank 题库接口与热重载
│   └── progress/             # /api/progress 做题记录/错题本/收藏/笔记/闪卡/导入导出
└── web/                      # React + TypeScript 前端源码
    ├── index.html
    └── src/
        ├── App.tsx           # 路由、SQLite 同步、旧版 localStorage 自动迁移检测
        ├── api.ts            # 强类型 REST API 客户端
        └── components/       # 各功能视图组件（总览/分章/自由组题/模考/错题/闪卡/知识地图/真题）
```

---

## 四、SQLite 数据表设计（`data/study_progress.db`）

| 表名 | 用途 |
| --- | --- |
| `question_records` | 每道题的最新掌握状态、作答次数、错题次数与最后作答时间 |
| `attempt_logs` | 完整作答历史流水（题号、结果、模式、用户答案、时间），便于后续扩展遗忘曲线/统计图表 |
| `wrong_book` | 当前待消灭错题本 |
| `bookmarks` | 收藏夹 |
| `notes` | 每道题的个人记忆笔记 |
| `flashcard_records` | 必背术语闪卡熟练度与复习次数 |
| `daily_stats` | 每日刷题数统计 |
| `app_kv` | 上次刷题进度 (`lastSession`) 等应用配置 |
| `mock_attempts` | 已交卷模拟卷的题号、逐题作答、得分、用时与时间 |

---

## 五、更新题库

如果修改或新增了仓库里的 `.tex` 练习册/模拟卷，执行：

```bash
python3 考研刷题系统/build_bank.py
```

然后在页面左下角「⚙️ 数据管理 → 重载题库」即可无需重启服务热加载最新题目。

### 新增一套 xlsx 独立题库

支持表头为「试题编码 / 试题 / 分数」，且以 `单选题`、`判断题`、`多选题` 分节的理论题库。新增步骤：

1. 将工作簿放入 `data/sources/`。
2. 在 `data/imported_banks.json` 中增加一条 `bank`、`subject`、`source` 与 ID 前缀配置。
3. 运行 `python3 build_bank.py`，再在页面「数据管理 → 重载题库」。

导入器会校验题型分块、选项数量和答案标记；缺选项、答案不在选项内或分块不完整时会直接报错，不会静默生成残缺题目。
