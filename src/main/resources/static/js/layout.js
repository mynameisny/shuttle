/* ==========================================================================
   班车调度管理 · 应用外壳（侧边栏 + 页面容器）
   --------------------------------------------------------------------------
   用法（页面 <body> 内只需写两段，其余由本脚本生成）：

     <body>
       <div class="app-shell">
         <aside class="sidebar" id="sidebar"></aside>
         <div class="main-area">
           <div class="page" id="page">  ...页面内容...  </div>
         </div>
       </div>
       <div id="toast"></div>

   页面须在 <head> 里给出自己的位置，用于高亮菜单 + 生成面包屑：

     <meta name="nav" content="vehicles.archives">     // 对应 MENU 里的 key
     <meta name="desc" content="车辆台账与状态维护">    // 可选：页头副标题

   也可用 <div class="page" data-crumbs="车辆管理,车辆档案"> 覆盖面包屑。
   ========================================================================== */

// 菜单定义。group = 分组小标题；items = 二级项。
// ready:false 表示后端尚未实现，点击进入占位页 placeholder.html?m=<key>
const MENU = [
    {
        group: '总览',
        items: [
            { key: 'dashboard', name: '工作台', href: 'dashboard.html', icon: 'grid' }
        ]
    },
    {
        group: '资源管理',
        items: [
            {
                key: 'vehicles', name: '车辆管理', icon: 'bus', children: [
                    { key: 'vehicles.archives', name: '车辆档案', href: 'vehicles.html', ready: true },
                    { key: 'vehicles.maintenance', name: '车辆维护', ready: false, note: '保养计划、维修工单、费用台账' },
                    { key: 'vehicles.status', name: '车辆状态', ready: false, note: '实时位置、在线/离线、里程与能耗' }
                ]
            },
            {
                key: 'drivers', name: '司机管理', icon: 'user', children: [
                    { key: 'drivers.archives', name: '司机档案', href: 'drivers.html', ready: true },
                    { key: 'drivers.records', name: '驾驶记录', ready: false, note: '出车记录、违章、安全考核' }
                ]
            },
            { key: 'captains', name: '车长管理', icon: 'captain', href: 'captains.html', ready: true }
        ]
    },
    {
        group: '运营管理',
        items: [
            {
                key: 'routes', name: '线路管理', icon: 'route', children: [
                    { key: 'routes.list', name: '线路', href: 'routes.html', ready: true },
                    { key: 'routes.trips', name: '班次', href: 'trips.html', ready: true },
                    { key: 'routes.stops', name: '站点', href: 'stops.html', ready: true }
                ]
            },
            { key: 'networks', name: '线路标签', icon: 'tag', href: 'networks.html', ready: true },
            {
                key: 'scheduling', name: '排班管理', icon: 'clock', children: [
                    { key: 'scheduling.calendar', name: '服务日历', href: 'calendars.html', ready: true },
                    { key: 'scheduling.assign', name: '班次安排', href: 'assignments.html', ready: true },
                    { key: 'scheduling.substitutions', name: '代班记录', href: 'substitutions.html', ready: true }
                ]
            },
            {
                key: 'ops', name: '报表分析', icon: 'activity', children: [
                    { key: 'ops.reports', name: '运营报表', href: 'reports.html', ready: true },
                    { key: 'ops.records', name: '发车记录', href: 'stop-events.html', ready: true },
                    { key: 'ops.dispatch', name: '车辆调度', ready: false, note: '临时调车、加车、替班' }
                ]
            },
            {
                key: 'twin', name: '数字孪生', icon: 'cube', children: [
                    { key: 'twin.scene', name: '3D 车辆场景', ready: false, note: '车队三维可视化场景' },
                    { key: 'twin.status', name: '车辆状态展示', ready: false, note: '孪生体实时状态映射' }
                ]
            }
        ]
    },
    {
        group: '乘客服务',
        items: [
            { key: 'passenger.map', name: '线路地图', icon: 'pin', href: 'routes-map.html', ready: true },
            { key: 'passenger.schedule', name: '班车时刻', icon: 'search', href: 'schedule.html', ready: true },
            { key: 'passenger.analysis', name: '运营分析', icon: 'activity', href: 'analysis.html', ready: true }
        ]
    },
    {
        group: '通知中心',
        items: [
            { key: 'notification.rules', name: '通知规则', icon: 'alert', href: 'notification-rules.html', ready: true,
                perm: { resource: '/api/notification-rules', action: 'GET' } },
            { key: 'notification.records', name: '通知记录', icon: 'inBox', href: 'notification-records.html', ready: true,
                perm: { resource: '/api/notifications', action: 'GET' } }
        ]
    },
    {
        group: '系统',
        items: [
            {
                // perm 声明该菜单项对应的后端资源与动作，无权限时整项（含子项）不渲染。
                // 系统管理承载账号/角色（/api/iam/**），仅 ADMIN 可访问，OPERATOR/VIEWER 不可见。
                key: 'system', name: '系统管理', icon: 'settings',
                perm: { resource: '/api/iam/users', action: 'GET' },
                children: [
                    { key: 'system.users', name: '用户', href: 'users.html', ready: true },
                    { key: 'system.roles', name: '角色', href: 'roles.html', ready: true }
                ]
            }
        ]
    }
];

