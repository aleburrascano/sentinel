// src/app/reports/page.tsx
import React from "react";
import { getAllAccidentsWithCameraAddress } from "@/lib/mongodb";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Calendar,
  Info,
  MapPin,
  AlertTriangle,
  Camera,
  Car,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";

import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

// Import the location generator
import { generateLocation } from "@/lib/location-utils";

// Define TypeScript interfaces
interface Accident {
  _id?: string;
  cameraId?: string;
  summary?: string;
  cars_involved?: string;
  createdAt: string | number | Date;
  crashPhotos?: string[]; // Array of base64 encoded images
}

// Image Gallery Component - This is a client component
const ImageGallery = ({ images }: { images: string[] }) => {
  return (
    <div className="flex items-center justify-center w-full">
      <Carousel className="w-full max-w-md">
        <CarouselContent>
          {images.map((img, idx) => (
            <CarouselItem key={idx}>
              <div className="p-1">
                <img
                  src={img}
                  alt={`Accident photo ${idx + 1}`}
                  className="w-full rounded-md object-cover aspect-video"
                />
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <div className="flex justify-center gap-2 mt-2">
          <CarouselPrevious className="relative inset-0 translate-y-0 left-0" />
          <CarouselNext className="relative inset-0 translate-y-0 right-0" />
        </div>
      </Carousel>
    </div>
  );
};

// ImageThumbnail component - This is a client component
const ImageThumbnail = ({
  images,
  accidentId,
}: {
  images: string[];
  accidentId: string;
}) => {
  if (!images || images.length === 0) return null;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="flex items-center gap-1">
          <Camera className="h-4 w-4" />
          {images.length} {images.length === 1 ? "photo" : "photos"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Accident Photos</DialogTitle>
        </DialogHeader>
        <div className="mt-4 flex justify-center">
          <ImageGallery images={images} />
        </div>
      </DialogContent>
    </Dialog>
  );
};

// This is the recommended pattern for Next.js async server components
export default async function Page() {
  // Fetch data
  const rawAccidents = await getAllAccidentsWithCameraAddress();

  // Process and serialize the data
  const accidents = rawAccidents.map((accident: any) => {
    // Create a serializable version of the accident
    let serializedPhotos: string[] = [];

    // Process crashPhotos if they exist
    if (accident.crashPhotos && Array.isArray(accident.crashPhotos)) {
      // Convert any Buffer objects to strings
      serializedPhotos = accident.crashPhotos.map((photo: any) => {
        if (Buffer.isBuffer(photo)) {
          // Convert Buffer to base64 string
          return `data:image/jpeg;base64,${photo.toString("base64")}`;
        } else if (typeof photo === "object" && photo !== null) {
          // Handle other complex objects
          if (photo.buffer && Buffer.isBuffer(photo.buffer)) {
            return `data:image/jpeg;base64,${photo.buffer.toString("base64")}`;
          }
          // If it's another type of object, convert to string
          return String(photo);
        }
        // If it's already a string, return as is
        return photo;
      });
    }

    // Process cars_involved data
    const carsInvolved = accident.cars_involved
      ? accident.cars_involved.toString().replace(/[^0-9]/g, "")
      : accident.accidentData?.cars_involved
      ? accident.accidentData.cars_involved.toString().replace(/[^0-9]/g, "")
      : "?";

    // Use the location from the database if it exists, otherwise generate it consistently
    // This ensures backward compatibility with old records while maintaining consistency
    const cameraId = accident.cameraId?.toString() || "unknown";
    const location =
      accident.location || generateLocation(`camera-${cameraId}`);

    // Return a serialized version of the accident
    return {
      _id: accident._id?.toString(),
      cameraId: cameraId,
      location: location, // Use the processed location
      summary:
        accident.summary ||
        accident.accidentData?.summary ||
        "No description available",
      cars_involved: carsInvolved,
      createdAt: accident.createdAt,
      crashPhotos: serializedPhotos,
    } as Accident & { location: string };
  });

  // Process data for statistics
  const cameraIds = new Set<string>();
  accidents.forEach((accident) => {
    if (accident.cameraId) {
      cameraIds.add(accident.cameraId);
    }
  });

  const reportsContent = (
    <>
      {accidents.length === 0 ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>No Data Available</AlertTitle>
          <AlertDescription>
            No accident records were found in the database.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <Card className="shadow-md border-0">
              <CardHeader className="bg-white pb-3 pt-4">
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-red-500" />
                  Accident Overview
                </CardTitle>
                <CardDescription>Summary of traffic incidents</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-blue-50 p-4 rounded-lg shadow-sm">
                    <p className="text-sm text-blue-700 font-medium">
                      Total Accidents
                    </p>
                    <p className="text-2xl font-bold text-blue-900">
                      {accidents.length}
                    </p>
                  </div>
                  <div className="bg-purple-50 p-4 rounded-lg shadow-sm">
                    <p className="text-sm text-purple-700 font-medium">
                      Unique Locations
                    </p>
                    <p className="text-2xl font-bold text-purple-900">
                      {cameraIds.size}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-md border-0">
              <CardHeader className="bg-white pb-3 pt-4">
                <CardTitle className="flex items-center gap-2">
                  <Car className="h-5 w-5 text-amber-500" />
                  Incident Details
                </CardTitle>
                <CardDescription>
                  Vehicles involved in accidents
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-green-50 p-4 rounded-lg shadow-sm">
                    <p className="text-sm text-green-700 font-medium">
                      Documented Incidents
                    </p>
                    <p className="text-2xl font-bold text-green-900">
                      {
                        accidents.filter(
                          (acc) => acc.crashPhotos && acc.crashPhotos.length > 0
                        ).length
                      }
                    </p>
                  </div>
                  <div className="bg-amber-50 p-4 rounded-lg shadow-sm">
                    <p className="text-sm text-amber-700 font-medium">
                      Total Photos
                    </p>
                    <p className="text-2xl font-bold text-amber-900">
                      {accidents.reduce(
                        (sum, acc) => sum + (acc.crashPhotos?.length || 0),
                        0
                      )}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="table" className="w-full">
            <TabsList className="mb-4">
              <TabsTrigger value="table">Tabular View</TabsTrigger>
              <TabsTrigger value="cards">Card View</TabsTrigger>
            </TabsList>

            <TabsContent value="table">
              <Card className="shadow-md border-0">
                <CardHeader className="bg-white pb-3 pt-4">
                  <CardTitle className="flex items-center gap-2">
                    <Info className="h-5 w-5 text-indigo-500" />
                    Accident Records
                  </CardTitle>
                  <CardDescription>
                    Detailed list of all recorded accidents
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableCaption>
                      A list of all recorded traffic accidents.
                    </TableCaption>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Camera ID</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Cars Involved</TableHead>
                        <TableHead>Photos</TableHead>
                        <TableHead>Date/Time</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {accidents.map(
                        (
                          accident: Accident & { location: string },
                          index: number
                        ) => (
                          <TableRow key={index}>
                            <TableCell className="font-medium">
                              {accident.cameraId || "Unknown"}
                            </TableCell>
                            <TableCell>{accident.location}</TableCell>
                            <TableCell>
                              {accident.summary || "No description"}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className="bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200"
                              >
                                {accident.cars_involved || "Unknown"} cars
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {accident.crashPhotos &&
                              accident.crashPhotos.length > 0 ? (
                                <ImageThumbnail
                                  images={accident.crashPhotos}
                                  accidentId={accident._id || index.toString()}
                                />
                              ) : (
                                <span className="text-gray-400 text-sm">
                                  No photos
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              {accident.createdAt
                                ? format(new Date(accident.createdAt), "PPp")
                                : "Unknown"}
                            </TableCell>
                          </TableRow>
                        )
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="cards">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {accidents.map(
                  (
                    accident: Accident & { location: string },
                    index: number
                  ) => (
                    <Card
                      key={index}
                      className="overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300 border border-gray-200"
                    >
                      {/* Header with improved styling */}
                      <div className="flex justify-between items-center px-4 py-3 bg-gradient-to-r from-blue-50 to-blue-100 border-b border-blue-200">
                        <div className="font-bold text-blue-800 flex items-center gap-2">
                          <Camera className="h-4 w-4 text-blue-600" />
                          Camera {accident.cameraId || "Unknown"}
                        </div>
                        <Badge className="bg-blue-600 text-white rounded-full h-6 w-6 flex items-center justify-center p-0">
                          {accident.cars_involved &&
                          accident.cars_involved !== "?" &&
                          !isNaN(Number(accident.cars_involved))
                            ? accident.cars_involved
                            : "?"}
                        </Badge>
                      </div>

                      {/* Location with improved styling */}
                      <div className="px-4 py-2 text-sm text-blue-700 flex items-center bg-white">
                        <MapPin className="h-4 w-4 mr-2 text-blue-500" />
                        {accident.location}
                      </div>

                      {/* Photos - if available with improved layout */}
                      {accident.crashPhotos &&
                        accident.crashPhotos.length > 0 && (
                          <div className="bg-white">
                            <img
                              src={accident.crashPhotos[0]}
                              alt="Accident photo"
                              className="w-full h-40 object-cover"
                            />
                            {accident.crashPhotos.length > 1 && (
                              <div className="px-4 py-2 bg-blue-50 text-blue-600 flex justify-center">
                                <Dialog>
                                  <DialogTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-sm"
                                    >
                                      <Camera className="h-4 w-4 mr-1" />
                                      View all {
                                        accident.crashPhotos.length
                                      }{" "}
                                      photos
                                    </Button>
                                  </DialogTrigger>
                                  <DialogContent className="sm:max-w-2xl">
                                    <DialogHeader>
                                      <DialogTitle>Accident Photos</DialogTitle>
                                    </DialogHeader>
                                    <div className="mt-4 flex justify-center">
                                      <ImageGallery
                                        images={accident.crashPhotos}
                                      />
                                    </div>
                                  </DialogContent>
                                </Dialog>
                              </div>
                            )}
                          </div>
                        )}

                      {/* Description with improved styling */}
                      <CardContent className="py-4 px-4 bg-white">
                        <p className="text-sm text-gray-700">
                          {accident.summary || "No description available"}
                        </p>
                      </CardContent>

                      {/* Date footer with improved styling */}
                      <div className="px-4 py-3 text-sm text-blue-600 bg-white flex items-center border-t border-gray-100">
                        <Calendar className="h-4 w-4 mr-2 text-blue-500" />
                        {accident.createdAt
                          ? format(new Date(accident.createdAt), "PPp")
                          : "Unknown date"}
                      </div>
                    </Card>
                  )
                )}
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </>
  );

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
        <SiteHeader title="Accident Reports" />
        <div className="flex flex-1 flex-col">
          <div className="@container/main flex flex-1 flex-col gap-2">
            <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6 px-4 md:px-6">
              {reportsContent}
            </div>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
