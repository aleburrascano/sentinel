// app/api/twilio/route.ts
import { NextRequest, NextResponse } from "next/server";
import twilio from "twilio";
import { generateLocation } from "../../../lib/location-utils";

export async function POST(request: NextRequest) {
  try {
    const { accidentData } = await request.json();

    if (!accidentData) {
      return NextResponse.json(
        { error: "Missing accident data" },
        { status: 400 }
      );
    }

    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_PHONE_NUMBER;
    const toNumber = process.env.TO_PHONE_NUMBER;

    if (!accountSid || !authToken || !fromNumber || !toNumber) {
      return NextResponse.json(
        { error: "Missing Twilio configuration" },
        { status: 500 }
      );
    }

    const client = twilio(accountSid, authToken);

    // Use the location from the accident data if it exists
    // Otherwise, generate it based on the camera ID for consistency
    const cameraId = accidentData.cameraId || "unknown";
    const location =
      accidentData.location || generateLocation(`camera-${cameraId}`);

    console.log("Using location for Twilio call:", location); // Debug log

    const summary = accidentData.summary || "Vehicle collision detected";
    const cars = accidentData.cars_involved || "multiple";
    const status =
      accidentData.status || "Please send emergency services immediately";

    // Format vehicle details if available
    let vehicleDetails = "";
    if (
      accidentData.vehicles &&
      Array.isArray(accidentData.vehicles) &&
      accidentData.vehicles.length > 0
    ) {
      // Create detailed descriptions of each vehicle
      const vehicleDescriptions = accidentData.vehicles.map(
        (vehicle: any, index: number) => {
          return `Vehicle ${index + 1}: ${vehicle.color || "Unknown color"} ${
            vehicle.type || "vehicle"
          }, ${vehicle.notes || "condition unknown"}.`;
        }
      );

      vehicleDetails = " Vehicle details: " + vehicleDescriptions.join(" ");
    }

    // Create a comprehensive alert message with the proper location and vehicle details
    const alertText = `ALERT. Accident detected at ${location}. ${summary} ${cars} vehicles involved.${vehicleDetails} ${status}.`;

    console.log("Making Twilio call with message:", alertText);

    const call = await client.calls.create({
      twiml: `<Response>
                <Pause length="1"/>
                <Say voice="Polly.Joanna">${alertText}</Say>
                <Pause length="1"/>
                <Say voice="Polly.Joanna">Repeating location: Accident at ${location}.</Say>
              </Response>`,
      to: toNumber,
      from: fromNumber,
    });

    return NextResponse.json({
      success: true,
      callSid: call.sid,
      location: location,
      messageDelivered: alertText, // Return the full message for debugging
    });
  } catch (error) {
    console.error("Error making emergency call:", error);
    return NextResponse.json(
      {
        error: "Failed to make emergency call",
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
