import csv
import json
import time
from datetime import datetime
from pathlib import Path

import paho.mqtt.client as mqtt


CSV_PATH = Path(r"D:\Desktop 2\Modern Database\Smart_Fan_and_Lighting_Automation_Dataset.csv")
MQTT_BROKER = "localhost"
MQTT_PORT = 1883
MQTT_TOPIC = "iotthings/sensors"
PUBLISH_INTERVAL_SECONDS = 1


def read_rows():
    with CSV_PATH.open(mode="r", encoding="utf-8-sig", newline="") as csv_file:
        return list(csv.DictReader(csv_file))


def main():
    rows = read_rows()

    if not rows:
        raise RuntimeError(f"No rows found in {CSV_PATH}")

    client = mqtt.Client()
    client.connect(MQTT_BROKER, MQTT_PORT, keepalive=60)
    client.loop_start()

    run_id = datetime.now().strftime("%Y%m%d%H%M%S")
    counter = 1

    try:
        while True:
            for row in rows:
                live_row = dict(row)
                live_row["ReadingID"] = f"LIVE{run_id}{counter:06d}"
                live_row["Timestamp"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

                payload = json.dumps(live_row)
                result = client.publish(MQTT_TOPIC, payload)
                result.wait_for_publish()

                print(live_row["ReadingID"])
                counter += 1
                time.sleep(PUBLISH_INTERVAL_SECONDS)
    except KeyboardInterrupt:
        print("\nLive publisher stopped.")
    finally:
        client.loop_stop()
        client.disconnect()


if __name__ == "__main__":
    main()
