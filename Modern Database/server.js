require("dotenv").config();

const express = require("express");
const crypto = require("crypto");
const path = require("path");
const { MongoClient } = require("mongodb");

const PORT = Number(process.env.PORT || 3000);
const MONGODB_URL = process.env.MONGODB_URL || "mongodb://localhost:27017";
const MONGODB_DATABASE = process.env.MONGODB_DATABASE || "iotthings";
const MONGODB_COLLECTION = process.env.MONGODB_COLLECTION || "sensor_readings";
const MONGODB_REALTIME_COLLECTION =
  process.env.MONGODB_REALTIME_COLLECTION || "realtime_sensor_readings";
const DASHBOARD_USERNAME = process.env.DASHBOARD_USERNAME || "admin";
const DASHBOARD_PASSWORD = process.env.DASHBOARD_PASSWORD || "iotthings123";
const SESSION_SECRET = process.env.SESSION_SECRET || "change-this-secret-for-production";
const SESSION_COOKIE = "iotthings_session";

const NUMERIC_FIELDS = ["Temperature", "Humidity", "LightLevel", "FanSpeed"];
const DATE_FIELDS = ["Timestamp"];
const ALLOWED_LOCATIONS = ["Living Room", "Bedroom", "Kitchen"];

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use((request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "SAMEORIGIN");
  response.setHeader("Referrer-Policy", "same-origin");
  response.setHeader("Cache-Control", "no-store");
  next();
});
app.use(express.static(path.join(__dirname, "public")));

let collection;
let realtimeCollection;
let usersCollection;

function parseCookies(cookieHeader = "") {
  return Object.fromEntries(
    cookieHeader
      .split(";")
      .map((cookie) => cookie.trim().split("="))
      .filter(([key, value]) => key && value)
  );
}

function signSession(value) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("hex");
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedPassword) {
  const [salt, storedHash] = storedPassword.split(":");

  if (!salt || !storedHash) {
    return false;
  }

  const candidateHash = hashPassword(password, salt).split(":")[1];
  return crypto.timingSafeEqual(Buffer.from(candidateHash), Buffer.from(storedHash));
}

function createSessionToken(username) {
  const payload = Buffer.from(
    JSON.stringify({ username, createdAt: Date.now() })
  ).toString("base64url");

  return `${payload}.${signSession(payload)}`;
}

function verifySessionToken(token) {
  if (!token) {
    return false;
  }

  const [payload, signature] = token.split(".");

  if (!payload || !signature || signSession(payload) !== signature) {
    return false;
  }

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const maxAgeMs = 1000 * 60 * 60 * 8;
    return Boolean(session.username) && Date.now() - session.createdAt < maxAgeMs;
  } catch {
    return false;
  }
}

function requireAuth(request, response, next) {
  const cookies = parseCookies(request.headers.cookie);

  if (verifySessionToken(cookies[SESSION_COOKIE])) {
    return next();
  }

  if (request.path.startsWith("/analytics") || request.path.startsWith("/readings")) {
    return response.status(401).json({ error: "Authentication required" });
  }

  return response.redirect("/login");
}

async function validateLogin(username, password) {
  const user = await usersCollection.findOne({ username });

  if (user && verifyPassword(password, user.passwordHash)) {
    return true;
  }

  return username === DASHBOARD_USERNAME && password === DASHBOARD_PASSWORD;
}

function getLoginCredentials(request) {
  return {
    username: request.body.username || request.query.username,
    password: request.body.password || request.query.password,
  };
}

function setSessionCookie(response, username) {
  const token = createSessionToken(username);
  response.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 8,
  });
}

function normalizeReading(reading) {
  const normalized = {};

  for (const [key, value] of Object.entries(reading)) {
    normalized[key] = value === "" ? null : value;
  }

  for (const field of NUMERIC_FIELDS) {
    if (normalized[field] !== null && normalized[field] !== undefined) {
      const numberValue = Number(normalized[field]);

      if (Number.isNaN(numberValue)) {
        throw new Error(`${field} must be numeric`);
      }

      normalized[field] = numberValue;
    }
  }

  for (const field of DATE_FIELDS) {
    if (normalized[field] !== null && normalized[field] !== undefined) {
      const dateValue = new Date(normalized[field]);

      if (Number.isNaN(dateValue.getTime())) {
        throw new Error(`${field} must be a valid date`);
      }

      normalized[field] = dateValue;
    }
  }

  return normalized;
}

