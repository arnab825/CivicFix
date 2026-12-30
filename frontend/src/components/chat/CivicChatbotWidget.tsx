import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

type ChatLang = 'auto' | 'en' | 'bn' | 'hi';

interface VerifiedReportSnapshot {
  report_code: string;
  title: string;
  status: string;
  severity: string;
  category_name?: string | null;
  updated_at: string;
}

interface ChatActionLink {
  label: string;
  path: string;
}

interface ReportDraft {
  title: string;
  description: string;
  suggested_category_slug: string;
  suggested_category_name: string;
  clarification_question?: string | null;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  detectedLanguage?: string;
  links?: ChatActionLink[];
  verifiedReports?: VerifiedReportSnapshot[];
  reportDraft?: ReportDraft | null;
  disclaimer?: string;
  audioUrl?: string;
}

const SUGGESTED_QUESTIONS: Record<ChatLang, string[]> = {
  auto: [
    'How do I report a pothole?',
    'Check my report status',
    'Issue categories',
  ],
  en: [
    'How do I report a pothole?',
    'Check my report status',
    'Issue categories',
  ],
  bn: [
    'কীভাবে রিপোর্ট করব?',
    'রিপোর্টের স্ট্যাটাস দেখুন',
    'কী কী বিভাগ আছে?',
  ],
  hi: [
    'शिकायत कैसे दर्ज करें?',
    'मेरी रिपोर्ट का स्टेटस',
    'कौन सी श्रेणियां हैं?',
  ],
};

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Hello! I am the CivicFix Assistant. Ask me in English, বাংলা (Bengali), or हिन्दी (Hindi) about reporting issues, categories, or checking your report status.',
  links: [
    { label: 'Report an Issue', path: '/report' },
    { label: 'Track Reports', path: '/track' },
  ],
  disclaimer: 'AI-generated guidance · Report cards show verified records.',
};

