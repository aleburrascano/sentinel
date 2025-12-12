// lib/location-utils.ts

// List of Montreal streets to choose from
export const montrealStreets = [
  "Rue Sherbrooke",
  "Boulevard René-Lévesque",
  "Rue Sainte-Catherine",
  "Boulevard Saint-Laurent",
  "Avenue du Mont-Royal",
  "Rue Saint-Denis",
  "Boulevard de Maisonneuve",
  "Avenue du Parc",
];

// Function to generate a deterministic location based on input data
// This ensures the same input will always produce the same location
export function generateLocation(seed: string): string {
  // Generate a simple hash from the seed string
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash = hash & hash; // Convert to 32bit integer
  }

  // Use the hash to select a street deterministically
  const index = Math.abs(hash) % montrealStreets.length;
  return montrealStreets[index];
}

/**
 * Gets a consistent location for a specific camera ID
 * This ensures the same camera always has the same location
 * @param cameraId The camera ID
 * @returns A street name
 */
export function getLocationForCamera(cameraId: string): string {
  return generateLocation(`camera-${cameraId}`);
}