// 图标库（16x16 线性图标，stroke 由 CSS 提供）
const ICONS = {
    grid: '<rect x="3" y="3" width="6" height="6" rx="1.4"/><rect x="11" y="3" width="6" height="6" rx="1.4"/><rect x="3" y="11" width="6" height="6" rx="1.4"/><rect x="11" y="11" width="6" height="6" rx="1.4"/>',
    bus: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h7A2.5 2.5 0 0 1 16 5.5V14a1 1 0 0 1-1 1h-1.2a1 1 0 0 1-1-1v-.6H7.2V14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 9h12"/><circle cx="7" cy="12" r=".6"/><circle cx="13" cy="12" r=".6"/>',
    user: '<circle cx="10" cy="6.2" r="3.1"/><path d="M4 17.2c0-2.8 2.7-4.6 6-4.6s6 1.8 6 4.6"/>',
    captain: '<circle cx="10" cy="6.8" r="2.9"/><path d="M4.6 17.2c0-2.7 2.4-4.3 5.4-4.3s5.4 1.6 5.4 4.3"/><path d="M10 2.4l.7 1.5 1.7.3-1.2 1.2.3 1.7-1.5-.8-1.5.8.3-1.7-1.2-1.2 1.7-.3z"/>',
    route: '<circle cx="5" cy="5" r="2"/><circle cx="15" cy="15" r="2"/><path d="M5 7v3.5A2.5 2.5 0 0 0 7.5 13H12a2.5 2.5 0 0 1 2.5 2.5V13"/>',
    clock: '<circle cx="10" cy="10" r="7"/><path d="M10 6v4.3l2.8 1.7"/>',
    activity: '<path d="M2.5 10h3.2l1.8-4.6L11 15l1.9-5h4.6"/>',
    cube: '<path d="M10 2.6 17 6.4v7.2L10 17.4 3 13.6V6.4z"/><path d="M3 6.4 10 10l7-3.6M10 10v7.4"/>',
    settings: '<circle cx="10" cy="10" r="2.6"/><path d="M10 2.6v2M10 15.4v2M4.8 4.8l1.4 1.4M13.8 13.8l1.4 1.4M2.6 10h2M15.4 10h2M4.8 15.2l1.4-1.4M13.8 6.2l1.4-1.4"/>',
    search: '<circle cx="9" cy="9" r="5.4"/><path d="M13 13l3.4 3.4"/>',
    home: '<path d="M3.2 9.2 10 3.4l6.8 5.8V16a1 1 0 0 1-1 1h-3.6v-4.4H7.8V17H4.2a1 1 0 0 1-1-1z"/>',
    plus: '<path d="M10 4.2v11.6M4.2 10h11.6"/>',
    x: '<path d="M5.2 5.2l9.6 9.6M14.8 5.2l-9.6 9.6"/>',
    chevronLeft: '<path d="M12.2 4.6 6.8 10l5.4 5.4"/>',
    chevronRight: '<path d="M7.8 4.6 13.2 10l-5.4 5.4"/>',
    chevronDown: '<path d="M4.6 7.8 10 13.2l5.4-5.4"/>',
    logout: '<path d="M9 3.5H5.5A1.5 1.5 0 0 0 4 5v10a1.5 1.5 0 0 0 1.5 1.5H9"/><path d="M8.5 10H16M13 6.8 16.2 10 13 13.2"/>',
    edit: '<path d="M12.6 3.4l4 4L7.4 16.6H3.4v-4z"/>',
    trash: '<path d="M4 6.4h12M8 6.4V4.2h4v2.2M5.6 6.4l.7 10a1 1 0 0 0 1 .9h5.4a1 1 0 0 0 1-.9l.7-10"/>',
    alert: '<path d="M10 3.2 17.4 16H2.6z"/><path d="M10 8v3.4M10 13.6v.6"/>',
    shield: '<path d="M10 2.8 16.4 5v5.2c0 3.4-2.5 5.8-6.4 7-3.9-1.2-6.4-3.6-6.4-7V5z"/>',
    pin: '<path d="M10 17.4s5.4-5 5.4-9a5.4 5.4 0 1 0-10.8 0c0 4 5.4 9 5.4 9z"/><circle cx="10" cy="8.2" r="2"/>',
    tag: '<path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h4L16 10.5v2.5l-3 3H6.5L3 12.5z"/><circle cx="7" cy="7" r="1.1"/>',
    wrench: '<path d="M12.4 3.2a4.4 4.4 0 0 0-5.6 5.6l-3.4 3.4a1.8 1.8 0 0 0 2.5 2.5l3.4-3.4a4.4 4.4 0 0 0 5.6-5.6l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    inBox: '<path d="M3 6.6 10 3l7 3.6V14L10 17.6 3 14z"/><path d="M3 6.6 10 10l7-3.4"/>',
    bell: '<path d="M10 2.8a4.6 4.6 0 0 0-4.6 4.6c0 3-1.1 4.5-2.1 5.2a.9.9 0 0 0 .5 1.6h12.4a.9.9 0 0 0 .5-1.6c-1-.7-2.1-2.2-2.1-5.2A4.6 4.6 0 0 0 10 2.8z"/><path d="M8.4 16.8a1.7 1.7 0 0 0 3.2 0"/>'
};

