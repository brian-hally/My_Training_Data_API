package com.example.trainingdata.storage;

import software.amazon.awssdk.enhanced.dynamodb.mapper.annotations.DynamoDbBean;
import software.amazon.awssdk.enhanced.dynamodb.mapper.annotations.DynamoDbPartitionKey;
import software.amazon.awssdk.enhanced.dynamodb.mapper.annotations.DynamoDbSortKey;

/**
 * One row in the single-table design.
 *
 * pk: "USER#<owner>"                (single user for now, but keeps the door open)
 * sk: "<TYPE>#<yyyy-MM-dd>#<summaryId>"  e.g. "ACTIVITY#2026-11-18#12345"
 * payload: the raw Garmin JSON, stored as a string so Garmin schema changes don't break writes.
 */
@DynamoDbBean
public class TrainingRecord {

    private String pk;
    private String sk;
    private String type;
    private String date;
    private String payload;

    public TrainingRecord() {}

    public TrainingRecord(String pk, String sk, String type, String date, String payload) {
        this.pk = pk;
        this.sk = sk;
        this.type = type;
        this.date = date;
        this.payload = payload;
    }

    @DynamoDbPartitionKey
    public String getPk() { return pk; }
    public void setPk(String pk) { this.pk = pk; }

    @DynamoDbSortKey
    public String getSk() { return sk; }
    public void setSk(String sk) { this.sk = sk; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public String getDate() { return date; }
    public void setDate(String date) { this.date = date; }

    public String getPayload() { return payload; }
    public void setPayload(String payload) { this.payload = payload; }
}
