package com.example.trainingdata.garmin;

import com.example.trainingdata.config.AppProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.time.Instant;

/**
 * Garmin Connect Personal API client (pull-only).
 * Exchanges the API key for a bearer token, caches it for ~23 hours, and retries once on 401.
 */
@Component
public class GarminClient {

    private static final String TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";

    private final RestClient rest;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private String bearer;
    private Instant bearerExpiresAt = Instant.EPOCH;

    public GarminClient(AppProperties props, ObjectMapper objectMapper) {
        this.rest = RestClient.builder().baseUrl(props.garmin().baseUrl()).build();
        this.objectMapper = objectMapper;
        this.apiKey = props.garmin().apiKey();
    }

    /** GET a Garmin path (including query string) and return the JSON body. */
    public JsonNode get(String pathAndQuery) {
        return get(pathAndQuery, true);
    }

    private JsonNode get(String pathAndQuery, boolean retryOn401) {
        try {
            return rest.get()
                    .uri(pathAndQuery)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + bearerToken())
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode().value() == 401 && retryOn401) {
                bearer = null; // token may have expired early; fetch a new one and retry once
                return get(pathAndQuery, false);
            }
            throw e;
        }
    }

    private synchronized String bearerToken() {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("GARMIN_API_KEY is not set");
        }
        if (bearer == null || Instant.now().isAfter(bearerExpiresAt)) {
            // Token endpoint returns text/plain, so read raw text. Accept either a bare token
            // or a JSON object with an access_token field.
            String raw = rest.post()
                    .uri(TOKEN_PATH)
                    .header(HttpHeaders.AUTHORIZATION, "ApiKey " + apiKey)
                    .accept(MediaType.ALL)
                    .retrieve()
                    .body(String.class);
            String token = null;
            if (raw != null && raw.trim().startsWith("{")) {
                try {
                    token = objectMapper.readTree(raw).path("access_token").asText(null);
                } catch (Exception ignored) {
                    // fall through to the error below
                }
            } else if (raw != null) {
                token = raw.trim();
            }
            if (token == null || token.isBlank()) {
                throw new IllegalStateException("Token response had no usable token: " + raw);
            }
            bearer = token;
            bearerExpiresAt = Instant.now().plusSeconds(23 * 3600);
        }
        return bearer;
    }
}
