import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Zap,
  Image as ImageIcon,
  Video,
  Layers,
  FileText,
  Music,
  Play,
  Pause,
  RotateCcw,
  Copy,
  Check,
  Download,
  Eye,
  Sliders,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  Send,
  Terminal,
  Volume2,
  VolumeX,
  ExternalLink,
  Flame,
  CheckCircle2,
  Compass,
  Cpu,
  Feather,
} from 'lucide-react';
import { Currency } from '../types';
import { authFetch } from '../lib/authSession';

export type DeliverableType = 'image' | 'video' | 'slides' | 'document' | 'music';

export interface CreativeDeliverableResponse {
  type: DeliverableType;
  title: string;
  summary: string;
  deliverableResult: {
    headline: string;
    mainContent: string;
    imageDetails?: {
      aspectRatio: string;
      composition: string;
      lighting: string;
      colorPalette: { name: string; hex: string }[];
      textures: string[];
      renderTags: string[];
    };
    videoDetails?: {
      duration: string;
      fps: number;
      cameraMovements: { time: string; action: string; focalPoint: string }[];
      sceneScript: string;
      visualRhythm: string;
      audioCues: string;
    };
    slidesDetails?: {
      totalSlides: number;
      slides: {
        slideNumber: number;
        title: string;
        subtitle: string;
        layoutType: string;
        contentPoints: string[];
        accentColor: string;
        bgGradient: string;
        speakerNote: string;
      }[];
    };
    documentDetails?: {
      readingTime: string;
      sections: {
        id: string;
        title: string;
        badgeText: string;
        badgeColor: string;
        content: string;
        calloutBox?: { title: string; text: string; type: string };
        actionChecklist?: string[];
      }[];
    };
    musicDetails?: {
      bpm: number;
      key: string;
      mood: string;
      genre: string;
      duration: string;
      instruments: string[];
      structure: { section: string; timestamp: string; description: string }[];
      synthPreset?: {
        baseFreq: number;
        scaleNotes: number[];
        tempo: number;
        waveType: 'sine' | 'triangle' | 'sawtooth';
        filterCutoff: number;
        ambienceLevel: number;
      };
    };
  };
  aestheticDesign: {
    chartName: string;
    colorHarmony: string;
    motionMetaphors: string[];
    description: string;
    microAnimations: string[];
    fluidityScore: string;
  };
  metaPromptConfig: {
    targetTool: string;
    toolIcon: string;
    exactTechnicalPrompt: string;
    recommendedParameters: Record<string, string>;
    proTips: string[];
  };
}

interface CyberOrganicMultimediaStudioProps {
  currency?: Currency;
  onNavigateTab?: (tab: string) => void;
}

