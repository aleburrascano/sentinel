"use client"
import { useEffect, useRef, useState } from "react"
import * as cocoSsd from "@tensorflow-models/coco-ssd"
import "@tensorflow/tfjs"

const BASE_URL = "/api/proxy"

type CameraGridProps = {
  cameraIds: number[]
}

// Original vehicle classes from COCO-SSD
const vehicleClasses = ['car', 'truck', 'bus', 'motorcycle', 'bicycle']

// Custom extended type for vehicle detections with additional properties
type ExtendedDetectedObject = cocoSsd.DetectedObject & { 
  predicted?: boolean;
  prevX?: number;
  prevY?: number;
};

export default function CameraGrid({ cameraIds }: CameraGridProps) {
  const [model, setModel] = useState<cocoSsd.ObjectDetection | null>(null)
  const [refreshCycle, setRefreshCycle] = useState(0)
  const [selectedCamera, setSelectedCamera] = useState<number | null>(null)
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([])
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([])
  const modalVideoRef = useRef<HTMLVideoElement | null>(null)
  const modalCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const animationRef = useRef<number | null>(null)
  const [modelLoaded, setModelLoaded] = useState(false)
  const [detectionCount, setDetectionCount] = useState<{[key: number]: number}>({})
  const previousFramesRef = useRef<{[key: number]: ExtendedDetectedObject[]}>({})
  
  // Initialize model as soon as page loads
  useEffect(() => {
    const loadModel = async () => {
      if (model) {
        setModelLoaded(true)
        return; // Model already loaded
      }
      
      try {
        console.log("Loading model on page load...")
        const loadedModel = await cocoSsd.load({
          base: 'lite_mobilenet_v2'
        })
        console.log("Model loaded successfully")
        setModel(loadedModel)
        setModelLoaded(true)
      } catch (error) {
        console.error("Failed to load model:", error)
        // Fallback to default model if specific one fails
        try {
          const defaultModel = await cocoSsd.load()
          console.log("Fallback model loaded")
          setModel(defaultModel)
          setModelLoaded(true)
        } catch (fallbackError) {
          console.error("Fallback model also failed:", fallbackError)
        }
      }
    }
    
    loadModel()
  }, [])
  
  // Setup refresh interval (60 seconds)
  useEffect(() => {
    const interval = setInterval(() => {
      setRefreshCycle(prev => prev + 1)
    }, 60000)
    return () => clearInterval(interval)
  }, [])
  
  // Initialize ref arrays
  useEffect(() => {
    videoRefs.current = videoRefs.current.slice(0, cameraIds.length)
    canvasRefs.current = canvasRefs.current.slice(0, cameraIds.length)
  }, [cameraIds])
  
  // Detection loop - only runs when modal is open
  useEffect(() => {
    if (!model || !modelLoaded || selectedCamera === null) return
    
    let isRunning = true
    const processingFrame = false;
    
    const detect = async () => {
      if (!isRunning) return
      
      const video = modalVideoRef.current
      const canvas = modalCanvasRef.current
      
      if (video && canvas && video.readyState === 4 && !processingFrame) {
        try {
          // Ensure canvas matches video dimensions
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
          }
          
          // Use a low threshold to catch distant and blurry objects
          const predictions = await model.detect(video, undefined, 0.2)
          
          // Filter for vehicles with permissive threshold
          // Also filter out any detections that are too large (nearly whole screen)
          let vehicles = predictions
            .filter(p => 
              vehicleClasses.includes(p.class) &&
              // Filter out boxes that are too large (most of the screen)
              p.bbox[2] < video.videoWidth * 0.8 &&
              p.bbox[3] < video.videoHeight * 0.8
            ) as ExtendedDetectedObject[]
          
          // Add motion prediction for fast-moving vehicles
          if (previousFramesRef.current[selectedCamera]) {
            // For each previous detection, predict where it might be now
            const predictedVehicles = previousFramesRef.current[selectedCamera]
              .map(prev => {
                // This is a simple motion prediction
                const [x, y, w, h] = prev.bbox;
                
                // Check if there's a matching current detection
                const matching = vehicles.some(current => {
                  const [cx, cy, cw, ch] = current.bbox;
                  // Check if there's overlap or proximity
                  return (
                    Math.abs(cx - x) < w * 1.5 &&
                    Math.abs(cy - y) < h * 1.5 &&
                    Math.abs(cw - w) < w * 0.5 &&
                    Math.abs(ch - h) < h * 0.5
                  );
                });
                
                if (!matching) {
                  // Get previous position data if available
                  const prevX = prev.prevX || x;
                  const prevY = prev.prevY || y;
                  
                  // Calculate movement delta
                  const deltaX = x - prevX;
                  const deltaY = y - prevY;
                  
                  // Create a properly typed predicted vehicle
                  return {
                    bbox: [x + deltaX, y + deltaY, w, h] as [number, number, number, number],
                    class: prev.class,
                    score: prev.score * 0.8, // Reduce confidence for predicted positions
                    predicted: true
                  } as ExtendedDetectedObject;
                }
                return null;
              })
              .filter(Boolean) as ExtendedDetectedObject[];
            
            // Add predictions that don't overlap with current detections
            vehicles = [
              ...vehicles,
              ...predictedVehicles.filter(pred => {
                if (!pred) return false;
                
                return !vehicles.some(current => {
                  const [px, py] = pred.bbox;
                  const [cx, cy] = current.bbox;
                  return Math.abs(px - cx) < 50 && Math.abs(py - cy) < 50;
                });
              })
            ];
          }
          
          // Store current frame positions for next frame prediction
          previousFramesRef.current[selectedCamera] = vehicles.map(v => {
            const [x, y, w, h] = v.bbox;
            return {
              bbox: [x, y, w, h] as [number, number, number, number],
              class: v.class,
              score: v.score,
              prevX: x,
              prevY: y,
              predicted: v.predicted
            } as ExtendedDetectedObject;
          });
          
          // Update detection count for this camera
          setDetectionCount(prev => ({
            ...prev,
            [selectedCamera]: vehicles.length
          }))
          
          // Draw the vehicle detections
          drawPredictions(canvas, vehicles)
        } catch (error) {
          console.error(`Detection error for camera ${selectedCamera}:`, error)
        }
      }
      
      // Schedule next frame if still running
      if (isRunning) {
        animationRef.current = requestAnimationFrame(detect)
      }
    }
    
    // Start detection loop
    animationRef.current = requestAnimationFrame(detect)
    
    return () => {
      isRunning = false
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [model, modelLoaded, selectedCamera])
  
  // Drawing function for bounding boxes
  const drawPredictions = (
    canvas: HTMLCanvasElement,
    predictions: ExtendedDetectedObject[]
  ) => {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    
    // Clear the canvas first
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    
    // Draw each vehicle detection
    predictions.forEach(pred => {
      const [x, y, width, height] = pred.bbox
      
      // Only draw if the coordinates are within canvas bounds
      // AND the bounding box isn't too large (no whole-video boxes)
      if (x >= 0 && y >= 0 && 
          x + width <= canvas.width && 
          y + height <= canvas.height &&
          width < canvas.width * 0.9 &&  // Prevent boxes that cover most of the screen
          height < canvas.height * 0.9) {
        
        // Use consistent red styling
        ctx.strokeStyle = '#FF0000' // Red for all vehicles
        ctx.lineWidth = 3
        
        // For small objects (distant vehicles), make the box more visible
        if (width < 40 || height < 40) {
          ctx.lineWidth = 2
        }
        
        // Draw the bounding box
        ctx.strokeRect(x, y, width, height)
        
        // Draw label with confidence
        let label = pred.predicted ? 
          `Vehicle` : 
          `Vehicle ${Math.round(pred.score * 100)}%`
        
        // Background for text
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
        const textMetrics = ctx.measureText(label)
        ctx.fillRect(x, y - 25, textMetrics.width + 10, 25)
        
        // Text
        ctx.fillStyle = '#FFFFFF'
        ctx.font = 'bold 16px Arial'
        ctx.fillText(label, x + 5, y - 7)
      }
    })
  }
  
  const getVideoUrl = (id: number) => {
    return `${BASE_URL}?id=${id}&refresh=${refreshCycle}`
  }
  
  const handleCameraClick = (id: number) => {
    setSelectedCamera(id)
  }
  
  const closeModal = () => {
    setSelectedCamera(null)
  }
  
  return (
    <>
      {/* Main video grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4">
        {cameraIds.map((id, idx) => (
          <div 
            key={`${id}-${refreshCycle}`} 
            className="relative rounded overflow-hidden shadow-lg cursor-pointer hover:shadow-xl transition-shadow duration-300"
            onClick={() => handleCameraClick(id)}
          >
            <video
              ref={el => {videoRefs.current[idx] = el}}
              src={getVideoUrl(id)}
              autoPlay
              loop
              muted
              playsInline
              crossOrigin="anonymous"
              className="w-full h-full object-cover"
              onError={(e) => console.error(`Video ${id} error:`, e.currentTarget.error)}
            />
            <div className="absolute bottom-0 left-0 bg-black bg-opacity-70 text-white text-xs p-2 w-full">
              {modelLoaded ? "Camera " + id + " - Click to analyze" : "Loading model..."}
            </div>
          </div>
        ))}
      </div>
      
      {/* Modal for vehicle detection */}
      {selectedCamera !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-75 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden">
            <div className="p-4 bg-gray-100 flex justify-between items-center border-b">
              <h3 className="text-lg font-semibold">
                Vehicle Detection - Camera {selectedCamera}
              </h3>
              <button 
                onClick={closeModal}
                className="bg-red-500 hover:bg-red-600 text-white px-3 py-1 rounded"
              >
                Close
              </button>
            </div>
            
            <div className="relative">
              <video
                ref={modalVideoRef}
                src={getVideoUrl(selectedCamera)}
                autoPlay
                loop
                muted
                playsInline
                crossOrigin="anonymous"
                className="w-full object-contain"
              />
              <canvas
                ref={modalCanvasRef}
                className="absolute top-0 left-0 w-full h-full pointer-events-none"
              />
              <div className="absolute top-4 right-4 bg-black bg-opacity-70 text-white text-sm p-2 rounded">
                {detectionCount[selectedCamera] || 0} vehicles detected
              </div>
              <div className="absolute bottom-4 left-4 bg-black bg-opacity-70 text-white text-sm p-2 rounded">
                {modelLoaded ? "Detection active" : "Loading model..."}
              </div>
            </div>
            
            <div className="p-4 bg-gray-100 border-t">
              <p className="text-sm text-gray-700">
                Red boxes indicate detected vehicles. The model identifies cars, trucks, buses, 
                motorcycles, and bicycles.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}