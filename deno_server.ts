// Deno Deploy 版本：与 server.js 完全相同的 REST 接口，直接调用 Supabase REST API
// 部署方式：Deno Deploy 新建项目 → 关联 GitHub 仓库 → 入口文件选 deno_server.ts
// 环境变量：SUPABASE_URL、SUPABASE_ANON_KEY

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const restBase = `${SUPABASE_URL}/rest/v1/tasks`;

function sbHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const html = await Deno.readTextFile(new URL("./public/index.html", import.meta.url));

async function handleApi(req: Request, url: URL): Promise<Response> {
  const path = url.pathname;

  if (path === "/api/health") {
    try {
      const r = await fetch(`${restBase}?select=id&limit=1`, { headers: sbHeaders() });
      return json({ ok: r.ok, db: r.ok ? "connected" : `http ${r.status}` });
    } catch (e) {
      return json({ ok: false, db: String(e) }, 200);
    }
  }

  if (path === "/api/tasks" && req.method === "GET") {
    const priority = url.searchParams.get("priority");
    let qs = "select=*&order=created_at.desc";
    if (priority && priority !== "全部" && priority !== "all") {
      qs += `&priority=eq.${encodeURIComponent(priority)}`;
    }
    const r = await fetch(`${restBase}?${qs}`, { headers: sbHeaders() });
    const body = await r.text();
    return new Response(body, {
      status: r.status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  if (path === "/api/tasks" && req.method === "POST") {
    const payload = await req.json().catch(() => null) as
      | { title?: string; priority?: string }
      | null;
    const title = (payload?.title ?? "").toString().trim();
    const priority = (payload?.priority ?? "中").toString();
    if (!title) return json({ error: "任务标题不能为空" }, 400);
    if (!["高", "中", "低"].includes(priority)) return json({ error: "优先级只能是 高/中/低" }, 400);
    const r = await fetch(restBase, {
      method: "POST",
      headers: sbHeaders({ Prefer: "return=representation" }),
      body: JSON.stringify({ title, priority, completed: false }),
    });
    const body = await r.text();
    return new Response(body, {
      status: r.status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const idMatch = path.match(/^\/api\/tasks\/(\d+)$/);
  if (idMatch) {
    const id = idMatch[1];
    if (req.method === "PATCH") {
      const payload = await req.json().catch(() => null) as { completed?: boolean } | null;
      if (typeof payload?.completed !== "boolean") {
        return json({ error: "缺少 completed 布尔字段" }, 400);
      }
      const r = await fetch(`${restBase}?id=eq.${id}`, {
        method: "PATCH",
        headers: sbHeaders({ Prefer: "return=representation" }),
        body: JSON.stringify({ completed: payload.completed }),
      });
      const body = await r.text();
      return new Response(body, {
        status: r.status,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    if (req.method === "DELETE") {
      const r = await fetch(`${restBase}?id=eq.${id}`, {
        method: "DELETE",
        headers: sbHeaders({ Prefer: "return=representation" }),
      });
      const body = await r.text();
      return new Response(body, {
        status: r.status,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    return json({ error: "方法不支持" }, 405);
  }

  return json({ error: "接口不存在" }, 404);
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/")) {
    try {
      return await handleApi(req, url);
    } catch (e) {
      return json({ error: "服务器错误：" + String(e) }, 500);
    }
  }
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
});
