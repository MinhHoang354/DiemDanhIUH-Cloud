package face_recognition.config;
import face_recognition.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.userdetails.UserDetailsService;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FaceStompAuthInterceptorTest {
 @Mock JwtUtil jwt;
 @Mock UserRepository users;
 @Mock UserDetailsService details;
 @Mock org.springframework.messaging.MessageChannel channel;
 FaceStompAuthInterceptor auth;
 @BeforeEach void init(){auth=new FaceStompAuthInterceptor(jwt,users,details);}
 private Message<?> frame(StompHeaderAccessor h){
   h.setLeaveMutable(true);
   return MessageBuilder.createMessage(new byte[0],h.getMessageHeaders());
 }
 @Test void missingJwtRejected(){
   assertThrows(AccessDeniedException.class,()->auth.preSend(frame(StompHeaderAccessor.create(StompCommand.CONNECT)),channel));
 }
 @Test void invalidJwtRejected(){
   var h=StompHeaderAccessor.create(StompCommand.CONNECT);
   h.addNativeHeader("Authorization","Bearer bad");
   when(jwt.validateToken("bad")).thenReturn(false);
   assertThrows(AccessDeniedException.class,()->auth.preSend(frame(h),channel));
 }
 @Test void rotatedSessionRejected(){
   var h=StompHeaderAccessor.create(StompCommand.CONNECT);
   h.addNativeHeader("Authorization","Bearer revoked");
   when(jwt.validateToken("revoked")).thenReturn(true);
   when(jwt.extractUsername("revoked")).thenReturn("studentA");
   when(jwt.extractSessionVersion("revoked")).thenReturn(1L);
   when(users.findByUsername("studentA")).thenReturn(Optional.of(
      face_recognition.model.User.builder().username("studentA").sessionVersion(2L).build()));
   assertThrows(AccessDeniedException.class,()->auth.preSend(frame(h),channel));
 }
 @Test void validJwtBindsPrincipal(){
   var h=StompHeaderAccessor.create(StompCommand.CONNECT);
   h.addNativeHeader("Authorization","Bearer valid");
   when(jwt.validateToken("valid")).thenReturn(true);
   when(jwt.extractUsername("valid")).thenReturn("studentA");
   when(jwt.extractSessionVersion("valid")).thenReturn(1L);
   when(users.findByUsername("studentA")).thenReturn(Optional.of(
      face_recognition.model.User.builder().username("studentA").sessionVersion(1L).build()));
   when(details.loadUserByUsername("studentA")).thenReturn(
      org.springframework.security.core.userdetails.User.withUsername("studentA").password("x").roles("STUDENT").build());
   auth.preSend(frame(h),channel);
   assertEquals("studentA",h.getUser().getName());
 }
 @Test void unauthenticatedMessagesRejected(){
   var send=StompHeaderAccessor.create(StompCommand.SEND);
   send.setDestination("/app/face/stream");
   var sub=StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
   sub.setDestination("/user/queue/face/result");
   assertThrows(AccessDeniedException.class,()->auth.preSend(frame(send),channel));
   assertThrows(AccessDeniedException.class,()->auth.preSend(frame(sub),channel));
 }
 @Test void publicSubscriptionRejected(){
   var sub=StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
   sub.setDestination("/topic/face/result");
   sub.setUser(()->"studentA");
   assertThrows(AccessDeniedException.class,()->auth.preSend(frame(sub),channel));
 }
}