function asyncHandler(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

function locationFilter(request) {
  return request.query.location ? { Location: request.query.location } : {};
}

function realtimeFilter(request) {
  return {
    ...locationFilter(request),
  };
}

function validateLocation(location) {
  if (!ALLOWED_LOCATIONS.includes(location)) {
    const allowed = ALLOWED_LOCATIONS.join(", ");
    throw new Error(`Location must be one of: ${allowed}`);
  }

  return location;
}

app.get("/", (request, response) => {
  response.json({
    message: "IoThings Smart Home Automation API",
    projectStatus: {
      datasetRows: 5000,
      dataFlow: "CSV Dataset -> Python Publisher -> Mosquitto MQTT Broker -> Node.js Subscriber -> MongoDB",
      database: MONGODB_DATABASE,
      collection: MONGODB_COLLECTION,
      indexes: [
        "_id_",
        "ReadingID_1 unique",
        "DeviceType_1",
        "Location_1",
        "Timestamp_1",
      ],
    },
    endpoints: [
      "GET /readings",
      "GET /readings/:id",
      "POST /readings",
      "PUT /readings/:id",
      "DELETE /readings/:id",
      "GET /locations/:location/readings",
      "POST /locations/:location/readings",
      "PUT /locations/:location/readings/:id",
      "DELETE /locations/:location/readings/:id",
      "GET /analytics/avg-temperature",
      "GET /analytics/avg-humidity",
      "GET /analytics/avg-light-level",
      "GET /analytics/fan-on-count",
      "GET /analytics/light-on-count",
      "GET /analytics/max-temperature",
      "GET /analytics/record-count",
      "GET /analytics/fan-status-counts",
      "GET /analytics/light-status-counts",
      "GET /analytics/fan-speed-distribution",
      "GET /analytics/records-by-device-type",
      "GET /analytics/records-by-location",
      "GET /analytics/max-temperature-by-location",
      "GET /analytics/temperature-trend",
      "GET /dashboard",
    ],
  });
});

app.get("/login", (request, response) => {
  response.sendFile(path.join(__dirname, "public", "login.html"));
});

app.post("/login", asyncHandler(async (request, response) => {
  const { username, password } = getLoginCredentials(request);

  if (!(await validateLogin(username, password))) {
    return response.redirect("/login?error=1");
  }

  setSessionCookie(response, username);
  response.redirect("/dashboard");
}));

app.post("/api/login", asyncHandler(async (request, response) => {
  const { username, password } = getLoginCredentials(request);

  if (!(await validateLogin(username, password))) {
    return response.status(401).json({ error: "Invalid username or password" });
  }

  setSessionCookie(response, username);
  response.json({ message: "Login successful", username });
}));

app.get("/register", (request, response) => {
  response.sendFile(path.join(__dirname, "public", "register.html"));
});

app.post("/register", asyncHandler(async (request, response) => {
  const { username, password, confirmPassword } = request.body;

  if (!username || !password || password !== confirmPassword || password.length < 6) {
    return response.redirect("/register?error=1");
  }

  const existingUser = await usersCollection.findOne({ username });

  if (existingUser || username === DASHBOARD_USERNAME) {
    return response.redirect("/register?exists=1");
  }

  await usersCollection.insertOne({
    username,
    passwordHash: hashPassword(password),
    createdAt: new Date(),
  });

  response.redirect("/login?registered=1");
}));

app.post("/logout", (request, response) => {
  response.clearCookie(SESSION_COOKIE);
  response.redirect("/login");
});

app.get("/dashboard", requireAuth, (request, response) => {
  response.sendFile(path.join(__dirname, "public", "dashboard.html"));
});

app.get(
  "/locations/:location/readings",
  requireAuth,
  asyncHandler(async (request, response) => {
    const location = validateLocation(request.params.location);
    const readings = await collection
      .find({ Location: location })
      .sort({ Timestamp: -1 })
      .limit(100)
      .toArray();

    response.json({
      location,
      count: readings.length,
      readings,
    });
  })
);

app.post(
  "/locations/:location/readings",
  requireAuth,
  asyncHandler(async (request, response) => {
    const location = validateLocation(request.params.location);
    const reading = normalizeReading({
      ...request.body,
      Location: location,
    });

    if (!reading.ReadingID) {
      return response.status(400).json({ error: "ReadingID is required" });
    }

    const existing = await collection.findOne({ ReadingID: reading.ReadingID });

    if (existing) {
      return response.status(409).json({ error: "ReadingID already exists" });
    }

    const result = await collection.insertOne(reading);

    response.status(201).json({
      message: "Location reading inserted",
      location,
      insertedId: result.insertedId,
      reading,
    });
  })
);

app.put(
  "/locations/:location/readings/:id",
  requireAuth,
  asyncHandler(async (request, response) => {
    const location = validateLocation(request.params.location);
    const updates = normalizeReading(request.body);

    delete updates._id;
    delete updates.ReadingID;
    updates.Location = location;

    const result = await collection.findOneAndUpdate(
      { ReadingID: request.params.id, Location: location },
      { $set: updates },
      { returnDocument: "after" }
    );

    if (!result) {
      return response.status(404).json({ error: "Reading not found for this location" });
    }

    response.json({
      message: "Location reading updated",
      location,
      reading: result,
    });
  })
);

app.delete(
  "/locations/:location/readings/:id",
  requireAuth,
  asyncHandler(async (request, response) => {
    const location = validateLocation(request.params.location);
    const result = await collection.deleteOne({
      ReadingID: request.params.id,
      Location: location,
    });

    if (result.deletedCount === 0) {
      return response.status(404).json({ error: "Reading not found for this location" });
    }

    response.json({
      message: "Location reading deleted",
      location,
      ReadingID: request.params.id,
    });
  })
);

app.get(
  "/readings",
  requireAuth,
  asyncHandler(async (request, response) => {
    const readings = await collection
      .find({})
      .sort({ _id: 1 })
      .limit(100)
      .toArray();

    response.json(readings);
  })
);

app.get(
  "/readings/:id",
  requireAuth,
  asyncHandler(async (request, response) => {
    const reading = await collection.findOne({ ReadingID: request.params.id });

    if (!reading) {
      return response.status(404).json({ error: "Reading not found" });
    }

    response.json(reading);
  })
);

app.post(
  "/readings",
  requireAuth,
  asyncHandler(async (request, response) => {
    const reading = normalizeReading(request.body);

    if (!reading.ReadingID) {
      return response.status(400).json({ error: "ReadingID is required" });
    }

    const existing = await collection.findOne({ ReadingID: reading.ReadingID });
    if (existing) {
      return response.status(409).json({ error: "ReadingID already exists" });
    }

    const result = await collection.insertOne(reading);

    response.status(201).json({
      message: "Reading inserted",
      insertedId: result.insertedId,
      reading,
    });
  })
);

app.put(
  "/readings/:id",
  requireAuth,
  asyncHandler(async (request, response) => {
    const updates = normalizeReading(request.body);

    delete updates._id;
    delete updates.ReadingID;

    if (Object.keys(updates).length === 0) {
      return response.status(400).json({ error: "At least one update field is required" });
    }

    const result = await collection.findOneAndUpdate(
      { ReadingID: request.params.id },
      { $set: updates },
      { returnDocument: "after" }
    );

    if (!result) {
      return response.status(404).json({ error: "Reading not found" });
    }

    response.json({
      message: "Reading updated",
      reading: result,
    });
  })
);

app.delete(
  "/readings/:id",
  requireAuth,
  asyncHandler(async (request, response) => {
    const result = await collection.deleteOne({ ReadingID: request.params.id });

    if (result.deletedCount === 0) {
      return response.status(404).json({ error: "Reading not found" });
    }

    response.json({
      message: "Reading deleted",
      ReadingID: request.params.id,
    });
  })
);

app.get(
  "/analytics/avg-temperature",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { Temperature: { $type: "number" }, Location: { $ne: null }, ...locationFilter(request) } },
        { $group: { _id: "$Location", averageTemperature: { $avg: "$Temperature" } } },
        { $project: { _id: 0, Location: "$_id", averageTemperature: { $round: ["$averageTemperature", 2] } } },
        { $sort: { Location: 1 } },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/avg-humidity",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { Humidity: { $type: "number" }, Location: { $ne: null }, ...locationFilter(request) } },
        { $group: { _id: "$Location", averageHumidity: { $avg: "$Humidity" } } },
        { $project: { _id: 0, Location: "$_id", averageHumidity: { $round: ["$averageHumidity", 2] } } },
        { $sort: { Location: 1 } },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/avg-light-level",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { LightLevel: { $type: "number" }, Location: { $ne: null }, ...locationFilter(request) } },
        { $group: { _id: "$Location", averageLightLevel: { $avg: "$LightLevel" } } },
        { $project: { _id: 0, Location: "$_id", averageLightLevel: { $round: ["$averageLightLevel", 2] } } },
        { $sort: { Location: 1 } },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/fan-on-count",
  requireAuth,
  asyncHandler(async (request, response) => {
    const count = await collection.countDocuments({ FanStatus: "ON", ...locationFilter(request) });

    response.json({ FanStatus: "ON", count });
  })
);

