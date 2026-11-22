/**
 * 统计聚合读取：GET /api/stats?token=...&days=30
 * 只返回聚合数，不返回单条事件、IP 或身份信息。
 * token 是固定读数口令（非用户密钥），防止公开页面被随意翻看。
 */
import { json, getStore, readText } from '../_stats-lib.js';
import { STATS_TOKEN, dayKey } from './track.js';

function addDays(date, n) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (url.searchParams.get('token') !== STATS_TOKEN) return json({ ok: false }, 404);

  const store = getStore(env);
  if (!store) return json({ ok: false, error: 'no_store' }, 503);

  const days = Math.min(90, Math.max(1, Number(url.searchParams.get('days')) || 30));
  const today = new Date();
  const byDay = {}, byPath = {}, byRef = {}, byEvent = {}, byCountry = {};
  let total = 0, firstTs = 0, lastTs = 0;

  for (let i = 0; i < days; i++) {
    const key = dayKey(addDays(today, -i));
    let events = [];
    try {
      const raw = await readText(store, key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) events = parsed;
      }
    } catch { /* 缺某天数据属正常 */ }
    if (!events.length) continue;

    byDay[key.slice('analytics/day:'.length)] = events.length;
    for (const ev of events) {
      total++;
      if (ev.t && (!firstTs || ev.t < firstTs)) firstTs = ev.t;
      if (ev.t && ev.t > lastTs) lastTs = ev.t;
      byPath[ev.p || '/'] = (byPath[ev.p || '/'] || 0) + 1;
      byEvent[ev.e || 'view'] = (byEvent[ev.e || 'view'] || 0) + 1;
      if (ev.r) byRef[ev.r] = (byRef[ev.r] || 0) + 1;
      if (ev.c) byCountry[ev.c] = (byCountry[ev.c] || 0) + 1;
    }
  }

  // 保留期与隐私披露一致：最多 30 天。读统计时顺手清掉 31–60 天前的分桶。
  for (let i = 31; i <= 60; i++) {
    try { await store.delete(dayKey(addDays(today, -i))); } catch { /* 清理失败不影响读数 */ }
  }

  const top = obj => Object.entries(obj)
    .sort((a, b) => b[1] - a[1]).slice(0, 20)
    .map(([k, v]) => ({ key: k, count: v }));

  return json({
    ok: true,
    days,
    total,
    since: firstTs ? new Date(firstTs).toISOString() : null,
    last: lastTs ? new Date(lastTs).toISOString() : null,
    byDay,
    topPaths: top(byPath),
    topReferrers: top(byRef),
    events: byEvent,
    countries: top(byCountry),
  });
}

export function onRequest() { return json({ ok: false }, 405); }
