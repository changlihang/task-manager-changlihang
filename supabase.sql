-- ============================================================
-- 智能任务管理系统 · Supabase 建表 SQL
-- 用法：打开 Supabase 项目 → 左侧 SQL Editor → New query
--      把下面全部内容粘进去 → Run
-- 成功标志：提示 "Success. No rows returned"
-- 之后左侧 Table Editor 里能看到 tasks 表
-- ============================================================

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text        not null,
  priority    text        not null default 'mid'
              check (priority in ('high', 'mid', 'low')),
  completed   boolean     not null default false,
  created_at  timestamptz not null default now()
);

-- 按创建时间倒序查询时用到的索引
create index if not exists tasks_created_at_idx on public.tasks (created_at desc);
create index if not exists tasks_priority_idx   on public.tasks (priority);

-- ------------------------------------------------------------
-- 行级安全（RLS）：课堂项目允许匿名读写
-- 正式项目应该接入登录（Supabase Auth），把策略收紧到 auth.uid()
-- ------------------------------------------------------------
alter table public.tasks enable row level security;

drop policy if exists "tasks_open_access" on public.tasks;

create policy "tasks_open_access"
  on public.tasks
  for all
  to anon, authenticated
  using (true)
  with check (true);

-- ------------------------------------------------------------
-- 表级权限（新版 Supabase 必须显式授权，否则会报
-- "permission denied for table tasks"，页面读写全失败）
-- ------------------------------------------------------------
grant select, insert, update, delete on table public.tasks to anon, authenticated;
