# ============================================================
# 一键自检脚本：写入 .env 并验证 Supabase 读写是否通
# 用法（在 task-manager 目录下）：
#   .\setup.ps1 -Url "https://xxxx.supabase.co" -Key "eyJ..."
# ============================================================

param(
  [Parameter(Mandatory = $true)][string]$Url,
  [Parameter(Mandatory = $true)][string]$Key
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if ($Url -notmatch '^https://') { throw "URL 应该以 https:// 开头，当前是: $Url" }
if ($Key -notmatch '^eyJ') { throw "key 应该以 eyJ 开头，可能复制错了（不要用 service_role 密钥）" }

$envText = "SUPABASE_URL=$Url`nSUPABASE_ANON_KEY=$Key`n"
Set-Content -LiteralPath (Join-Path $root '.env') -Value $envText -Encoding UTF8 -NoNewline
Write-Host "1/3 已写入 .env" -ForegroundColor Green

# 直接用 HTTP 打 Supabase REST 接口，确认表存在且策略放行
$headers = @{
  apikey        = $Key
  Authorization = "Bearer $Key"
  'Content-Type' = 'application/json'
}

Write-Host "2/3 测试读取 tasks 表..." -ForegroundColor Cyan
try {
  $select = Invoke-RestMethod -Uri "$Url/rest/v1/tasks?select=id&limit=1" -Headers $headers -Method Get -TimeoutSec 15
  Write-Host "    读取 OK" -ForegroundColor Green
} catch {
  $msg = $_.Exception.Message
  if ($msg -match '404') {
    Write-Host "    X 表不存在：请先去 Supabase 的 SQL Editor 执行 supabase.sql" -ForegroundColor Red
  } elseif ($msg -match '401|403') {
    Write-Host "    X 权限被拒：RLS 策略没开，执行 supabase.sql 里的 policy 部分" -ForegroundColor Red
  } else {
    Write-Host "    X $msg" -ForegroundColor Red
  }
  exit 1
}

Write-Host "3/3 测试写入一条任务..." -ForegroundColor Cyan
$body = @{ title = '连通性测试（可删除）'; priority = 'low'; completed = $false } | ConvertTo-Json
try {
  $insert = Invoke-RestMethod -Uri "$Url/rest/v1/tasks" -Headers $headers -Method Post -Body $body -TimeoutSec 15
  $id = $insert.id
  Write-Host "    写入 OK，任务 id = $id" -ForegroundColor Green

  Invoke-RestMethod -Uri "$Url/rest/v1/tasks?id=eq.$id" -Headers $headers -Method Delete -TimeoutSec 15 | Out-Null
  Write-Host "    已清理测试数据" -ForegroundColor Green
  Write-Host "`n全部通过：现在执行 npm start，打开 http://localhost:3000" -ForegroundColor Green
} catch {
  Write-Host "    X 写入失败：$($_.Exception.Message)" -ForegroundColor Red
  Write-Host "    多半是 RLS 策略缺少 insert 权限，执行 supabase.sql 里的 policy 部分" -ForegroundColor Yellow
  exit 1
}
