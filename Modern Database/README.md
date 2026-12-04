# IoThings Smart Home Automation Project

## Current Status

The IoThings dataset now contains 5000 sensor readings. The full dataset has been published through this pipeline:

```text
CSV Dataset -> Python Publisher -> Mosquitto MQTT Broker -> Node.js Subscriber -> MongoDB
```

MongoDB details:

```text
Database: iotthings
Collection: sensor_readings
Document count: 5000
```

Current MongoDB indexes:

```text
_id_
ReadingID_1 unique
DeviceType_1
Location_1
Timestamp_1
```

## Project Files

```text
Smart_Fan_and_Lighting_Automation_Dataset.csv  5000-row dataset
publisher.py                                  Python MQTT publisher
subscriber.js                                 Node.js MQTT subscriber
server.js                                     Express CRUD and analytics API
.env                                          Project configuration
```

## Run Commands

Start the MQTT subscriber:

```powershell
cd "D:\Desktop 2\Modern Database"
node subscriber.js
```

Publish the 5000-row CSV dataset:

```powershell
cd "D:\Desktop 2\Modern Database"
.\.venv\Scripts\activate
python .\publisher.py
```

Start the API server:

```powershell
cd "D:\Desktop 2\Modern Database"
node server.js
```

Expected API startup output:

```text
Connected to MongoDB
API Server running on port 3000
```

Open the dashboard:

```text
http://localhost:3000/dashboard
```

## API Endpoints

The API reads from the 5000-row MongoDB dataset in `iotthings.sensor_readings`.

CRUD endpoints:

```text
GET    http://localhost:3000/readings
GET    http://localhost:3000/readings/SR0001
POST   http://localhost:3000/readings
PUT    http://localhost:3000/readings/SR0001
DELETE http://localhost:3000/readings/SR0001
```

Analytics endpoints:

```text
GET http://localhost:3000/analytics/avg-temperature
GET http://localhost:3000/analytics/avg-humidity
GET http://localhost:3000/analytics/fan-on-count
GET http://localhost:3000/analytics/light-on-count
GET http://localhost:3000/analytics/max-temperature
GET http://localhost:3000/analytics/record-count
GET http://localhost:3000/analytics/avg-light-level
GET http://localhost:3000/analytics/fan-status-counts
GET http://localhost:3000/analytics/light-status-counts
GET http://localhost:3000/analytics/fan-speed-distribution
GET http://localhost:3000/analytics/records-by-device-type
GET http://localhost:3000/analytics/records-by-location
GET http://localhost:3000/analytics/max-temperature-by-location
GET http://localhost:3000/analytics/temperature-trend
```

## Dashboard Visualizations

The dashboard page displays 10 Chart.js visualizations:

```text
1. Average Temperature by Location
2. Average Humidity by Location
3. Average Light Level by Location
4. Fan ON vs OFF
5. Light ON vs OFF
6. Fan Speed Distribution
7. Sensor Records by Device Type
8. Sensor Records by Location
9. Maximum Temperature by Location
10. Temperature Trend Over Time, limited to the latest 100 temperature records
```

## Add New Dataset and Refresh Dashboard

Use this workflow when you want to add new sensor readings and immediately see the charts change.

### 1. Add New Rows

Open this file:

```text
new_sensor_readings.csv
```

Add new records using the same columns:

```text
ReadingID,DeviceID,DeviceType,Location,Temperature,Humidity,LightLevel,FanStatus,FanSpeed,LightStatus,Timestamp
```

Use new unique `ReadingID` values such as `SR5001`, `SR5002`, and `SR5003`.

### 2. Import the New Dataset

Run:

```powershell
cd "D:\Desktop 2\Modern Database"
npm.cmd run import:new
```

This command:

```text
1. Reads new_sensor_readings.csv
2. Converts empty values to null
3. Converts numeric fields to numbers
4. Converts Timestamp to a Date
5. Inserts new ReadingID records
6. Updates existing ReadingID records
7. Recreates/checks the required indexes
```

### 3. Start or Restart the API Server

```powershell
cd "D:\Desktop 2\Modern Database"
node server.js
```

### 4. Open the Dashboard

```text
http://localhost:3000/dashboard
```

If the dashboard is already open, press `Ctrl + R` to refresh it. The charts read from MongoDB through the API, so new MongoDB data appears after refresh.

### 5. Import a Different CSV File

You can also import another CSV file by passing its path:

```powershell
node import_new_dataset.js ".\my_other_new_dataset.csv"
```

## Postman Testing

1. Start MongoDB.
2. Start Mosquitto.
3. Run `node subscriber.js` if testing live MQTT ingestion.
4. Run `python .\publisher.py` to publish the 5000-row dataset.
5. Run `node server.js`.
6. Open Postman and test each CRUD endpoint.
7. Test every analytics endpoint.
8. Open MongoDB Compass and verify:

```text
Database: iotthings
Collection: sensor_readings
Documents: 5000
Indexes: _id_, ReadingID_1, DeviceType_1, Location_1, Timestamp_1
```

## Verification Commands

Check document count and indexes:

```powershell
node -e "const { MongoClient } = require('mongodb'); (async()=>{const c=new MongoClient('mongodb://localhost:27018,localhost:27019,localhost:27020/?replicaSet=rs0'); await c.connect(); const col=c.db('iotthings').collection('sensor_readings'); console.log('Documents:', await col.countDocuments()); console.log(await col.indexes()); await c.close();})()"
```

