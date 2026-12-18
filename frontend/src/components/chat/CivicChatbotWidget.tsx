import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, ChevronDown, Globe, MessageSquare, RotateCcw, Send, ShieldCheck, User, X } from 'lucide-react';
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

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  detectedLanguage?: string;
  links?: ChatActionLink[];
  verifiedReports?: VerifiedReportSnapshot[];
  disclaimer?: string;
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
  const endRef = useRef<HTMLDivElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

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
  }, [messages, loading, open]);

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
        disclaimer: string;
      }>('/ml/chat', {
        message: text,
        preferred_language: language,
        history: nextHistory.slice(0, -1),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          detectedLanguage: data.detected_language,
          links: data.links,
          verifiedReports: data.verified_reports,
          disclaimer: data.disclaimer,
        },
      ]);
    } catch {
      setError('Unable to reach the CivicFix assistant right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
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
          className="flex h-12 w-12 items-center justify-center rounded-full bg-[#176B4D] text-white shadow-lg transition-colors hover:bg-[#2E8B68]"
        >
          <MessageSquare className="h-5 w-5" />
        </button>
      ) : (
        <div className="flex h-[min(36rem,calc(100dvh-5rem))] w-full flex-col overflow-hidden rounded-2xl border border-[#E5EBE7] bg-white shadow-2xl sm:h-[min(35rem,calc(100vh-2rem))] sm:w-[25rem]">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#E5EBE7] bg-[#176B4D] px-3.5 py-2.5 text-white sm:px-4 sm:py-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 sm:h-8 sm:w-8">
                <Bot className="h-4 w-4 text-white" />
              </div>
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
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#176B4D]/20 bg-[#E8F1EC] text-[#176B4D]">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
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
                  {msg.role === 'assistant' && msg.detectedLanguage && (
                    <span className="mb-1 inline-block rounded bg-[#F8FAF9] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#68766F] border border-[#E5EBE7]">
                      {msg.detectedLanguage}
                    </span>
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
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#176B4D]/20 bg-[#E8F1EC] text-[#176B4D]">
                  <Bot className="h-3.5 w-3.5" />
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-xs border border-[#E5EBE7] bg-white px-3.5 py-2 text-xs text-[#68766F]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#176B4D]/60" />
                  <span>Thinking...</span>
                </div>
              </div>
            )}
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-[#D94B4B]">
                {error}
              </div>
            )}
            <div ref={endRef} />
          </div>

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
            className="flex items-center gap-2 border-t border-[#E5EBE7] bg-white p-2.5"
          >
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