export function CivicChatbotWidget() {
  const { profile } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [language, setLanguage] = useState<ChatLang>('auto');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);

  // Voice assistant state (explicit mic trigger only; never always-on)
  const [voiceMode, setVoiceMode] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [transcriptDraft, setTranscriptDraft] = useState<{
    text: string;
    language: string;
    languageName: string;
  } | null>(null);
  const [synthesizingId, setSynthesizingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioPaused, setAudioPaused] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, open, transcriptDraft]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      blobUrlsRef.current = [];
    };
  }, []);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingId(null);
    setAudioPaused(false);
  };

  const togglePauseAudio = () => {
    if (!audioRef.current) return;
    if (audioRef.current.paused) {
      void audioRef.current.play();
      setAudioPaused(false);
    } else {
      audioRef.current.pause();
      setAudioPaused(true);
    }
  };

  const playAssistantAudio = async (msg: ChatMessage) => {
    if (synthesizingId) return;
    if (playingId === msg.id) {
      togglePauseAudio();
      return;
    }

    stopAudio();
    setVoiceNotice(null);

    const startPlayback = (url: string) => {
      const audio = new Audio(url);
      audioRef.current = audio;
      setPlayingId(msg.id);
      setAudioPaused(false);
      audio.onended = () => {
        setPlayingId(null);
        setAudioPaused(false);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setPlayingId(null);
        setAudioPaused(false);
        setVoiceNotice('Audio playback failed on this device.');
      };
      void audio.play().catch(() => {
        setPlayingId(null);
        setVoiceNotice('Click the speaker button again to play audio.');
      });
    };

    if (msg.audioUrl) {
      startPlayback(msg.audioUrl);
      return;
    }

    setSynthesizingId(msg.id);
    try {
      const { data } = await api.post<{
        available: boolean;
        audio_base64: string | null;
        mime_type: string;
        detail?: string | null;
      }>('/ml/voice/synthesize', {
        text: msg.content,
        language: msg.detectedLanguage || (language === 'auto' ? 'auto' : language),
      });

      if (!data.available || !data.audio_base64) {
        setVoiceNotice(data.detail || 'Voice playback is unavailable on this server; text response shown.');
        return;
      }

      const binary = atob(data.audio_base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mime_type || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      blobUrlsRef.current.push(url);

      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, audioUrl: url } : m)));
      startPlayback(url);
    } catch {
      setVoiceNotice('Unable to generate speech right now. Text response remains available.');
    } finally {
      setSynthesizingId(null);
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const startRecording = async () => {
    if (recording || transcribing || loading) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceNotice('Voice recording is not supported in this browser. Please type your message.');
      return;
    }

    setVoiceNotice(null);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        const mime = recorder.mimeType || 'audio/webm';
        const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];

        if (blob.size === 0) {
          setVoiceNotice('Recording was empty. Please try speaking again.');
          return;
        }

        setTranscribing(true);
        try {
          const form = new FormData();
          form.append('file', blob, `voice-query.${ext}`);
          form.append('preferred_language', language);
          const { data } = await api.post<{
            transcript: string;
            detected_language: string;
            language_name: string;
            available: boolean;
            detail?: string | null;
          }>('/ml/voice/transcribe', form);

          if (!data.available || !data.transcript.trim()) {
            setVoiceNotice(
              data.detail || 'Could not transcribe clearly. Please try again or type your message.',
            );
            return;
          }

          setTranscriptDraft({
            text: data.transcript.trim(),
            language: data.detected_language,
            languageName: data.language_name,
          });
        } catch (err: unknown) {
          const detail =
            (err as { response?: { data?: { detail?: string } }; message?: string })?.response?.data
              ?.detail ||
            ((err as { message?: string })?.message === 'Network Error'
              ? 'Backend voice service is unreachable. Make sure the backend server is running.'
              : null);
          setVoiceNotice(detail || 'Voice transcription failed. Please type your message instead.');
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordingSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((sec) => {
          if (sec + 1 >= 44) {
            stopRecording();
            return 44;
          }
          return sec + 1;
        });
      }, 1000);
    } catch {
      setVoiceNotice('Microphone permission denied. You can still type in English, বাংলা, or हिन्दी.');
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };
    const nextHistory = [...messages, userMsg]
      .filter((m) => m.id !== 'welcome')
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput('');
    setLoading(true);
    setError(null);

    try {
      const { data } = await api.post<{
        reply: string;
        detected_language: string;
        links: ChatActionLink[];
        verified_reports: VerifiedReportSnapshot[];
        report_draft?: ReportDraft | null;
        disclaimer: string;
      }>('/ml/chat', {
        message: text,
        preferred_language: language,
        history: nextHistory.slice(0, -1),
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        detectedLanguage: data.detected_language,
        links: data.links,
        verifiedReports: data.verified_reports,
        reportDraft: data.report_draft ?? null,
        disclaimer: data.disclaimer,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (voiceMode) {
        void playAssistantAudio(assistantMsg);
      }
    } catch {
      setError('Unable to reach the CivicFix assistant right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    stopAudio();
    if (recording) stopRecording();
    setTranscriptDraft(null);
    setVoiceNotice(null);
    setMessages([WELCOME_MESSAGE]);
    setError(null);
  };

  return (
    <div className={open ? 'fixed inset-x-2 bottom-2 z-50 sm:inset-auto sm:bottom-4 sm:right-4' : 'fixed bottom-4 right-4 z-50'}>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="CivicFix Assistant"
          aria-label="Open CivicFix Assistant"
          className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white bg-[#176B4D] text-white shadow-lg ring-1 ring-black/10 transition-colors hover:bg-[#2E8B68]"
        >
          <MessageSquare className="h-5 w-5" />
        </button>
      ) : (
        <div className="flex h-[min(36rem,calc(100dvh-5rem))] w-full flex-col overflow-hidden rounded-2xl border border-[#E5EBE7] bg-white shadow-2xl sm:h-[min(35rem,calc(100vh-2rem))] sm:w-[25rem]">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#E5EBE7] bg-[#176B4D] px-3.5 py-2.5 text-white sm:px-4 sm:py-3">
            <div className="flex min-w-0 items-center gap-2">
              <img
                src="/images/civic/civic-assistant-avatar.jpg"
                alt="CivicFix Assistant"
                className="h-7 w-7 shrink-0 rounded-full border border-white/30 object-cover sm:h-8 sm:w-8"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">
                  <span className="sm:hidden">CivicFix AI</span>
                  <span className="hidden sm:inline">CivicFix Assistant</span>
                </p>
                <p className="whitespace-nowrap text-[10px] text-white/80">EN · বাংলা · हिन्दी</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <div className="relative" ref={langMenuRef}>
                <button
                  type="button"
                  aria-label="Chatbot language"
                  aria-expanded={langMenuOpen}
                  onClick={() => setLangMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/15 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-white/25"
                >
                  <Globe className="h-3 w-3 shrink-0" />
                  <span>
                    {language === 'auto'
                      ? 'Auto'
                      : language === 'en'
                        ? 'EN'
                        : language === 'bn'
                          ? 'বাংলা'
                          : 'हिन्दी'}
                  </span>
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-80" />
                </button>
                {langMenuOpen && (
                  <div className="absolute right-0 z-20 mt-1.5 w-36 overflow-hidden rounded-xl border border-[#E5EBE7] bg-white py-1 text-xs text-[#17231E] shadow-lg">
                    {(
                      [
                        { id: 'auto', label: 'Auto-detect' },
                        { id: 'en', label: 'English' },
                        { id: 'bn', label: 'বাংলা (Bengali)' },
                        { id: 'hi', label: 'हिन्दी (Hindi)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setLanguage(opt.id);
                          setLangMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[11px] transition-colors ${
                          language === opt.id
                            ? 'bg-[#E8F1EC] font-semibold text-[#176B4D]'
                            : 'hover:bg-[#F8FAF9]'
                        }`}
                      >
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (voiceMode) stopAudio();
                  setVoiceMode((prev) => !prev);
                }}
                title={voiceMode ? 'Voice mode ON (auto-read replies)' : 'Voice mode OFF'}
                aria-label="Toggle voice mode"
                aria-pressed={voiceMode}
                className={`rounded-lg p-1.5 transition-colors ${
                  voiceMode
                    ? 'bg-white text-[#176B4D]'
                    : 'text-white/90 hover:bg-white/15 hover:text-white'
                }`}
              >
                {voiceMode ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Reset conversation"
                aria-label="Reset conversation"
                className="rounded-lg p-1.5 text-white/90 hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="rounded-lg p-1.5 text-white/90 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAF9] p-3.5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-end gap-2 ${
                  msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                {msg.role === 'assistant' ? (
                  <img
                    src="/images/civic/civic-assistant-avatar.jpg"
                    alt="CivicFix Assistant"
                    className="h-7 w-7 shrink-0 rounded-full border border-[#176B4D]/25 object-cover"
                  />
                ) : profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 shrink-0 rounded-full border border-[#E5EBE7] object-cover"
                  />
                ) : (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#176B4D] text-[11px] font-semibold text-white">
                    {profile?.full_name ? (
                      profile.full_name.charAt(0).toUpperCase()
                    ) : (
                      <User className="h-3.5 w-3.5" />
                    )}
                  </div>
                )}

                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                    msg.role === 'user'
                      ? 'rounded-br-xs bg-[#176B4D] text-white'
                      : 'rounded-bl-xs border border-[#E5EBE7] bg-white text-[#17231E]'
                  }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      {msg.detectedLanguage ? (
                        <span className="inline-block rounded border border-[#E5EBE7] bg-[#F8FAF9] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#68766F]">
                          {msg.detectedLanguage}
                        </span>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-1">
                        {synthesizingId === msg.id ? (
                          <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#68766F]">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Audio...
                          </span>
                        ) : playingId === msg.id ? (
                          <>
                            <button
                              type="button"
                              onClick={togglePauseAudio}
                              aria-label={audioPaused ? 'Resume audio' : 'Pause audio'}
                              title={audioPaused ? 'Resume' : 'Pause'}
                              className="inline-flex items-center gap-1 rounded bg-[#E8F1EC] px-1.5 py-0.5 text-[10px] font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white"
                            >
                              {audioPaused ? <Play className="h-2.5 w-2.5" /> : <Pause className="h-2.5 w-2.5" />}
                              {audioPaused ? 'Resume' : 'Pause'}
                            </button>
                            <button
                              type="button"
                              onClick={stopAudio}
                              aria-label="Stop audio"
                              title="Stop"
                              className="inline-flex items-center rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-[#D94B4B] hover:bg-red-100"
                            >
                              <Square className="h-2.5 w-2.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void playAssistantAudio(msg)}
                            aria-label="Listen to response"
                            title="Listen"
                            className="inline-flex items-center gap-1 rounded border border-[#E5EBE7] bg-[#F8FAF9] px-1.5 py-0.5 text-[10px] font-medium text-[#68766F] transition-colors hover:border-[#176B4D] hover:text-[#176B4D]"
                          >
                            <Volume2 className="h-2.5 w-2.5" />
                            Listen
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {/* Verified Report Cards (distinct from AI prose) */}
                  {msg.verifiedReports && msg.verifiedReports.length > 0 && (
                    <div className="mt-2.5 space-y-1.5 border-t border-[#E5EBE7] pt-2">
                      <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#176B4D]">
                        <ShieldCheck className="h-3 w-3" />
                        Verified Report Record
                      </p>
                      {msg.verifiedReports.map((rep) => (
                        <div
                          key={rep.report_code}
                          className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-2 text-[11px]"
                        >
                          <p className="font-semibold text-[#17231E]">
                            <span className="font-mono text-[#176B4D]">{rep.report_code}</span> — {rep.title}
                          </p>
                          <p className="mt-0.5 capitalize text-[#68766F]">
                            Status: <strong className="text-[#17231E]">{rep.status.replace('_', ' ')}</strong> ·{' '}
                            Priority: {rep.severity}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Voice-Assisted Report Draft Preview (citizen reviews & submits manually) */}
                  {msg.reportDraft && (
                    <div className="mt-2.5 space-y-1.5 rounded-lg border border-[#176B4D]/25 bg-[#E8F1EC]/50 p-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#176B4D]">Draft Report Ready</span>
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#176B4D] border border-[#176B4D]/20">
                          {msg.reportDraft.suggested_category_name}
                        </span>
                      </div>
                      <p className="font-semibold text-[#17231E]">{msg.reportDraft.title}</p>
                      <p className="text-[#68766F]">{msg.reportDraft.description}</p>
                      {msg.reportDraft.clarification_question && (
                        <p className="text-[10px] italic text-[#176B4D]">
                          {msg.reportDraft.clarification_question}
                        </p>
                      )}
                      <Link
                        to="/report"
                        state={{
                          voiceDraft: {
                            ...msg.reportDraft,
                            preferredLanguage:
                              msg.detectedLanguage === 'bn' || msg.detectedLanguage === 'hi' || msg.detectedLanguage === 'en'
                                ? msg.detectedLanguage
                                : 'auto',
                          },
                        }}
                        onClick={() => setOpen(false)}
                        className="mt-1 inline-flex items-center rounded-md bg-[#176B4D] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#2E8B68]"
                      >
                        Open Draft in Report Form
                      </Link>
                    </div>
                  )}

                  {/* Quick Navigation Links */}
                  {msg.links && msg.links.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {msg.links.map((lnk) => (
                        <Link
                          key={lnk.path}
                          to={lnk.path}
                          onClick={() => setOpen(false)}
                          className="rounded-md bg-[#E8F1EC] px-2.5 py-1 text-[11px] font-medium text-[#176B4D] transition-colors hover:bg-[#176B4D] hover:text-white"
                        >
                          {lnk.label}
                        </Link>
                      ))}
                    </div>
                  )}

                  {msg.disclaimer && (
                    <p className="mt-2 border-t border-[#E5EBE7]/70 pt-1.5 text-[10px] text-[#68766F]">
                      {msg.disclaimer}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-end gap-2">
                <img
                  src="/images/civic/civic-assistant-avatar.jpg"
                  alt="CivicFix Assistant"
                  className="h-7 w-7 shrink-0 rounded-full border border-[#176B4D]/25 object-cover"
                />
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-xs border border-[#E5EBE7] bg-white px-3.5 py-2 text-xs text-[#68766F]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#176B4D]/60" />
                  <span>Thinking...</span>
                </div>
              </div>
            )}
            {voiceNotice && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800">
                {voiceNotice}
              </div>
            )}
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-[#D94B4B]">
                {error}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Recognized Transcript Preview & Edit (never auto-submits) */}
          {transcriptDraft && (
            <div className="border-t border-[#E5EBE7] bg-[#E8F1EC]/60 px-3 py-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-[#176B4D]">
                <span>Voice Transcript ({transcriptDraft.languageName}) — Review or edit before sending</span>
                <button
                  type="button"
                  onClick={() => setTranscriptDraft(null)}
                  className="text-[#68766F] hover:text-[#17231E]"
                >
                  Discard
                </button>
              </div>
              <textarea
                rows={2}
                value={transcriptDraft.text}
                onChange={(e) =>
                  setTranscriptDraft((prev) => (prev ? { ...prev, text: e.target.value } : null))
                }
                className="w-full resize-none rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs text-[#17231E] focus:border-[#176B4D] focus:outline-none"
              />
              <div className="mt-1.5 flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setInput(transcriptDraft.text);
                    setTranscriptDraft(null);
                  }}
                  className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                >
                  Move to Input
                </button>
                <button
                  type="button"
                  disabled={loading || !transcriptDraft.text.trim()}
                  onClick={() => {
                    const finalText = transcriptDraft.text.trim();
                    setTranscriptDraft(null);
                    void sendMessage(finalText);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#176B4D] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                >
                  <Send className="h-3 w-3" />
                  Send Transcript
                </button>
              </div>
            </div>
          )}

          {/* Recording / Transcribing Indicator */}
          {(recording || transcribing) && (
            <div className="flex items-center justify-between border-t border-[#E5EBE7] bg-red-50/70 px-3 py-1.5 text-[11px] text-[#17231E]">
              {recording ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#D94B4B]">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#D94B4B]" />
                    Recording ({recordingSeconds}s / 45s) — audio is transcribed only, not stored
                  </span>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-1 rounded-md bg-[#D94B4B] px-2 py-0.5 text-[10px] font-semibold text-white hover:opacity-90"
                  >
                    <Square className="h-2.5 w-2.5" />
                    Stop
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#176B4D]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Transcribing speech locally...
                </span>
              )}
            </div>
          )}

          {/* Suggested Prompts (wrapped cleanly, no horizontal scrollbar) */}
          <div className="flex flex-wrap gap-1.5 border-t border-[#E5EBE7] bg-white px-3 py-2">
            {SUGGESTED_QUESTIONS[language].map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void sendMessage(q)}
                className="rounded-full border border-[#E5EBE7] bg-[#F8FAF9] px-2.5 py-1 text-[11px] font-medium text-[#17231E] transition-colors hover:border-[#176B4D] hover:bg-[#E8F1EC]/50 hover:text-[#176B4D] disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-1.5 border-t border-[#E5EBE7] bg-white p-2.5"
          >
            <button
              type="button"
              disabled={loading || transcribing}
              onClick={recording ? stopRecording : () => void startRecording()}
              title={recording ? 'Stop recording' : 'Speak in English, বাংলা, or हिन्दी'}
              aria-label={recording ? 'Stop voice recording' : 'Start voice recording'}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${
                recording
                  ? 'border-[#D94B4B] bg-[#D94B4B] text-white'
                  : 'border-[#E5EBE7] bg-[#F8FAF9] text-[#176B4D] hover:border-[#176B4D] hover:bg-[#E8F1EC]'
              }`}
            >
              {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask in English, বাংলা, or हिन्दी..."
              className="flex-1 rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-xs text-[#17231E] placeholder:text-[#68766F] focus:border-[#176B4D] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#176B4D] text-white transition-colors hover:bg-[#2E8B68] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
