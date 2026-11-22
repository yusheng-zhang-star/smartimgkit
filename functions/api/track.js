/**
 * 轻量统计写入端点：只接收匿名事件，不写 Cookie、不收 IP。
 * 数据写入 R2 的 analytics/day:YYYY-MM-DD 分桶，与站点其他用途键隔离。
 * 隐私口径：路径（不含 query）、来源域名、国家码、事件类型、时间戳。
 */
import { json, getStore, readText } from '../_stats-lib.js';

const PREFIX = 'analytics/day:';            // 按 UTC 日期分桶，便于聚合与过期
const MAX_DAY_BYTES = 300000;               // 单日上限 ~300KB，防异常灌爆
export const STATS_TOKEN = 'sik-stats-2026-k7m2p9'; // 仅 /api/stats 读数口令，非用户密钥

export function dayKey(d = new Date()) {
  return PREFIX + d.toISOString().slice(0, 10);
}

function cleanStr(v, max) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

export async function onRequestPost({ request, env }) {
  const store = getStore(env);
  if (!store) return json({ ok: false, error: 'no_store' }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'bad_json' }, 400);
  }
  if (!body || typeof body !== 'object') return json({ ok: false }, 400);

  // 只接受白名单事件，杜绝把任意内容写进统计桶
  const event = ['view', 'tool', 'outbound'].includes(body.e) ? body.e : 'view';
  let ref = '';
  try { ref = new URL(cleanStr(body.r, 300)).hostname; } catch { /* 空来源正常 */ }
  const rec = {
    t: Date.now(),
    p: cleanStr(body.p, 200) || '/',
    r: ref,
    c: (request.cf && request.cf.country) || '',
    e: event,
  };

  const key = dayKey();
  let day = [];
  try {
    const raw = await readText(store, key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) day = parsed;
    }
  } catch { /* 读失败就当新的一天 */ }

  if (JSON.stringify(day).length > MAX_DAY_BYTES) return json({ ok: true, capped: true });
  day.push(rec);
  try {
    await store.put(key, JSON.stringify(day));
  } catch {
    return json({ ok: false, error: 'write_failed' }, 503);
  }
  return json({ ok: true });
}

export function onRequest() { return json({ ok: false }, 405); }
