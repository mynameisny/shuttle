package me.ningyu.app.shuttle.model.iam;

/**
 * 可授权的资源分组（供前端可视化权限配置器使用）。
 *
 * <p>{@code key} 为分组稳定标识；{@code label} 为中文显示名；{@code pattern} 为放入
 * jCasbin 策略 obj 字段的正则（前缀匹配）；{@code category} 用于前端分组展示，
 * 取值：{@code special}（快捷模板）/ {@code business}（业务资源）/ {@code system}（系统管理）。
 */
public record ResourceGroup(String key, String label, String pattern, String category)
{
}
