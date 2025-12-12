"use client";

import React, { useEffect, useRef, useState } from "react";
import * as cocoSsd from "@tensorflow-models/coco-ssd";
import "@tensorflow/tfjs";
import axios from "axios";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { generateLocation } from "@/lib/location-utils";

const vehicleClasses = ["car", "truck", "bus", "motorcycle", "bicycle"];

// List of available accident videos
const accidentVideos = [
  "/accident.mp4",
  "/accident2.mp4",
  "/accident3.mp4",
  "/accident4.mp4",
];

// List of camera IDs to choose from randomly
const cameraIds = [
  "3414",
  "5792",
  "6081",
  "2345",
  "7812",
  "4376",
  "9023",
  "1587",
  "6329",
  "8741",
];

export default function Page() {
  const [model, setModel] = useState<cocoSsd.ObjectDetection | null>(null);
  const [accidentDetected, setAccidentDetected] = useState<boolean>(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [capturedFrames, setCapturedFrames] = useState<string[]>([]);
  const [mongoSaveStatus, setMongoSaveStatus] = useState<string | null>(null);
  const [currentVideo, setCurrentVideo] = useState<string>("");
  const [currentCameraId, setCurrentCameraId] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [showVideoGrid, setShowVideoGrid] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const accidentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processingRef = useRef<boolean>(false); // To prevent multiple detections

  // Select a random video and camera ID on component mount
  useEffect(() => {
    selectRandomVideo();
    selectRandomCameraId();
  }, []);

  // Function to select a random video
  const selectRandomVideo = () => {
    const randomIndex = Math.floor(Math.random() * accidentVideos.length);
    setCurrentVideo(accidentVideos[randomIndex]);
  };

  // Function to select a random camera ID
  const selectRandomCameraId = () => {
    const randomIndex = Math.floor(Math.random() * cameraIds.length);
    setCurrentCameraId(cameraIds[randomIndex]);
  };

  // Function to reload with a new video
  const handleReload = () => {
    if (isLoading) return; // Prevent multiple clicks while loading

    // Reset state
    setIsLoading(true);
    setAccidentDetected(false);
    setSummary(null);
    setCapturedFrames([]);
    setMongoSaveStatus(null);

    // Cancel any ongoing processes
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    if (accidentTimer.current) clearTimeout(accidentTimer.current);

    // Reset processing flag
    processingRef.current = false;

    // Select new random video and camera
    selectRandomVideo();
    selectRandomCameraId();

    // Reset loading after a delay
    setTimeout(() => {
      setIsLoading(false);
    }, 500);
  };

  // Toggle video grid view
  const toggleVideoGrid = () => {
    // If currently showing grid, select a video when toggling off
    if (showVideoGrid) {
      selectRandomVideo();
      selectRandomCameraId();
    }

    setShowVideoGrid(!showVideoGrid);
  };

  // Function to select a specific video from the grid
  const selectVideo = (videoSrc: string) => {
    setCurrentVideo(videoSrc);
    selectRandomCameraId();
    setShowVideoGrid(false);

    // Reset state
    setAccidentDetected(false);
    setSummary(null);
    setCapturedFrames([]);
    setMongoSaveStatus(null);
    processingRef.current = false;
  };

  useEffect(() => {
    cocoSsd.load().then(setModel).catch(console.error);
  }, []);

  const isOverlap = (a: number[], b: number[]): boolean => {
    const [ax, ay, aw, ah] = a;
    const [bx, by, bw, bh] = b;

    const overlapX = Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx));
    const overlapY = Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
    const overlapArea = overlapX * overlapY;
    const areaA = aw * ah;
    const areaB = bw * bh;

    return overlapArea / Math.min(areaA, areaB) > 0.5;
  };

  useEffect(() => {
    if (!model || showVideoGrid) return;

    const detect = async (): Promise<void> => {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= 2) {
        try {
          const predictions = await model.detect(video);
          const vehicles = predictions.filter(
            (p) => vehicleClasses.includes(p.class) && p.score > 0.5
          );

          drawPredictions(video, canvas, vehicles);

          let accident = false;
          for (let i = 0; i < vehicles.length; i++) {
            for (let j = i + 1; j < vehicles.length; j++) {
              if (isOverlap(vehicles[i].bbox, vehicles[j].bbox)) {
                accident = true;
                break;
              }
            }
            if (accident) break;
          }

          // Use processingRef to prevent multiple detections
          if (accident && !accidentDetected && !processingRef.current) {
            processingRef.current = true; // Mark as processing
            setAccidentDetected(true);
            captureFrames(video);

            if (accidentTimer.current) clearTimeout(accidentTimer.current);
            accidentTimer.current = setTimeout(() => {
              setAccidentDetected(false);
              processingRef.current = false; // Reset processing flag
            }, 10000); // Longer timeout to avoid quick resets
          }
        } catch (err) {
          console.warn("Detection error:", err);
        }
      }

      animationRef.current = requestAnimationFrame(detect);
    };

    animationRef.current = requestAnimationFrame(detect);

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      if (accidentTimer.current) clearTimeout(accidentTimer.current);
    };
  }, [model, accidentDetected, showVideoGrid]);

  // Reset video element when currentVideo changes
  useEffect(() => {
    if (videoRef.current && currentVideo) {
      videoRef.current.src = currentVideo;
      videoRef.current.load();
      videoRef.current.play().catch(console.error);
    }
  }, [currentVideo]);

  const drawPredictions = (
    video: HTMLVideoElement,
    canvas: HTMLCanvasElement,
    predictions: cocoSsd.DetectedObject[]
  ): void => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (
      canvas.width !== video.videoWidth ||
      canvas.height !== video.videoHeight
    ) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Add AI metrics overlay
    ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
    ctx.fillRect(10, 10, 200, 90);
    ctx.fillStyle = "white";
    ctx.font = "12px Arial";
    ctx.fillText(`Camera ID: ${currentCameraId}`, 20, 30);
    ctx.fillText(`Objects Detected: ${predictions.length}`, 20, 50);
    ctx.fillText(`FPS: 24`, 20, 70);
    ctx.fillText(
      `Status: ${accidentDetected ? "ACCIDENT DETECTED" : "Monitoring"}`,
      20,
      90
    );

    predictions.forEach((pred) => {
      const [x, y, w, h] = pred.bbox;
      ctx.strokeStyle = accidentDetected ? "#FF0000" : "#00FF00";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = accidentDetected ? "#FF0000" : "#00FF00";
      ctx.font = "12px Arial";
      ctx.fillText(
        `${pred.class} ${Math.round(pred.score * 100)}%`,
        x,
        y > 10 ? y - 5 : 10
      );
    });
  };

  const captureFrames = (video: HTMLVideoElement) => {
    const frames: string[] = [];
    const offscreenCanvas = document.createElement("canvas");
    const ctx = offscreenCanvas.getContext("2d");

    if (!ctx) return;

    offscreenCanvas.width = video.videoWidth;
    offscreenCanvas.height = video.videoHeight;

    let count = 0;

    const capture = () => {
      if (count >= 3) {
        setCapturedFrames(frames);
        sendFramesToGemini(frames);
        return;
      }
      ctx.drawImage(video, 0, 0, offscreenCanvas.width, offscreenCanvas.height);
      frames.push(offscreenCanvas.toDataURL("image/jpeg"));
      count++;
      setTimeout(capture, 500); // Capture every 500ms
    };

    capture();
  };

  // Function to save data to MongoDB
  // In your Page.tsx file, update the saveToMongoDB function

  const saveToMongoDB = async (accidentData: any, crashPhotos: string[]) => {
    try {
      setMongoSaveStatus("Saving to MongoDB...");

      // Generate a consistent location based on the camera ID
      // This ensures the same camera always gets the same location
      const location = generateLocation(`camera-${currentCameraId}`);

      // Format the data in the way your API expects it
      const formattedData = {
        cameraId: currentCameraId,
        location: location, // Store the generated location
        summary: accidentData.summary || "",
        cars_involved: accidentData.cars_involved || "0",
        vehicles: accidentData.vehicles || [],
        hazards: accidentData.hazards || "",
        timestamp: accidentData.timestamp,
        id: accidentData.id,
        crashPhotos: crashPhotos,
      };

      console.log("Saving with location:", location); // Debug log

      // Send to your API endpoint
      const response = await fetch("/api/saveAccident", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formattedData),
      });

      if (!response.ok) {
        throw new Error(
          `Failed to save to MongoDB: ${
            response.status
          } - ${await response.text()}`
        );
      }

      const result = await response.json();
      console.log("Data saved to MongoDB:", result);
      setMongoSaveStatus("✅ Accident data saved");

      return true;
    } catch (error) {
      console.error("Error saving to MongoDB:", error);
      setMongoSaveStatus(
        `❌ MongoDB save failed: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      return false;
    }
  };

  const sendFramesToGemini = async (frames: string[]) => {
    console.log(frames);
    try {
      // Create a structured prompt that requests JSON output without using responseFormat
      const prompt = `
      Analyze these accident scene images and provide this exact JSON format:
      
    {
      "summary": "What happened in 2 pretty detailed sentences sentences (enough to give the first responders a clear image of the scenario), don't say the number of vehicles here",
      "cars_involved": "Number of vehicles involved (just the number)",
      "vehicles": [
        {
          "type": "Vehicle type (sedan, SUV, truck, etc.)",
          "color": "Vehicle color",
          "notes": "State of the vehicle after collision (very briefly)"
        }
      ],
      "status": "Choose one: 'Emergency services dispatched' or 'Ambulance en route' or 'Police responding'"
    }
      
    IMPORTANT RULES:
    - DO NOT include any location or street name in your response
    - NEVER mention any camera ID or camera number
    - Return ONLY valid JSON with no text before or after
    - Keep descriptions very brief and factual
      `;

      const response = await axios.post(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
        {
          contents: [
            {
              parts: [
                { text: prompt },
                ...frames.map((frame) => ({
                  inlineData: {
                    mimeType: "image/jpeg",
                    data: frame.split(",")[1],
                  },
                })),
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2, // Lower temperature for more consistent/precise outputs
            topP: 0.8,
          },
        },
        {
          params: {
            key: process.env.NEXT_PUBLIC_GEMINI_API_KEY,
          },
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      // Extract the text response from Gemini
      const responseText =
        response.data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";

      // Clean the text to handle potential code block formatting
      const jsonText = responseText
        .replace(/```json/g, "")
        .replace(/```/g, "")
        .trim();

      try {
        // Try to parse as JSON
        const jsonResponse = JSON.parse(jsonText);

        // Format the data for display - only show summary and cars involved
        const formattedSummary = `
    ## Accident Analysis
      
    **Summary:** ${jsonResponse.summary || "Not available"}
      
    **Cars Involved:** ${jsonResponse.cars_involved || "Unknown"}
        `.trim();

        setSummary(formattedSummary);

        // Prepare accident data for MongoDB
        const accidentData = {
          cameraId: currentCameraId,
          summary: jsonResponse.summary || "",
          cars_involved: jsonResponse.cars_involved || "0",
          vehicles: jsonResponse.vehicles || [],
          hazards: jsonResponse.hazards || "",
          timestamp: new Date().toISOString(),
          id: `accident-${Date.now()}`,
        };

        // Save to MongoDB and get the saved document
        const saved = await saveToMongoDB(accidentData, frames);

        if (saved) {
          // Make the Twilio call with the actual accident data
          await makeEmergencyCall(accidentData);
        }
      } catch (jsonError) {
        // If parsing fails, display the raw text
        console.error("Failed to parse JSON response:", jsonError);
        setSummary(
          `Failed to parse structured data. Raw response: ${responseText}`
        );
      }
    } catch (err) {
      console.error("Gemini API error:", err);

      if (axios.isAxiosError(err)) {
        if (err.response) {
          console.error("API Response Error:", {
            status: err.response.status,
            data: err.response.data,
          });

          // Provide specific error messages based on the error code
          const errorMessage =
            err.response.data?.error?.message || "Unknown error";
          setSummary(`Error (${err.response.status}): ${errorMessage}`);
        } else if (err.request) {
          setSummary(
            "Error: No response received. Check your network connection."
          );
        } else {
          setSummary("Error: Could not send request to API.");
        }
      } else {
        setSummary(
          "Error generating summary: " +
            (err instanceof Error ? err.message : String(err))
        );
      }
    }
  };

  const makeEmergencyCall = async (accidentData: any) => {
    try {
      // Twilio setup
      const accountSid = process.env.NEXT_PUBLIC_TWILIO_ACCOUNT_SID;
      const authToken = process.env.NEXT_PUBLIC_TWILIO_AUTH_TOKEN;

      // Using Axios for the Twilio API call (browser compatible)
      const response = await axios.post(
        "/api/twilio", // Create this API route in your Next.js app
        {
          accidentData,
        }
      );

      console.log("Emergency call initiated:", response.data);
      return true;
    } catch (error) {
      console.error("Error making emergency call:", error);
      return false;
    }
  };

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <AppSidebar variant="inset" />
      <SidebarInset>
        <SiteHeader title="Accident" />
        <div className="flex flex-col items-center w-full max-w-5xl mx-auto my-8 px-4">
          <div className="w-full flex justify-between items-center mb-6">
            <h1 className="text-2xl font-bold">
              Vehicle Accident Detection System
            </h1>
            <div className="flex gap-2">
              <button
                onClick={toggleVideoGrid}
                className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded"
                disabled={isLoading}
              >
                {showVideoGrid ? "Hide Grid" : "Show Video Grid"}
              </button>
            </div>
          </div>

          {showVideoGrid ? (
            // Video Grid View
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
              {accidentVideos.map((video, index) => (
                <div
                  key={index}
                  className="relative cursor-pointer rounded-lg overflow-hidden shadow-lg hover:shadow-xl transition-shadow"
                  onClick={() => selectVideo(video)}
                >
                  <video
                    src={video}
                    className="w-full h-48 object-cover"
                    onMouseOver={(e) => {
                      const videoElement = e.target as HTMLVideoElement;
                      videoElement.play();
                    }}
                    onMouseOut={(e) => {
                      const videoElement = e.target as HTMLVideoElement;
                      videoElement.pause();
                      videoElement.currentTime = 0;
                    }}
                    muted
                    loop
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 opacity-0 hover:opacity-100 transition-opacity">
                    <div className="bg-blue-600 text-white px-4 py-2 rounded-lg">
                      Select Video
                    </div>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-70 text-white p-2">
                    Camera {index + 1}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            // Single Video View
            <>
              <div className="relative w-full max-w-3xl mx-auto">
                <video
                  ref={videoRef}
                  src={currentVideo || "/accident.mp4"}
                  autoPlay
                  loop
                  muted
                  playsInline
                  crossOrigin="anonymous"
                  className="w-full h-auto object-cover rounded-xl shadow-lg"
                />
                <canvas
                  ref={canvasRef}
                  className="absolute top-0 left-0 w-full h-full pointer-events-none"
                />
                {accidentDetected && (
                  <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-red-600 text-white text-xl font-bold px-6 py-3 rounded-xl shadow-2xl z-50 animate-pulse">
                    🚨 ACCIDENT DETECTED 🚨
                  </div>
                )}
              </div>
              {summary && (
                <div className="mt-6 p-4 bg-white rounded-xl shadow-md w-full max-w-3xl">
                  <h2 className="text-xl font-semibold mb-2">
                    Accident Summary:
                  </h2>
                  <div className="text-gray-700 whitespace-pre-line">
                    {summary}
                  </div>
                  {mongoSaveStatus && (
                    <div
                      className={`mt-3 p-2 rounded ${
                        mongoSaveStatus.includes("✅")
                          ? "bg-green-100 text-green-700"
                          : mongoSaveStatus.includes("❌")
                          ? "bg-red-100 text-red-700"
                          : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {mongoSaveStatus}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
