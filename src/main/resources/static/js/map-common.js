// Shuttle 管理端地图页公共库：map.html（线路描图）/ stops.html（站点维护）共用。
// 依赖：Leaflet 1.9.4 须先于本文件加载；页面须包含 <div id="toast"></div> 元素与对应 .show/.err 样式。

const $ = id => document.getElementById(id);

// XSS 转义：站名等用户输入拼 HTML 前必须经过 esc()（toast 用 textContent 无需转义）
function esc(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ==========================================================================
// 认证辅助（JWT 无状态会话）。token 与当前用户缓存在 localStorage，所有页面共享。
// ==========================================================================
const AUTH_TOKEN_KEY = 'shuttle.auth.token';
const AUTH_USER_KEY = 'shuttle.auth.user';

function getToken() {
    try { return localStorage.getItem(AUTH_TOKEN_KEY) || ''; } catch (e) { return ''; }
}
function setAuth(token, user) {
    try {
        localStorage.setItem(AUTH_TOKEN_KEY, token);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user || null));
    } catch (e) { /* ignore */ }
}
function clearAuth() {
    try {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(AUTH_USER_KEY);
    } catch (e) { /* ignore */ }
}
function getAuthUser() {
    try { return JSON.parse(localStorage.getItem(AUTH_USER_KEY) || 'null'); } catch (e) { return null; }
}
function isLoggedIn() {
    return !!getToken();
}
// 跳转登录页（携带当前地址，登录后原路返回）
function gotoLogin() {
    if (location.pathname === '/login.html') return;
    const back = encodeURIComponent(location.pathname + location.search);
    location.href = '/login.html?redirect=' + back;
}

// REST 封装：非 2xx 抛错（优先取 body.message）；204/空响应体返回 null（如 DELETE 形状）。
// 自动携带 Authorization: Bearer <token>。
// 401 = 登录失效 → 清凭据并跳登录页；403 = 已登录但无权限 → 保留登录态、仅抛错提示。
async function api(url, options) {
    options = options || {};
    const headers = Object.assign({}, options.headers || {});
    const token = getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;
    const resp = await fetch(url, Object.assign({}, options, { headers }));
    if (resp.status === 401) {
        clearAuth();
        gotoLogin();
        throw new Error('登录已失效，请重新登录');
    }
    if (!resp.ok) {
        let detail = 'HTTP ' + resp.status;
        try { const body = await resp.json(); if (body && body.message) detail = body.message; } catch (e) { /* ignore */ }
        throw new Error(detail);
    }
    if (resp.status === 204) return null;
    const text = await resp.text();
    return text ? JSON.parse(text) : null;
}

// ==========================================================================
// 权限判定：批量向后端查询当前用户对「资源 + 动作」的授权结果并缓存。
// 服务端 ABAC（jCasbin）是唯一权威，前端只据此做菜单过滤 / 按钮显隐。
// 约定：凡依赖权限的渲染（菜单过滤、操作列按钮、data-perm 按钮），
// 必须先 await loadPermissions / loadWritePerms / applyPermUI 把所需权限载入缓存，
// 否则 can() 对未知项按「放行」处理（后端仍有 403 兜底）。
// ==========================================================================
const _permCache = new Map();          // "resource\u0000action" -> boolean

// 批量查询授权结果（去重）。失败时降级为「全部放行」，绝不阻塞业务页面渲染，
// 真正越权操作仍由后端 403 兜底。
async function loadPermissions(checks) {
    checks = checks || [];
    const uniq = [];
    const seen = new Set();
    checks.forEach(c => {
        const k = c.resource + '\u0000' + c.action;
        if (!seen.has(k)) { seen.add(k); uniq.push({ resource: c.resource, action: c.action }); }
    });
    if (!uniq.length) return;
    try {
        const resp = await api('/api/auth/check', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ checks: uniq })
        });
        (resp.results || []).forEach(r => _permCache.set(r.resource + '\u0000' + r.action, !!r.allowed));
    } catch (e) {
        // 忽略：查询失败按「可见」处理，后端仍有兜底
    }
}

// 便捷：预载某资源的写权限（POST/PUT/DELETE），供列表页在渲染操作列前调用。
async function loadWritePerms(resource) {
    await loadPermissions(['POST', 'PUT', 'DELETE'].map(a => ({ resource, action: a })));
}

// 同步判定当前用户是否可对资源执行动作。未知（未预载）→ 放行（后端仍有兜底）。
function can(resource, action) {
    return _permCache.get(resource + '\u0000' + action) !== false;
}

// 扫描 [data-perm]（值格式 "METHOD /path"，如 "POST /api/vehicles"）：
// 先按声明预载权限，再隐藏无权限的元素。
async function applyPermUI(root) {
    root = root || document;
    const els = [...root.querySelectorAll('[data-perm]')];
    const checks = [];
    els.forEach(el => {
        const p = (el.getAttribute('data-perm') || '').trim().split(/\s+/);
        if (p.length >= 2) checks.push({ resource: p[1], action: p[0] });
    });
    await loadPermissions(checks);
    els.forEach(el => {
        const p = (el.getAttribute('data-perm') || '').trim().split(/\s+/);
        if (p.length >= 2 && !can(p[1], p[0])) el.style.display = 'none';
    });
}

// 顶部浮动提示
function toast(msg, isErr) {
    const t = $('toast');
    t.textContent = msg;
    t.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.className = '', 2600);
}