function iconSvg(name, cls) {
    const d = ICONS[name];
    if (!d) return '';
    return '<svg class="ico ' + (cls || '') + '" viewBox="0 0 20 20" aria-hidden="true">' + d + '</svg>';
}

// 当前页 nav key（来自 <meta name="nav">）
function currentNavKey() {
    const m = document.querySelector('meta[name="nav"]');
    return m ? m.content.trim() : '';
}

// 侧边栏折叠状态持久化
const SB_KEY = 'shuttle.sidebar.collapsed';

// 递归渲染侧边栏菜单项，支持多级嵌套（目录项 → 二级项 → 三级项）。
// depth 0=一级（目录项/一级叶子，带图标）；1=二级（缩进 34px）；>=2=三级（缩进 48px）。
// 父项自带 href 时点击跳自身（如「线路」），否则跳第一个 ready 子项。
function renderItem(it, activeKey, depth) {
    // 权限过滤：菜单项声明了 perm 且当前用户无权访问时，整项（含子项）不渲染。
    if (it.perm && !can(it.perm.resource, it.perm.action)) {
        return '';
    }
    const hasChildren = it.children && it.children.length;
    const isActive = activeKey === it.key;
    const containsActive = activeKey === it.key || activeKey.startsWith(it.key + '.');
    const hasActiveChild = containsActive && !isActive;
    const subCls = depth === 1 ? ' sb-sub' : (depth >= 2 ? ' sb-sub3' : '');
    const indent = depth === 1 ? 'padding-left:34px;font-size:12.5px'
        : depth >= 2 ? 'padding-left:48px;font-size:12px' : '';
    const icon = depth === 0 ? iconSvg(it.icon) : '';

    if (!hasChildren) {
        const href = it.ready === false ? ('placeholder.html?m=' + encodeURIComponent(it.key)) : (it.href || '#');
        const cls = 'sb-item' + subCls + (isActive ? ' active' : '') + (it.ready === false ? ' disabled' : '');
        return '<a class="' + cls + '" href="' + href + '" title="' + _e(it.name) + '" data-nav="' + it.key + '"'
            + (indent ? ' style="' + indent + '"' : '') + '>'
            + icon + '<span class="txt">' + _e(it.name) + '</span>'
            + (it.ready === false ? '<span class="badge-soon">建设</span>' : '')
            + '</a>';
    }

    const firstReady = it.children.find(c => c.ready) || it.children[0];
    const parentHref = it.href || (firstReady.ready ? firstReady.href : ('placeholder.html?m=' + encodeURIComponent(firstReady.key)));
    const parentCls = 'sb-item' + subCls + (hasActiveChild ? ' parent-of-active' : (isActive ? ' active' : ''));
    let html = '<a class="' + parentCls + '" href="' + parentHref + '" title="' + _e(it.name) + '" data-nav="' + it.key + '"'
        + (indent ? ' style="' + indent + '"' : '') + '>'
        + icon + '<span class="txt">' + _e(it.name) + '</span></a>';

    if (containsActive) {
        it.children.forEach(c => { html += renderItem(c, activeKey, depth + 1); });
    }
    return html;
}

