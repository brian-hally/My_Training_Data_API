package com.example.trainingdata.coach;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.Map;

@Validated
@RestController
@RequestMapping("/api/coach")
public class CoachController {

    public record Question(@NotBlank @Size(max = 2000) String question, Integer days) {}

    private final CoachService coach;

    public CoachController(CoachService coach) {
        this.coach = coach;
    }

    @PostMapping
    public Map<String, String> ask(@RequestBody Question body) {
        // Coach window is 7 days by default and capped at 7 to keep Bedrock input small.
        int days = body.days() == null ? 7 : Math.min(Math.max(body.days(), 1), 7);
        LocalDate to = LocalDate.now();
        LocalDate from = to.minusDays(days - 1); // today plus the 6 days before = 7 calendar days
        return Map.of("answer", coach.answer(body.question(), from, to));
    }
}
