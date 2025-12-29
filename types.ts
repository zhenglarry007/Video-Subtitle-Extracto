
export interface OCRResult {
  text: string;
  confidence: number;
  box: number[][]; // [x,y] coordinates
}

export interface VideoFrame {
  timestamp: number;
  base64: string;
  ocrText?: string;
  rawResponse?: any;
  width: number;
  height: number;
}

export interface SubtitleBlock {
  id: number;
  startTime: number;
  endTime: number;
  text: string;
}

export interface ProcessingStatus {
  step: 'idle' | 'extracting' | 'ocr' | 'optimizing' | 'completed';
  progress: number;
  total: number;
  message: string;
}

export interface OCRSettings {
  useDocOrientationClassify: boolean;
  useDocUnwarping: boolean;
  useChartRecognition: boolean;
  language: string;
}

export interface Settings {
  interval: number; // seconds
  exclusionZoneTop: number; // percentage from top (0-100)
  exclusionZoneBottom: number; // percentage from top (0-100)
  similarityThreshold: number; // 0-1
  ocrSettings: OCRSettings;
}
