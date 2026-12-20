module com.example.my_training_data_api {
    requires javafx.controls;
    requires javafx.fxml;


    opens com.example.my_training_data_api to javafx.fxml;
    exports com.example.my_training_data_api;
}