// 头像 HTML：有 avatarUrl 显示图片，否则回退首字母占位。
function avatarHtml(user, large) {
    const cls = 'tb-user-avatar' + (large ? ' tb-avatar-lg' : '');
    const initial = (user.displayName || user.username || '?').charAt(0).toUpperCase();
    if (user.avatarUrl) {
        return '<span class="' + cls + '">' +
            '<img src="' + _e(user.avatarUrl) + '" alt="头像">' +
            '</span>';
    }
    return '<span class="' + cls + '">' + _e(initial) + '</span>';
}

function buildUserBar() {
    // 依赖 map-common.js 提供的 getAuthUser / clearAuth（login.html 不引入本文件，安全）
    const user = (typeof getAuthUser === 'function') ? getAuthUser() : null;
    if (!user || !user.username) return '';
    const name = user.displayName || user.username;
    const roles = user.roles || [];
    return '<div class="tb-user" id="tbUser">' +
        '<button class="tb-user-trigger" id="tbUserTrigger" type="button" title="个人中心" aria-haspopup="true" aria-expanded="false">' +
        avatarHtml(user, false) +
        '</button>' +
        '<div class="tb-menu" id="tbMenu" hidden>' +
        '<div class="tb-menu-head" id="btnProfile" role="button" tabindex="0" title="编辑个人信息">' +
        avatarHtml(user, true) +
        '<div class="tb-menu-id">' +
        '<div class="tb-menu-name">' + _e(name) + '</div>' +
        '<div class="tb-menu-username">@' + _e(user.username) + '</div>' +
        (roles.length ? '<div class="tb-menu-roles">角色：' + _e(roles.join(' · ')) + '</div>' : '') +
        '</div>' +
        '</div>' +
        '<button class="tb-menu-item" id="btnMessages" type="button">' + iconSvg('bell') + '<span>查看消息</span></button>' +
        '<button class="tb-menu-logout" id="btnLogout" type="button">' + iconSvg('logout') + '<span>退出登录</span></button>' +
        '</div>' +
        '</div>';
}

// 顶栏：动态插入到 .main-area 顶部，右侧承载个人中心（用户下拉菜单）。
function buildTopbar() {
    const main = document.querySelector('.main-area');
    if (!main) return;
    let tb = main.querySelector('.topbar');
    if (!tb) {
        tb = document.createElement('header');
        tb.className = 'topbar';
        main.insertBefore(tb, main.firstChild);
    }
    tb.innerHTML = buildUserBar();
    bindUserMenu(tb);
}

function bindUserMenu(tb) {
    const wrap = tb.querySelector('.tb-user');
    const trigger = tb.querySelector('#tbUserTrigger');
    const menu = tb.querySelector('#tbMenu');
    const logout = tb.querySelector('#btnLogout');
    const profile = tb.querySelector('#btnProfile');
    const messages = tb.querySelector('#btnMessages');
    if (!wrap || !trigger || !menu) return;

    const close = () => {
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        wrap.classList.remove('open');
    };
    const toggle = () => {
        const willOpen = menu.hidden;
        menu.hidden = !menu.hidden;
        trigger.setAttribute('aria-expanded', String(willOpen));
        wrap.classList.toggle('open', willOpen);
    };

    trigger.addEventListener('click', e => { e.stopPropagation(); toggle(); });

    // 点击菜单外任意处关闭
    document.addEventListener('click', e => {
        if (!tb.contains(e.target)) close();
    });
    // Esc 关闭
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

    if (profile) {
        const open = () => { close(); openProfileModal(); };
        profile.addEventListener('click', open);
        // 键盘可访问：Enter / 空格 触发（tb-menu-head 是 role=button 的 div）
        profile.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
        });
    }

    if (messages) {
        messages.addEventListener('click', () => {
            close();
            openInboxModal();
        });
    }

    if (logout) {
        logout.addEventListener('click', () => {
            if (typeof clearAuth === 'function') clearAuth();
            location.href = '/login.html';
        });
    }
}

// --------------------------------------------------------------------------
// 个人中心：个人信息维护弹窗（点右上角头像 → 下拉菜单 → 个人信息）
// --------------------------------------------------------------------------

let _profileMask = null;
let _profileSwitchTab = null;   // 弹窗标签页切换函数（openProfileModal 打开时重置到「个人资料」）

// 弹窗头像预览：有 avatarUrl 显示图片，否则回退首字母。
function renderPfAvatar(mask, avatarUrl, displayName, username) {
    const el = mask.querySelector('#pfAvatar');
    if (!el) return;
    const initial = (displayName || username || '?').charAt(0).toUpperCase();
    el.innerHTML = avatarUrl
        ? '<img src="' + _e(avatarUrl) + '" alt="头像">'
        : _e(initial);
}

