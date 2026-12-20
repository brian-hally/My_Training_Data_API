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
        int days = body.days() == null ? 30 : Math.min(Math.max(body.days(), 1), 365);
        LocalDate to = LocalDate.now();
        LocalDate from = to.minusDays(days);
        return Map.of("answer", coach.answer(body.question(), from, to));
    }
}
