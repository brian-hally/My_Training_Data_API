# Multi-stage build: Node builds the React app, Maven builds the Spring jar,
# and the final image runs the jar and serves the built frontend from /app/static.

FROM node:22-alpine AS frontend
WORKDIR /fe
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /be
COPY backend/pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY backend/src ./src
RUN mvn -q -B -DskipTests package

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=backend /be/target/training-data-api-0.1.0.jar app.jar
COPY --from=frontend /fe/dist ./static
USER app
EXPOSE 8080
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75"
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -Dspring.web.resources.static-locations=file:/app/static/ -jar /app/app.jar"]
