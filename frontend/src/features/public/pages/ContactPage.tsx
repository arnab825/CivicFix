import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Mail,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('general');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2 || !email.includes('@') || message.trim().length < 10) {
      setError('Please enter your name, a valid email address, and a message (min 10 characters).');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/contact', {
        name: name.trim(),
        email: email.trim(),
        topic,
        message: message.trim(),
      });
      setSubmitted(true);
      toast.success('Message sent! Thank you for contacting CivicFix.');
    } catch {
      setError('Unable to send message right now. Please try again shortly.');
      toast.error('Failed to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
        <div className="space-y-6 md:col-span-5">
          <div>
            <span className="inline-block rounded-full border border-[#E5EBE7] bg-[#E8F1EC] px-3 py-1 text-xs font-medium text-[#176B4D]">
              Support &amp; Inquiries
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#17231E]">Contact Us</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#68766F]">
              Have questions about CivicFix, demo access, or how public issue tracking works? Send
              us a message and our team will respond.
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-[#E5EBE7] bg-white p-5 text-sm text-[#68766F] shadow-2xs">
            <div className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-[#176B4D]" />
              <span>support@civicfix.demo</span>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="h-4 w-4 text-[#176B4D]" />
              <span>Mon–Fri · 9:00 AM – 6:00 PM</span>
            </div>
            <div className="flex items-center gap-3">
              <MapPin className="h-4 w-4 text-[#176B4D]" />
              <span>CivicFix Open Platform</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#17231E]">
              <MessageSquare className="h-4 w-4 text-[#176B4D]" />
              <span>Reporting an Infrastructure Issue?</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#68766F]">
              For potholes, streetlights, or sanitation issues, please use the{' '}
              <a href="/report" className="font-medium text-[#176B4D] hover:underline">
                Report an Issue
              </a>{' '}
              workflow so it can be tracked with a map pin and status timeline.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5EBE7] bg-white p-7 shadow-2xs md:col-span-7">
          {submitted ? (
            <div className="space-y-3 py-10 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#176B4D]" />
              <h2 className="text-lg font-semibold text-[#17231E]">Message Received</h2>
              <p className="text-sm text-[#68766F]">
                Thank you for reaching out. Your inquiry has been recorded.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setName('');
                  setEmail('');
                  setMessage('');
                }}
                className="mt-2 rounded-lg border border-[#E5EBE7] px-4 py-2 text-xs font-medium text-[#17231E]"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#D94B4B]">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-[#17231E]">Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#17231E]">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#17231E]">Topic</label>
                <div className="mt-1">
                  <ContactTopicDropdown value={topic} onChange={setTopic} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#17231E]">Message</label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="How can we help?"
                  className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#176B4D] py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2E8B68] disabled:opacity-50"
              >
                {submitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

const CONTACT_TOPIC_OPTIONS = [
  { value: 'general', label: 'General Inquiry', icon: MessageSquare },
  { value: 'demo', label: 'Demo & Evaluation', icon: Sparkles },
  { value: 'municipal', label: 'Municipal Onboarding', icon: Building2 },
  { value: 'privacy', label: 'Privacy & Security', icon: ShieldCheck },
] as const;

function ContactTopicDropdown({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const current = CONTACT_TOPIC_OPTIONS.find((o) => o.value === value) ?? CONTACT_TOPIC_OPTIONS[0];
  const CurrentIcon = current.icon;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Select contact topic"
        aria-expanded={open}
        aria-haspopup="listbox"
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm text-[#17231E] transition-colors hover:border-[#176B4D]/50 focus:border-[#176B4D] focus:outline-none"
      >
        <span className="flex min-w-0 items-center gap-2">
          <CurrentIcon className="h-4 w-4 shrink-0 text-[#176B4D]" aria-hidden="true" />
          <span className="truncate">{current.label}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#68766F] transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 z-30 mt-1.5 w-full overflow-hidden rounded-xl border border-[#E5EBE7] bg-white py-1 shadow-lg"
        >
          {CONTACT_TOPIC_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = opt.value === value;
            return (
              <li key={opt.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                    selected
                      ? 'bg-[#E8F1EC] font-medium text-[#176B4D]'
                      : 'text-[#17231E] hover:bg-[#F8FAF9]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0 text-[#176B4D]" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </span>
                  {selected && <Check className="h-3.5 w-3.5 text-[#176B4D]" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
