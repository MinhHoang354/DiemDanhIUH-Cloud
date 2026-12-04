package face_recognition.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;

import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class WebSocketConfigTest {

    @Mock
    private FaceStompAuthInterceptor authInterceptor;

    @Mock
    private MessageBrokerRegistry registry;

    @Test
    void messageBrokerEnablesUserQueueAndTopicDestinations() {
        WebSocketConfig config = new WebSocketConfig(authInterceptor);
        config.configureMessageBroker(registry);

        verify(registry).enableSimpleBroker("/topic", "/queue");
        verify(registry).setApplicationDestinationPrefixes("/app");
        verify(registry).setUserDestinationPrefix("/user");
    }
}
