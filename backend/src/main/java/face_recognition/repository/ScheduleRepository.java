package face_recognition.repository;

import face_recognition.model.Schedule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import java.time.DayOfWeek;
import java.util.List;

@Repository
public interface ScheduleRepository extends
        JpaRepository<Schedule, Long>,
        JpaSpecificationExecutor<Schedule> {

    @Query("SELECT COUNT(s) FROM Subject s WHERE s.isTrained = true")
    long countTrained();

    List<Schedule> findByIsActiveTrueAndDayOfWeek(DayOfWeek dayOfWeek);

    boolean existsByClassRoomIdAndDayOfWeekAndStartTime(
            Long classRoomId,
            java.time.DayOfWeek dayOfWeek,
            java.time.LocalTime startTime
    );
}