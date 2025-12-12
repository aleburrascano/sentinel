"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Checkbox } from "@/components/ui/checkbox";

import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";

const L = typeof window !== "undefined" ? require("leaflet") : null;
const markerClusterGroup = typeof window !== "undefined" ? require("leaflet.markercluster") : null;

const AREA_BOUNDS = {
  Montreal: { latMin: 45.4, latMax: 45.7, lngMin: -74.0, lngMax: -73.4 },
  "Quebec City": { latMin: 46.5, latMax: 47.1, lngMin: -71.6, lngMax: -70.9 },
  Sherbrooke: { latMin: 45.2, latMax: 45.5, lngMin: -72.0, lngMax: -71.6 },
  Laval: { latMin: 45.5, latMax: 45.7, lngMin: -73.9, lngMax: -73.5 },
  Other: { latMin: -90, latMax: 90, lngMin: -180, lngMax: 180 }, // Fallback
};

export default function MapPage() {
  const mapRef = useRef<HTMLDivElement>(null);
  const [selectedAreas, setSelectedAreas] = useState<string[]>(Object.keys(AREA_BOUNDS));
  const markerClusterGroupRef = useRef<any>(null);

  useEffect(() => {
    if (!mapRef.current || !L) return;

    const map = L.map(mapRef.current).setView([46.8, -71.2], 9);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    const cameraIcon = L.icon({
      iconUrl: "/camera.png",
      iconSize: [40, 40],
      iconAnchor: [20, 40],
      popupAnchor: [0, -40],
      className: "camera-marker",
    });

    const markerGroup = L.markerClusterGroup();
    markerClusterGroupRef.current = markerGroup;
    map.addLayer(markerGroup);

    let allMarkers: any[] = [];

    function loadCameras() {
      fetch("/api/cameras")
        .then((response) => response.json())
        .then((cameras) => {
          allMarkers = cameras.map((camera: any) => {
            if (camera.lat && camera.lng) {
              const popupContent = `
                <b>${camera.name}</b><br>
                <video 
                  src="https://www.quebec511.info/Carte/Fenetres/camera.ashx?id=${camera.id}&format=mp4" 
                  width="250"
                  controls
                  autoplay
                  muted
                  loop
                  style="margin-top:5px; border-radius:8px;">
                </video>
              `;

              const marker = L.marker([camera.lat, camera.lng], {
                icon: cameraIcon,
              }).bindPopup(popupContent);

              marker.options.customArea = getArea(camera.lat, camera.lng);
              return marker;
            }
            return null;
          }).filter(Boolean);

          refreshMarkers();
        })
        .catch((error) => console.error("Error loading cameras:", error));
    }

    function refreshMarkers() {
      markerGroup.clearLayers();
      allMarkers.forEach(marker => {
        if (marker.options.customArea && selectedAreas.includes(marker.options.customArea)) {
          markerGroup.addLayer(marker);
        }
      });
    }

    function getArea(lat: number, lng: number): string {
      for (const [area, bounds] of Object.entries(AREA_BOUNDS)) {
        if (
          lat >= bounds.latMin && lat <= bounds.latMax &&
          lng >= bounds.lngMin && lng <= bounds.lngMax
        ) {
          return area;
        }
      }
      return "Other";
    }

    loadCameras();
    const interval = setInterval(loadCameras, 60000);

    return () => {
      clearInterval(interval);
      map.remove();
    };
  }, [selectedAreas]);

  return (
    <SidebarProvider
      style={{
        "--sidebar-width": "calc(var(--spacing) * 72)",
        "--header-height": "calc(var(--spacing) * 12)",
      } as React.CSSProperties}
    >
      <AppSidebar variant="inset" />
      <SidebarInset>
        <SiteHeader title="Map" />
        <div className="flex gap-4 p-4">
          {Object.keys(AREA_BOUNDS).map(area => (
            <div key={area} className="flex items-center gap-2">
              <Checkbox
                id={area}
                checked={selectedAreas.includes(area)}
                onCheckedChange={(checked) => {
                  if (checked) {
                    setSelectedAreas(prev => [...prev, area]);
                  } else {
                    setSelectedAreas(prev => prev.filter(a => a !== area));
                  }
                }}
              />
              <label htmlFor={area} className="text-sm font-medium">{area}</label>
            </div>
          ))}
        </div>
        <div
          ref={mapRef}
          style={{
            height: "calc(100vh - var(--header-height) - 80px)",
            width: "100%",
          }}
        />
      </SidebarInset>
    </SidebarProvider>
  );
}
