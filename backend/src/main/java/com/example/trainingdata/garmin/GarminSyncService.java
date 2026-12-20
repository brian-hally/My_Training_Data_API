package com.example.trainingdata.garmin;

import com.example.trainingdata.storage.TrainingRecord;
import com.example.trainingdata.storage.TrainingRepository;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

/** Pulls a date range from Garmin and stores each item in DynamoDB, overwriting by key. */
@Service
public class GarminSyncService {

    private final GarminClient garmin;
    private final TrainingRepository repository;

    public GarminSyncService(GarminClient garmin, TrainingRepository repository) {
        this.garmin = garmin;
        this.repository = repository;
    }

    public Map<String, Integer> sync(LocalDate from, LocalDate to) {
        String range = "startDate=" + from + "&endDate=" + to;
        Map<String, Integer> counts = new LinkedHashMap<>();

        counts.put("DAILY", store("DAILY",
                garmin.get("/usersummary-service/v2/dailysummaries?" + range)));
        counts.put("SLEEP", store("SLEEP",
                garmin.get("/sleep-service/sleep/dailySleepSummariesByDate?" + range)));
        counts.put("ACTIVITY", store("ACTIVITY",
                garmin.get("/activitylist-service/activities/search/activities?" + range + "&start=0&limit=100")));
        return counts;
    }

    /** Stores each item of a JSON array. Key = TYPE#date#id, so re-syncing overwrites the same row. */
    private int store(String type, JsonNode body) {
        // Garmin wraps some lists as {"data":[...]} and returns others as a bare array.
        JsonNode items = body == null ? null
                : body.isArray() ? body
                : body.path("data").isArray() ? body.get("data") : null;
        if (items == null) {
            throw new IllegalStateException(type + " response was not a JSON array: " + body);
        }
        int saved = 0;
        for (JsonNode item : items) {
            String date = dateOf(item);
            String id = idOf(type, item);
            if (date == null || id == null) {
                continue; // field names not confirmed yet; skip rather than write a bad key
            }
            repository.save(new TrainingRecord(
                    TrainingRepository.OWNER_PK,
                    type + "#" + date + "#" + id,
                    type,
                    date,
                    item.toString()));
            saved++;
        }
        return saved;
    }

    private String dateOf(JsonNode item) {
        for (String field : new String[]{"calendarDate", "date", "startTimeLocal"}) {
            if (item.hasNonNull(field)) {
                String v = item.get(field).asText();
                return v.length() >= 10 ? v.substring(0, 10) : v;
            }
        }
        return null;
    }

    private String idOf(String type, JsonNode item) {
        if (type.equals("ACTIVITY") && item.hasNonNull("activityId")) {
            return item.get("activityId").asText();
        }
        if (item.hasNonNull("summaryId")) {
            return item.get("summaryId").asText();
        }
        if (item.hasNonNull("uuid")) {
            return item.get("uuid").asText();
        }
        return type.equals("ACTIVITY") ? null : "day"; // one summary per day for daily/sleep
    }
}