app.get(
  "/analytics/light-on-count",
  requireAuth,
  asyncHandler(async (request, response) => {
    const count = await collection.countDocuments({ LightStatus: "ON", ...locationFilter(request) });

    response.json({ LightStatus: "ON", count });
  })
);

app.get(
  "/analytics/max-temperature",
  requireAuth,
  asyncHandler(async (request, response) => {
    const reading = await collection.findOne(
      { Temperature: { $type: "number" }, ...locationFilter(request) },
      { sort: { Temperature: -1 } }
    );

    if (!reading) {
      return response.status(404).json({ error: "No temperature readings found" });
    }

    response.json({
      maxTemperature: reading.Temperature,
      reading,
    });
  })
);

app.get(
  "/analytics/record-count",
  requireAuth,
  asyncHandler(async (request, response) => {
    const count = await collection.countDocuments(locationFilter(request));

    response.json({ count });
  })
);

app.get(
  "/analytics/summary",
  requireAuth,
  asyncHandler(async (request, response) => {
    const [
      totalRecords,
      fanOnCount,
      lightOnCount,
      latestReading,
      maxTemperatureReading,
    ] = await Promise.all([
      collection.countDocuments(locationFilter(request)),
      collection.countDocuments({ FanStatus: "ON", ...locationFilter(request) }),
      collection.countDocuments({ LightStatus: "ON", ...locationFilter(request) }),
      collection.findOne(locationFilter(request), { sort: { Timestamp: -1 } }),
      collection.findOne({ Temperature: { $type: "number" }, ...locationFilter(request) }, { sort: { Temperature: -1 } }),
    ]);

    response.json({
      totalRecords,
      fanOnCount,
      lightOnCount,
      latestReadingId: latestReading?.ReadingID || null,
      latestTimestamp: latestReading?.Timestamp || null,
      maxTemperature: maxTemperatureReading?.Temperature || null,
      maxTemperatureLocation: maxTemperatureReading?.Location || null,
    });
  })
);

