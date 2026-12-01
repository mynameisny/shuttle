// ==========================================================================
// 可视化权限配置器（roles.html / users.html 共用）
// --------------------------------------------------------------------------
// 把 jCasbin 的「资源正则 + 动作正则 + 效果」封装成可视化勾选：
//   - 从 /api/iam/resource-groups 拉取资源分组（快捷模板 / 业务 / 系统）
//   - 勾选分组 → 选动作、选效果 → 生成规则；规则列表本地草稿编辑
//   - 保存时全量替换（PUT），并保留「高级模式」手填正则
// 依赖：map-common.js 已提供 $ / esc / api / toast，本文件不再重复声明全局。
// ==========================================================================
(function () {
    'use strict';

    var ACTIONS = [
        { value: '.*', label: '全部操作' },
        { value: 'GET', label: '读取 (GET)' },
        { value: 'POST', label: '新增 (POST)' },
        { value: 'PUT', label: '更新 (PUT)' },
        { value: 'PATCH', label: '局部更新 (PATCH)' },
        { value: 'DELETE', label: '删除 (DELETE)' }
    ];
    var EFFECTS = [
        { value: 'allow', label: '允许' },
        { value: 'deny', label: '拒绝' }
    ];

    var _groups = null;
    var _groupsPromise = null;

    // 拉取资源分组（缓存）。失败时返回空数组，前端降级为高级模式。
    function loadResourceGroups(force) {
        if (_groups && !force) return Promise.resolve(_groups);
        if (_groupsPromise) return _groupsPromise;
        _groupsPromise = api('/api/iam/resource-groups')
            .then(function (g) { _groups = g || []; return _groups; })
            .catch(function () { _groups = []; return _groups; });
        return _groupsPromise;
    }

    function resourceGroups() { return _groups || []; }

    function actionLabel(action) {
        for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].value === action) return ACTIONS[i].label;
        return action || '.*';
    }

    // 资源正则 → 友好显示名（命中分组则返回 label，否则返回 null）
    function resourceLabel(resource) {
        var gs = _groups || [];
        for (var i = 0; i < gs.length; i++) if (gs[i].pattern === resource) return gs[i].label;
        return null;
    }

    // 按 category 对分组归类（顺序：special → business → system）
    function byCategory(groups) {
        var out = { special: [], business: [], system: [] };
        groups.forEach(function (g) { (out[g.category] || out.business).push(g); });
        return out;
    }

    // 注入组件样式（幂等）
    function injectStyle() {
        if (document.getElementById('pb-style')) return;
        var css = [
            '.modal.pb-modal { width: 680px; }',
            '.pb-editor { display: flex; flex-direction: column; gap: 12px; }',
            '.pb-sec-name { font-size: 11px; font-weight: 600; color: var(--c-text-3); letter-spacing: .4px; margin: 2px 0 6px; }',
            '.pb-sec + .pb-sec { margin-top: 10px; }',
            '.pb-chips { display: flex; flex-wrap: wrap; gap: 7px; }',
            '.pb-chip { position: relative; display: inline-flex; align-items: center; gap: 5px; padding: 5px 11px; border: 1px solid var(--c-border-strong); border-radius: 8px; cursor: pointer; font-size: 12.5px; color: var(--c-text-2); user-select: none; transition: all .12s; }',
            '.pb-chip:hover { border-color: #cdeee9; }',
            '.pb-chip.on { border-color: var(--c-primary); color: var(--c-primary-ink); background: var(--c-primary-soft); }',
            '.pb-chip .pb-badge { min-width: 15px; height: 15px; padding: 0 4px; border-radius: 999px; background: var(--c-primary); color: #fff; font-size: 10px; line-height: 15px; text-align: center; display: none; }',
            '.pb-chip.has .pb-badge { display: inline-block; }',
            '.pb-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; background: var(--c-surface-2); border: 1px solid var(--c-border); border-radius: 10px; }',
            '.pb-toolbar label { font-size: 12px; color: var(--c-text-3); }',
            '.pb-toolbar .select { height: 30px; padding: 0 8px; font-size: 12.5px; }',
            '.pb-advanced { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; border: 1px dashed var(--c-border-strong); border-radius: 10px; }',
            '.pb-advanced .input { height: 30px; font-size: 12.5px; flex: 1; min-width: 180px; }',
            '.pb-advanced .select { height: 30px; font-size: 12.5px; }',
            '.pb-rules { border: 1px solid var(--c-border); border-radius: 10px; overflow: hidden; }',
            '.pb-rules .table-wrap { max-height: 220px; overflow-y: auto; }',
            '.pb-empty { padding: 22px; text-align: center; font-size: 12.5px; color: var(--c-text-3); }',
            '.pb-res { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--c-primary-ink); word-break: break-all; }',
            '.pb-res-label { font-size: 12.5px; color: var(--c-text-2); }',
            '.pb-res-sub { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; color: var(--c-text-3); margin-top: 1px; word-break: break-all; }',
            '.pb-del { border: none; background: transparent; color: var(--c-text-3); cursor: pointer; padding: 3px; border-radius: 5px; }',
            '.pb-del:hover { background: var(--c-danger-soft); color: var(--c-danger); }',
            '.pb-del .ico { width: 14px; height: 14px; stroke: currentColor; fill: none; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }',
            '.pb-footer { display: flex; justify-content: flex-end; gap: 9px; padding-top: 14px; border-top: 1px solid var(--c-border); }'
        ].join('\n');
        var style = document.createElement('style');
        style.id = 'pb-style';
        style.textContent = css;
        document.head.appendChild(style);
    }

    function pill(eft) {
        return (eft || 'allow') === 'deny'
            ? '<span class="pill pill-danger no-dot">拒绝</span>'
            : '<span class="pill pill-ok no-dot">允许</span>';
    }

    /**
     * 创建可视化权限编辑器，渲染到 options.container。
     *
     * options: {
     *   container: HTMLElement,      // 挂载点
     *   loadRules: async () => [[sub, obj, act, eft], ...],
     *   saveRules: async (rules) => void,   // rules: [{resource, action, eft}]
     *   emptyText: string            // 空态文案
     * }
     * 返回 { open(), close() } —— open() 重新拉取规则并渲染，close() 清空容器。
     */
    function createEditor(options) {
        injectStyle();
        var container = options.container;
        var rules = [];      // 草稿 [{resource, action, eft}]
        var selected = {};   // pattern -> true
        var advanced = false;

        function norm(r) { return { resource: r.resource || '', action: r.action || '.*', eft: r.eft || 'allow' }; }

        function selectedPatterns() {
            return Object.keys(selected).filter(function (k) { return selected[k]; });
        }

        function render() {
            var cats = byCategory(resourceGroups());
            var chip = function (g) {
                var n = rules.filter(function (r) { return r.resource === g.pattern; }).length;
                return '<span class="pb-chip' + (selected[g.pattern] ? ' on' : '') + (n ? ' has' : '') +
                    '" data-pattern="' + esc(g.pattern) + '" data-label="' + esc(g.label) + '">' +
                    esc(g.label) + '<span class="pb-badge">' + n + '</span></span>';
            };
            var section = function (name, gs) {
                if (!gs || !gs.length) return '';
                return '<div class="pb-sec"><div class="pb-sec-name">' + name + '</div>' +
                    '<div class="pb-chips">' + gs.map(chip).join('') + '</div></div>';
            };

            var actOpts = ACTIONS.map(function (a) { return '<option value="' + esc(a.value) + '">' + esc(a.label) + '</option>'; }).join('');
            var eftOpts = EFFECTS.map(function (e) { return '<option value="' + esc(e.value) + '">' + esc(e.label) + '</option>'; }).join('');

            var rows = '';
            if (!rules.length) {
                rows = '<div class="pb-empty">' + esc(options.emptyText || '暂无授权规则') + '</div>';
            } else {
                rows = '<div class="table-wrap"><table class="tbl"><thead><tr>' +
                    '<th>资源</th><th>动作</th><th>效果</th><th class="col-actions">操作</th></tr></thead><tbody>' +
                    rules.map(function (r, i) {
                        var label = resourceLabel(r.resource);
                        var cell = label
                            ? '<div class="pb-res-label">' + esc(label) + '</div><div class="pb-res-sub">' + esc(r.resource) + '</div>'
                            : '<div class="pb-res">' + esc(r.resource) + '</div>';
                        return '<tr>' +
                            '<td>' + cell + '</td>' +
                            '<td><span class="pill pill-neutral no-dot">' + esc(actionLabel(r.action)) + '</span></td>' +
                            '<td>' + pill(r.eft) + '</td>' +
                            '<td class="col-actions"><button class="pb-del" data-idx="' + i + '" title="移除">' +
                            '<svg class="ico" viewBox="0 0 20 20"><path d="M4 6.4h12M8 6.4V4.2h4v2.2M5.6 6.4l.7 10a1 1 0 0 0 1 .9h5.4a1 1 0 0 0 1-.9l.7-10"/></svg></button></td>' +
                            '</tr>';
                    }).join('') + '</tbody></table></div>';
            }

            container.innerHTML =
                '<div class="pb-editor">' +
                '<div class="pb-pick">' +
                section('快捷模板', cats.special) +
                section('业务资源', cats.business) +
                section('系统管理', cats.system) +
                '</div>' +
                '<div class="pb-toolbar">' +
                '<label>动作</label><select class="select" id="pbAction">' + actOpts + '</select>' +
                '<label>效果</label><select class="select" id="pbEffect">' + eftOpts + '</select>' +
                '<button class="btn btn-primary btn-sm" id="pbAdd">添加规则</button>' +
                '<button class="btn btn-sm" id="pbToggleAdv">高级模式</button>' +
                '</div>' +
                '<div class="pb-advanced" id="pbAdvancedBox" style="display:' + (advanced ? '' : 'none') + '">' +
                '<input type="text" class="input" id="pbRawRes" placeholder="资源（正则），如 /api/vehicles.*">' +
                '<input type="text" class="input" id="pbRawAct" placeholder="动作，如 GET" value=".*" style="max-width:130px">' +
                '<select class="select" id="pbRawEft">' + eftOpts + '</select>' +
                '<button class="btn btn-sm" id="pbRawAdd">添加</button>' +
                '</div>' +
                '<div class="pb-rules">' + rows + '</div>' +
                '<div class="pb-footer">' +
                '<button class="btn" id="pbCancel">取消</button>' +
                '<button class="btn btn-primary" id="pbSave">保存</button>' +
                '</div>' +
                '</div>';

            // 事件绑定
            container.querySelectorAll('.pb-chip').forEach(function (el) {
                el.addEventListener('click', function () {
                    var p = el.getAttribute('data-pattern');
                    selected[p] = !selected[p];
                    el.classList.toggle('on', selected[p]);
                });
            });
            $('pbAdd').addEventListener('click', addSelected);
            $('pbToggleAdv').addEventListener('click', function () {
                advanced = !advanced;
                $('pbAdvancedBox').style.display = advanced ? '' : 'none';
            });
            $('pbRawAdd').addEventListener('click', addRaw);
            $('pbRawRes').addEventListener('keydown', function (e) { if (e.key === 'Enter') addRaw(); });
            $('pbRawAct').addEventListener('keydown', function (e) { if (e.key === 'Enter') addRaw(); });
            container.querySelectorAll('.pb-del').forEach(function (el) {
                el.addEventListener('click', function () {
                    rules.splice(parseInt(el.getAttribute('data-idx'), 10), 1);
                    render();
                });
            });
            $('pbCancel').addEventListener('click', function () { options.onCancel && options.onCancel(); });
            $('pbSave').addEventListener('click', save);
        }

        function addRule(r) {
            var has = rules.some(function (x) {
                return x.resource === r.resource && x.action === r.action && x.eft === r.eft;
            });
            if (has) { toast('已存在相同规则', true); return; }
            rules.push(norm(r));
            render();
        }

        function addSelected() {
            var pats = selectedPatterns();
            if (!pats.length) { toast('请先勾选资源分组', true); return; }
            var action = $('pbAction').value;
            var eft = $('pbEffect').value;
            pats.forEach(function (p) { addRule({ resource: p, action: action, eft: eft }); });
        }

        function addRaw() {
            var resource = $('pbRawRes').value.trim();
            var action = $('pbRawAct').value.trim() || '.*';
            var eft = $('pbRawEft').value;
            if (!resource) { toast('请填写资源（正则）', true); return; }
            addRule({ resource: resource, action: action, eft: eft });
            $('pbRawRes').value = '';
        }

        async function save() {
            try {
                await options.saveRules(rules.slice());
                toast('权限已保存');
                options.onSaved && options.onSaved();
            } catch (e) { toast('保存失败：' + e.message, true); }
        }

        async function open() {
            selected = {};
            advanced = false;
            await loadResourceGroups();
            try {
                var loaded = await options.loadRules();
                rules = (loaded || []).map(function (p) {
                    return { resource: p[1] || '', action: p[2] || '.*', eft: p[3] || 'allow' };
                });
            } catch (e) { rules = []; }
            render();
        }

        function close() { container.innerHTML = ''; }

        return { open: open, close: close, render: render };
    }

    window.PermBuilder = {
        ACTIONS: ACTIONS,
        EFFECTS: EFFECTS,
        loadResourceGroups: loadResourceGroups,
        resourceGroups: resourceGroups,
        resourceLabel: resourceLabel,
        actionLabel: actionLabel,
        createEditor: createEditor
    };
})();
