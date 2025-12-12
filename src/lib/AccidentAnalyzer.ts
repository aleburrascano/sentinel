// lib/AccidentAnalyzer.ts
import { GoogleGenerativeAI } from '@google/generative-ai';

// Types for our accident report
export interface AccidentReport {
  summary: string;
  carsInvolved: number;
  fireHydrant: boolean;
  ambulance: boolean;
  timestamp: string;
  imageNames: string[];
}

/**
 * Analyzes accident images using Google's Gemini AI
 * @param imageFiles Array of image files to analyze
 * @param apiKey Gemini API key
 * @returns Promise resolving to an accident report
 */
export async function analyzeAccidentImages(
  imageFiles: File[],
  apiKey: string
): Promise<AccidentReport> {
  // Initialize the Gemini API client
  const genAI = new GoogleGenerativeAI(apiKey);

  // Convert file to base64 for API
  const fileToGenerativePart = async (file: File) => {
    const buffer = await file.arrayBuffer();
    return {
      inlineData: {
        data: Buffer.from(buffer).toString('base64'),
        mimeType: file.type,
      },
    };
  };

  try {
    // Check if there are any files to analyze
    if (imageFiles.length === 0) {
      throw new Error('Please provide at least one image to analyze');
    }

    // Convert all files to the format needed for Gemini
    const imageParts = await Promise.all(imageFiles.map(fileToGenerativePart));

    // Get the model
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    // Prompt for the AI to analyze the accident images
    const prompt = `
      Analyze these accident scene images and provide the following information:
      1. Summary: What happened in this accident?
      2. Cars Involved: How many vehicles appear to be involved?
      3. Fire Hydrant: Is there a fire hydrant visible in the scene? (Yes or No)
      4. Ambulance: Is there an ambulance visible in the scene? (Yes or No)
      
      Format your response as a JSON with the following structure:
      {
        "summary": "string description",
        "carsInvolved": number,
        "fireHydrant": boolean,
        "ambulance": boolean
      }
      
      Only respond with the JSON, no additional text.
    `;

    // Send the images to Gemini for analysis
    const result = await model.generateContent([prompt, ...imageParts]);
    const responseText = result.response.text();
    
    // Parse the JSON response
    let parsedResponse;
    try {
      // Find JSON in the response if it's wrapped in backticks or other text
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedResponse = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch (parseError) {
      console.error('Failed to parse JSON from response:', responseText);
      throw new Error('Failed to parse AI response. Invalid format received.');
    }

    // Create the final report
    const finalReport: AccidentReport = {
      summary: parsedResponse.summary,
      carsInvolved: parsedResponse.carsInvolved,
      fireHydrant: parsedResponse.fireHydrant,
      ambulance: parsedResponse.ambulance,
      timestamp: new Date().toISOString(),
      imageNames: imageFiles.map(file => file.name),
    };

    // Save the report to the server via API
    await saveReportViaAPI(finalReport);

    return finalReport;
  } catch (error) {
    console.error('Error analyzing images:', error);
    throw error;
  }
}

/**
 * Saves the accident report via API endpoint
 * @param report The accident report to save
 * @returns Promise that resolves when the report is saved
 */
async function saveReportViaAPI(report: AccidentReport): Promise<void> {
  try {
    const response = await fetch('/api/save-report', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(report),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to save report: ${errorData.error || response.statusText}`);
    }

    const data = await response.json();
    console.log('Report saved successfully:', data.filePath);
  } catch (error) {
    console.error('Error saving report via API:', error);
    throw error;
  }
}