// 动态创建个人信息弹窗（惰性创建一次，之后复用并填充最新值）
function ensureProfileModal() {
    if (_profileMask) return _profileMask;
    const mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.id = 'profileMask';
    mask.style.display = 'none';
    mask.innerHTML =
        '<div class="modal" style="width:480px" role="dialog" aria-modal="true" aria-labelledby="pfTitle">' +
        '<h3 id="pfTitle">个人信息</h3>' +
        '<div class="modal-desc">维护你的头像、显示名与联系方式，或修改登录密码</div>' +
        '<div class="seg pf-tabs" role="tablist">' +
        '<button class="active" data-pf-tab="profile" type="button" role="tab" aria-selected="true">个人资料</button>' +
        '<button data-pf-tab="password" type="button" role="tab" aria-selected="false">修改密码</button>' +
        '</div>' +
        '<div class="pf-panel" data-pf-panel="profile" role="tabpanel">' +
        '<div class="pf-avatar-row">' +
        '<div class="pf-avatar" id="pfAvatar"></div>' +
        '<div class="pf-avatar-actions">' +
        '<button class="btn" id="pfUploadAvatar" type="button">上传头像</button>' +
        '<input type="file" id="pfAvatarFile" accept="image/*" hidden>' +
        '<div class="pf-avatar-hint">支持 JPG / PNG，保存时自动压缩</div>' +
        '</div>' +
        '</div>' +
        '<div class="field"><label>用户名</label><input class="input" id="pfUsername" readonly></div>' +
        '<div class="field"><label>显示名</label><input class="input" id="pfDisplayName" maxlength="50" placeholder="用于界面展示的姓名"></div>' +
        '<div class="field"><label>手机号</label><input class="input" id="pfPhone" maxlength="20" placeholder="选填"></div>' +
        '<div class="field"><label>邮箱</label><input class="input" id="pfEmail" maxlength="100" placeholder="选填"></div>' +
        '<div class="btn-row" style="border-top:none;margin-top:2px;padding-top:2px">' +
        '<button class="btn pf-cancel" type="button">取消</button>' +
        '<button class="btn btn-primary" id="pfSave" type="button">保存资料</button>' +
        '</div>' +
        '</div>' +
        '<div class="pf-panel" data-pf-panel="password" role="tabpanel" hidden>' +
        '<div class="field"><label>原密码</label><input class="input" type="password" id="pfOldPwd" autocomplete="current-password"></div>' +
        '<div class="field"><label>新密码 <span class="req">*</span></label><input class="input" type="password" id="pfNewPwd" autocomplete="new-password" placeholder="至少 6 位"></div>' +
        '<div class="field"><label>确认新密码 <span class="req">*</span></label><input class="input" type="password" id="pfConfirmPwd" autocomplete="new-password"></div>' +
        '<div class="btn-row" style="border-top:none;margin-top:2px;padding-top:2px">' +
        '<button class="btn pf-cancel" type="button">取消</button>' +
        '<button class="btn btn-primary" id="pfChangePwd" type="button">修改密码</button>' +
        '</div>' +
        '</div>' +
        '</div>';
    document.body.appendChild(mask);

    const close = () => { mask.style.display = 'none'; };
    mask.querySelectorAll('.pf-cancel').forEach(b => b.addEventListener('click', close));
    mask.addEventListener('click', e => { if (e.target === mask) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && mask.style.display !== 'none') close(); });

    // 标签页切换：个人资料 / 修改密码
    const switchTab = (name) => {
        mask.querySelectorAll('.pf-tabs [data-pf-tab]').forEach(t =>
            t.classList.toggle('active', t.getAttribute('data-pf-tab') === name));
        mask.querySelectorAll('.pf-panel').forEach(p =>
            p.hidden = p.getAttribute('data-pf-panel') !== name);
    };
    _profileSwitchTab = switchTab;
    mask.querySelectorAll('.pf-tabs [data-pf-tab]').forEach(t =>
        t.addEventListener('click', () => switchTab(t.getAttribute('data-pf-tab'))));

    // 上传头像
    const avatarFile = mask.querySelector('#pfAvatarFile');
    mask.querySelector('#pfUploadAvatar').addEventListener('click', () => avatarFile.click());
    avatarFile.addEventListener('change', async () => {
        const file = avatarFile.files && avatarFile.files[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('file', file);
        try {
            const profile = await api('/api/me/avatar', { method: 'POST', body: fd });
            // 同步缓存 avatarUrl 并刷新顶栏头像 + 弹窗预览
            const cur = (typeof getAuthUser === 'function' ? getAuthUser() : null) || {};
            setAuth(getToken(), Object.assign({}, cur, { avatarUrl: profile.avatarUrl }));
            refreshUserBar();
            renderPfAvatar(mask, profile.avatarUrl, profile.displayName, profile.username);
            toast('头像已更新');
        } catch (e) {
            toast(e.message, true);
        } finally {
            avatarFile.value = '';
        }
    });

    // 保存资料
    mask.querySelector('#pfSave').addEventListener('click', async () => {
        const payload = {
            displayName: mask.querySelector('#pfDisplayName').value.trim(),
            phone: mask.querySelector('#pfPhone').value.trim(),
            email: mask.querySelector('#pfEmail').value.trim()
        };
        try {
            const profile = await api('/api/me', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            // 同步 localStorage 缓存的用户信息（displayName/roles 影响头像与菜单展示）
            const cur = (typeof getAuthUser === 'function' ? getAuthUser() : null) || {};
            setAuth(getToken(), Object.assign({}, cur, {
                username: profile.username,
                displayName: profile.displayName,
                roles: profile.roles || cur.roles || [],
                phone: profile.phone,
                email: profile.email
            }));
            refreshUserBar();
            close();
            toast('资料已保存');
        } catch (e) {
            toast(e.message, true);
        }
    });

    // 修改密码
    mask.querySelector('#pfChangePwd').addEventListener('click', async () => {
        const oldPwd = mask.querySelector('#pfOldPwd').value;
        const newPwd = mask.querySelector('#pfNewPwd').value;
        const confirmPwd = mask.querySelector('#pfConfirmPwd').value;
        if (!oldPwd) { toast('请输入原密码', true); return; }
        if (newPwd.length < 6) { toast('新密码至少 6 位', true); return; }
        if (newPwd !== confirmPwd) { toast('两次输入的新密码不一致', true); return; }
        try {
            await api('/api/me/password', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ oldPassword: oldPwd, newPassword: newPwd })
            });
            mask.querySelector('#pfOldPwd').value = '';
            mask.querySelector('#pfNewPwd').value = '';
            mask.querySelector('#pfConfirmPwd').value = '';
            toast('密码已修改');
        } catch (e) {
            toast(e.message, true);
        }
    });

    return mask;
}

