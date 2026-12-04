package face_recognition.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtFilter jwtFilter;

    public SecurityConfig(JwtFilter jwtFilter) {
        this.jwtFilter = jwtFilter;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/", "/health", "/api/health").permitAll()
                        .requestMatchers("/api/auth/login", "/api/auth/register", "/api/auth/register-teacher").permitAll()
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/face/**").authenticated()
                        .requestMatchers("/api/users/register", "/api/users/register-teacher").permitAll()
                        .requestMatchers(
                                "/api/users/me", "/api/users/me/**",
                                "/api/users/change-email",
                                "/api/users/change-password",
                                "/api/users/change-username"
                        ).authenticated()
                        .requestMatchers("/api/users/**").hasRole("ADMIN")
                        .requestMatchers("/api/subjects/me", "/api/subjects/me/**").authenticated()
                        .requestMatchers("/api/subjects/*/avatar").authenticated()
                        .requestMatchers("/api/subjects/**").hasRole("ADMIN")
                        .requestMatchers("/api/student/classes/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/schedules/me").authenticated()
                        .requestMatchers("/api/schedules/**").hasRole("ADMIN")
                        .requestMatchers("/api/classes/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/sessions/active/me", "/api/sessions/stats/me").authenticated()
                        .requestMatchers("/api/sessions/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/attendance/manual", "/api/attendance/excuse", "/api/attendance/cancel-excuse").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/attendance/history/classes", "/api/attendance/history/export").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/admin/notifications/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/notifications/**").permitAll()
                        .requestMatchers("/api/subject-link/**").permitAll()
                        .requestMatchers("/api/password-reset/**").permitAll()
                        .requestMatchers("/uploads/**").permitAll()
                        .requestMatchers(
                                "/ws/**",           // WebSocket SockJS
                                "/ws/info",         // SockJS info endpoint
                                "/topic/**",        // STOMP topic
                                "/queue/**",        // STOMP user queue
                                "/user/**",         // STOMP user destination prefix
                                "/app/**",           // STOMP app prefix
                                "/api/debug/face/**"
                        ).permitAll()
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }




    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(List.of(
                "http://localhost:3002",
                "http://127.0.0.1:3002",
                "http://localhost:3000",
                "http://127.0.0.1:3000",
                "http://localhost",
                "https://localhost",
                "http://192.168.*:*",
                "http://10.*:*",
                "https://*.up.railway.app",
                "https://*.hf.space",
                "https://*.onrender.com",
                "capacitor://localhost",
                "ionic://localhost"
        ));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"));
        configuration.setExposedHeaders(List.of("Authorization"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }


}
