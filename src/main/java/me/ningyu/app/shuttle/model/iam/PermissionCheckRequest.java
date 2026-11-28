package me.ningyu.app.shuttle.model.iam;

import java.util.List;

/**
 * 权限判定请求：一次携带多组「资源 + 动作」，由后端 ABAC 统一判定。
 * 供前端在渲染前批量查询当前用户对菜单项 / 按钮的授权结果。
 */
public record PermissionCheckRequest(List<Check> checks)
{
    public record Check(String resource, String action)
    {
    }
}
