# The share-link server as a container image — what Render builds (render.yaml
# at the repository root) and what `docker compose --profile server up` runs.
#
#   docker build -t temelo-server .
#   docker run -p 8080:8080 -e SPRING_DATASOURCE_URL=... temelo-server
#
# Configuration comes from the environment, as in application.properties:
# SPRING_DATASOURCE_URL / _USERNAME / _PASSWORD, TEMELO_CORS_ALLOWED_ORIGINS,
# and PORT (8080 unless the host assigns one).

# --- Build: the Maven wrapper in a full JDK. Tests are skipped here because
# they start PostgreSQL through Testcontainers, which needs a Docker daemon a
# build does not have; `./mvnw test` runs them before anything is pushed.
FROM eclipse-temurin:21-jdk AS build
WORKDIR /build
# The wrapper and the POM first, so the dependency download is a cached layer
# that only a POM change invalidates.
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline
COPY src/ src/
RUN ./mvnw -B -q -DskipTests package \
	&& cp target/server-*.jar application.jar \
	&& java -Djarmode=tools -jar application.jar extract --layers --destination extracted

# --- Run: a JRE only, as an unprivileged user. Spring Boot's layers go in
# separately, least- to most-often changed, so a code change ships a small
# layer on top of cached dependencies.
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S temelo && adduser -S temelo -G temelo
WORKDIR /application
COPY --from=build /build/extracted/dependencies/ ./
COPY --from=build /build/extracted/spring-boot-loader/ ./
COPY --from=build /build/extracted/snapshot-dependencies/ ./
COPY --from=build /build/extracted/application/ ./
# Class Data Sharing: start the application once at build time, up to the end
# of context refresh, and archive every class it loaded, so a real start maps
# them instead of loading and verifying them again — most of the start-up time
# on a tenth of a CPU. The training run has no database: Flyway, schema
# validation and Hibernate's metadata lookup are switched off for it alone (a
# class this skips is simply loaded normally later). The archive is only valid
# for this JVM and these flags, which is why it is made here, in the image
# that runs it; if it ever is not, the JVM ignores it and starts normally.
RUN java -XX:ArchiveClassesAtExit=application.jsa -XX:+UseSerialGC -XX:TieredStopAtLevel=1 \
	-Dspring.context.exit=onRefresh \
	-Dspring.flyway.enabled=false \
	-Dspring.jpa.hibernate.ddl-auto=none \
	-Dspring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false \
	-Dspring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect \
	-jar application.jar \
	&& chown temelo:temelo application.jsa
USER temelo
EXPOSE 8080
# Sized for a small instance (Render's free one is 512 MB and a tenth of a
# CPU): half the memory for the heap leaves the rest to metaspace, threads and
# the code cache, and stopping the JIT at its first tier trades peak speed this
# service never needs for a start that takes far less CPU. The serial
# collector is what the JVM picks on one CPU anyway; naming it keeps the CDS
# archive's flags and these the same.
ENTRYPOINT ["java", "-XX:SharedArchiveFile=application.jsa", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-XX:MaxRAMPercentage=50", "-jar", "application.jar"]
