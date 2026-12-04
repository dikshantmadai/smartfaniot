#include <ESP8266WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>

#define DHT_PIN D4
#define DHT_TYPE DHT11
#define ALARM_PIN D8

// L298N DC motor pins
#define MOTOR_ENA D0
#define MOTOR_IN1 D1
#define MOTOR_IN2 D2

const char* ssid = "test123";
const char* password = "12345678";

const char* mqttServer = "192.168.137.1";
const int mqttPort = 1883;
const char* mqttTopic = "iotthings/sensors";

const float ALARM_TEMPERATURE = 29.0;

WiFiClient espClient;
PubSubClient mqttClient(espClient);
DHT dht(DHT_PIN, DHT_TYPE);

bool alarmActive = false;
bool alarmOutputState = false;

unsigned long lastSensorRead = 0;
unsigned long lastAlarmChange = 0;

int motorSpeed = 800; // 0 to 1023

void connectWiFi() {
  Serial.print("Connecting to WiFi: ");
  Serial.println(ssid);

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.println("WiFi connected");
  Serial.print("NodeMCU IP: ");
  Serial.println(WiFi.localIP());
}

void connectMQTT() {
  while (!mqttClient.connected()) {
    Serial.print("Connecting to MQTT broker... ");

    String clientId = "NodeMCU-DHT11-" + String(ESP.getChipId());

    if (mqttClient.connect(clientId.c_str())) {
      Serial.println("connected");
    } else {
      Serial.print("failed, rc=");
      Serial.print(mqttClient.state());
      Serial.println(" retrying in 3 seconds");
      delay(3000);
    }
  }
}

void motorOff() {
  analogWrite(MOTOR_ENA, 0);
  digitalWrite(MOTOR_IN1, LOW);
  digitalWrite(MOTOR_IN2, LOW);
}

void motorOn() {
  digitalWrite(MOTOR_IN1, HIGH);
  digitalWrite(MOTOR_IN2, LOW);
  analogWrite(MOTOR_ENA, motorSpeed);
}

void controlMotor() {
  if (alarmActive) {
    motorOn();
  } else {
    motorOff();
  }
}

void controlAlarm() {
  if (!alarmActive) {
    digitalWrite(ALARM_PIN, LOW);
    alarmOutputState = false;
    return;
  }

  if (millis() - lastAlarmChange >= 500) {
    lastAlarmChange = millis();
    alarmOutputState = !alarmOutputState;
    digitalWrite(ALARM_PIN, alarmOutputState ? HIGH : LOW);
  }
}

void publishReading(float temperature) {
  String fanStatus = alarmActive ? "ON" : "OFF";

  String payload = "{";
  payload += "\"DeviceType\":\"DHT11 Temperature Alarm\",";
  payload += "\"Location\":\"Kitchen\",";
  payload += "\"Temperature\":" + String(temperature, 1) + ",";
  payload += "\"LightLevel\":0,";
  payload += "\"FanStatus\":\"" + fanStatus + "\",";
  payload += "\"LightStatus\":\"OFF\",";
  payload += "\"FanSpeed\":" + String(alarmActive ? motorSpeed : 0) + ",";
  payload += "\"AlarmActive\":" + String(alarmActive ? "true" : "false") + ",";
  payload += "\"MotorState\":\"" + fanStatus + "\",";
  payload += "\"Source\":\"realtime-iot\"";
  payload += "}";

  bool published = mqttClient.publish(mqttTopic, payload.c_str());

  if (published) {
    Serial.println("Published MQTT reading:");
    Serial.println(payload);
  } else {
    Serial.println("Failed to publish MQTT reading");
  }
}

void readTemperatureAndPublish() {
  float temperature = dht.readTemperature();

  if (isnan(temperature)) {
    Serial.println("Failed to read DHT11 temperature");
    return;
  }

  alarmActive = temperature >= ALARM_TEMPERATURE;

  Serial.print("Temperature: ");
  Serial.print(temperature, 1);
  Serial.println(" C");

  if (alarmActive) {
    Serial.println("ALARM: High temperature! Motor ON");
  } else {
    Serial.println("Temperature normal. Motor OFF");
  }

  publishReading(temperature);
}

void setup() {
  Serial.begin(115200);

  pinMode(ALARM_PIN, OUTPUT);
  digitalWrite(ALARM_PIN, LOW);

  pinMode(MOTOR_ENA, OUTPUT);
  pinMode(MOTOR_IN1, OUTPUT);
  pinMode(MOTOR_IN2, OUTPUT);
  motorOff();

  dht.begin();

  connectWiFi();

  mqttClient.setServer(mqttServer, mqttPort);
  connectMQTT();

  Serial.println("DHT11 + L298N DC motor alarm system started");
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  if (!mqttClient.connected()) {
    connectMQTT();
  }

  mqttClient.loop();

  controlAlarm();
  controlMotor();

  if (millis() - lastSensorRead >= 5000) {
    lastSensorRead = millis();
    readTemperatureAndPublish();
  }
}