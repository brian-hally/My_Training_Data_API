package com.example.trainingdata.coach;

import com.example.trainingdata.config.AppProperties;
import com.example.trainingdata.storage.TrainingRecord;
import com.example.trainingdata.storage.TrainingRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.ContentBlock;
import software.amazon.awssdk.services.bedrockruntime.model.ConversationRole;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseRequest;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseResponse;
import software.amazon.awssdk.services.bedrockruntime.model.InferenceConfiguration;
import software.amazon.awssdk.services.bedrockruntime.model.Message;

import java.time.LocalDate;
import java.util.Locale;

/**
 * Answers training questions with Claude on Amazon Bedrock.
 * Gathers the user's recent Garmin data as context and sends it with the question.
 */
@Service
public class CoachService {

    private static final Logger log = LoggerFactory.getLogger(CoachService.class);

    private static final String SYSTEM_PROMPT = """
            You are a training analyst for one athlete. Answer using only the data provided.
            Say when the data is insufficient. Be concise and specific, and cite dates and numbers.
            Do not give medical diagnoses.
            """;

    private final BedrockRuntimeClient bedrock;
    private final TrainingRepository repository;
    private final AppProperties props;
    private final ObjectMapper objectMapper;

    public CoachService(BedrockRuntimeClient bedrock, TrainingRepository repository, AppProperties props,
                        ObjectMapper objectMapper) {
        this.bedrock = bedrock;
        this.repository = repository;
        this.props = props;
        this.objectMapper = objectMapper;
    }

    public String answer(String question, LocalDate from, LocalDate to) {
        String context = buildContext(from, to);

        ConverseRequest request = ConverseRequest.builder()
                .modelId(props.bedrock().modelId())
                .system(b -> b.text(SYSTEM_PROMPT))
                .messages(Message.builder()
                        .role(ConversationRole.USER)
                        .content(ContentBlock.fromText(
                                "Training data (JSON, " + from + " to " + to + "):\n" + context
                                        + "\n\nQuestion: " + question))
                        .build())
                .inferenceConfig(InferenceConfiguration.builder()
                        .maxTokens(props.bedrock().maxTokens())
                        .build())
                .build();

        ConverseResponse response = bedrock.converse(request);
        log.info("Coach call: context={} chars, inputTokens={}, outputTokens={}",
                context.length(), response.usage().inputTokens(), response.usage().outputTokens());
        return response.output().message().content().stream()
                .map(ContentBlock::text)
                .filter(t -> t != null)
                .reduce("", (a, b) -> a + b);
    }

    /**
     * Sends only what the coach needs: five fields per activity, and two sleep averages
     * calculated here (same rules as the dashboard tiles in App.tsx).
     */
    private String buildContext(LocalDate from, LocalDate to) {
        ArrayNode activities = objectMapper.createArrayNode();
        for (TrainingRecord r : repository.findByTypeAndDateRange("ACTIVITY", from.toString(), to.toString())) {
            JsonNode a = parse(r.getPayload());
            if (a == null) continue;
            ObjectNode row = activities.addObject();
            String start = a.path("startTimeLocal").asText("");
            row.put("date", start.length() >= 10 ? start.substring(0, 10) : start);
            row.put("activityType", a.path("activityType").path("typeKey").asText(""));
            row.put("durationSeconds", a.path("duration").asDouble(0));
            row.put("distanceMetres", a.path("distance").asDouble(0));
            row.put("averageHr", a.path("averageHR").asDouble(0));
            row.put("calories", a.path("calories").asDouble(0));
        }

        ArrayNode restingHr = objectMapper.createArrayNode();
        for (TrainingRecord r : repository.findByTypeAndDateRange("DAILY", from.toString(), to.toString())) {
            JsonNode d = parse(r.getPayload());
            if (d == null) continue;
            ObjectNode row = restingHr.addObject();
            row.put("date", d.path("calendarDate").asText(r.getDate()));
            JsonNode rhr = d.path("heartRate").path("restingValue");
            if (rhr.isNumber()) {
                row.put("restingHr", rhr.asInt());
            } else {
                row.putNull("restingHr");
            }
        }

        double sleepSecsSum = 0;
        int sleepNights = 0;
        double scoreSum = 0;
        int scoreNights = 0;
        for (TrainingRecord r : repository.findByTypeAndDateRange("SLEEP", from.toString(), to.toString())) {
            JsonNode s = parse(r.getPayload());
            if (s == null) continue;
            double secs = s.path("sleepTimeSeconds").asDouble(0);
            if (secs > 0) {
                sleepSecsSum += secs;
                sleepNights++;
            }
            JsonNode score = s.path("sleepScores").path("overall").path("value");
            if (score.isNumber()) {
                scoreSum += score.asDouble();
                scoreNights++;
            }
        }
        String hours = sleepNights == 0 ? "n/a"
                : String.format(Locale.ROOT, "%.2f", sleepSecsSum / sleepNights / 3600);
        String score = scoreNights == 0 ? "n/a" : String.valueOf(Math.round(scoreSum / scoreNights));

        return "RESTING_HR_BY_DAY (bpm):\n" + restingHr + "\n"
                + "ACTIVITIES (date, durationSeconds, distanceMetres, averageHr in bpm, calories in kcal):\n"
                + activities + "\n"
                + "SLEEP_AVERAGES: averageSleepHours=" + hours + " over " + sleepNights + " nights; "
                + "averageSleepScore=" + score + " over " + scoreNights + " nights\n";
    }

    private JsonNode parse(String payload) {
        try {
            return objectMapper.readTree(payload);
        } catch (JsonProcessingException e) {
            return null;
        }
    }
}
