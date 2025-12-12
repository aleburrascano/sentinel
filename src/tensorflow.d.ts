declare module "@tensorflow-models/coco-ssd" {
    import * as tf from "@tensorflow/tfjs";
  
    export type DetectedObject = {
      bbox: [number, number, number, number];
      class: string;
      score: number;
    };
  
    export interface ObjectDetection {
      detect(
        img: tf.Tensor3D | ImageBitmap | HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
        maxNumBoxes?: number,
        minScore?: number
      ): Promise<DetectedObject[]>;
    }
  
    export function load(config?: { base?: "mobilenet_v1" | "lite_mobilenet_v2" }): Promise<ObjectDetection>;
  }
  