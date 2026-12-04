require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const DEFAULT_CSV_FILE = "new_sensor_readings.csv";
const MONGODB_URL = process.env.MONGODB_URL || "mongodb://localhost:27018,localhost:27019,localhost:27020/?replicaSet=rs0";
const MONGODB_DATABASE = process.env.MONGODB_DATABASE || "iotthings";
const MONGODB_COLLECTION = process.env.MONGODB_COLLECTION || "sensor_readings";

const NUMERIC_FIELDS = ["Temperature", "Humidity", "LightLevel", "FanSpeed"];
const DATE_FIELDS = ["Timestamp"];

function parseCsvLine(line) {
  const values = [];
  let current = "";
  let insideQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const nextCharacter = line[index + 1];

    if (character === '"' && insideQuotes && nextCharacter === '"') {
      current += '"';
      index += 1;
    } else if (character === '"') {
      insideQuotes = !insideQuotes;
    } else if (character === "," && !insideQuotes) {
      values.push(current);
      current = "";
    } else {
      current += character;
    }
  }

  values.push(current);
  return values;
}

function readCsvRows(csvPath) {
  const csvContent = fs.readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "");
  const lines = csvContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("CSV must include a header row and at least one data row");
  }

  const headers = parseCsvLine(lines[0]);

  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const row = {};

    headers.forEach((header, index) => {
      row[header] = values[index] ?? "";
    });

    return row;
  });
}

function normalizeReading(reading) {
  const normalized = {};

  for (const [key, value] of Object.entries(reading)) {
    normalized[key] = value === "" ? null : value;
  }

  if (!normalized.ReadingID) {
    throw new Error("Every row must include a ReadingID");
  }

  for (const field of NUMERIC_FIELDS) {
    if (normalized[field] !== null && normalized[field] !== undefined) {
      const numberValue = Number(normalized[field]);

      if (Number.isNaN(numberValue)) {
        throw new Error(`${field} must be numeric for ReadingID ${normalized.ReadingID}`);
      }

      normalized[field] = numberValue;
    }
  }

  for (const field of DATE_FIELDS) {
    if (normalized[field] !== null && normalized[field] !== undefined) {
      const dateValue = new Date(normalized[field]);

      if (Number.isNaN(dateValue.getTime())) {
        throw new Error(`${field} must be a valid date for ReadingID ${normalized.ReadingID}`);
      }

      normalized[field] = dateValue;
    }
  }

  return normalized;
}

async function ensureIndexes(collection) {
  await collection.createIndex({ ReadingID: 1 }, { unique: true });
  await collection.createIndex({ DeviceType: 1 });
  await collection.createIndex({ Location: 1 });
  await collection.createIndex({ Timestamp: 1 });
}

async function importDataset() {
  const csvFile = process.argv[2] || DEFAULT_CSV_FILE;
  const csvPath = path.resolve(csvFile);

  if (!fs.existsSync(csvPath)) {
    throw new Error(`CSV file not found: ${csvPath}`);
  }

  const rows = readCsvRows(csvPath).map(normalizeReading);
  const mongoClient = new MongoClient(MONGODB_URL);

  await mongoClient.connect();

  const collection = mongoClient.db(MONGODB_DATABASE).collection(MONGODB_COLLECTION);
  await ensureIndexes(collection);

  let inserted = 0;
  let updated = 0;

  for (const row of rows) {
    const result = await collection.updateOne(
      { ReadingID: row.ReadingID },
      { $set: row },
      { upsert: true }
    );

    if (result.upsertedCount > 0) {
      inserted += 1;
    } else if (result.modifiedCount > 0 || result.matchedCount > 0) {
      updated += 1;
    }

    console.log(`Imported: ${row.ReadingID}`);
  }

  const totalDocuments = await collection.countDocuments();

  console.log("");
  console.log(`Connected database: ${MONGODB_DATABASE}.${MONGODB_COLLECTION}`);
  console.log(`CSV rows processed: ${rows.length}`);
  console.log(`Inserted: ${inserted}`);
  console.log(`Updated: ${updated}`);
  console.log(`Total MongoDB documents: ${totalDocuments}`);
  console.log("Dashboard: http://localhost:3000/dashboard");
  console.log("Refresh the dashboard page to see the new visualizations.");

  await mongoClient.close();
}

importDataset().catch((error) => {
  console.error(`Import failed: ${error.message}`);
  process.exit(1);
});