// 创建地图。WGS-84 数据 + 无偏移底图（勿换高德/百度 GCJ-02 底图）。
// 2026-09-23 起 CARTO 底图要求免费 API key：无 key 请求返回 "API KEY REQUIRED" 水印瓦片
// （HTTP 200 正常图，不触发 tileerror，前端无法识别过滤）。如需恢复简洁/细节底图：
// 到 https://carto.com/basemaps/apikey 申请免费 key（邮箱直达，非商用 5M 请求/月），
// 将 YOUR_CARTO_KEY 替换为实际 key 后取消下方注释，并把图层加回 basemaps。
// const cartoKey = 'YOUR_CARTO_KEY';
// const cartoLayers = {
//     '简洁底图': L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=' + cartoKey, {
//         maxZoom: 20, subdomains: 'abcd', attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
//     }),
//     '细节底图': L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=' + cartoKey, {
//         maxZoom: 20, subdomains: 'abcd', attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
//     })
// };
// 默认 OSM 标准底图：无 key 要求，内部低流量使用符合 OSM 瓦片政策（代价：natural=peak 山峰 ▲ 图标仍在）
// 默认视野：北京。站点列表为空或全部为 (0,0) 占位（Excel 导入未定位站）时兜底。
// 注意：center/zoom 可被服务端配置覆盖（见下方地图配置应用逻辑，换城市部署时随 app.map.* 走）。
const MAP_DEFAULT_VIEW = { center: [39.9042, 116.4074], zoom: 11 };

// 用服务端下发的地图配置覆盖默认视野（/api/app-config 的 mapCenterLat/mapCenterLon/mapZoom）。
// 覆盖后：createMap 初始视野与 geocode 的地名搜索偏好（bias）一并跟随。
function applyMapConfig(centerLat, centerLon, zoom) {
    const lat = parseFloat(centerLat), lon = parseFloat(centerLon), z = parseInt(zoom, 10);
    if (isFinite(lat) && isFinite(lon)) MAP_DEFAULT_VIEW.center = [lat, lon];
    if (isFinite(z) && z > 0) MAP_DEFAULT_VIEW.zoom = z;
}

// 地图配置应用：localStorage 同步恢复（createMap 之前生效，保证初始视野正确）+
// 异步拉取 /api/app-config 刷新（当前页的 geocode 偏好用最新值，并写缓存供下次访问同步生效）。
// 放在 map-common.js 内自动执行，各地图页无需任何改动。
(function () {
    try {
        const saved = localStorage.getItem('shuttle.map-config');
        if (saved) {
            const c = JSON.parse(saved);
            applyMapConfig(c.mapCenterLat, c.mapCenterLon, c.mapZoom);
        }
    } catch (e) { /* 缓存损坏时用内置默认值 */ }
    fetch('/api/app-config').then(r => r.ok ? r.json() : null).then(cfg => {
        if (cfg && cfg.mapCenterLat != null && cfg.mapCenterLon != null) {
            try { localStorage.setItem('shuttle.map-config', JSON.stringify(cfg)); } catch (e) { /* ignore */ }
            applyMapConfig(cfg.mapCenterLat, cfg.mapCenterLon, cfg.mapZoom);
        }
    }).catch(() => { /* 配置接口不可用时静默用默认值 */ });
})();

// 坐标有效性解析：非有限数字或 (0,0) 占位均视为"无坐标"→ 返回 null；有效 → [lat, lng]。
// 消费约定：凡是拿站点坐标上图（marker/fitBounds/画线接入）前必须过此函数，
// 避免占位站把视野拉到赤道 (0,0) 或画出无效几何。
function parseLatLng(lat, lng) {
    const a = parseFloat(lat), b = parseFloat(lng);
    if (!isFinite(a) || !isFinite(b) || (a === 0 && b === 0)) return null;
    return [a, b];
}

function createMap(elementId, opts) {
    const map = L.map(elementId, Object.assign({ doubleClickZoom: false }, opts || {}))
        .setView(MAP_DEFAULT_VIEW.center, MAP_DEFAULT_VIEW.zoom);
    const basemaps = {
        'OSM 标准': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
        })
    };
    basemaps['OSM 标准'].addTo(map);
    L.control.layers(basemaps, null, { position: 'bottomright' }).addTo(map);
    return { map, basemaps };
}

// 地名地理编码（Photon/komoot，基于 OSM 数据，WGS-84，与 OSM 底图同坐标系、无需 key、国内可直连）。
// 返回 [{ lat, lon, displayName }]；网络异常/无结果时抛错或返回空数组。
// opts.bias 可选：[lat, lon] 结果排序偏好（photon 的 lat/lon 参数，非硬过滤）。
// 默认偏向 MAP_DEFAULT_VIEW 中心（随 app.map.center-* 配置走，默认北京）——
// 不带 bias 时 photon 常把地名（如"霍营"）解析到外省同名村，加默认偏好后本地结果优先；
// stops.html 等既有调用无需改动即受益。
async function geocode(query, opts) {
    const bias = (opts && opts.bias) || MAP_DEFAULT_VIEW.center;
    const url = 'https://photon.komoot.io/api/?limit=6&q=' + encodeURIComponent(query) +
        '&lat=' + bias[0] + '&lon=' + bias[1];
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('地理编码失败 HTTP ' + resp.status);
    const data = await resp.json();
    return (data.features || []).map(f => {
        const c = (f.geometry && f.geometry.coordinates) || [];
        const p = f.properties || {};
        const name = [p.name, p.city, p.state, p.country].filter(Boolean).join(' · ');
        return { lat: c[1], lon: c[0], displayName: name || query };
    });
}