## Safe MongoDB Replica Set Setup

This setup avoids port `27017` because the normal MongoDB Windows service already uses it.

Replica set details:

```text
Replica set name: rs0
Node 1: localhost:27018
Node 2: localhost:27019
Node 3: localhost:27020
Database: iotthings
Collection: sensor_readings
MongoDB version: 8.3.1
```

### 1. Create Data Folders

Open Windows PowerShell as Administrator and run:

```powershell
New-Item -ItemType Directory -Force -Path C:\data\rs1
New-Item -ItemType Directory -Force -Path C:\data\rs2
New-Item -ItemType Directory -Force -Path C:\data\rs3
```

### 2. Start Node 1

Open PowerShell window 1:

```powershell
& "C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --replSet rs0 --port 27018 --dbpath C:\data\rs1 --bind_ip localhost
```

### 3. Start Node 2

Open PowerShell window 2:

```powershell
& "C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --replSet rs0 --port 27019 --dbpath C:\data\rs2 --bind_ip localhost
```

### 4. Start Node 3

Open PowerShell window 3:

```powershell
& "C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --replSet rs0 --port 27020 --dbpath C:\data\rs3 --bind_ip localhost
```

Keep all three windows open while testing.

### 5. Initiate Replica Set

Open PowerShell window 4:

```powershell
& "C:\Program Files\MongoDB\Server\8.3\bin\mongosh.exe" --port 27018
```

Inside `mongosh`, run:

```javascript
rs.initiate({
  _id: "rs0",
  members: [
    { _id: 0, host: "localhost:27018" },
    { _id: 1, host: "localhost:27019" },
    { _id: 2, host: "localhost:27020" }
  ]
})
```

### 6. Check Replica Set Status

Inside `mongosh`, run:

```javascript
rs.status()
```

Simple PRIMARY and SECONDARY view:

```javascript
rs.status().members.map(member => ({
  name: member.name,
  state: member.stateStr
}))
```

Expected result:

```javascript
[
  { name: "localhost:27018", state: "PRIMARY" },
  { name: "localhost:27019", state: "SECONDARY" },
  { name: "localhost:27020", state: "SECONDARY" }
]
```

The exact PRIMARY can be different. That is normal. A healthy 3-node replica set should show one `PRIMARY` and two `SECONDARY` nodes.

### 7. Verify Replica Set Works

Check which node is primary:

```javascript
db.hello()
```

Insert a test document:

```javascript
use iotthings
db.sensor_readings.insertOne({
  ReadingID: "REPLICA_TEST_001",
  DeviceID: "TEST001",
  DeviceType: "Test Sensor",
  Location: "Test Room",
  Temperature: 25,
  Humidity: null,
  LightLevel: null,
  FanStatus: "OFF",
  FanSpeed: null,
  LightStatus: "OFF",
  Timestamp: new Date()
})
```

Read it back:

```javascript
db.sensor_readings.findOne({ ReadingID: "REPLICA_TEST_001" })
```

Delete the test document:

```javascript
db.sensor_readings.deleteOne({ ReadingID: "REPLICA_TEST_001" })
```

### 8. Project Connection String

The project `.env` should use this replica set connection string:

```env
MONGODB_URL=mongodb://localhost:27018,localhost:27019,localhost:27020/?replicaSet=rs0
MONGODB_DATABASE=iotthings
MONGODB_COLLECTION=sensor_readings
```

Then run the project:

```powershell
node subscriber.js
node server.js
```

Use separate terminals for the subscriber and API server.

### 9. Reload the 5000 Records

Because this replica set uses new data folders, it starts empty. Run the publisher again to insert the 5000 records into the replica set:

```powershell
cd "D:\Desktop 2\Modern Database"
.\.venv\Scripts\activate
python .\publisher.py
```

Keep `node subscriber.js` running while the publisher sends the records.

### 10. Screenshots Checklist

Take these screenshots for the report:

```text
1. Three PowerShell windows showing mongod running on ports 27018, 27019, and 27020.
2. mongosh connected to port 27018.
3. rs.initiate() command and success output.
4. rs.status() output.
5. Simple PRIMARY/SECONDARY command output.
6. MongoDB Compass connected to the replica set connection string.
7. Database iotthings and collection sensor_readings.
8. Document count showing 5000 records after rerunning publisher.py.
9. Index list showing _id_, ReadingID_1, DeviceType_1, Location_1, and Timestamp_1.
10. API server running and a Postman GET request to http://localhost:3000/readings.
```

### 11. Stop Replica Set Safely

In `mongosh`, connect to each node and shut it down safely.

Node 1:

```powershell
& "C:\Program Files\MongoDB\Server\8.3\bin\mongosh.exe" --port 27018
```

```javascript
use admin
db.shutdownServer()
```

Node 2:

```powershell
& "C:\Program Files\MongoDB\Server\8.3\bin\mongosh.exe" --port 27019
```

```javascript
use admin
db.shutdownServer()
```

Node 3:

```powershell
& "C:\Program Files\MongoDB\Server\8.3\bin\mongosh.exe" --port 27020
```

```javascript
use admin
db.shutdownServer()
```
