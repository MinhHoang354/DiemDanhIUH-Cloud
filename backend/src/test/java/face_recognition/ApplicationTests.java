package face_recognition;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = "face.websocket.container.enabled=false")
class ApplicationTests {

	@Test
	void contextLoads() {
	}

}