// 打开个人信息弹窗：拉取最新资料填充后展示，默认回到「个人资料」标签页
async function openProfileModal() {
    let profile;
    try {
        profile = await api('/api/me');
    } catch (e) {
        toast(e.message, true);
        return;
    }
    const mask = ensureProfileModal();
    mask.querySelector('#pfUsername').value = '@' + (profile.username || '');
    mask.querySelector('#pfDisplayName').value = profile.displayName || '';
    mask.querySelector('#pfPhone').value = profile.phone || '';
    mask.querySelector('#pfEmail').value = profile.email || '';
    renderPfAvatar(mask, profile.avatarUrl, profile.displayName, profile.username);
    mask.querySelector('#pfOldPwd').value = '';
    mask.querySelector('#pfNewPwd').value = '';
    mask.querySelector('#pfConfirmPwd').value = '';
    if (_profileSwitchTab) _profileSwitchTab('profile');
    mask.style.display = 'flex';
}

// --------------------------------------------------------------------------
// 站内信：独立弹窗（点右上角头像 → 下拉菜单 → 查看消息）
// --------------------------------------------------------------------------

let _inboxMask = null;

function fmtInboxTime(s) {
    return s ? String(s).replace('T', ' ').slice(0, 16) : '';
}

function renderInbox(mask, items, unread) {
    const listEl = mask.querySelector('#inboxList');
    const badge = mask.querySelector('#inboxUnreadBadge');
    if (unread > 0) {
        badge.textContent = '未读 ' + unread + ' 条';
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
    if (!items.length) {
        listEl.innerHTML = '<div class="pf-inbox-empty">暂无站内信</div>';
        return;
    }
    listEl.innerHTML = items.map(m => {
        const isRead = !!m.isRead;
        return '<div class="pf-inbox-item' + (isRead ? '' : ' unread') + '" data-inbox-id="' + m.id + '">' +
            '<div class="pf-inbox-row">' +
            '<span class="pf-inbox-title">' + _e(m.title || '（无标题）') + '</span>' +
            '<span class="pf-inbox-time">' + _e(fmtInboxTime(m.createdDate)) + '</span>' +
            '</div>' +
            '<div class="pf-inbox-body">' + _e(m.content || '') + '</div>' +
            '</div>';
    }).join('');
    listEl.querySelectorAll('.pf-inbox-item.unread').forEach(el => {
        el.addEventListener('click', async () => {
            const id = parseInt(el.dataset.inboxId, 10);
            try {
                await api('/api/me/inbox/' + id, { method: 'PUT' });
                toast('已标记为已读');
                await loadInbox(mask);
            } catch (e) { toast(e.message, true); }
        });
    });
}

async function loadInbox(mask) {
    const listEl = mask.querySelector('#inboxList');
    try {
        const [items, unread] = await Promise.all([
            api('/api/me/inbox'),
            api('/api/me/inbox/unread-count')
        ]);
        renderInbox(mask, items || [], unread || 0);
    } catch (e) {
        listEl.innerHTML = '<div class="pf-inbox-empty">' + _e(e.message || '加载失败') + '</div>';
    }
}

function ensureInboxModal() {
    if (_inboxMask) return _inboxMask;
    const mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.id = 'inboxMask';
    mask.style.display = 'none';
    mask.innerHTML =
        '<div class="modal" style="width:520px" role="dialog" aria-modal="true" aria-labelledby="inboxTitle">' +
        '<h3 id="inboxTitle">站内信</h3>' +
        '<div class="modal-desc">查看系统发送给你的通知消息</div>' +
        '<div class="pf-inbox-head">' +
        '<span class="pf-inbox-title">我的消息</span>' +
        '<span class="pf-unread-badge hidden" id="inboxUnreadBadge"></span>' +
        '</div>' +
        '<div class="pf-inbox-list" id="inboxList"></div>' +
        '<div class="btn-row" style="border-top:none;margin-top:2px;padding-top:2px">' +
        '<button class="btn" id="inboxClose" type="button">关闭</button>' +
        '</div>' +
        '</div>';
    document.body.appendChild(mask);

    const close = () => { mask.style.display = 'none'; };
    mask.querySelector('#inboxClose').addEventListener('click', close);
    mask.addEventListener('click', e => { if (e.target === mask) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && mask.style.display !== 'none') close(); });

    return mask;
}

