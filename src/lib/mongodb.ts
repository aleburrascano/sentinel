// lib/mongodb.ts
import { connect } from "http2";
import { MongoClient, ObjectId } from "mongodb";

// Configuration using your credentials
const MONGODB_PWD = "tNITVijD1kgAL0yv";
const URL_PRE = "mongodb+srv://gabrieljutras:";
const URL_POST =
  "@cluster0.y0dqp.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";
const uri = `${URL_PRE}${MONGODB_PWD}${URL_POST}`;

const dbName = "JacHacks2025";
const collectionName = "camerainfo";

// Define a Camera interface based on your document structure
export interface Camera {
  _id: ObjectId; // MongoDB's default _id field
  id: string; // Your string ID field "3414"
  name: string;
  lat: number;
  lng: number;
}

// Define an AccidentData interface
// Update the AccidentData interface in mongodb.ts
export interface AccidentData {
  _id?: ObjectId;
  cameraId: string;
  summary?: string;
  cars_involved?: string;
  vehicles?: any[];
  timestamp?: string;
  id?: string;
  createdAt: Date;
  crashPhotos?: string[];
  // Add the nested accidentData structure to handle both formats
  accidentData?: {
    summary?: string;
    cars_involved?: string;
    vehicles?: any[];
    timestamp?: string;
    id?: string;
  };
}

// Cached connection
let cachedClient: MongoClient | null = null;

export async function connectToDatabase() {
  if (cachedClient) {
    return cachedClient;
  }

  const client = new MongoClient(uri);
  await client.connect();
  cachedClient = client;

  return client;
}

export async function fetchCameraIds(): Promise<number[]> {
  const client = await connectToDatabase();
  const database = client.db(dbName);
  const collection = database.collection<Camera>(collectionName);

  // Query to fetch all camera documents, limiting to 30
  const cursor = collection.find({}).limit(30);
  const documents = await cursor.toArray();

  // Extract the string ID field from each document and convert to number
  const ids = documents.map((doc) => Number(doc.id));

  return ids;
}

/**
 * Saves accident data to the accidentData collection
 * @param cameraId The ID of the camera
 * @param accidentData Object containing accident information
 * @returns The ID of the newly created document
 */
export async function saveAccidentData(
  cameraId: string,
  accidentData: Omit<AccidentData, "_id" | "cameraId" | "createdAt">
): Promise<string> {
  const client = await connectToDatabase();
  const database = client.db(dbName);
  const collection = database.collection("accidentData");

  const newEntry = {
    cameraId,
    ...accidentData,
    createdAt: new Date(),
  };

  const result = await collection.insertOne(newEntry);

  return result.insertedId.toString();
}

/**
 * Retrieves accident data for a specific camera
 * @param cameraId The ID of the camera
 * @returns Array of accident data objects
 */
export async function getAccidentDataForCamera(
  cameraId: string
): Promise<AccidentData[]> {
  const client = await connectToDatabase();
  const database = client.db(dbName);
  const collection = database.collection<AccidentData>("accidentData");

  const cursor = collection.find({ cameraId }).sort({ createdAt: -1 });
  return cursor.toArray();
}

/**
 * Legacy function for string storage - keeping for backward compatibility
 */
export async function saveStringForCamera(
  cameraId: string,
  content: string
): Promise<string> {
  const client = await connectToDatabase();
  const database = client.db(dbName);
  const collection = database.collection("cameraContent");

  const newEntry = {
    cameraId,
    content,
    timestamp: new Date(),
  };

  const result = await collection.insertOne(newEntry);

  return result.insertedId.toString();
}

export async function fetchAllCameras(): Promise<Camera[]> {
  const client = await connectToDatabase();
  const database = client.db(dbName);
  const collection = database.collection<Camera>(collectionName);

  const cameras = await collection.find({}).toArray();
  return cameras;
}

// Create a new interface that extends AccidentData with the name property
export interface EnrichedAccidentData extends AccidentData {
  name?: string;
}

export async function getAllAccidentsWithCameraAddress() {
  const client = await connectToDatabase();
  const database = client.db(dbName);

  // Get accident data
  const accidentsCollection = database.collection("accidentData");
  const accidents = await accidentsCollection
    .find({})
    .sort({ createdAt: -1 })
    .toArray();

  // Get camera info from the camerainfo collection
  const camerasCollection = database.collection(collectionName); // 'camerainfo'
  const cameras = await camerasCollection.find({}).toArray();

  // Map cameras by ID for quick lookup - normalize IDs to strings
  const cameraMap = new Map();
  cameras.forEach((camera) => {
    // Make sure we're using the right field and converting to string
    // This ensures consistent lookups regardless of string/number type
    if (camera.id) {
      cameraMap.set(String(camera.id), camera);
    }
  });

  // Combine accident data with camera information
  const enrichedData = accidents.map((accident) => {
    // Normalize cameraId to string for consistent lookup
    const cameraId = accident.cameraId ? String(accident.cameraId) : null;
    const camera = cameraId ? cameraMap.get(cameraId) : null;

    // Add the camera information to the accident record
    return {
      ...accident,
      camera: camera || null,
      // Also add name directly for backward compatibility
      name: camera ? camera.name : "Unknown location",
    };
  });

  return enrichedData;
}
