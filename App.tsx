
import React, { useState } from 'react';
import { 
  VideoFrame, 
  SubtitleBlock, 
  ProcessingStatus, 
  Settings 
} from './types';
import { extractFrames } from './services/videoService';
import { performOCR, OCRRawResult } from './services/ocrService';
import { optimizeSubtitles, generateSRT } from './services/subtitleService';

const App: React.FC = () => {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [frames, setFrames] = useState<VideoFrame[]>([]);
  const [subtitles, setSubtitles] = useState<SubtitleBlock[]>([]);
  const [status, setStatus] = useState<ProcessingStatus>({
    step: 'idle',
    progress: 0,
    total: 0,
    message: 'Ready'
  });
  const [settings, setSettings] = useState<Settings>({
    interval: 1.0,
    exclusionZoneTop: 0,
    exclusionZoneBottom: 30, // Default to bottom 30%
    similarityThreshold: 0.7,
    ocrSettings: {
      useDocOrientationClassify: false,
      useDocUnwarping: false,
      useChartRecognition: false,
      language: 'ch'
    }
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setVideoFile(file);
      setFrames([]);
      setSubtitles([]);
      setStatus({ step: 'idle', progress: 0, total: 0, message: 'Video loaded' });
    }
  };

  const filterSubtitleText = (raw: OCRRawResult | null, bottomPercentage: number, frameHeight: number): string => {
    if (!raw || !raw.layoutParsingResults || frameHeight === 0) return "";
    
    const thresholdY = frameHeight * (1 - (bottomPercentage / 100));

    return raw.layoutParsingResults
      .filter(res => {
        const box = res.layoutValues;
        if (!box || box.length < 4) return false;
        // Use the bottom-most coordinate or center to check if it's in the subtitle zone
        const yMax = Math.max(box[1], box[3]);
        const yCenter = (box[1] + box[3]) / 2;
        return yCenter >= thresholdY || yMax >= thresholdY;
      })
      .map(res => res.markdown?.text || "")
      .filter(t => t.length > 0)
      .join(" ")
      .trim();
  };

  const startProcessing = async () => {
    if (!videoFile) return;

    try {
      setStatus({ step: 'extracting', progress: 0, total: 0, message: 'Extracting keyframes...' });
      const extractedFrames = await extractFrames(
        videoFile, 
        settings.interval, 
        (progress, total) => setStatus(s => ({ ...s, progress, total }))
      );
      setFrames(extractedFrames);

      setStatus({ step: 'ocr', progress: 0, total: extractedFrames.length, message: 'AI Analysis with Gemini 3...' });
      const ocrFrames: VideoFrame[] = [];
      
      for (let i = 0; i < extractedFrames.length; i++) {
        const frame = extractedFrames[i];
        
        // Pass frame width and height to OCR service for coordinate scaling
        const { text: _, raw } = await performOCR(
          frame.base64, 
          settings.ocrSettings,
          frame.width,
          frame.height
        );
        
        const subtitleText = filterSubtitleText(raw, settings.exclusionZoneBottom, frame.height);
        
        ocrFrames.push({
          ...frame,
          ocrText: subtitleText,
          rawResponse: raw
        });
        
        setStatus(s => ({ 
          ...s, 
          progress: i + 1, 
          message: `Analyzing frame ${i + 1}/${extractedFrames.length}...` 
        }));
        
        // Update frames UI progressively
        if (i % 2 === 0 || i === extractedFrames.length - 1) {
          setFrames([...ocrFrames, ...extractedFrames.slice(i + 1)]);
        }
      }
      setFrames(ocrFrames);

      setStatus({ step: 'optimizing', progress: 0, total: 1, message: 'Finalizing subtitle stream...' });
      const optimized = optimizeSubtitles(ocrFrames, settings);
      setSubtitles(optimized);

      setStatus({ step: 'completed', progress: 1, total: 1, message: 'Finished! Subtitles ready.' });
    } catch (error: any) {
      console.error(error);
      const errorMsg = error instanceof Error ? error.message : "An unexpected network error occurred.";
      setStatus({ step: 'idle', progress: 0, total: 0, message: 'Error: ' + errorMsg });
    }
  };

  const downloadSRT = () => {
    const srt = generateSRT(subtitles);
    const blob = new Blob([srt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${videoFile?.name?.split('.')[0] || 'subtitles'}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadJSON = () => {
    const data = JSON.stringify({ settings, frames, subtitles }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `subtitle_data_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 font-sans">
      <header className="bg-indigo-900 text-white p-4 shadow-xl flex justify-between items-center border-b border-indigo-400/20">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-br from-indigo-400 to-indigo-600 p-2 rounded-xl shadow-inner">
            <i className="fa-solid fa-microchip text-xl"></i>
          </div>
          <h1 className="text-xl font-black uppercase tracking-tighter italic">SubVision <span className="text-indigo-400">Pro</span></h1>
        </div>
        <div className="hidden md:flex gap-4">
           <div className="text-[10px] font-bold bg-white/10 px-3 py-1.5 rounded-lg border border-white/5 uppercase tracking-widest">
             Gemini 3 AI Vision Engine
           </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto p-4 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Control Panel */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white p-6 rounded-3xl shadow-xl border border-slate-100">
            <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <i className="fa-solid fa-clapperboard text-indigo-500"></i>
              Media Source
            </h2>
            <div className="group border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center hover:border-indigo-400 hover:bg-indigo-50/50 transition-all cursor-pointer relative overflow-hidden bg-slate-50/50">
              <input 
                type="file" 
                accept="video/*" 
                onChange={handleFileChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
              <div className="relative z-0">
                <i className="fa-solid fa-film text-4xl text-slate-300 mb-3 group-hover:scale-110 transition-all"></i>
                <p className="text-sm font-bold text-slate-700">
                  {videoFile ? videoFile.name : 'Select Video File'}
                </p>
              </div>
            </div>
          </section>

          <section className="bg-white p-6 rounded-3xl shadow-xl border border-slate-100">
            <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
              <i className="fa-solid fa-sliders text-indigo-500"></i>
              Extraction Parameters
            </h2>
            <div className="space-y-6">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div className="flex justify-between items-center mb-2">
                  <label className="text-xs font-black text-slate-600 uppercase">Subtitle Region</label>
                  <span className="text-xs font-black text-indigo-600 bg-indigo-100 px-2 py-1 rounded-md">Bottom {settings.exclusionZoneBottom}%</span>
                </div>
                <input 
                  type="range"
                  min="5"
                  max="100"
                  value={settings.exclusionZoneBottom}
                  onChange={e => setSettings({...settings, exclusionZoneBottom: parseInt(e.target.value)})}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-2">Interval (S)</label>
                  <input 
                    type="number" 
                    step="0.5"
                    min="0.1"
                    value={settings.interval}
                    onChange={e => setSettings({...settings, interval: parseFloat(e.target.value) || 1})}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-2">Engine</label>
                  <div className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-[10px] font-black uppercase text-indigo-600">
                    Gemini 3 Flash
                  </div>
                </div>
              </div>

              <button 
                onClick={startProcessing}
                disabled={!videoFile || (status.step !== 'idle' && status.step !== 'completed')}
                className="w-full bg-indigo-600 text-white font-black py-4 rounded-2xl hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-300 shadow-xl transition-all active:scale-[0.97] flex items-center justify-center gap-3"
              >
                {status.step === 'idle' || status.step === 'completed' ? (
                  <><i className="fa-solid fa-rocket text-sm"></i> GENERATE SUBTITLES</>
                ) : (
                  <><div className="w-5 h-5 border-3 border-white/20 border-t-white rounded-full animate-spin"></div> {status.step.toUpperCase()}...</>
                )}
              </button>
            </div>
          </section>

          {status.step !== 'idle' && (
            <div className="bg-slate-900 text-white p-6 rounded-3xl shadow-2xl relative overflow-hidden ring-4 ring-indigo-500/10">
              <div className="absolute top-0 left-0 w-full h-1.5 bg-white/5">
                <div 
                  className="h-full bg-gradient-to-r from-indigo-500 to-indigo-300 transition-all duration-700"
                  style={{ width: `${status.total > 0 ? (status.progress / status.total) * 100 : 0}%` }}
                ></div>
              </div>
              <p className="text-sm font-bold text-slate-200 truncate">{status.message}</p>
              <div className="mt-4 flex justify-between items-end">
                <span className="text-3xl font-black text-white">{status.total > 0 ? Math.round((status.progress / status.total) * 100) : 0}%</span>
                <span className="text-[10px] text-indigo-400 font-bold uppercase">{status.progress} / {status.total}</span>
              </div>
            </div>
          )}
        </div>

        {/* Right Result Panel */}
        <div className="lg:col-span-8 space-y-6">
          <section className="bg-white rounded-3xl shadow-xl border border-slate-100 flex flex-col h-[680px] overflow-hidden">
             <div className="p-6 border-b border-slate-50 flex justify-between items-center bg-slate-50/30">
                <h2 className="text-sm font-black text-slate-800 flex items-center gap-2 uppercase tracking-tight">
                  <i className="fa-solid fa-list-check text-indigo-500"></i>
                  Subtitle Timeline
                </h2>
                {subtitles.length > 0 && (
                  <div className="flex gap-3">
                    <button onClick={downloadJSON} className="text-[10px] font-black uppercase px-4 py-2 bg-slate-100 rounded-xl border border-slate-200">JSON</button>
                    <button onClick={downloadSRT} className="text-[10px] font-black uppercase px-5 py-2 bg-indigo-600 text-white rounded-xl shadow-lg">EXPORT SRT</button>
                  </div>
                )}
             </div>

             <div className="flex-1 overflow-y-auto">
                {subtitles.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-slate-300 p-12 text-center">
                    <i className="fa-solid fa-closed-captioning text-4xl mb-4 text-slate-100"></i>
                    <p className="font-black text-slate-400 uppercase tracking-widest text-xs">Awaiting Analysis</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-50">
                    {subtitles.map((sub, idx) => (
                      <div key={idx} className="p-5 hover:bg-indigo-50/30 transition-all flex items-start gap-6">
                        <span className="text-xs font-mono font-black text-slate-700 bg-slate-100 px-2 py-1 rounded-md">{Math.floor(sub.startTime / 60)}:{(sub.startTime % 60).toFixed(2).padStart(5, '0')}</span>
                        <p className="text-sm font-bold text-slate-800 leading-relaxed">{sub.text}</p>
                      </div>
                    ))}
                  </div>
                )}
             </div>
          </section>

          {frames.length > 0 && (
            <section className="bg-white p-6 rounded-3xl shadow-xl border border-slate-100">
              <h2 className="text-xs font-black text-slate-800 mb-5 flex items-center gap-2 uppercase tracking-widest">
                <i className="fa-solid fa-microscope text-indigo-500"></i>
                AI Extraction Proof
              </h2>
              <div className="flex gap-5 overflow-x-auto pb-4 scrollbar-hide">
                {frames.map((frame, i) => (
                  <div key={i} className="flex-shrink-0 w-44 group">
                    <div className="relative aspect-video rounded-2xl overflow-hidden border border-slate-200">
                      <img src={frame.base64} alt="frame" className="object-cover w-full h-full" />
                      <div 
                        className="absolute bottom-0 left-0 right-0 bg-indigo-600/30 border-t-2 border-indigo-500/50 flex items-center justify-center"
                        style={{ height: `${settings.exclusionZoneBottom}%` }}
                      >
                        <span className="text-[6px] font-black text-white uppercase tracking-tighter shadow-sm">Target Area</span>
                      </div>
                    </div>
                    <div className="mt-3 text-[10px] font-bold text-slate-600 truncate px-2 h-8 flex items-center justify-center bg-slate-50 rounded-xl border border-slate-100">
                      {frame.ocrText ? (
                        <span className="text-indigo-600">"{frame.ocrText}"</span>
                      ) : (
                        <span className="text-slate-300 italic">No text detected</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <footer className="p-8 text-center border-t border-slate-200 bg-white">
        <p className="text-[9px] font-black text-slate-300 tracking-[0.3em] uppercase">Powered by SubVision AI &copy; 2024</p>
      </footer>
    </div>
  );
};

export default App;
