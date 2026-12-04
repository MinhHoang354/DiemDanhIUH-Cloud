package face_recognition.service;

import org.junit.jupiter.api.Test;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import static org.junit.jupiter.api.Assertions.*;

class AttendanceConsensusServiceTest {
    static class FakeClock extends Clock {
        private Instant instant = Instant.parse("2026-11-13T10:00:00Z");
        void advance(long millis) { instant = instant.plusMillis(millis); }
        @Override public ZoneId getZone() { return ZoneId.of("UTC"); }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return instant; }
    }

    @Test
    void requiresThreeDistinctFramesBeforeConfirming() {
        FakeClock time = new FakeClock();
        var engine = new AttendanceConsensusService(time);
        assertEquals(1, engine.accept("student",7,9,"frame1",.10).progress());
        time.advance(800);
        assertEquals(2, engine.accept("student",7,9,"frame2",.12).progress());
        time.advance(800);
        var third = engine.accept("student",7,9,"frame3",.14);
        assertTrue(third.confirmed());
        assertEquals(3, third.progress());
        assertEquals(.12, third.averageDistance(),1e-9);
        assertEquals(1,engine.accept("student",7,9,"frame4",.10).progress());
    }

    @Test
    void duplicateFrameDoesNotIncreaseProgress() {
        FakeClock time = new FakeClock();
        var engine = new AttendanceConsensusService(time);
        engine.accept("student",7,9,"same",.10);
        time.advance(800);
        var retry=engine.accept("student",7,9,"same",.10);
        assertFalse(retry.confirmed());
        assertEquals("REPLAY",retry.code());
        assertEquals(1,retry.progress());
    }

    @Test
    void tooFastFrameIsNotCounted() {
        FakeClock time = new FakeClock();
        var engine = new AttendanceConsensusService(time);
        engine.accept("student",7,9,"one",.10);
        time.advance(150);
        assertEquals("TOO_FAST",engine.accept("student",7,9,"two",.10).code());
        time.advance(300);
        assertEquals(2,engine.accept("student",7,9,"two",.10).progress());
    }

    @Test
    void expiredFramesCannotBeCombined() {
        FakeClock time = new FakeClock();
        var engine=new AttendanceConsensusService(time);
        engine.accept("student",7,9,"one",.10);
        time.advance(9100);
        assertEquals(1,engine.accept("student",7,9,"two",.10).progress());
    }

    @Test
    void newSessionOrSubjectMustStartNewProof() {
        FakeClock time = new FakeClock();
        var engine=new AttendanceConsensusService(time);
        engine.accept("student",7,9,"one",.10);
        time.advance(800);
        assertEquals(1,engine.accept("student",7,10,"two",.10).progress());
        time.advance(800);
        assertEquals(1,engine.accept("student",8,10,"three",.10).progress());
    }

    @Test
    void invalidDistanceResetsState() {
        FakeClock time = new FakeClock();
        var engine=new AttendanceConsensusService(time);
        engine.accept("student",7,9,"one",.10);
        time.advance(800);
        assertEquals("INVALID",engine.accept("student",7,9,"bad",.40).code());
        time.advance(800);
        assertEquals(1,engine.accept("student",7,9,"two",.10).progress());
    }

    @Test
    void explicitResetRemovesPreviousFrames() {
        FakeClock time = new FakeClock();
        var engine=new AttendanceConsensusService(time);
        engine.accept("student",7,9,"one",.10);
        time.advance(800);
        engine.clear("student");
        assertEquals(1,engine.accept("student",7,9,"two",.10).progress());
    }

    @Test
    void unstableDistancesRejectAttendanceAndReset() {
        FakeClock time = new FakeClock();
        var engine = new AttendanceConsensusService(time);
        engine.accept("student",7,9,"one",.03);
        time.advance(800);
        engine.accept("student",7,9,"two",.23);
        time.advance(800);
        var outcome=engine.accept("student",7,9,"three",.08);
        assertFalse(outcome.confirmed());
        assertEquals("UNSTABLE",outcome.code());
        time.advance(800);
        assertEquals(1,engine.accept("student",7,9,"four",.10).progress());
    }

    @Test
    void separateAccountsCannotShareProgress() {
        FakeClock time=new FakeClock();
        var engine=new AttendanceConsensusService(time);
        engine.accept("A",7,9,"one",.10);
        time.advance(800);
        assertEquals(1,engine.accept("B",7,9,"two",.10).progress());
    }
}