app.get(
  "/analytics/fan-status-counts",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { FanStatus: { $in: ["ON", "OFF"] }, ...locationFilter(request) } },
        { $group: { _id: "$FanStatus", count: { $sum: 1 } } },
        { $project: { _id: 0, FanStatus: "$_id", count: 1 } },
        { $sort: { FanStatus: 1 } },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/light-status-counts",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { LightStatus: { $in: ["ON", "OFF"], }, ...locationFilter(request) } },
        { $group: { _id: "$LightStatus", count: { $sum: 1 } } },
        { $project: { _id: 0, LightStatus: "$_id", count: 1 } },
        { $sort: { LightStatus: 1 } },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/fan-speed-distribution",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { FanSpeed: { $type: "number" }, ...locationFilter(request) } },
        { $group: { _id: "$FanSpeed", count: { $sum: 1 } } },
        { $project: { _id: 0, FanSpeed: "$_id", count: 1 } },
        { $sort: { FanSpeed: 1 } },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/records-by-device-type",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { DeviceType: { $ne: null }, ...locationFilter(request) } },
        { $group: { _id: "$DeviceType", count: { $sum: 1 } } },
        { $project: { _id: 0, DeviceType: "$_id", count: 1 } },
        { $sort: { DeviceType: 1 } },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/records-by-location",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { Location: { $ne: null }, ...locationFilter(request) } },
        { $group: { _id: "$Location", count: { $sum: 1 } } },
        { $project: { _id: 0, Location: "$_id", count: 1 } },
        { $sort: { Location: 1 } },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/locations",
  requireAuth,
  asyncHandler(async (request, response) => {
    const locations = await collection.distinct("Location", { Location: { $ne: null } });
    response.json(locations.sort());
  })
);

