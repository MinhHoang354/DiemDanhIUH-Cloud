
package face_recognition.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.*;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    private final FaceStompAuthInterceptor auth;
    public WebSocketConfig(FaceStompAuthInterceptor auth) { this.auth = auth; }
    @Override public void configureClientInboundChannel(ChannelRegistration r) { r.interceptors(auth); }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic", "/queue");
        config.setApplicationDestinationPrefixes("/app");
        config.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns(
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
                )
                .withSockJS();
    }

    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
        registration.setMessageSizeLimit(512 * 1024);
        registration.setSendBufferSizeLimit(1024 * 1024);
        registration.setSendTimeLimit(20000);
    }
}