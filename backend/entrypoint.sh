#!/usr/bin/env sh
set -eu

if [ -n "${DATABASE_URL:-}" ] && [ -z "${SPRING_DATASOURCE_URL:-}" ]; then
  stripped="${DATABASE_URL#postgres://}"
  stripped="${stripped#postgresql://}"
  creds="${stripped%%@*}"
  hostdb="${stripped#*@}"
  db_user="${creds%%:*}"
  db_pass="${creds#*:}"
  case "${hostdb}" in
    *\?*) sep="&" ;;
    *) sep="?" ;;
  esac
  export SPRING_DATASOURCE_URL="jdbc:postgresql://${hostdb}${sep}sslmode=prefer"
  export SPRING_DATASOURCE_USERNAME="${db_user}"
  export SPRING_DATASOURCE_PASSWORD="${db_pass}"
fi

if [ -n "${FACE_SERVICE_HOST:-}" ] && [ -z "${FACE_SERVICE_URL:-}" ]; then
  case "${FACE_SERVICE_HOST}" in
    http://*|https://*)
      export FACE_SERVICE_URL="${FACE_SERVICE_HOST}"
      ;;
    *)
      export FACE_SERVICE_URL="https://${FACE_SERVICE_HOST}"
      ;;
  esac
fi

exec java \
  -Xms96m \
  -Xmx260m \
  -XX:MaxMetaspaceSize=120m \
  -XX:+UseSerialGC \
  -Duser.timezone=Asia/Ho_Chi_Minh \
  -Djava.security.egd=file:/dev/./urandom \
  -jar /app/app.jar