async function openInboxModal() {
    const mask = ensureInboxModal();
    mask.style.display = 'flex';
    await loadInbox(mask);
}

// 资料变更后重绘右上角用户条（头像首字母 / 菜单姓名）
function refreshUserBar() {
    const main = document.querySelector('.main-area');
    if (!main) return;
    const tb = main.querySelector('.topbar');
    if (!tb) return;
    tb.innerHTML = buildUserBar();
    bindUserMenu(tb);
}

function buildSidebar(mount, activeKey) {
    const activeParent = activeKey.split('.')[0];

    let html = '' +
        '<a class="sb-brand" href="dashboard.html">' +
        '  <img class="logo" src="/img/placeholder.png" alt="班车调度管理">' +
        '  <span class="brand-text"><span class="brand-name">班车调度管理</span>' +
        '  <span class="brand-sub">Shuttle Ops</span></span>' +
        '</a>' +
        '<nav class="sb-nav">';

    MENU.forEach(sec => {
        let itemsHtml = '';
        sec.items.forEach(it => { itemsHtml += renderItem(it, activeKey, 0); });
        // 整组菜单项均无权限时，连分组标题一起隐藏，避免留下空分组
        if (!itemsHtml.trim()) return;
        html += '<div class="sb-section">' + sec.group + '</div>' + itemsHtml;
    });

    html += '</nav>' +
        '<div class="sb-toggle-wrap">' +
        '<button class="sb-toggle" id="sbCollapse" type="button" title="收起侧边栏" aria-label="收起/展开侧边栏">' +
        iconSvg('chevronLeft') + '<span class="txt">收起侧边栏</span></button>' +
        '</div>' +
        '<div class="sb-foot">数据源 GTFS · 本地台账</div>';

    mount.innerHTML = html;

    // 点击指向当前页的菜单项时，阻止 <a href> 重新导航——否则整页刷新、滚动条回顶。
    // 用 href 解析后的 pathname 与当前页比较（比 data-nav 更通用，能覆盖父项 href 指向当前子页的情况）。
    // 委托在 .sb-nav 上，兼容后续动态展开的子菜单。
    mount.querySelector('.sb-nav').addEventListener('click', e => {
        const a = e.target.closest('a.sb-item');
        if (!a) return;
        const href = a.getAttribute('href');
        if (!href || href === '#') return;
        try {
            if (new URL(href, location.href).pathname === location.pathname) {
                e.preventDefault();
            }
        } catch (ignore) { /* 非法 href 忽略 */ }
    });

    // 折叠/展开：按钮在侧边栏底部，任何状态下都可见可点（折叠后靠它恢复展开）。
    // 状态 class 挂在 <html>（sb-collapsed），与各页 <head> 的防闪烁内联脚本共用，
    // 保证刷新/跳转时首帧即折叠，不出现"先展开再缩回"的 FOUC。
    const root = document.documentElement;
    if (localStorage.getItem(SB_KEY) === '1') root.classList.add('sb-collapsed');
    const btn = mount.querySelector('#sbCollapse');
    if (btn) {
        const syncTitle = () => {
            btn.title = root.classList.contains('sb-collapsed') ? '展开侧边栏' : '收起侧边栏';
        };
        syncTitle();
        btn.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            const collapsed = root.classList.toggle('sb-collapsed');
            localStorage.setItem(SB_KEY, collapsed ? '1' : '0');
            syncTitle();
        });
    }

    // 让当前高亮菜单项滚入侧边栏可视区：菜单多时「通知中心」等分组在底部，
    // 若不做定位，页面跳转后侧边栏滚动位置归零，用户看不到自己当前所处目录。
    const navEl = mount.querySelector('.sb-nav');
    const activeEl = mount.querySelector('.sb-item.active');
    if (navEl && activeEl) {
        const navRect = navEl.getBoundingClientRect();
        const aRect = activeEl.getBoundingClientRect();
        if (aRect.top < navRect.top) {
            navEl.scrollTop += aRect.top - navRect.top - 8;
        } else if (aRect.bottom > navRect.bottom) {
            navEl.scrollTop += aRect.bottom - navRect.bottom + 8;
        }
    }
}

