package com.example.trainingdata.coach;

import com.example.trainingdata.config.AppProperties;
import com.example.trainingdata.storage.TrainingRecord;
import com.example.trainingdata.storage.TrainingRepository;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.ContentBlock;
import software.amazon.awssdk.services.bedrockruntime.model.ConversationRole;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseRequest;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseResponse;
import software.amazon.awssdk.services.bedrockruntime.model.InferenceConfiguration;
import software.amazon.awssdk.services.bedrockruntime.model.Message;

import java.time.LocalDate;
import java.util.List;

/**
 * Answers training questions with Claude on Amazon Bedrock.
 * Gathers the user's recent Garmin data as context and sends it with the question.
 */
@Service
public class CoachService {

    private static final String SYSTEM_PROMPT = """
            You are a training analyst for one athlete. Answer using only the data provided.
            Say when the data is insufficient. Be concise and specific, and cite dates and numbers.
            Do not give medical diagnoses.
            """;

    private final BedrockRuntimeClient bedrock;
    private final TrainingRepository repository;
    private final AppProperties props;

    public CoachService(BedrockRuntimeClient bedrock, TrainingRepository repository, AppProperties props) {
        this.bedrock = bedrock;
        this.repository = repository;
        this.props = props;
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
        return response.output().message().content().stream()
                .map(ContentBlock::text)
                .filter(t -> t != null)
                .reduce("", (a, b) -> a + b);
    }

    private String buildContext(LocalDate from, LocalDate to) {
        StringBuilder sb = new StringBuilder();
        for (String type : List.of("DAILY", "SLEEP", "ACTIVITY")) {
            sb.append(type).append(":\n");
            for (TrainingRecord r : repository.findByTypeAndDateRange(type, from.toString(), to.toString())) {
                sb.append(r.getPayload()).append('\n');
            }
        }
        return sb.toString();
    }
}
