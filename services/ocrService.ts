
import { OCRSettings } from '../types';
import { GoogleGenAI, Type } from "@google/genai";

// Note: Direct fetch to the previous API failed due to browser CORS restrictions.
// We are now using the Gemini API which is fully supported in this environment.

export interface OCRRawResult {
  layoutParsingResults: Array<{
    layoutValues: number[]; // [x1, y1, x2, y2] - scaled to frame dimensions
    markdown: {
      text: string;
    };
    type: string;
  }>;
}

export const performOCR = async (
  base64Image: string, 
  ocrSettings: OCRSettings,
  frameWidth: number,
  frameHeight: number
): Promise<{ text: string; raw: OCRRawResult | null }> => {
  const base64Data = base64Image.replace(/^data:image\/[a-z]+;base64,/, "");

  if (!base64Data) {
    console.error("[OCR] Error: Empty image data provided.");
    return { text: "", raw: null };
  }

  console.log(`[OCR Request] Initializing Gemini AI for OCR...`);
  // Initialize right before call to ensure latest API context
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: base64Data
          }
        },
        {
          text: `Extract all text from this video frame. 
          Return a JSON object with a "layoutParsingResults" array.
          Each item must have:
          - "layoutValues": An array [x1, y1, x2, y2] representing the bounding box. Use normalized coordinates from 0 to 1000 (where 0 is top/left and 1000 is bottom/right).
          - "markdown": An object containing a "text" field with the extracted string.
          - "type": Set to "text" or "caption".
          
          Identify any subtitles or captions appearing at the bottom of the frame.`
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            layoutParsingResults: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  layoutValues: {
                    type: Type.ARRAY,
                    items: { type: Type.NUMBER }
                  },
                  markdown: {
                    type: Type.OBJECT,
                    properties: {
                      text: { type: Type.STRING }
                    },
                    required: ["text"]
                  },
                  type: { type: Type.STRING }
                },
                required: ["layoutValues", "markdown", "type"]
              }
            }
          },
          required: ["layoutParsingResults"]
        }
      }
    });

    const jsonStr = response.text?.trim() || "{}";
    const data = JSON.parse(jsonStr);
    
    // Convert Gemini's 0-1000 normalized coordinates back to pixel values for the existing app logic
    const result: OCRRawResult = {
      layoutParsingResults: (data.layoutParsingResults || []).map((res: any) => ({
        ...res,
        layoutValues: [
          (res.layoutValues[0] / 1000) * frameWidth,
          (res.layoutValues[1] / 1000) * frameHeight,
          (res.layoutValues[2] / 1000) * frameWidth,
          (res.layoutValues[3] / 1000) * frameHeight,
        ]
      }))
    };

    console.log(`[OCR Response] Gemini successfully parsed ${result.layoutParsingResults.length} text blocks.`);

    const allText = result.layoutParsingResults
      .map(res => res.markdown.text)
      .join(" ")
      .trim();

    return {
      text: allText,
      raw: result
    };
  } catch (error: any) {
    console.error("[OCR API Failure] Gemini Error:", error);
    return { text: "", raw: null };
  }
};
