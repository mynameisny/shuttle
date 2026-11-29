package me.ningyu.app.shuttle.iam.application;

import io.swagger.v3.oas.annotations.tags.Tag;
import me.ningyu.app.shuttle.model.iam.ResourceGroup;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * 资源分组服务：自动扫描 Spring MVC 端点，按 URL 首段聚合成「可授权资源分组」，
 * 供前端可视化权限配置器把「正则」封装成友好勾选。
 *
 * <p>聚合规则：
 * <ul>
 *   <li>只统计 {@code /api/**} 端点，取 {@code /api/} 之后的第一个路径段作为分组键；</li>
 *   <li>首段别名归并：notifications / notification-rules / notification-templates 都归入
 *       「通知中心」；</li>
 *   <li>显示名优先取 {@code @Tag(name)}，特殊分组（通知中心、系统管理）用显式中文覆盖；</li>
 *   <li>{@code auth} 等公开认证端点不参与授权，跳过。</li>
 * </ul>
 *
 * <p>生成的 {@code pattern} 为 jCasbin {@code regexMatch} 前缀匹配的正则，直接可作为
 * 策略的 obj 字段；快捷模板（全部资源 / 全部业务资源）放在列表最前。
 */
@Service
public class ResourceGroupService
{
    private final RequestMappingHandlerMapping handlerMapping;

    /**
     * 注入 Spring MVC 主映射器；容器中存在多个 {@code RequestMappingHandlerMapping}
     * （含 actuator 的 {@code controllerEndpointHandlerMapping}），须按名限定。
     */
    public ResourceGroupService(@Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping handlerMapping)
    {
        this.handlerMapping = handlerMapping;
    }

    /** 首段 → 分组键（把同类多个首段归并到一个分组）。 */
    private static final Map<String, String> ALIAS = Map.of(
            "notifications", "notification",
            "notification-rules", "notification",
            "notification-templates", "notification");

    /** 分组键 → 显示名覆盖（优先级高于 @Tag，也用于多控制器共享首段时消除歧义）。 */
    private static final Map<String, String> LABEL = Map.of(
            "stops", "停靠点管理",
            "notification", "通知中心",
            "iam", "系统管理");

    /** 分组键 → 精确正则覆盖（默认用 {@code /api/<key>.*}）。 */
    private static final Map<String, String> PATTERN = Map.of(
            "iam", "/api/iam/.*");

    /** 不参与授权的公开首段。 */
    private static final Set<String> SKIP = Set.of("auth");

    public List<ResourceGroup> list()
    {
        Map<String, String> labels = new TreeMap<>();
        handlerMapping.getHandlerMethods().forEach((info, method) ->
        {
            for (String pattern : patternsOf(info))
            {
                String seg = firstSegment(pattern);
                if (seg == null)
                {
                    continue;
                }
                String key = ALIAS.getOrDefault(seg, seg);
                if (SKIP.contains(key))
                {
                    continue;
                }
                String label = LABEL.getOrDefault(key, tagLabel(method));
                if (label != null && !label.isBlank())
                {
                    labels.putIfAbsent(key, label);
                }
            }
        });

        List<ResourceGroup> groups = new ArrayList<>();
        // 快捷模板：全部资源 / 全部业务资源（排除系统管理）
        groups.add(new ResourceGroup("__all__", "全部资源", ".*", "special"));
        groups.add(new ResourceGroup("__business__", "全部业务资源（不含系统管理）", "/api/(?!iam/).*", "special"));

        List<ResourceGroup> business = new ArrayList<>();
        List<ResourceGroup> system = new ArrayList<>();
        for (Map.Entry<String, String> e : labels.entrySet())
        {
            String key = e.getKey();
            ResourceGroup group = new ResourceGroup(
                    key,
                    e.getValue(),
                    PATTERN.getOrDefault(key, "/api/" + key + ".*"),
                    "iam".equals(key) ? "system" : "business");
            ("iam".equals(key) ? system : business).add(group);
        }
        groups.addAll(business);
        groups.addAll(system);
        return groups;
    }

    /** 取 {@code /api/} 后的第一个路径段；非 {@code /api/**} 或无首段返回 null。 */
    private static String firstSegment(String pattern)
    {
        if (pattern == null || !pattern.startsWith("/api/"))
        {
            return null;
        }
        String rest = pattern.substring("/api/".length());
        if (rest.isEmpty())
        {
            return null;
        }
        int slash = rest.indexOf('/');
        String seg = slash >= 0 ? rest.substring(0, slash) : rest;
        seg = seg.replaceAll("\\{.*$", "");
        return seg.isEmpty() ? null : seg;
    }

    /** 从控制器类读取 {@code @Tag(name)} 作为分组显示名。 */
    private static String tagLabel(HandlerMethod method)
    {
        Tag tag = method.getBeanType().getAnnotation(Tag.class);
        return tag == null ? null : tag.name();
    }

    /**
     * 提取端点路径模式：Spring 6/7 默认走 {@link PathPatternsRequestCondition}
     * （{@code getPatternsCondition()} 为 null），须优先取 {@code getPathPatternsCondition()}。
     */
    private static Set<String> patternsOf(org.springframework.web.servlet.mvc.method.RequestMappingInfo info)
    {
        if (info.getPathPatternsCondition() != null)
        {
            return info.getPathPatternsCondition().getPatternValues();
        }
        if (info.getPatternsCondition() != null)
        {
            return info.getPatternsCondition().getPatterns();
        }
        return Set.of();
    }
}
