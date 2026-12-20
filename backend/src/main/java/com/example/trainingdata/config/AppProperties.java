package com.example.trainingdata.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Bound from application.yml. Secrets are supplied as environment variables
 * (ECS injects them from AWS Secrets Manager in the cloud).
 */
@ConfigurationProperties(prefix = "app")
public record AppProperties(
        Aws aws,
        Garmin garmin,
        Bedrock bedrock
) {
    public record Aws(String region, String tableName) {}

    public record Garmin(String baseUrl, String apiKey) {}

    public record Bedrock(String modelId, int maxTokens) {}
}
