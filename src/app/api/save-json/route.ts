// app/api/save-report/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

// Define the expected structure of an accident report
interface AccidentReport {
  summary: string;
  carsInvolved: number;
  fireHydrant: boolean;
  ambulance: boolean;
  timestamp: string;
  imageNames: string[];
}

export async function POST(request: NextRequest) {
  try {
    // Parse the report from the request body
    const report: AccidentReport = await request.json();
    
    // Validate the report structure
    if (!report || !report.timestamp) {
      return NextResponse.json(
        { error: 'Invalid report format' },
        { status: 400 }
      );
    }
    
    // Create a timestamp-based filename
    const timestamp = new Date(report.timestamp);
    const filename = `accident_report_${timestamp.getTime()}.json`;
    
    // In development environment, save to the reports directory
    if (process.env.NODE_ENV === 'development') {
      // Create a directory for storing reports if it doesn't exist
      const reportsDir = path.join(process.cwd(), 'reports');
      
      try {
        await fs.access(reportsDir);
      } catch (error) {
        // Directory doesn't exist, create it
        await fs.mkdir(reportsDir, { recursive: true });
      }
      
      const filePath = path.join(reportsDir, filename);
      
      // Write the report to the file
      await fs.writeFile(filePath, JSON.stringify(report, null, 2), 'utf8');
      
      console.log(`[DEV] Report saved successfully at ${filePath}`);
      
      // Return success response with the file path (relative to project root)
      return NextResponse.json({
        success: true,
        filePath: `/reports/${filename}`,
        message: `Report saved successfully at ${filePath}`
      });
    } 
    // In production environment, we'll use a different approach
    else {
      // Option 1: For demo purposes, just log it and return success
      // In a real app, you would save to a database or cloud storage
      console.log(`[PROD] Would save report to database/cloud storage: ${filename}`);
      console.log(JSON.stringify(report, null, 2));
      
      // Option 2: If you want to save to tmp directory (works in some serverless environments)
      try {
        const tmpDir = path.join('/tmp');
        const filePath = path.join(tmpDir, filename);
        await fs.writeFile(filePath, JSON.stringify(report, null, 2), 'utf8');
        console.log(`[PROD] Report saved to temporary location: ${filePath}`);
      } catch (tmpError) {
        console.error('Failed to save to tmp directory:', tmpError);
        // Continue execution, as this is just a fallback
      }
      
      return NextResponse.json({
        success: true,
        environment: 'production',
        note: 'In production, connect this to a database or cloud storage service',
        reportId: timestamp.getTime()
      });
    }
  } catch (error) {
    console.error('Error saving report:', error);
    return NextResponse.json(
      { error: 'Failed to save report', details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}