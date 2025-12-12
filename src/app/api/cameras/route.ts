import { NextResponse } from "next/server";
import { fetchAllCameras } from "@/lib/mongodb";

// API GET handler
export async function GET() {
  try {
    const cameras = await fetchAllCameras();
    return NextResponse.json(cameras);
  } catch (error) {
    console.error("Error fetching cameras:", error);
    return NextResponse.json({ error: "Failed to fetch cameras" }, { status: 500 });
  }
}
