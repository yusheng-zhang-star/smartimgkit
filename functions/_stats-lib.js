// SmartImgKit 轻量统计公共库（服务端专用，不下发浏览器）。
// 只依赖绑定的 R2 bucket（环境变量 ANALYTICS），不依赖任何业务密钥。
// 隐私口径：只存页面路径、来源域名、国家码、事件类型、时间；无 Cookie、无 IP。

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

// R2 bucket 绑定在 env.ANALYTICS；未绑定时返回 null，端点降级为 503。
export function getStore(env) {
  return env && env.ANALYTICS ? env.ANALYTICS : null;
}

// R2 的 get() 返回 R2ObjectBody，必须 .text() 才是内容；KV 返回字符串。
// 统一处理两种存储，避免读到对象后 JSON.parse 失败被 catch 吞掉。
export async function readText(store, key) {
  const v = await store.get(key);
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v;
  if (typeof v.text === 'function') return await v.text();
  return String(v);
}
