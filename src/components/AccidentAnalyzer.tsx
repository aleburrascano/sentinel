import React, { useState, useEffect } from 'react';
import { GoogleGenerativeAI } from '@google/generative-ai';

// Types for our component
interface AccidentReport {
  summary: string;
  carsInvolved: number;
  fireHydrant: boolean;
  ambulance: boolean;
  timestamp: string;
  imageNames: string[];
}

interface AccidentAnalyzerProps {
  apiKey: string; // Gemini API key
  onReportGenerated?: (report: AccidentReport) => void;
  initialImages?: File[]; // Optional prop for pre-loaded images
}

const AccidentAnalyzer: React.FC<AccidentAnalyzerProps> = ({ 
  apiKey, 
  onReportGenerated,
  initialImages = []
}) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>(initialImages);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isAutoAnalyzing, setIsAutoAnalyzing] = useState<boolean>(false);
  const [report, setReport] = useState<AccidentReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize the Gemini API client
  const genAI = new GoogleGenerativeAI(apiKey);

  // Auto-analyze when initialImages are provided
  useEffect(() => {
    if (initialImages.length > 0 && !report && !isLoading && !isAutoAnalyzing) {
      setIsAutoAnalyzing(true);
      analyzeImages();
    }
  }, [initialImages]);

  // Handle file selection
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const files = Array.from(event.target.files);
      setSelectedFiles(files);
    }
  };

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

  // Process the images through Gemini
  const analyzeImages = async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Check if there are any files to analyze
      if (selectedFiles.length === 0) {
        throw new Error('Please select at least one image to analyze');
      }

      // Convert all selected files to the format needed for Gemini
      const imageParts = await Promise.all(selectedFiles.map(fileToGenerativePart));

      // Get the model and start a chat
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
        imageNames: selectedFiles.map(file => file.name),
      };

      // Save to state and trigger callback
      setReport(finalReport);
      if (onReportGenerated) {
        onReportGenerated(finalReport);
      }

      // Save to server-side JSON file
      try {
        const response = await fetch('/api/save-report', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(finalReport),
        });
        
        const result = await response.json();
        
        if (!response.ok) {
          throw new Error(result.error || 'Failed to save report to server');
        }
        
        console.log('Report saved successfully:', result.filePath);
      } catch (saveError) {
        console.error('Error saving report to server:', saveError);
        // Still continue with client-side download as fallback
      }

      // Also save as a downloadable file (as fallback)
      const reportBlob = new Blob([JSON.stringify(finalReport, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(reportBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `accident_report_${new Date().getTime()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

    } catch (err) {
      console.error('Error analyzing images:', err);
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setIsLoading(false);
      setIsAutoAnalyzing(false);
    }
  };

  // Reset the form
  const handleReset = () => {
    setSelectedFiles([]);
    setReport(null);
    setError(null);
  };

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-md">
      {!isAutoAnalyzing && (
        <>
          <h2 className="text-xl font-bold mb-6">Accident Scene Analyzer</h2>
          
          <div className="mb-6">
            <label className="block text-gray-700 mb-2 font-medium">
              {initialImages.length > 0 
                ? "Automatically analyzing detected accident images..." 
                : "Upload Accident Scene Images"}
            </label>
            {initialImages.length === 0 && (
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={handleFileChange}
                className="w-full p-2 border border-gray-300 rounded-md"
                disabled={isLoading}
              />
            )}
            <p className="mt-2 text-sm text-gray-500">
              {initialImages.length > 0 
                ? "Images were automatically captured from accident detection" 
                : "Select one or more images from the accident scene"}
            </p>
          </div>
        </>
      )}

      {selectedFiles.length > 0 && (
        <div className="mb-6">
          <h3 className="text-lg font-medium mb-2">Selected Images ({selectedFiles.length})</h3>
          <div className="grid grid-cols-3 gap-2">
            {selectedFiles.map((file, index) => (
              <div key={index} className="relative">
                <img
                  src={URL.createObjectURL(file)}
                  alt={`Preview ${index}`}
                  className="w-full h-32 object-cover rounded-md"
                />
                <p className="text-xs mt-1 truncate">{file.name}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {!isAutoAnalyzing && (
        <div className="flex space-x-4 mb-6">
          <button
            onClick={analyzeImages}
            disabled={isLoading || selectedFiles.length === 0}
            className={`px-4 py-2 rounded-md ${
              isLoading || selectedFiles.length === 0
                ? 'bg-gray-300 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
          >
            {isLoading ? 'Analyzing...' : 'Analyze Images'}
          </button>
          <button
            onClick={handleReset}
            className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-100"
          >
            Reset
          </button>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-red-100 text-red-700 rounded-md">
          <strong>Error:</strong> {error}
        </div>
      )}

      {isLoading && isAutoAnalyzing && (
        <div className="mb-6 p-4 bg-blue-100 text-blue-700 rounded-md flex items-center">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-700 mr-3"></div>
          <span>Automatically analyzing accident images...</span>
        </div>
      )}

      {report && (
        <div className="mt-6 p-4 bg-green-100 rounded-md">
          <h3 className="text-lg font-medium mb-2">Analysis Results</h3>
          <div className="bg-white p-4 rounded-md shadow-sm">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="bg-gray-50 p-3 rounded">
                <p className="text-sm font-medium text-gray-500">Cars Involved</p>
                <p className="text-xl font-bold">{report.carsInvolved}</p>
              </div>
              <div className="bg-gray-50 p-3 rounded">
                <p className="text-sm font-medium text-gray-500">Timestamp</p>
                <p className="text-sm font-medium">
                  {new Date(report.timestamp).toLocaleString()}
                </p>
              </div>
              <div className={`p-3 rounded ${report.fireHydrant ? 'bg-blue-50' : 'bg-gray-50'}`}>
                <p className="text-sm font-medium text-gray-500">Fire Hydrant</p>
                <p className={`text-lg font-bold ${report.fireHydrant ? 'text-blue-600' : 'text-gray-600'}`}>
                  {report.fireHydrant ? 'YES' : 'NO'}
                </p>
              </div>
              <div className={`p-3 rounded ${report.ambulance ? 'bg-red-50' : 'bg-gray-50'}`}>
                <p className="text-sm font-medium text-gray-500">Ambulance</p>
                <p className={`text-lg font-bold ${report.ambulance ? 'text-red-600' : 'text-gray-600'}`}>
                  {report.ambulance ? 'YES' : 'NO'}
                </p>
              </div>
            </div>
            
            <div className="mb-4">
              <p className="text-sm font-medium text-gray-500 mb-1">Summary</p>
              <p className="text-gray-800">{report.summary}</p>
            </div>
            
            <p className="mt-4 text-sm text-gray-500">
              Report saved as JSON. Check your downloads folder.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccidentAnalyzer;