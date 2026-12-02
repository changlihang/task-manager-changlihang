# 智能任务管理系统（Node.js + Express + Supabase）

一个真正“存数据”的云端任务管理系统：Express 提供 API 接口，Supabase 存数据，浏览器页面操作，部署到 Vercel 后不同设备访问同一份数据。

## 一、项目结构

```
task-manager/
├── server.js          # Node.js + Express 服务器（API + 托管页面）
├── package.json       # 依赖清单
├── supabase.sql       # 建表 + RLS 策略 SQL（去 Supabase 里执行）
├── vercel.json        # Vercel 部署配置
├── .env.example       # 密钥模板（复制成 .env 使用）
├── .gitignore         # 排除 node_modules 和 .env
└── public/
    └── index.html     # 前端页面（浏览器里看到的）
```

## 二、数据库表结构（tasks）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | uuid | 主键，自动生成 |
| title | text | 任务标题，非空 |
| priority | text | high / mid / low，带 check 约束 |
| completed | boolean | 是否完成，默认 false |
| created_at | timestamptz | 创建时间，默认 now() |

## 三、API 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/tasks?priority=all\|high\|mid\|low` | 查任务，按创建时间倒序 |
| POST | `/api/tasks` | 新增，body `{ title, priority }` |
| PATCH | `/api/tasks/:id` | 改完成状态，body `{ completed: true/false }` |
| DELETE | `/api/tasks/:id` | 删除 |
| GET | `/api/health` | 健康检查，`db:true` 表示密钥已配置 |

## 四、本地跑起来

```powershell
cd task-manager
npm install
Copy-Item .env.example .env    # 然后打开 .env 填入两个值
npm start                      # 浏览器打开 http://localhost:3000
```

`.env` 内容（把两行换成自己的）：

```
SUPABASE_URL=https://你的项目编号.supabase.co
SUPABASE_ANON_KEY=eyJ开头的anon public key
```

Supabase 里怎么拿这两个值：

1. Supabase 控制台 → 左侧齿轮 **Project Settings** → **API**；
2. 复制 **Project URL**；
3. 复制 **Project API keys** 里的 **anon / public**（eyJ 开头的一长串）；
4. 注意 `service_role` 密钥绝对不能放前端/代码里，只用 anon。

## 五、建表（关键一步）

Supabase 控制台 → 左侧 **SQL Editor** → **New query** → 粘贴 `supabase.sql` 全部内容 → **Run**。

看到 `Success. No rows returned` 就成功了，去左侧 **Table Editor** 确认 `tasks` 表存在。

> SQL 里包含 `enable row level security` 和一条允许 anon 读写的策略。若只建表不开策略，页面会报 `row-level security` 错误。

## 六、部署 Vercel

1. GitHub 新建空仓库（Public，不要勾 Add README）；
2. 本地推送代码：
   ```powershell
   git init
   git add .
   git commit -m "feat: 智能任务管理系统（Node.js + Supabase）"
   git branch -M main
   git remote add origin https://github.com/你的用户名/仓库名.git
   git push -u origin main
   ```
3. Vercel → **Add New** → **Project** → 导入该仓库；
4. **Framework Preset 选 Other**（不要选 Next.js）；
5. 展开 **Environment Variables**，添加两条：
   - `SUPABASE_URL` = 你的 Project URL
   - `SUPABASE_ANON_KEY` = 你的 anon key
6. **Deploy**，约 1–2 分钟，拿到 `https://xxx.vercel.app`。

## 七、常见报错对照

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 页面能开，列表报“服务器还没连上数据库” | 环境变量没配 | 本地查 `.env`，线上查 Vercel Environment Variables，改完要 Redeploy |
| 报 `relation "tasks" does not exist` | 没建表 | 去 SQL Editor 执行 `supabase.sql` |
| 报 `row-level security` / 权限不足 | RLS 开了但没策略 | 执行 `supabase.sql` 里的 policy 部分 |
| 报 `permission denied for table tasks` | 新版 Supabase 未给 anon 表级授权 | 执行 `supabase.sql` 末尾的 `grant select, insert, update, delete ...` |
| 报 `Invalid API key` | key 复制不全或用了错误类型 | 重新复制 anon public key |
| Vercel 打开 404 / 报错 | vercel.json 路由或密钥问题 | 看 Vercel → Deployments → Functions 日志，把报错贴回来 |
| 线上能读不能写 | 策略只给了 select | 用 `for all` 的完整策略 |

## 八、验收与提交

提交内容：Vercel 网址 + GitHub 仓库地址 + 一句心得。

心得可以写这几层（自己按实际改）：

- 向 AI 提问了几次：第一次要全套代码，后面追加“建表 SQL”“密钥填哪”“线上报错修复”共 N 次；
- 改过的提示词：第一版只说“做个任务管理”，第二版按“功能逐条列 + 界面说具体（倒序、删除线）”重写，返工明显变少；
- 踩过的坑：比如忘了开 RLS 策略导致 403，或 Vercel 没配环境变量导致 500。

## 九、拓展挑战（附录 A）

- **环境变量**：本项目已经默认从环境变量读取密钥，密钥不进代码库（`.env` 已加进 `.gitignore`）；
- **美化**：页面已内置深色模式切换、总任务/已完成/完成率统计；
- **账号系统**：下一步可接 Supabase Auth，把 `tasks` 表加 `user_id` 列，策略改成 `using (auth.uid() = user_id)`，实现“登录后只看自己的任务”。
