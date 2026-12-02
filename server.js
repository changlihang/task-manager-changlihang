// ============================================================
// 智能任务管理系统 —— 后端（Node.js + Express + Supabase）
// ============================================================

require('dotenv').config();

const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;

// ------------------------------------------------------------
// 【密钥填写位置 ①】本地开发：在项目根目录新建 .env 文件，写入：
//   SUPABASE_URL=https://你的项目编号.supabase.co
//   SUPABASE_ANON_KEY=eyJ开头的anon public key
// 部署 Vercel 时：Project Settings → Environment Variables 里
//   添加同名的 SUPABASE_URL / SUPABASE_ANON_KEY 两个变量即可
// ------------------------------------------------------------
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY || '').trim();

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn('⚠️  未检测到 SUPABASE_URL / SUPABASE_ANON_KEY，接口会返回 500。请先配置 .env 或环境变量。');
}

const supabase = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_ANON_KEY || 'invalid', {
  auth: { persistSession: false, autoRefreshToken: false }
});

const PRIORITIES = ['high', 'mid', 'low'];
const MAX_TITLE = 120;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------------- 工具函数 ----------------
function normalizeTitle(value) {
  if (typeof value !== 'string') return null;
  const title = value.trim().replace(/\s+/g, ' ');
  if (!title) return null;
  return title.slice(0, MAX_TITLE);
}

function normalizePriority(value) {
  if (value === undefined || value === null || value === '') return 'mid';
  const p = String(value).toLowerCase();
  return PRIORITIES.includes(p) ? p : null;
}

function notConfigured(res) {
  return res.status(500).json({
    error: '服务器还没连上数据库：请先配置 SUPABASE_URL 和 SUPABASE_ANON_KEY。'
  });
}

// ---------------- API ----------------

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ ok: true, db: Boolean(SUPABASE_URL && SUPABASE_ANON_KEY) });
});

// 查询任务：GET /api/tasks?priority=all|high|mid|low
app.get('/api/tasks', async (req, res, next) => {
  try {
    const priority = req.query.priority;
    if (priority && priority !== 'all' && !PRIORITIES.includes(priority)) {
      return res.status(400).json({ error: 'priority 只能是 all / high / mid / low' });
    }

    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return notConfigured(res);

    let query = supabase
      .from('tasks')
      .select('id, title, priority, completed, created_at')
      .order('created_at', { ascending: false });

    if (priority && priority !== 'all') {
      query = query.eq('priority', priority);
    }

    const { data, error } = await query;
    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    next(err);
  }
});

// 新增任务：POST /api/tasks  body: { title, priority }
app.post('/api/tasks', async (req, res, next) => {
  try {
    const title = normalizeTitle(req.body?.title);
    const priority = normalizePriority(req.body?.priority);

    if (!title) return res.status(400).json({ error: '任务标题不能为空' });
    if (!priority) return res.status(400).json({ error: '优先级只能是 high / mid / low' });

    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return notConfigured(res);

    const { data, error } = await supabase
      .from('tasks')
      .insert([{ title, priority, completed: false }])
      .select('id, title, priority, completed, created_at')
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    next(err);
  }
});

// 切换完成状态：PATCH /api/tasks/:id  body: { completed: true/false }
app.patch('/api/tasks/:id', async (req, res, next) => {
  try {
    if (typeof req.body?.completed !== 'boolean') {
      return res.status(400).json({ error: 'completed 必须是布尔值 true 或 false' });
    }

    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return notConfigured(res);

    const { data, error } = await supabase
      .from('tasks')
      .update({ completed: req.body.completed })
      .eq('id', req.params.id)
      .select('id, title, priority, completed, created_at')
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: '任务不存在或已被删除' });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// 删除任务：DELETE /api/tasks/:id
app.delete('/api/tasks/:id', async (req, res, next) => {
  try {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return notConfigured(res);

    const { error, count } = await supabase
      .from('tasks')
      .delete({ count: 'exact' })
      .eq('id', req.params.id);

    if (error) throw error;
    if (count === 0) return res.status(404).json({ error: '任务不存在或已被删除' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// 兜底：非接口路径都返回前端页面（适配 Vercel 直接访问根路径）
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: '接口不存在' });
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ---------------- 统一错误处理 ----------------
app.use((err, req, res, next) => {
  console.error('[API ERROR]', err?.message || err);
  const raw = String(err?.message || '');

  let hint = '服务器内部错误，请稍后重试';
  if (/row-level security|RLS|permission denied/i.test(raw)) {
    hint = '数据库权限不足：请在 Supabase 的 SQL Editor 执行建表与 RLS 策略 SQL（见 README）。';
  } else if (/relation .* does not exist|Could not find the table/i.test(raw)) {
    hint = '数据表 tasks 不存在：请先在 Supabase 的 SQL Editor 执行建表 SQL。';
  } else if (/Invalid API key|JWT|apikey/i.test(raw)) {
    hint = 'Supabase 密钥不正确：请检查 SUPABASE_URL 与 SUPABASE_ANON_KEY。';
  }

  res.status(500).json({ error: hint, detail: raw });
});

// 本地直接运行；Vercel 环境由平台接管，不要 listen
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`✅ 任务管理系统已启动： http://localhost:${PORT}`);
  });
}

module.exports = app;
