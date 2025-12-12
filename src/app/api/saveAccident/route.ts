// app/api/saveAccident/route.ts
import { NextRequest, NextResponse } from "next/server";
import { MongoClient } from "mongodb";
import { generateLocation } from "../../../lib/location-utils";

// Configuration using your credentials
const MONGODB_PWD = "tNITVijD1kgAL0yv";
const URL_PRE = "mongodb+srv://gabrieljutras:";
const URL_POST =
  "@cluster0.y0dqp.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";
const uri = `${URL_PRE}${MONGODB_PWD}${URL_POST}`;

const dbName = "JacHacks2025";

// Cached connection
let cachedClient: MongoClient | null = null;

async function connectToDatabase() {
  if (cachedClient) {
    return cachedClient;
  }

  const client = new MongoClient(uri);
  await client.connect();
  cachedClient = client;

  return client;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Handle both nested and flat formats
    let cameraId, accidentData, crashPhotos;

    if (body.accidentData) {
      // Nested format
      cameraId = body.cameraId;
      accidentData = body.accidentData;
      crashPhotos = body.crashPhotos || [];
    } else {
      // Flat format
      cameraId = body.cameraId;
      crashPhotos = body.crashPhotos || [];

      // Extract accident data fields from the flat structure
      accidentData = {
        location: body.location,
        summary: body.summary,
        cars_involved: body.cars_involved,
        vehicles: body.vehicles,
        hazards: body.hazards,
        timestamp: body.timestamp,
        id: body.id,
      };
    }

    if (!cameraId) {
      return NextResponse.json(
        { error: "Camera ID is required" },
        { status: 400 }
      );
    }

    // Ensure we have a location - use the provided one or generate one based on camera ID
    const location =
      accidentData.location || generateLocation(`camera-${cameraId}`);

    // Connect to the database
    const client = await connectToDatabase();
    const database = client.db(dbName);
    const collection = database.collection("accidentData");

    // Save in a flat structure for consistency
    const newEntry = {
      cameraId,
      location: location, // Make sure location is stored
      summary: accidentData.summary,
      cars_involved: accidentData.cars_involved,
      vehicles: accidentData.vehicles,
      hazards: accidentData.hazards,
      timestamp: accidentData.timestamp,
      id: accidentData.id,
      crashPhotos: crashPhotos,
      createdAt: new Date(),
    };

    console.log("Saving accident data with location:", location);
    const result = await collection.insertOne(newEntry);

    return NextResponse.json({
      success: true,
      message: "Accident data saved successfully",
      documentId: result.insertedId.toString(),
      location: location, // Return the location in the response
    });
  } catch (error) {
    console.error("Error saving accident data:", error);

    return NextResponse.json(
      {
        error: "Failed to save accident data",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
