package me.ningyu.app.shuttle.iam.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.authorization.AuthenticatedAuthorizationManager;
import org.springframework.security.authorization.AuthorizationManagers;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Spring Security 配置：BCrypt 密码、JWT 无状态过滤链，认证 + ABAC 授权。
 *
 * <p>授权不在此用 RBAC 表达式，而是交给 jCasbin：{@code /api/**} 在认证之后
 * 叠加 {@link AbacAuthorizationManager}，以「主体 + 资源(URI) + 动作(HTTP 方法)」
 * 调用 {@code AccessDecisionService.allow} 统一判定。
 *
 * <p>认证边界（用户拍板「乘客端公开、管理端登录」）：乘客端的线路地图 / 班车时刻 /
 * 运营分析等只读查询接口匿名放行；其余 {@code /api/**} 一律要求登录 + 授权。
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig
{
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http,
                                                   JwtAuthFilter jwtAuthFilter,
                                                   AbacAuthorizationManager abacAuthorizationManager) throws Exception
    {
        http
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // 登录接口与登录页、静态资源、API 文档放行
                        .requestMatchers("/api/auth/login", "/login.html",
                                "/css/**", "/js/**", "/vendor/**", "/uploads/**",
                                "/favicon.ico", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                        // 权限判定接口：任何已登录用户都可查询自己的授权结果（用于前端显隐菜单/按钮），
                        // 仅要求登录、不再叠加 ABAC，否则 VIEWER（只读）无法 POST 查询自身权限
                        .requestMatchers("/api/auth/check").authenticated()
                        // 个人中心：任何已登录用户都可查看/维护自己的资料与密码，仅要求登录、不叠加 ABAC
                        // （/api/iam/** 的 ABAC 权限被 OPERATOR/VIEWER 排除，不能让非 ADMIN 无法改自己的资料）
                        .requestMatchers("/api/me", "/api/me/**").authenticated()
                        // 乘客端公开只读接口（线路地图 / 班车时刻 / 运营分析）
                        .requestMatchers(HttpMethod.GET,
                                "/api/app-config",
                                "/api/routes",
                                "/api/shapes/overview", "/api/shapes/*",
                                "/api/stops", "/api/stops/usage-summary",
                                "/api/trips/active-on/*", "/api/trips/by-route/*",
                                "/api/assignments/route/*",
                                "/api/stop-events/analysis").permitAll()
                        // 其余 API：先认证，再由 jCasbin 按角色授权
                        .requestMatchers("/api/**").access(AuthorizationManagers.allOf(
                                AuthenticatedAuthorizationManager.authenticated(),
                                abacAuthorizationManager))
                        // 静态页面暂放行（前端逐步接入认证）
                        .anyRequest().permitAll()
                )
                // 区分「未认证」与「无权限」：401 = 登录失效（前端清凭据跳登录页），
                // 403 = 已登录但无权限（前端保留登录态、仅提示）。
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(401);
                            response.setContentType("application/json;charset=UTF-8");
                            response.getWriter().write("{\"message\":\"未登录或登录已失效\"}");
                        })
                        .accessDeniedHandler((request, response, accessDeniedException) -> {
                            response.setStatus(403);
                            response.setContentType("application/json;charset=UTF-8");
                            response.getWriter().write("{\"message\":\"无权限执行该操作\"}");
                        }))
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder()
    {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(UserDetailsService userDetailsService, PasswordEncoder passwordEncoder)
    {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder);
        return new ProviderManager(provider);
    }
}
