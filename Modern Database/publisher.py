import csv
import json
import time
from pathlib import Path

import paho.mqtt.client as mqtt


CSV_PATH = Path(r"D:\Desktop 2\Modern Database\Smart_Fan_and_Lighting_Automation_Dataset.csv")
MQTT_BROKER = "localhost"
MQTT_PORT = 1883
MQTT_TOPIC = "iotthings/sensors"
PUBLISH_INTERVAL_SECONDS = 0.05


def main():
    client = mqtt.Client()
    client.connect(MQTT_BROKER, MQTT_PORT, keepalive=60)
    client.loop_start()

    try:
        with CSV_PATH.open(mode="r", encoding="utf-8-sig", newline="") as csv_file:
            reader = csv.DictReader(csv_file)

            for row in reader:
                payload = json.dumps(row)
                result = client.publish(MQTT_TOPIC, payload)
                result.wait_for_publish()

                print(row.get("ReadingID", ""))
                time.sleep(PUBLISH_INTERVAL_SECONDS)
    finally:
        client.loop_stop()
        client.disconnect()


if __name__ == "__main__":
    main()
