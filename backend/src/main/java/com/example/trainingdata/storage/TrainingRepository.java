package com.example.trainingdata.storage;

import com.example.trainingdata.config.AppProperties;
import org.springframework.stereotype.Repository;
import software.amazon.awssdk.enhanced.dynamodb.DynamoDbEnhancedClient;
import software.amazon.awssdk.enhanced.dynamodb.DynamoDbTable;
import software.amazon.awssdk.enhanced.dynamodb.Key;
import software.amazon.awssdk.enhanced.dynamodb.TableSchema;
import software.amazon.awssdk.enhanced.dynamodb.model.QueryConditional;

import java.util.List;

@Repository
public class TrainingRepository {

    public static final String OWNER_PK = "USER#me";

    private final DynamoDbTable<TrainingRecord> table;

    public TrainingRepository(DynamoDbEnhancedClient client, AppProperties props) {
        this.table = client.table(props.aws().tableName(), TableSchema.fromBean(TrainingRecord.class));
    }

    public void save(TrainingRecord record) {
        table.putItem(record);
    }

    /**
     * Returns records of one type whose date is between from and to (inclusive, yyyy-MM-dd).
     * Relies on the sort key being "TYPE#date#...", so a range query on the sort key does the filtering.
     */
    public List<TrainingRecord> findByTypeAndDateRange(String type, String fromDate, String toDate) {
        QueryConditional condition = QueryConditional.sortBetween(
                Key.builder().partitionValue(OWNER_PK).sortValue(type + "#" + fromDate).build(),
                Key.builder().partitionValue(OWNER_PK).sortValue(type + "#" + toDate + "~").build());
        return table.query(condition).items().stream().toList();
    }
}
