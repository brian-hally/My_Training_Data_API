package com.example.trainingdata.api;

import com.example.trainingdata.storage.TrainingRecord;
import com.example.trainingdata.storage.TrainingRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/** Read endpoints the React frontend uses. All are behind Cognito auth at the load balancer. */
@RestController
@RequestMapping("/api")
public class DataController {

    private final TrainingRepository repository;
    private final ObjectMapper mapper;

    public DataController(TrainingRepository repository, ObjectMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @GetMapping("/activities")
    public List<JsonNode> activities(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                     @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return read("ACTIVITY", from, to);
    }

    @GetMapping("/dailies")
    public List<JsonNode> dailies(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                  @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return read("DAILY", from, to);
    }

    @GetMapping("/sleep")
    public List<JsonNode> sleep(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return read("SLEEP", from, to);
    }

    private List<JsonNode> read(String type, LocalDate from, LocalDate to) {
        return repository.findByTypeAndDateRange(type, from.toString(), to.toString()).stream()
                .map(TrainingRecord::getPayload)
                .map(this::parse)
                .toList();
    }

    private JsonNode parse(String json) {
        try {
            return mapper.readTree(json);
        } catch (Exception e) {
            throw new IllegalStateException("Stored payload is not valid JSON", e);
        }
    }
}