export const CyberOrganicMultimediaStudio: React.FC<CyberOrganicMultimediaStudioProps> = () => {
  const [activeType, setActiveType] = useState<DeliverableType>('image');
  const [promptText, setPromptText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CreativeDeliverableResponse | null>(null);
  const [copiedMetaPrompt, setCopiedMetaPrompt] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  // Slide Deck navigation state
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

  // Web Audio Synth Player state
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioIntervalRef = useRef<any>(null);
  const [audioStep, setAudioStep] = useState(0);

  // Video Canvas Simulation state
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(true);
  const [videoFpsMode, setVideoFpsMode] = useState<24 | 60>(24);
  const [videoProgress, setVideoProgress] = useState(0);
  const animFrameRef = useRef<number | null>(null);

  // Ambient Particle Canvas
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Update active deliverable type cleanly
  const handleSelectType = (type: DeliverableType) => {
    setActiveType(type);
    if (promptText.trim()) {
      handleGenerate(type, promptText);
    }
  };

  // Main generation request
  const handleGenerate = async (typeToGen = activeType, promptToGen = promptText) => {
    setLoading(true);
    // Stop any playing synth audio
    stopAudioSynth();
    try {
      const res = await authFetch('/api/ai/creative-multimedia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: typeToGen,
          prompt: promptToGen,
          language: 'fr',
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        setResult(data.data);
        setCurrentSlideIndex(0);
      }
    } catch (err) {
      console.error('Creative multimedia error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Ambient interactive background spores
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = canvas.parentElement?.clientWidth || 800);
    let height = (canvas.height = canvas.parentElement?.clientHeight || 400);

    const handleResize = () => {
      if (!canvas.parentElement) return;
      width = canvas.width = canvas.parentElement.clientWidth;
      height = canvas.height = canvas.parentElement.clientHeight;
    };
    window.addEventListener('resize', handleResize);

    const particles: { x: number; y: number; vx: number; vy: number; size: number; alpha: number; color: string }[] = [];
    const colors = ['#00ff9d', '#00f0ff', '#a855f7', '#ffaa00'];

    for (let i = 0; i < 45; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4 - 0.15,
        size: Math.random() * 2.5 + 0.8,
        alpha: Math.random() * 0.6 + 0.2,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }

    let frameId: number;
    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Draw faint bioluminescent connection filaments
      ctx.lineWidth = 0.5;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 90) {
            ctx.strokeStyle = `rgba(0, 255, 157, ${(1 - dist / 90) * 0.15})`;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }

      // Draw particles
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();

        // Soft glow halo
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha * 0.25;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      frameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // 24FPS Kinetic Video Simulation Canvas
  useEffect(() => {
    if (activeType !== 'video') return;
    const canvas = videoCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let time = 0;
    let lastTimestamp = 0;
    const targetFps = videoFpsMode;
    const frameInterval = 1000 / targetFps;

    const drawFrame = (timestamp: number) => {
      if (!lastTimestamp) lastTimestamp = timestamp;
      const elapsed = timestamp - lastTimestamp;

      if (elapsed >= frameInterval) {
        lastTimestamp = timestamp - (elapsed % frameInterval);

        if (isVideoPlaying) {
          time += 0.035;
          setVideoProgress((prev) => (prev >= 1 ? 0 : prev + 0.0025));
        }

        const w = canvas.width;
        const h = canvas.height;

        // Dark obsidian void
        ctx.fillStyle = '#0a0f1d';
        ctx.fillRect(0, 0, w, h);

        // Volumetric background grid & horizon
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.12)';
        ctx.lineWidth = 1;
        const horizonY = h * 0.65;
        const vanishX = w * 0.5 + Math.sin(time * 0.6) * 40; // Dynamic camera drift

        for (let x = -w * 0.5; x <= w * 1.5; x += 40) {
          ctx.beginPath();
          ctx.moveTo(vanishX, horizonY);
          ctx.lineTo(x + Math.sin(time) * 15, h);
          ctx.stroke();
        }

        for (let y = horizonY; y < h; y += 18) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        // Central Cyber-Organic Tree with glowing neon conduits
        const cx = w * 0.5 + Math.sin(time * 0.4) * 20;
        const cy = h * 0.7;

        // Pulsing roots
        const pulse = (Math.sin(time * 3) + 1) * 0.5;
        ctx.lineWidth = 3;
        ctx.strokeStyle = `rgba(0, 255, 157, ${0.4 + pulse * 0.5})`;
        ctx.shadowColor = '#00ff9d';
        ctx.shadowBlur = 15 + pulse * 15;

        // Tree trunk
        ctx.beginPath();
        ctx.moveTo(cx - 18, h);
        ctx.bezierCurveTo(cx - 25, cy + 40, cx - 15, cy - 60, cx, cy - 120);
        ctx.bezierCurveTo(cx + 15, cy - 60, cx + 25, cy + 40, cx + 18, h);
        ctx.stroke();

        // Branches & synaptic filaments
        for (let b = -3; b <= 3; b++) {
          if (b === 0) continue;
          ctx.beginPath();
          ctx.strokeStyle = b % 2 === 0 ? '#00f0ff' : '#00ff9d';
          ctx.shadowColor = b % 2 === 0 ? '#00f0ff' : '#00ff9d';
          ctx.lineWidth = 2;
          ctx.moveTo(cx, cy - 80 + Math.abs(b) * 12);
          ctx.quadraticCurveTo(
            cx + b * 50 + Math.cos(time + b) * 10,
            cy - 120 - Math.abs(b) * 15,
            cx + b * 110 + Math.sin(time + b) * 15,
            cy - 160 + b * 15
          );
          ctx.stroke();
        }

        // Glowing Core Spore
        ctx.fillStyle = '#00ff9d';
        ctx.shadowColor = '#00ff9d';
        ctx.shadowBlur = 25 + pulse * 20;
        ctx.beginPath();
        ctx.arc(cx, cy - 100, 10 + pulse * 4, 0, Math.PI * 2);
        ctx.fill();

        // Orbital camera sweep ring
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.7)';
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 100, 85 + Math.sin(time * 0.8) * 15, 30, time * 0.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.shadowBlur = 0;

        // Cinematic 24fps viewport letterbox
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(0, 0, w, 22);
        ctx.fillRect(0, h - 22, w, 22);

        // HUD Overlay
        ctx.fillStyle = '#00f0ff';
        ctx.font = '10px monospace';
        ctx.fillText(`REC ● 24.00 FPS [CINEMATIC SHUTTER 180°]`, 14, 16);
        ctx.fillText(`TIMECODE: 00:00:${Math.floor((time * 24) % 60).toString().padStart(2, '0')}:14`, w - 180, 16);
      }

      animFrameRef.current = requestAnimationFrame(drawFrame);
    };

    animFrameRef.current = requestAnimationFrame(drawFrame);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [activeType, isVideoPlaying, videoFpsMode]);

  // Real Web Audio API Synthesizer (Cyber-Organic Lo-Fi Beat + Nappes)
  const toggleAudioSynth = () => {
    if (isPlayingAudio) {
      stopAudioSynth();
    } else {
      startAudioSynth();
    }
  };

  const startAudioSynth = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;

      setIsPlayingAudio(true);

      const notes = [220, 261.63, 293.66, 329.63, 392.0, 440]; // D minor pentatonic
      let step = 0;

      // Play ambient sub-bass drone
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(43.65, ctx.currentTime); // F1 Sub
      subGain.gain.setValueAtTime(0.25, ctx.currentTime);
      subOsc.connect(subGain);
      subGain.connect(ctx.destination);
      subOsc.start();

      // Master beat scheduler at 84 BPM
      const stepDuration = 60 / 84 / 2; // Eighth note

      audioIntervalRef.current = setInterval(() => {
        if (!audioContextRef.current) return;
        const now = audioContextRef.current.currentTime;
        setAudioStep(step % 8);

        // 1. Kick on beat 0 and 4
        if (step % 8 === 0 || step % 8 === 4) {
          const kickOsc = ctx.createOscillator();
          const kickGain = ctx.createGain();
          kickOsc.frequency.setValueAtTime(110, now);
          kickOsc.frequency.exponentialRampToValueAtTime(35, now + 0.12);
          kickGain.gain.setValueAtTime(0.7, now);
          kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          kickOsc.connect(kickGain);
          kickGain.connect(ctx.destination);
          kickOsc.start(now);
          kickOsc.stop(now + 0.25);
        }

        // 2. Soft Rimshot on beat 2 and 6
        if (step % 8 === 2 || step % 8 === 6) {
          const snareNoise = ctx.createOscillator();
          const snareGain = ctx.createGain();
          snareNoise.type = 'triangle';
          snareNoise.frequency.setValueAtTime(220, now);
          snareGain.gain.setValueAtTime(0.3, now);
          snareGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
          snareNoise.connect(snareGain);
          snareGain.connect(ctx.destination);
          snareNoise.start(now);
          snareNoise.stop(now + 0.12);
        }

        // 3. Cyber-Organic Synth Arpeggio
        const note = notes[step % notes.length];
        const synthOsc = ctx.createOscillator();
        const synthFilter = ctx.createBiquadFilter();
        const synthGain = ctx.createGain();

        synthOsc.type = 'triangle';
        synthOsc.frequency.setValueAtTime(note, now);

        synthFilter.type = 'lowpass';
        synthFilter.frequency.setValueAtTime(1200 + Math.sin(step) * 400, now);
        synthFilter.Q.setValueAtTime(3, now);

        synthGain.gain.setValueAtTime(0.18, now);
        synthGain.gain.exponentialRampToValueAtTime(0.001, now + stepDuration * 1.5);

        synthOsc.connect(synthFilter);
        synthFilter.connect(synthGain);
        synthGain.connect(ctx.destination);

        synthOsc.start(now);
        synthOsc.stop(now + stepDuration * 2);

        step++;
      }, stepDuration * 1000);
    } catch (e) {
      console.warn('Audio context init notice:', e);
      setIsPlayingAudio(false);
    }
  };

  const stopAudioSynth = () => {
    if (audioIntervalRef.current) {
      clearInterval(audioIntervalRef.current);
      audioIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {
        // ignore
      }
      audioContextRef.current = null;
    }
    setIsPlayingAudio(false);
  };

  useEffect(() => {
    return () => {
      stopAudioSynth();
    };
  }, []);

  const handleCopyMetaPrompt = () => {
    if (!result?.metaPromptConfig?.exactTechnicalPrompt) return;
    navigator.clipboard.writeText(result.metaPromptConfig.exactTechnicalPrompt);
    setCopiedMetaPrompt(true);
    setTimeout(() => setCopiedMetaPrompt(false), 2500);
  };

  const toggleChecklist = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="relative w-full max-w-7xl mx-auto space-y-8 pb-16 text-slate-100 font-sans">
      {/* Bioluminescent Header Banner */}
      <div className="relative overflow-hidden rounded-3xl p-6 sm:p-10 border border-emerald-500/30 bg-gradient-to-br from-slate-950 via-[#0a0f1d] to-[#05131e] shadow-2xl shadow-emerald-950/40">
        {/* Background Canvas Particles */}
        <canvas ref={bgCanvasRef} className="absolute inset-0 pointer-events-none opacity-60 w-full h-full" />

        {/* Ambient Neon Blobs */}
        <div className="absolute -top-24 -left-24 w-80 h-80 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-400 text-xs font-black tracking-wide shadow-xs">
            <Cpu className="w-3.5 h-3.5" />
            <span>DIRECTION ARTISTIQUE : CYBER-ORGANIQUE ANIMÉ</span>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight text-white flex items-center gap-3">
                <span className="bg-gradient-to-r from-emerald-400 via-cyan-300 to-purple-400 bg-clip-text text-transparent">
                  Assistant Multimédia Créatif
                </span>
                <Sparkles className="w-7 h-7 sm:w-8 sm:h-8 text-cyan-400 shrink-0" />
              </h1>
              <p className="text-slate-300 text-xs sm:text-base max-w-2xl mt-1 leading-relaxed">
                Concevez et générez 5 types de livrables d'élite avec rendu cinématique, contrastes néon, mouvements de caméra 24fps et syntonisation sonore lo-fi.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start md:self-auto bg-slate-900/80 px-3 py-2 rounded-2xl border border-slate-800 backdrop-blur-md">
              <Feather className="w-4 h-4 text-emerald-400" />
              <div className="text-[11px]">
                <div className="font-bold text-white">Fluidité & Micro-Animations</div>
                <div className="text-emerald-400 font-mono text-[10px]">60 FPS • Zéro Template Plat</div>
              </div>
            </div>
          </div>

          {/* 5 Deliverables Format Switcher */}
          <div className="pt-2 grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-3">
            {[
              {
                id: 'image' as DeliverableType,
                label: 'Image',
                sub: 'Ultra-détaillé & Néon',
                icon: ImageIcon,
                color: 'emerald',
                border: 'border-emerald-500/50',
                glow: 'hover:shadow-emerald-500/20',
              },
              {
                id: 'video' as DeliverableType,
                label: 'Vidéo',
                sub: '24fps & Zooms Fluides',
                icon: Video,
                color: 'cyan',
                border: 'border-cyan-500/50',
                glow: 'hover:shadow-cyan-500/20',
              },
              {
                id: 'slides' as DeliverableType,
                label: 'Slides',
                sub: 'Asymétrie & Gradient',
                icon: Layers,
                color: 'purple',
                border: 'border-purple-500/50',
                glow: 'hover:shadow-purple-500/20',
              },
              {
                id: 'document' as DeliverableType,
                label: 'Document',
                sub: 'Encadrés & Puces',
                icon: FileText,
                color: 'amber',
                border: 'border-amber-500/50',
                glow: 'hover:shadow-amber-500/20',
              },
              {
                id: 'music' as DeliverableType,
                label: 'Musique',
                sub: 'Beat Lo-Fi & Synthé',
                icon: Music,
                color: 'rose',
                border: 'border-rose-500/50',
                glow: 'hover:shadow-rose-500/20',
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeType === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleSelectType(tab.id)}
                  className={`relative p-3 rounded-2xl text-left transition-all duration-300 cursor-pointer overflow-hidden border ${
                    isActive
                      ? `bg-slate-900/90 ${tab.border} shadow-lg ring-1 ring-emerald-400/40`
                      : 'bg-slate-900/40 border-slate-800 hover:bg-slate-900/70 hover:border-slate-700'
                  }`}
                >
                  {isActive && (
                    <div className="absolute top-0 right-0 w-12 h-12 bg-emerald-400/10 rounded-bl-full pointer-events-none" />
                  )}
                  <div className="flex items-center gap-2 mb-1">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                        isActive
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className={`text-xs font-black uppercase tracking-wider ${isActive ? 'text-white' : 'text-slate-400'}`}>
                      [{tab.label}]
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-medium truncate">{tab.sub}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Generator Prompt Box & Quick Chips */}
      <div className="bg-slate-950/80 border border-slate-800/80 rounded-3xl p-5 sm:p-7 shadow-xl backdrop-blur-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="text-xs font-black text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-400" />
            <span>Votre Requête Créative pour [{activeType.toUpperCase()}]</span>
          </label>
          <span className="text-[11px] text-slate-400 font-mono">
            Modèle actif : <span className="text-cyan-400 font-bold">Gemini 3.8 Flash • Cyber-Engine</span>
          </span>
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerate();
          }}
          className="relative flex items-center gap-2"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="Décrivez votre livrable..."
              className="w-full bg-slate-900/90 text-white placeholder-slate-500 text-xs sm:text-sm font-medium rounded-2xl px-4 py-3.5 pl-11 border border-slate-700/80 focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition"
            />
            <Compass className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <button
            type="submit"
            disabled={loading || !promptText.trim()}
            className="shrink-0 flex items-center gap-2 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-black text-xs sm:text-sm px-5 py-3.5 rounded-2xl shadow-lg shadow-emerald-500/20 transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <>
                <RotateCcw className="w-4 h-4 animate-spin text-slate-950" />
                <span className="hidden sm:inline">Génération...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span className="hidden sm:inline">Générer</span>
                <Send className="w-3.5 h-3.5 sm:hidden" />
              </>
            )}
          </button>
        </form>
      </div>

      {/* Main Deliverable Result Viewport */}
      {result && (
        <div className="space-y-8 animate-in fade-in duration-500">
          {/* ==============================================================
              SECTION 1: RÉSULTAT DU LIVRABLE
             ============================================================== */}
          <div className="bg-slate-950 border border-emerald-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-emerald-400" />
                <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                  <span className="text-emerald-400">1.</span> RÉSULTAT DU LIVRABLE : [{result.type.toUpperCase()}]
                </h2>
              </div>
              <span className="text-xs bg-emerald-950/80 border border-emerald-500/40 text-emerald-400 font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                {result.deliverableResult.headline}
              </span>
            </div>

            {/* Main Descriptive Summary */}
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed font-normal">
              {result.deliverableResult.mainContent}
            </p>

            {/* INTERACTIVE PREVIEWS DEPENDING ON DELIVERABLE TYPE */}

            {/* [IMAGE PREVIEW] */}
            {result.type === 'image' && result.deliverableResult.imageDetails && (
              <div className="space-y-4 pt-2">
                <div className="relative rounded-2xl overflow-hidden border border-emerald-500/30 bg-slate-900/90 aspect-video flex items-center justify-center p-6 shadow-inner group">
                  {/* Generative Bioluminescent Tree SVG Canvas */}
                  <svg className="w-full h-full max-h-[380px]" viewBox="0 0 800 450" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <radialGradient id="bioCenterGlow" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#00ff9d" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#0a0f1d" stopOpacity="0" />
                      </radialGradient>
                      <linearGradient id="neonTrunk" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#00f0ff" />
                        <stop offset="50%" stopColor="#00ff9d" />
                        <stop offset="100%" stopColor="#a855f7" />
                      </linearGradient>
                      <filter id="bloom">
                        <feGaussianBlur stdDeviation="6" result="coloredBlur" />
                        <feMerge>
                          <feMergeNode in="coloredBlur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>

                    {/* Dark Background */}
                    <rect width="800" height="450" fill="#090D16" />
                    <circle cx="400" cy="240" r="220" fill="url(#bioCenterGlow)" />

                    {/* Volumetric god rays */}
                    <path d="M400,0 L200,450 L300,450 Z" fill="#00f0ff" opacity="0.04" />
                    <path d="M400,0 L500,450 L600,450 Z" fill="#00ff9d" opacity="0.04" />

                    {/* Roots */}
                    <path d="M400,320 Q320,380 200,420" stroke="#00f0ff" strokeWidth="4" filter="url(#bloom)" opacity="0.8" />
                    <path d="M400,320 Q480,380 600,430" stroke="#00ff9d" strokeWidth="4" filter="url(#bloom)" opacity="0.8" />
                    <path d="M400,320 Q380,410 320,440" stroke="#a855f7" strokeWidth="3" filter="url(#bloom)" opacity="0.7" />
                    <path d="M400,320 Q420,410 480,440" stroke="#00ff9d" strokeWidth="3" filter="url(#bloom)" opacity="0.7" />

                    {/* Central Cyber-Organic Tree Trunk */}
                    <path d="M380,330 Q370,220 395,140 Q420,220 420,330 Z" fill="url(#neonTrunk)" filter="url(#bloom)" />

                    {/* Bioluminescent branches & foliage */}
                    <circle cx="400" cy="130" r="50" fill="#00ff9d" opacity="0.35" filter="url(#bloom)" />
                    <circle cx="340" cy="160" r="35" fill="#00f0ff" opacity="0.3" filter="url(#bloom)" />
                    <circle cx="460" cy="160" r="35" fill="#a855f7" opacity="0.3" filter="url(#bloom)" />

                    {/* Synaptic nodes */}
                    <circle cx="400" cy="130" r="8" fill="#ffffff" filter="url(#bloom)" />
                    <circle cx="350" cy="170" r="5" fill="#00f0ff" filter="url(#bloom)" />
                    <circle cx="450" cy="170" r="5" fill="#00ff9d" filter="url(#bloom)" />
                    <circle cx="280" cy="390" r="4" fill="#00ff9d" filter="url(#bloom)" />
                    <circle cx="530" cy="400" r="4" fill="#a855f7" filter="url(#bloom)" />
                  </svg>

                  {/* Overlay Tags & Badge */}
                  <div className="absolute top-4 left-4 flex items-center gap-2">
                    <span className="bg-slate-950/80 border border-emerald-500/40 text-emerald-400 text-[10px] font-black px-2.5 py-1 rounded-lg backdrop-blur-md">
                      RATIO {result.deliverableResult.imageDetails.aspectRatio}
                    </span>
                    <span className="bg-slate-950/80 border border-cyan-500/40 text-cyan-300 text-[10px] font-black px-2.5 py-1 rounded-lg backdrop-blur-md">
                      OCTANE 2026
                    </span>
                  </div>

                  <div className="absolute bottom-4 right-4 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-700/80 text-[11px] font-mono text-slate-300 flex items-center gap-1.5 backdrop-blur-md">
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Aperçu Vectoriel Rendu 8K</span>
                  </div>
                </div>

                {/* Color Palette Swatches */}
                <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800 space-y-2">
                  <div className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Harmonie Chromatique Cyber-Organique :
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {result.deliverableResult.imageDetails.colorPalette.map((col, idx) => (
                      <div key={idx} className="flex items-center gap-2 bg-slate-950/80 p-2 rounded-xl border border-slate-800">
                        <span className="w-5 h-5 rounded-lg shrink-0 border border-white/20" style={{ backgroundColor: col.hex }} />
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-white truncate">{col.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{col.hex}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* [VIDEO PREVIEW] */}
            {result.type === 'video' && result.deliverableResult.videoDetails && (
              <div className="space-y-4 pt-2">
                <div className="relative rounded-2xl overflow-hidden border border-cyan-500/40 bg-slate-950 shadow-2xl">
                  {/* Canvas 24fps Viewport */}
                  <canvas ref={videoCanvasRef} width={760} height={380} className="w-full h-auto aspect-video block" />

                  {/* Player Controls Bar */}
                  <div className="bg-slate-900/90 p-3 sm:p-4 border-t border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsVideoPlaying(!isVideoPlaying)}
                        className="w-9 h-9 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center justify-center font-bold transition cursor-pointer"
                      >
                        {isVideoPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => setVideoFpsMode(videoFpsMode === 24 ? 60 : 24)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-mono text-xs font-bold transition cursor-pointer"
                      >
                        {videoFpsMode} FPS
                      </button>
                    </div>

                    {/* Scrub Progress Bar */}
                    <div className="flex-1 mx-2">
                      <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all" style={{ width: `${videoProgress * 100}%` }} />
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-slate-400 shrink-0">
                      {result.deliverableResult.videoDetails.duration} • 24fps Locked
                    </div>
                  </div>
                </div>

                {/* Camera Choreography Table */}
                <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800 space-y-3">
                  <div className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Découpage Cinématique & Mouvements de Caméra :
                  </div>
                  <div className="space-y-2">
                    {result.deliverableResult.videoDetails.cameraMovements.map((cam, idx) => (
                      <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-cyan-400 font-bold shrink-0">{cam.time}</span>
                          <span className="text-white font-medium">{cam.action}</span>
                        </div>
                        <span className="text-[11px] text-emerald-400 font-medium bg-emerald-950/50 px-2 py-0.5 rounded-md self-start sm:self-auto">
                          Focus: {cam.focalPoint}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* [SLIDES PREVIEW] */}
            {result.type === 'slides' && result.deliverableResult.slidesDetails && (
              <div className="space-y-4 pt-2">
                {/* Active Slide Viewer */}
                {(() => {
                  const slide = result.deliverableResult.slidesDetails.slides[currentSlideIndex] || result.deliverableResult.slidesDetails.slides[0];
                  return (
                    <div
                      className="relative min-h-[340px] rounded-3xl p-6 sm:p-10 border border-purple-500/40 shadow-2xl transition-all duration-500 flex flex-col justify-between overflow-hidden"
                      style={{ background: slide.bgGradient || 'radial-gradient(circle, #0a0f1d 0%, #050811 100%)' }}
                    >
                      {/* Asymmetrical Accent Line */}
                      <div className="absolute top-0 right-1/3 w-1/3 h-1 bg-gradient-to-r from-emerald-400 via-cyan-400 to-purple-400" />

                      <div className="space-y-4 relative z-10">
                        <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                          <span className="bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-700">
                            SLIDE {slide.slideNumber} / {result.deliverableResult.slidesDetails.totalSlides}
                          </span>
                          <span className="text-purple-400 font-bold uppercase tracking-wider">
                            {slide.layoutType}
                          </span>
                        </div>

                        <div>
                          <h3 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                            {slide.title}
                          </h3>
                          <p className="text-emerald-300 font-medium text-xs sm:text-sm mt-1">
                            {slide.subtitle}
                          </p>
                        </div>

                        {/* Asymmetrical Points */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
                          {slide.contentPoints.map((point, pIdx) => (
                            <div key={pIdx} className="bg-slate-950/70 p-3.5 rounded-2xl border border-white/10 backdrop-blur-md flex items-start gap-2.5">
                              <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: slide.accentColor }} />
                              <span className="text-xs sm:text-sm text-slate-200">{point}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Speaker Note Footer */}
                      <div className="mt-6 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
                        <span className="italic">💡 Note orateur : {slide.speakerNote}</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Slides Navigation Bar */}
                <div className="flex items-center justify-between bg-slate-900/80 p-3 rounded-2xl border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setCurrentSlideIndex((prev) => Math.max(0, prev - 1))}
                    disabled={currentSlideIndex === 0}
                    className="flex items-center gap-1 text-xs font-bold bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-xl disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" /> Précédente
                  </button>

                  <div className="flex items-center gap-2">
                    {result.deliverableResult.slidesDetails.slides.map((_, dotIdx) => (
                      <button
                        key={dotIdx}
                        type="button"
                        onClick={() => setCurrentSlideIndex(dotIdx)}
                        className={`h-2.5 rounded-full transition-all cursor-pointer ${
                          dotIdx === currentSlideIndex ? 'w-8 bg-purple-400' : 'w-2.5 bg-slate-700 hover:bg-slate-600'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setCurrentSlideIndex((prev) =>
                        Math.min(result.deliverableResult.slidesDetails!.slides.length - 1, prev + 1)
                      )
                    }
                    disabled={
                      currentSlideIndex === result.deliverableResult.slidesDetails.slides.length - 1
                    }
                    className="flex items-center gap-1 text-xs font-bold bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded-xl disabled:opacity-30 cursor-pointer"
                  >
                    Suivante <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* [DOCUMENT PREVIEW] */}
            {result.type === 'document' && result.deliverableResult.documentDetails && (
              <div className="space-y-6 pt-2">
                <div className="flex items-center justify-between bg-slate-900/80 px-4 py-2 rounded-xl border border-slate-800 text-xs">
                  <span className="text-slate-400 font-mono">
                    Temps estimé : <strong className="text-white">{result.deliverableResult.documentDetails.readingTime}</strong>
                  </span>
                  <span className="text-amber-400 font-bold uppercase tracking-wider text-[11px]">
                    Format Exécutif Holographique
                  </span>
                </div>

                <div className="space-y-6">
                  {result.deliverableResult.documentDetails.sections.map((sec) => (
                    <div key={sec.id} className="bg-slate-900/60 p-5 rounded-2xl border border-slate-800 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-base font-black text-white">{sec.title}</h4>
                        <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-950/80 border border-emerald-500/40 text-emerald-400 px-2 py-0.5 rounded-md">
                          {sec.badgeText}
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{sec.content}</p>

                      {/* Neon Callout Box */}
                      {sec.calloutBox && (
                        <div className="bg-emerald-950/40 border-l-4 border-emerald-400 p-3.5 rounded-r-xl space-y-1">
                          <div className="text-xs font-black text-emerald-300 uppercase tracking-wide">
                            {sec.calloutBox.title}
                          </div>
                          <div className="text-xs text-slate-300">{sec.calloutBox.text}</div>
                        </div>
                      )}

                      {/* Interactive Action Checklist */}
                      {sec.actionChecklist && (
                        <div className="space-y-2 pt-1">
                          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                            Puces d'Action Interactives :
                          </div>
                          <div className="space-y-1.5">
                            {sec.actionChecklist.map((task, tIdx) => {
                              const checkKey = `${sec.id}-${tIdx}`;
                              const isChecked = checkedItems[checkKey] || false;
                              return (
                                <button
                                  key={tIdx}
                                  type="button"
                                  onClick={() => toggleChecklist(checkKey)}
                                  className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-slate-950/70 border border-slate-800/80 text-left hover:border-slate-700 transition cursor-pointer text-xs"
                                >
                                  <div
                                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition ${
                                      isChecked ? 'bg-emerald-500 border-emerald-400 text-slate-950' : 'border-slate-600'
                                    }`}
                                  >
                                    {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                  </div>
                                  <span className={`text-xs ${isChecked ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                                    {task}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* [MUSIC PREVIEW] */}
            {result.type === 'music' && result.deliverableResult.musicDetails && (
              <div className="space-y-5 pt-2">
                {/* Interactive Web Audio Synthesizer Deck */}
                <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-slate-900 via-slate-950 to-[#070b14] border border-rose-500/40 shadow-2xl space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-mono text-rose-400 font-bold uppercase tracking-wider">
                        Lecteur Web Audio Temps Réel
                      </div>
                      <h3 className="text-xl sm:text-2xl font-black text-white mt-0.5">
                        {result.deliverableResult.musicDetails.genre} • {result.deliverableResult.musicDetails.bpm} BPM
                      </h3>
                      <p className="text-xs text-slate-400">{result.deliverableResult.musicDetails.key}</p>
                    </div>

                    <button
                      type="button"
                      onClick={toggleAudioSynth}
                      className={`flex items-center gap-3 px-6 py-3.5 rounded-2xl font-black text-xs sm:text-sm tracking-wide shadow-lg transition transform hover:scale-[1.03] active:scale-[0.98] cursor-pointer ${
                        isPlayingAudio
                          ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-rose-500/30'
                          : 'bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-slate-950 shadow-amber-500/20'
                      }`}
                    >
                      {isPlayingAudio ? (
                        <>
                          <VolumeX className="w-5 h-5" />
                          <span>Arrêter la Syntonisation</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5 fill-current" />
                          <span>Écouter le Beat Lo-Fi Direct</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Real-Time Frequency Spectrum Visualizer Bars */}
                  <div className="h-16 flex items-end justify-between gap-1.5 p-3 rounded-2xl bg-slate-950 border border-slate-800">
                    {Array.from({ length: 24 }).map((_, barIdx) => {
                      const isActiveStep = isPlayingAudio && audioStep === barIdx % 8;
                      const dynamicHeight = isPlayingAudio
                        ? Math.max(15, (Math.sin(barIdx + audioStep * 1.5) * 0.5 + 0.5) * 100)
                        : 15;
                      return (
                        <div
                          key={barIdx}
                          className="flex-1 rounded-t-sm transition-all duration-100"
                          style={{
                            height: `${dynamicHeight}%`,
                            backgroundColor: isActiveStep ? '#00ff9d' : barIdx % 3 === 0 ? '#00f0ff' : '#f43f5e',
                            opacity: isPlayingAudio ? (isActiveStep ? 1 : 0.75) : 0.25,
                            boxShadow: isActiveStep ? '0 0 10px #00ff9d' : 'none',
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* Instruments Rack */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
                    {result.deliverableResult.musicDetails.instruments.map((inst, iIdx) => (
                      <div key={iIdx} className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800 text-[11px] text-slate-300 flex items-center gap-2">
                        <Music className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span className="truncate">{inst}</span>
                      </div>
                    ))}
                  </div>

                  {/* Audio Structure Timeline */}
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <div className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Structure Musicale Séquencée :
                    </div>
                    <div className="space-y-1.5">
                      {result.deliverableResult.musicDetails.structure.map((item, sIdx) => (
                        <div key={sIdx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 p-2 rounded-xl bg-slate-950/50 border border-slate-800/80 text-xs">
                          <span className="font-bold text-white">{item.section}</span>
                          <span className="text-[11px] text-slate-400 font-normal">{item.description}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ==============================================================
              SECTION 2: ESTHÉTIQUE DU DESIGN UNIQUE & ANIMÉ
             ============================================================== */}
          <div className="bg-gradient-to-br from-slate-950 via-[#0d1424] to-[#070e1c] border border-cyan-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
              <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                <span className="text-cyan-400">2.</span> ESTHÉTIQUE DU DESIGN UNIQUE & ANIMÉ
              </h2>
              <span className="text-xs bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                {result.aestheticDesign.fluidityScore}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="text-xs font-black text-cyan-300 uppercase tracking-wider">
                  {result.aestheticDesign.chartName}
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {result.aestheticDesign.description}
                </p>
                <div className="text-[11px] text-slate-400 font-mono">
                  Harmonie : {result.aestheticDesign.colorHarmony}
                </div>
              </div>

              {/* Movement Metaphors Callout */}
              <div className="bg-slate-950/80 p-4 rounded-2xl border border-cyan-500/20 space-y-2.5">
                <div className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-cyan-400" />
                  <span>Métaphores de Mouvement & Dynamique :</span>
                </div>
                <div className="space-y-1.5">
                  {result.aestheticDesign.motionMetaphors.map((meta, mIdx) => (
                    <div key={mIdx} className="flex items-center gap-2 text-xs text-cyan-200">
                      <Zap className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>« {meta} »</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Micro-Animations Badges */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
              <span className="text-[11px] text-slate-400 font-bold uppercase self-center mr-1">Micro-Animations :</span>
              {result.aestheticDesign.microAnimations.map((anim, aIdx) => (
                <span key={aIdx} className="text-[11px] bg-slate-900 border border-slate-700/80 text-slate-300 px-2.5 py-1 rounded-lg">
                  ✨ {anim}
                </span>
              ))}
            </div>
          </div>

          {/* ==============================================================
              SECTION 3: INSTRUCTIONS DE CONFIGURATION (Meta-Prompt)
             ============================================================== */}
          <div className="bg-slate-950 border border-purple-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
              <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                <span className="text-purple-400">3.</span> INSTRUCTIONS DE CONFIGURATION (Meta-Prompt)
              </h2>

              <div className="flex items-center gap-2">
                <span className="text-xs bg-purple-950/80 border border-purple-500/40 text-purple-300 font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                  Cible : {result.metaPromptConfig.targetTool}
                </span>
                <button
                  type="button"
                  onClick={handleCopyMetaPrompt}
                  className={`flex items-center gap-1.5 text-xs font-black px-4 py-1.5 rounded-xl transition cursor-pointer ${
                    copiedMetaPrompt
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-purple-600 hover:bg-purple-500 text-white shadow-xs'
                  }`}
                >
                  {copiedMetaPrompt ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copié !</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copier le Prompt</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Code Block containing the exact technical prompt */}
            <div className="relative rounded-2xl bg-black/80 border border-purple-500/30 p-4 font-mono text-xs sm:text-sm text-purple-200 leading-relaxed overflow-x-auto selection:bg-purple-500 selection:text-white">
              <pre className="whitespace-pre-wrap break-words">{result.metaPromptConfig.exactTechnicalPrompt}</pre>
            </div>

            {/* Parameters & Pro-Tips */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800 space-y-2">
                <div className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Paramètres Techniques Recommandés :
                </div>
                <div className="space-y-1.5">
                  {Object.entries(result.metaPromptConfig.recommendedParameters).map(([k, v], pIdx) => (
                    <div key={pIdx} className="flex items-center justify-between text-xs">
                      <span className="font-mono text-purple-300">{k}</span>
                      <span className="text-slate-400 font-medium">{v}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800 space-y-2">
                <div className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Conseils d'Optimisation Pro :
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {result.metaPromptConfig.proTips.map((tip, tIdx) => (
                    <li key={tIdx} className="flex items-start gap-2">
                      <span className="text-emerald-400">✔</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
