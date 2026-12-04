require("dotenv").config();

const mqtt = require("mqtt");
const { MongoClient } = require("mongodb");

const MQTT_URL = process.env.MQTT_URL || "mqtt://localhost:1883";
const MQTT_TOPIC = process.env.MQTT_TOPIC || "iotthings/sensors";
const MONGODB_URL = process.env.MONGODB_URL || "mongodb://localhost:27017/";
const MONGODB_DATABASE = process.env.MONGODB_DATABASE || "iotthings";
const MONGODB_COLLECTION = process.env.MONGODB_COLLECTION || "sensor_readings";
const MONGODB_REALTIME_COLLECTION =
  process.env.MONGODB_REALTIME_COLLECTION || "realtime_sensor_readings";

const NUMERIC_FIELDS = ["Temperature", "Humidity", "LightLevel", "FanSpeed"];

function normalizeReading(reading) {
  const normalized = {};

  for (const [key, value] of Object.entries(reading)) {
    normalized[key] = value === "" ? null : value;
  }

  for (const field of NUMERIC_FIELDS) {
    if (normalized[field] !== null && normalized[field] !== undefined) {
      const numberValue = Number(normalized[field]);

      if (Number.isNaN(numberValue)) {
        throw new Error(`${field} must be numeric, received: ${normalized[field]}`);
      }

      normalized[field] = numberValue;
    }
  }

  if (normalized.Timestamp) {
    const timestamp = new Date(normalized.Timestamp);

    if (Number.isNaN(timestamp.getTime())) {
      throw new Error(`Timestamp is invalid: ${normalized.Timestamp}`);
    }

    normalized.Timestamp = timestamp;
  }

  return normalized;
}

async function startSubscriber() {
  const mongoClient = new MongoClient(MONGODB_URL);
  await mongoClient.connect();

  const collection = mongoClient
    .db(MONGODB_DATABASE)
    .collection(MONGODB_COLLECTION);
  const realtimeCollection = mongoClient
    .db(MONGODB_DATABASE)
    .collection(MONGODB_REALTIME_COLLECTION);

  console.log(`Connected to MongoDB: ${MONGODB_DATABASE}.${MONGODB_COLLECTION}`);
  console.log(`Connected to MongoDB: ${MONGODB_DATABASE}.${MONGODB_REALTIME_COLLECTION}`);

  const mqttClient = mqtt.connect(MQTT_URL);

  mqttClient.on("connect", () => {
    console.log(`Connected to MQTT broker: ${MQTT_URL}`);

    mqttClient.subscribe(MQTT_TOPIC, (error) => {
      if (error) {
        console.error(`MQTT subscribe error: ${error.message}`);
        return;
      }

      console.log(`Subscribed to topic: ${MQTT_TOPIC}`);
    });
  });

  mqttClient.on("message", async (topic, message) => {
    try {
      const parsedMessage = JSON.parse(message.toString());
      const reading = normalizeReading(parsedMessage);
      reading.Timestamp = reading.Timestamp || new Date();
      reading.ReadingID = reading.ReadingID || `MQTT-${Date.now()}`;

      const targetCollection =
        reading.Source === "realtime-iot" ? realtimeCollection : collection;

      await targetCollection.insertOne(reading);

      console.log(`Saved: ${reading.ReadingID}`);
    } catch (error) {
      console.error(`Failed to process MQTT message from ${topic}: ${error.message}`);
    }
  });

  mqttClient.on("error", (error) => {
    console.error(`MQTT connection error: ${error.message}`);
  });

  process.on("SIGINT", async () => {
    console.log("\nShutting down subscriber...");
    mqttClient.end(true);
    await mongoClient.close();
    process.exit(0);
  });
}

startSubscriber().catch((error) => {
  console.error(`Subscriber startup error: ${error.message}`);
  process.exit(1);
});
