# Ejemplo: Proyecto Java / Spring Boot sobre ai-dev-core
FROM ai-dev-core:latest

RUN apt-get update && apt-get install -y --no-install-recommends \
    openjdk-17-jdk \
    maven \
    && rm -rf /var/lib/apt/lists/*

ENV JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
WORKDIR /workspace
