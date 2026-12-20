package com.example.trainingdata.garmin;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.Map;

/** Pulls data from Garmin for a date range and stores it. Call this to refresh the database. */
@RestController
@RequestMapping("/api/garmin/sync")
public class GarminSyncController {

    private final GarminSyncService sync;

    public GarminSyncController(GarminSyncService sync) {
        this.sync = sync;
    }

    @PostMapping
    public Map<String, Integer> sync(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                     @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("'to' must be on or after 'from'");
        }
        return sync.sync(from, to);
    }
}