app.get(
  "/analytics/max-temperature-by-location",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { Temperature: { $type: "number" }, Location: { $ne: null }, ...locationFilter(request) } },
        { $group: { _id: "$Location", maxTemperature: { $max: "$Temperature" } } },
        { $project: { _id: 0, Location: "$_id", maxTemperature: 1 } },
        { $sort: { Location: 1 } },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/temperature-trend",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await collection
      .aggregate([
        { $match: { Temperature: { $type: "number" }, Timestamp: { $type: "date" }, ...locationFilter(request) } },
        { $sort: { Timestamp: -1 } },
        { $limit: 100 },
        { $sort: { Timestamp: 1 } },
        {
          $project: {
            _id: 0,
            ReadingID: 1,
            Timestamp: 1,
            Temperature: 1,
            Location: 1,
          },
        },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/realtime/summary",
  requireAuth,
  asyncHandler(async (request, response) => {
    const filter = realtimeFilter(request);
    const [
      totalRecords,
      latestReading,
      alarmOnCount,
      fanOnCount,
    ] = await Promise.all([
      realtimeCollection.countDocuments(filter),
      realtimeCollection.findOne(filter, { sort: { Timestamp: -1 } }),
      realtimeCollection.countDocuments({ ...filter, AlarmActive: true }),
      realtimeCollection.countDocuments({ ...filter, FanStatus: "ON" }),
    ]);

    response.json({
      totalRecords,
      latestReadingId: latestReading?.ReadingID || null,
      latestTimestamp: latestReading?.Timestamp || null,
      latestTemperature: latestReading?.Temperature ?? null,
      alarmActive: latestReading?.AlarmActive ?? false,
      fanStatus: latestReading?.FanStatus || latestReading?.MotorState || "OFF",
      motorState: latestReading?.MotorState || latestReading?.FanStatus || "OFF",
      alarmOnCount,
      fanOnCount,
    });
  })
);

app.get(
  "/analytics/realtime/trend",
  requireAuth,
  asyncHandler(async (request, response) => {
    const results = await realtimeCollection
      .aggregate([
        {
          $match: {
            ...realtimeFilter(request),
            Temperature: { $type: "number" },
            Timestamp: { $type: "date" },
          },
        },
        { $sort: { Timestamp: -1 } },
        { $limit: 50 },
        { $sort: { Timestamp: 1 } },
        {
          $project: {
            _id: 0,
            ReadingID: 1,
            Timestamp: 1,
            Temperature: 1,
            AlarmActive: 1,
            FanStatus: 1,
            MotorState: 1,
          },
        },
      ])
      .toArray();

    response.json(results);
  })
);

app.get(
  "/analytics/realtime/recent",
  requireAuth,
  asyncHandler(async (request, response) => {
    const readings = await realtimeCollection
      .find(realtimeFilter(request))
      .sort({ Timestamp: -1 })
      .limit(12)
      .project({
        _id: 0,
        ReadingID: 1,
        Timestamp: 1,
        Temperature: 1,
        AlarmActive: 1,
        FanStatus: 1,
        MotorState: 1,
      })
      .toArray();

    response.json(readings);
  })
);

app.use((request, response) => {
  response.status(404).json({ error: "Endpoint not found" });
});

app.use((error, request, response, next) => {
  console.error(error.message);
  response.status(500).json({ error: error.message });
});

async function startServer() {
  const mongoClient = new MongoClient(MONGODB_URL);
  await mongoClient.connect();

  collection = mongoClient.db(MONGODB_DATABASE).collection(MONGODB_COLLECTION);
  realtimeCollection = mongoClient
    .db(MONGODB_DATABASE)
    .collection(MONGODB_REALTIME_COLLECTION);
  usersCollection = mongoClient.db(MONGODB_DATABASE).collection("dashboard_users");
  await realtimeCollection.createIndex({ Timestamp: -1 });
  await realtimeCollection.createIndex({ ReadingID: 1 }, { unique: true });
  await usersCollection.createIndex({ username: 1 }, { unique: true });

  console.log("Connected to MongoDB");

  app.listen(PORT, () => {
    console.log(`API Server running on port ${PORT}`);
  });
}

startServer().catch((error) => {
  console.error(`API startup error: ${error.message}`);
  process.exit(1);
});
