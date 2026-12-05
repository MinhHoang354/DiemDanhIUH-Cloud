package face_recognition.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

/**
 * Ensures PostgreSQL primary-key sequences are attached and synchronized with MAX(id) on every startup.
 * Prevents duplicate-key (pkey) collisions after migrations or Hibernate SEQUENCE -> IDENTITY upgrades.
 */
@Slf4j
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@RequiredArgsConstructor
public class PostgresSequenceSyncInitializer implements ApplicationRunner {

    private static final List<String> LEGACY_AUTO_TABLES = List.of(
            "schedules",
            "audit_logs",
            "system_settings"
    );

    private final DataSource dataSource;

    @Override
    public void run(ApplicationArguments args) {
        try (Connection conn = dataSource.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            if (product == null || !product.toLowerCase().contains("postgresql")) {
                return;
            }

            // 1. Ensure legacy @GeneratedValue tables have a default serial sequence on id column
            for (String table : LEGACY_AUTO_TABLES) {
                ensureIdSequenceAttached(conn, table);
            }

            // 2. Sync ALL public tables that have a serial/identity sequence on an integer/bigint column
            List<String[]> tableSeqPairs = new ArrayList<>();
            String findSeqSql = """
                    SELECT table_name, column_name, pg_get_serial_sequence('public.' || quote_ident(table_name), column_name) AS seq_name
                    FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND data_type IN ('smallint', 'integer', 'bigint')
                      AND pg_get_serial_sequence('public.' || quote_ident(table_name), column_name) IS NOT NULL
                    """;
            try (PreparedStatement ps = conn.prepareStatement(findSeqSql);
                 ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    tableSeqPairs.add(new String[]{
                            rs.getString("table_name"),
                            rs.getString("column_name"),
                            rs.getString("seq_name")
                    });
                }
            }

            int synced = 0;
            try (Statement st = conn.createStatement()) {
                for (String[] pair : tableSeqPairs) {
                    String table = pair[0];
                    String col = pair[1];
                    String seq = pair[2];
                    if (!isSafeIdentifier(table) || !isSafeIdentifier(col) || seq == null || seq.isBlank()) {
                        continue;
                    }
                    long nextVal = queryMaxId(conn, table, col) + 1L;
                    try (PreparedStatement setPs = conn.prepareStatement("SELECT setval(?, ?, false)")) {
                        setPs.setString(1, seq);
                        setPs.setLong(2, nextVal);
                        setPs.execute();
                        synced++;
                    }
                }

                // 3. Also sync leftover Hibernate *_seq sequences if they exist
                for (String table : LEGACY_AUTO_TABLES) {
                    String hibSeq = table + "_seq";
                    if (sequenceExists(conn, hibSeq) && tableExists(conn, table)) {
                        long nextVal = queryMaxId(conn, table, "id") + 1L;
                        try (PreparedStatement setPs = conn.prepareStatement("SELECT setval(?, ?, false)")) {
                            setPs.setString(1, "public." + hibSeq);
                            setPs.setLong(2, nextVal);
                            setPs.execute();
                        }
                    }
                }
            }
            log.info("PostgreSQL sequence sync completed for {} column sequence(s).", synced);
        } catch (Exception ex) {
            log.warn("PostgreSQL sequence sync skipped/warned: {}", ex.getMessage());
        }
    }

    private void ensureIdSequenceAttached(Connection conn, String table) throws Exception {
        if (!isSafeIdentifier(table) || !tableExists(conn, table)) {
            return;
        }
        String checkSql = """
                SELECT column_default, is_identity
                FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = ? AND column_name = 'id'
                """;
        String colDefault = null;
        String isIdentity = null;
        try (PreparedStatement ps = conn.prepareStatement(checkSql)) {
            ps.setString(1, table);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    return;
                }
                colDefault = rs.getString("column_default");
                isIdentity = rs.getString("is_identity");
            }
        }
        if ((colDefault == null || colDefault.isBlank()) && !"YES".equalsIgnoreCase(isIdentity)) {
            String seqName = table + "_id_seq";
            long nextVal = queryMaxId(conn, table, "id") + 1L;
            try (Statement st = conn.createStatement()) {
                st.execute("CREATE SEQUENCE IF NOT EXISTS public." + seqName);
                st.execute("ALTER TABLE public." + table + " ALTER COLUMN id SET DEFAULT nextval('public." + seqName + "'::regclass)");
                st.execute("ALTER SEQUENCE public." + seqName + " OWNED BY public." + table + ".id");
            }
            try (PreparedStatement setPs = conn.prepareStatement("SELECT setval(?, ?, false)")) {
                setPs.setString(1, "public." + seqName);
                setPs.setLong(2, nextVal);
                setPs.execute();
            }
            log.info("Attached PostgreSQL sequence {} to {}.id starting at {}", seqName, table, nextVal);
        }
    }

    private long queryMaxId(Connection conn, String table, String col) throws Exception {
        String sql = "SELECT COALESCE(MAX(\"" + col + "\"), 0) FROM public.\"" + table + "\"";
        try (Statement st = conn.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            return rs.next() ? rs.getLong(1) : 0L;
        }
    }

    private boolean tableExists(Connection conn, String table) throws Exception {
        String sql = "SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ?";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, table);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    private boolean sequenceExists(Connection conn, String seq) throws Exception {
        String sql = "SELECT 1 FROM information_schema.sequences WHERE sequence_schema = 'public' AND sequence_name = ?";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, seq);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    private boolean isSafeIdentifier(String name) {
        return name != null && name.matches("^[a-zA-Z0-9_]+$");
    }
}
