"use client"
import { useEffect, useRef } from "react"
import * as cocoSsd from "@tensorflow-models/coco-ssd"

type CameraFeedProps = {
  cameraId: number
  model: cocoSsd.ObjectDetection
  refreshCycle: number
}

const vehicleClasses = ['car', 'truck', 'bus', 'motorcycle', 'bicycle']



export default function CameraFeed({ cameraId, model, refreshCycle }: CameraFeedProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const animationRef = useRef<number | null>(null)

  useEffect(() => {
    const detect = async () => {
      const video = videoRef.current
      const canvas = canvasRef.current
      if (video && canvas && video.readyState >= 2) {
        try {
          const predictions = await model.detect(video)
          const vehicles = predictions.filter(p => vehicleClasses.includes(p.class) && p.score > 0.4)
          drawPredictions(video, canvas, vehicles)
        } catch (error) {
          console.warn(`Detection failed for camera ${cameraId}:`, error)
        }
      }
      animationRef.current = requestAnimationFrame(detect)
    }

    animationRef.current = requestAnimationFrame(detect)
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current)
    }
  }, [model, cameraId])

  const drawPredictions = (
    video: HTMLVideoElement,
    canvas: HTMLCanvasElement,
    predictions: cocoSsd.DetectedObject[]
  ) => {
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    predictions.forEach(pred => {
      const [x, y, w, h] = pred.bbox
      ctx.strokeStyle = '#00FF00'
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, w, h)

      ctx.fillStyle = '#00FF00'
      ctx.font = '12px Arial'
      ctx.fillRect(x, y - 18, ctx.measureText(pred.class).width + 8, 18)
      ctx.fillStyle = '#000'
      ctx.fillText(`${pred.class} ${Math.round(pred.score * 100)}%`, x + 4, y - 6)
    })
  }

  const getVideoUrl = () => `/api/proxy?id=${cameraId}&refresh=${refreshCycle}`

  return (
    <div className="relative">
      <video
        ref={videoRef}
        src={getVideoUrl()}
        autoPlay
        loop
        muted
        playsInline
        crossOrigin="anonymous"
        className="w-full h-full object-cover"
        onError={(e) => console.error(`Video ${cameraId} error:`, e.currentTarget.error)}
      />
      <canvas
        ref={canvasRef}
        className="absolute top-0 left-0 w-full h-full pointer-events-none"
      />
    </div>
  )
}
