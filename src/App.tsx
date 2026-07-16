/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Type } from "@google/genai";
import { Camera, RefreshCw, Volume2, VolumeX, Eye, Search, AlertCircle, ExternalLink, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import React, { useRef, useState, useEffect } from "react";
import { ARViewer } from "./components/ARViewer";

// Initialize Gemini API lazily to prevent crash on load

type AppState = "idle" | "capturing" | "analyzing" | "result" | "error";

interface LandmarkData {
  name: string;
  history: string;
  poseSuggestion?: string;
  details?: {
    architecture?: string;
    built?: string;
    notableEvents?: string;
  };
  sourceUrls?: string[];
}

export default function App() {
  const [appState, setAppState] = useState<AppState>("idle");
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [resultData, setResultData] = useState<LandmarkData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [showPose, setShowPose] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Stop speech when component unmounts or state changes
  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
    };
  }, []);

  const handleCaptureClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setAppState("analyzing");
      
      // Read the file as a Base64 string for preview and API
      const base64DataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      
      setImageSrc(base64DataUrl);

      // Extract raw base64 string
      const base64String = base64DataUrl.split(',')[1];
      const mimeType = file.type;

      // Call Gemini API
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: {
          parts: [
            {
              inlineData: {
                data: base64String,
                mimeType: mimeType,
              },
            },
            {
              text: "Identify the most prominent landmark, building, or historical element in this photo. Provide its exact name, a 1-paragraph engaging, narrated historical summary that sounds like an AR tour guide, a fun or iconic photo pose suggestion for tourists visiting this specific location, and briefly list 'architecture' style, 'built' date/era, and 'notableEvents' in a details object. Keep it concise. Format as a JSON object with 'name', 'history', 'pose', and 'details' properties.",
            },
          ],
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: {
                type: Type.STRING,
                description: "Name of the landmark or subject",
              },
              history: {
                type: Type.STRING,
                description: "Short engaging historical summary",
              },
              pose: {
                type: Type.STRING,
                description: "A fun and specific photo pose suggestion for a tourist at this location",
              },
              details: {
                type: Type.OBJECT,
                properties: {
                  architecture: { type: Type.STRING },
                  built: { type: Type.STRING },
                  notableEvents: { type: Type.STRING },
                },
              },
            },
            required: ["name", "history", "pose"],
          },
          tools: [{ googleSearch: {} }],
        },
      });

      const responseText = response.text?.trim() || "";
      if (!responseText) {
        throw new Error("Empty response from AI");
      }

      // Parse JSON from text
      const parsed = JSON.parse(responseText);

      // Try to get sources from grounding metadata
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const urls: string[] = [];
      if (chunks) {
         chunks.forEach((chunk: any) => {
           if (chunk.web?.uri) {
             urls.push(chunk.web.uri);
           }
         });
      }

      setResultData({
        name: parsed.name,
        history: parsed.history,
        poseSuggestion: parsed.pose,
        details: parsed.details,
        sourceUrls: urls.length > 0 ? urls : undefined,
      });

      setAppState("result");
      
      // Auto-play the narration slightly after result appears
      setTimeout(() => {
        playNarration(parsed.history);
      }, 800);

    } catch (error: any) {
      console.error(error);
      setErrorMsg(error.message || "Failed to analyze image");
      setAppState("error");
    }
  };

  const playNarration = (text: string) => {
    if (!window.speechSynthesis) return;

    // Cancel any existing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    
    // Try to find a good English voice
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(v => v.lang.includes('en') && (v.name.includes('Premium') || v.name.includes('Natural') || v.name.includes('Google'))) || voices[0];
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }
    
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    
    utterance.onstart = () => setIsPlaying(true);
    utterance.onend = () => setIsPlaying(false);
    utterance.onerror = () => setIsPlaying(false);

    window.speechSynthesis.speak(utterance);
    setIsPlaying(true);
  };

  const togglePlayback = () => {
    if (isPlaying) {
      window.speechSynthesis.cancel();
      setIsPlaying(false);
    } else if (resultData) {
      playNarration(resultData.history);
    }
  };

  const resetApp = () => {
    window.speechSynthesis.cancel();
    setAppState("idle");
    setImageSrc(null);
    setResultData(null);
    setErrorMsg(null);
    setIsPlaying(false);
    setShowSources(false);
    setShowPose(false);
  };

  // Pre-load voices
  useEffect(() => {
    if (window.speechSynthesis) {
        window.speechSynthesis.getVoices();
    }
  }, []);

  return (
    <div className="relative min-h-screen w-full bg-black overflow-hidden flex flex-col items-center justify-center font-sans select-none">
      
      {/* Hidden file input */}
      <input 
        type="file" 
        accept="image/*" 
        capture="environment" 
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Atmospheric Background when Idle/Error */}
      {(appState === "idle" || appState === "error") && (
        <div className="absolute inset-0">
          <img 
             src="https://images.unsplash.com/photo-1552083375-1447ce886485?q=80&w=2670&auto=format&fit=crop" 
             alt="Scenic background" 
             className="w-full h-full object-cover opacity-30 blur-sm scale-105"
          />
          <div className="atmosphere-bg"></div>
        </div>
      )}

      {/* Captured Image Background */}
      <AnimatePresence>
        {(appState === "analyzing" || appState === "result") && imageSrc && (
          <motion.div 
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 z-0"
          >
            <img src={imageSrc} alt="Captured" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-black/20" />
            
            {/* AR Scanner Overlay during analysis */}
            {appState === "analyzing" && (
               <div className="absolute inset-0 pointer-events-none">
                 <div className="scanner-line"></div>
                 <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white/80 flex flex-col items-center gap-3 glass-panel px-6 py-4 rounded-full">
                    <Search className="w-5 h-5 animate-pulse" />
                    <span className="text-xs uppercase tracking-[0.2em] font-medium">Scanning Geometry</span>
                 </div>
               </div>
            )}

            {/* 3D AR Element when identified */}
            {appState === "result" && <ARViewer landmarkName={resultData?.name} />}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative z-10 w-full max-w-md mx-auto h-[100dvh] flex flex-col justify-end pb-12 px-6">
        
        {/* Intro UI */}
        <AnimatePresence mode="wait">
          {appState === "idle" && (
            <motion.div 
              key="idle"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.6 }}
              className="flex flex-col items-center text-center space-y-12"
            >
              <div className="space-y-4">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--color-accent)]">Focus AR</p>
                <h1 className="text-6xl font-light leading-[0.9] tracking-tight font-serif">
                  Discover<br/><span className="italic opacity-80">the Unseen</span>
                </h1>
                <p className="text-sm text-white/60 font-light tracking-wide max-w-xs mx-auto pt-2">
                  Point your lens at any landmark to unveil its hidden history.
                </p>
              </div>

              <button 
                onClick={handleCaptureClick}
                className="group relative flex items-center justify-center w-24 h-24 rounded-full border border-white/20 bg-white/5 backdrop-blur-md hover:bg-white/10 active:scale-95 transition-all duration-300"
              >
                <div className="absolute inset-2 rounded-full border border-[var(--color-accent)] border-dashed opacity-50 group-hover:rotate-45 transition-transform duration-700"></div>
                <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center text-black">
                   <Eye className="w-7 h-7" />
                </div>
              </button>
            </motion.div>
          )}

          {/* Result AR Overlay */}
          {appState === "result" && resultData && (
            <motion.div 
              key="result"
              initial={{ opacity: 0, y: 40, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 z-50 pointer-events-none flex flex-col justify-between p-6 pb-12"
            >
              {/* Top Controls Overlay */}
              <div className="flex justify-end pointer-events-auto">
                 <div className="glass-panel flex flex-col gap-3 p-3 rounded-full">
                    <button 
                      onClick={togglePlayback}
                      className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors border border-white/10"
                      title={isPlaying ? "Pause Narration" : "Play Narration"}
                    >
                      {isPlaying ? <Volume2 className="w-5 h-5 text-[var(--color-accent)]" /> : <VolumeX className="w-5 h-5 text-white/50" />}
                    </button>
                    
                    {resultData.poseSuggestion && (
                      <div className="relative">
                        <button 
                          onClick={() => {
                            setShowPose(!showPose);
                            if (!showPose) setShowSources(false);
                          }}
                          className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors border ${showPose ? 'bg-white/30 border-white/30' : 'bg-white/10 hover:bg-white/20 border-white/10'}`}
                          title="Photo Pose Suggestion"
                        >
                          <Sparkles className={`w-5 h-5 ${showPose ? 'text-white' : 'text-white/70'}`} />
                        </button>
                        
                        {/* Pose Popup */}
                        <AnimatePresence>
                          {showPose && (
                            <motion.div 
                               initial={{ opacity: 0, scale: 0.9, x: 10 }}
                               animate={{ opacity: 1, scale: 1, x: 0 }}
                               exit={{ opacity: 0, scale: 0.9, x: 10 }}
                               className="absolute top-0 right-16 w-56 glass-panel p-4 rounded-2xl shadow-2xl flex flex-col gap-2 text-left"
                            >
                               <span className="text-[10px] uppercase text-[var(--color-accent)] font-bold tracking-widest">Pose Idea</span>
                               <p className="text-sm text-white font-light leading-relaxed">
                                 {resultData.poseSuggestion}
                               </p>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    )}
                    
                    {resultData.sourceUrls && resultData.sourceUrls.length > 0 && (
                      <div className="relative">
                        <button 
                          onClick={() => {
                            setShowSources(!showSources);
                            if (!showSources) setShowPose(false);
                          }}
                          className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors border ${showSources ? 'bg-white/30 border-white/30' : 'bg-white/10 hover:bg-white/20 border-white/10'}`}
                          title="View Sources"
                        >
                          <ExternalLink className={`w-5 h-5 ${showSources ? 'text-white' : 'text-white/70'}`} />
                        </button>
                        
                        {/* Sources Popup */}
                        <AnimatePresence>
                          {showSources && (
                            <motion.div 
                               initial={{ opacity: 0, scale: 0.9, x: 10 }}
                               animate={{ opacity: 1, scale: 1, x: 0 }}
                               exit={{ opacity: 0, scale: 0.9, x: 10 }}
                               className="absolute top-0 right-16 w-56 glass-panel p-4 rounded-2xl shadow-2xl flex flex-col gap-3 text-left"
                            >
                               <span className="text-[10px] uppercase text-[var(--color-accent)] font-bold tracking-widest">Sources</span>
                               {resultData.sourceUrls.map((url, i) => (
                                 <a key={i} href={url} target="_blank" rel="noreferrer" className="text-xs text-white/90 hover:text-white hover:underline truncate block">
                                   {new URL(url).hostname.replace('www.', '')}
                                 </a>
                               ))}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    )}

                    <button 
                      onClick={resetApp}
                      className="w-12 h-12 rounded-full bg-red-500/20 flex items-center justify-center hover:bg-red-500/40 transition-colors border border-red-500/30"
                      title="Scan Another"
                    >
                      <RefreshCw className="w-5 h-5 text-red-200" />
                    </button>
                 </div>
              </div>

              {/* Bottom Info Subtitles */}
              <div className="w-full pointer-events-auto">
                 <div className="glass-panel p-5 rounded-[24px] relative overflow-hidden backdrop-blur-md bg-black/40 border border-white/10">
                    <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--color-accent)] font-semibold mb-1">Identified Element</p>
                    <h2 className="text-2xl font-serif font-medium leading-tight text-white mb-2">
                      {resultData.name}
                    </h2>
                    <p className="text-[14px] leading-relaxed text-white/80 font-light line-clamp-4 overflow-y-auto max-h-32 pr-2 mb-3">
                      {resultData.history}
                    </p>
                    
                    {resultData.details && (
                      <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-white/10 text-xs font-light">
                        {resultData.details.architecture && (
                          <div>
                            <span className="block text-[var(--color-accent)] opacity-80 mb-0.5 uppercase tracking-wider text-[9px] font-semibold">Architecture</span>
                            <span className="text-white/90">{resultData.details.architecture}</span>
                          </div>
                        )}
                        {resultData.details.built && (
                          <div>
                            <span className="block text-[var(--color-accent)] opacity-80 mb-0.5 uppercase tracking-wider text-[9px] font-semibold">Built</span>
                            <span className="text-white/90">{resultData.details.built}</span>
                          </div>
                        )}
                        {resultData.details.notableEvents && (
                          <div className="col-span-2">
                            <span className="block text-[var(--color-accent)] opacity-80 mb-0.5 uppercase tracking-wider text-[9px] font-semibold">Notable Events</span>
                            <span className="text-white/90">{resultData.details.notableEvents}</span>
                          </div>
                        )}
                      </div>
                    )}
                 </div>
              </div>
            </motion.div>
          )}

          {/* Error State */}
          {appState === "error" && (
            <motion.div 
               key="error"
               initial={{ opacity: 0, scale: 0.9 }}
               animate={{ opacity: 1, scale: 1 }}
               className="glass-panel p-6 rounded-3xl w-full text-center flex flex-col items-center"
            >
              <AlertCircle className="w-10 h-10 text-red-400 mb-4" />
              <h3 className="font-serif text-2xl mb-2">Analysis Failed</h3>
              <p className="text-sm text-white/60 mb-6">{errorMsg}</p>
              
              <button 
                onClick={resetApp}
                className="bg-white text-black px-6 py-3 rounded-full text-sm font-semibold uppercase tracking-wide hover:bg-white/90 transition"
              >
                Try Again
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <div className="absolute bottom-6 w-full text-center z-50 pointer-events-none">
        <p className="text-white/40 text-[10px] font-light tracking-[0.3em] uppercase">
          Created by Jatin Jangid
        </p>
      </div>
    </div>
  );
}