// 在指定 items 里找 key 对应的名字路径（目录项 → 目标项，含三级）。
function findNavPath(items, key, path) {
    for (const it of items) {
        if (it.key === key) { path.push(it.name); return true; }
        if (it.children && key.startsWith(it.key + '.')) {
            path.push(it.name);
            if (findNavPath(it.children, key, path)) return true;
            path.pop();
        }
    }
    return false;
}

// 把 <meta name="nav"> 转成面包屑写入 .page-head 的 .crumbs（若页面没手写）
function buildCrumbs() {
    const key = currentNavKey();
    if (!key) return;
    const el = document.querySelector('[data-auto-crumbs]');
    if (!el) return;

    let secName = '';
    const path = [];
    for (const sec of MENU) {
        if (findNavPath(sec.items, key, path)) { secName = sec.group; break; }
    }
    if (!path.length) return;

    let html = '<a href="dashboard.html">' + iconSvg('home') + '</a><span class="sep">/</span>';
    if (secName) html += '<span>' + _e(secName) + '</span><span class="sep">/</span>';
    html += '<span>' + _e(path[0]) + '</span>';
    for (let i = 1; i < path.length; i++) {
        html += '<span class="sep">/</span>';
        html += (i === path.length - 1 ? '<span class="cur">' : '<span>') + _e(path[i]) + '</span>';
    }
    el.innerHTML = html;
}

// 轻量转义。
// 注意：这里刻意不声明 `esc`，因为页面很可能同时引入 map-common.js（其中已有 function esc()）。
// 顶层 `const esc` 与 `function esc` 重复声明会抛 SyntaxError，导致整段脚本不执行
// （2026-11-09 曾因此出现“车辆/司机列表全空”）。此处用 _e() 作私有名，避免任何冲突。
function _e(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// 递归收集菜单项声明的权限（perm），供一次性批量查询
function collectMenuPerms(items, out) {
    items.forEach(it => {
        if (it.perm) out.push(it.perm);
        if (it.children && it.children.length) collectMenuPerms(it.children, out);
    });
}

// 初始化应用外壳（DOM ready 后调用一次）。
// 先加载当前用户权限再渲染侧边栏，保证无权限的菜单项在首帧即被过滤（不闪现）。
async function initShell() {
    const checks = [];
    MENU.forEach(sec => collectMenuPerms(sec.items, checks));
    await loadPermissions(checks);

    const sb = document.getElementById('sidebar');
    if (sb) buildSidebar(sb, currentNavKey());
    buildCrumbs();
    buildTopbar();

    // 隐藏页面内声明了 data-perm 但无权限的按钮（按声明预载权限后隐藏）
    await applyPermUI();
    // 通知页面：权限已就绪（供需要重渲染按钮的页面监听）
    window.dispatchEvent(new Event('perm:ready'));
}
