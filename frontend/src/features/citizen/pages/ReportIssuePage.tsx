import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ImagePlus, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { devLog } from '@/lib/devLog';
import type { IssueCategory, IssueSeverity } from '@/types';
import { MapPanel } from '@/components/map/MapPanel';

interface VoiceDraftState {
  voiceDraft?: {
    title?: string;
    description?: string;
    suggested_category_slug?: string;
    preferredLanguage?: 'auto' | 'en' | 'bn' | 'hi';
  };
}

export function ReportIssuePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const voiceDraft = (location.state as VoiceDraftState | null)?.voiceDraft;

  const [step, setStep] = useState(1);
  const [preferredLanguage, setPreferredLanguage] = useState<'auto' | 'en' | 'bn' | 'hi'>(
    voiceDraft?.preferredLanguage ?? 'auto',
  );
  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState(voiceDraft?.title ?? '');
  const [description, setDescription] = useState(voiceDraft?.description ?? '');
  const [severity, setSeverity] = useState<IssueSeverity>('medium');
  const [pincode, setPincode] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<[number, number]>([40.7128, -74.006]);
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [suggestedCategoryMatch, setSuggestedCategoryMatch] = useState<{
    id: string;
    name: string;
    confidence: number;
    detectedLanguage: string;
    translatedText?: string | null;
  } | null>(null);
  const [nearbyDuplicates, setNearbyDuplicates] = useState<
    {
      issue_id: string;
      report_code: string;
      title: string;
      translated_title?: string | null;
      detected_language?: string | null;
      category_slug?: string | null;
      category_name?: string | null;
      status?: string | null;
      similarity_score: number;
      distance_km: number;
      match_reason?: string;
    }[]
  >([]);
  const [supportedDuplicateIds, setSupportedDuplicateIds] = useState<Record<string, boolean>>({});
  const [photos, setPhotos] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<IssueCategory[]>('/categories')).data,
  });

  const effectiveCategoryId =
    categoryId ||
    (voiceDraft?.suggested_category_slug
      ? (categories.find((c) => c.slug === voiceDraft.suggested_category_slug)?.id ?? '')
      : '');

  const handleAiPolish = async () => {
    if (!title.trim() && !description.trim()) {
      toast.info('Type a short title or a few rough words first.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await api.post<{ title?: string | null; text: string; source: string }>(
        '/ml/draft-text',
        {
          mode: 'issue_report',
          title: title.trim() || null,
          draft: description.trim() || null,
        },
      );
      if (res.data.title && !title.trim()) setTitle(res.data.title);
      setDescription(res.data.text);
      toast.success(
        res.data.source === 'gemini'
          ? 'Description polished with Gemini AI.'
          : 'Description formatted.',
      );
    } catch {
      toast.error('Unable to polish description right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiSuggest = async () => {
    if (description.trim().length < 10) {
      toast.info('Please enter a description (at least 10 characters) first.');
      return;
    }
    try {
      const text = `${title} ${description}`.toLowerCase();
      const { data } = await api.post<{
        predicted_slug: string;
        confidence: number;
        detected_language?: string;
        language_name?: string;
        translated_text?: string | null;
      }>('/ml/classify', {
        text: `${title} ${description}`,
        preferred_language: preferredLanguage,
      });
      const match = categories.find((c) => c.slug === data.predicted_slug);
      if (match) {
        setSuggestedCategoryMatch({
          id: match.id,
          name: match.name,
          confidence: data.confidence,
          detectedLanguage: data.language_name || data.detected_language || 'English',
          translatedText: data.translated_text,
        });
        if (!categoryId) {
          setCategoryId(match.id);
        }
      }

      // Detect urgency from description keywords and score via /ml/priority-score
      const isCritical = /accident|collapse|fire|spark|live wire|flooding|sinkhole|danger|school|hospital/.test(text);
      const isHigh = /broken|burst|leak|dark|blocked|overflow|pothole|hazard/.test(text);
      const baseSeverity: IssueSeverity = isCritical ? 'critical' : isHigh ? 'high' : 'medium';

      const { data: prio } = await api.post<{
        recommended_priority: IssueSeverity;
        score: number;
        reasons: string[];
      }>('/ml/priority-score', {
        severity: baseSeverity,
        related_reports_count: 0,
        age_hours: 0,
        near_school_or_hospital: /school|hospital/.test(text),
      });
      setSeverity(prio.recommended_priority);

      const catLabel = match ? match.name : data.predicted_slug;
      setAiSuggestion(
        `Detected: ${data.language_name || 'English'} · Suggested: ${catLabel} (${Math.round(data.confidence * 100)}%) · Priority: ${prio.recommended_priority.toUpperCase()} (${prio.score}/100)`
      );
      toast.success('AI language & category suggestion ready.');
    } catch {
      // Optional ML feature; ignore if unavailable
    }
  };

  const handlePincodeLookup = async () => {
    const clean = pincode.trim();
    if (!/^\d{6}$/.test(clean)) {
      toast.error('Please enter a valid 6-digit pincode.');
      return;
    }
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
      const data = (await res.json()) as {
        Status: string;
        PostOffice?: { Name: string; District: string; State: string }[];
      }[];
      const po = data?.[0]?.PostOffice?.[0];
      if (!po) {
        toast.error('Pincode not found.');
        return;
      }
      const formatted = `${po.Name}, ${po.District}, ${po.State} - ${clean}`;
      setAddress(formatted);
      toast.success(`Location found: ${po.District}, ${po.State}`);

      // Center map on the pincode area
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&postalcode=${clean}&country=India`
      );
      const geo = (await geoRes.json()) as { lat: string; lon: string }[];
      if (geo.length > 0) {
        setCoords([parseFloat(geo[0].lat), parseFloat(geo[0].lon)]);
      }
    } catch {
      toast.error('Failed to look up pincode.');
    }
  };

  const checkNearbyArea = async (lat: number, lng: number) => {
    try {
      const selectedCat = categories.find((c) => c.id === effectiveCategoryId);
      const { data } = await api.post<
        {
          issue_id: string;
          report_code: string;
          title: string;
          translated_title?: string | null;
          detected_language?: string | null;
          category_slug?: string | null;
          category_name?: string | null;
          status?: string | null;
          similarity_score: number;
          distance_km: number;
          match_reason?: string;
        }[]
      >('/ml/duplicates', {
        text: `${title} ${description}`,
        latitude: lat,
        longitude: lng,
        category_slug: selectedCat?.slug,
      });
      setNearbyDuplicates(data);
    } catch {
      setNearbyDuplicates([]);
    }
  };

  const handleSupportExisting = async (issueId: string) => {
    try {
      await api.post(`/issues/${issueId}/reactions`, { reaction_type: 'support' });
      setSupportedDuplicateIds((prev) => ({ ...prev, [issueId]: true }));
      toast.success('Supported existing report! Thank you for helping prioritize it.');
    } catch {
      toast.error('Please sign in to support an existing report.');
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const { data: created } = await api.post<{ id: string }>('/issues', {
        title,
        description,
        category_id: effectiveCategoryId || categories[0]?.id,
        severity,
        latitude: coords[0],
        longitude: coords[1],
        address: address || undefined,
        preferred_language: preferredLanguage,
      });

      if (photos.length > 0) {
        for (const file of photos) {
          try {
            const formData = new FormData();
            formData.append('file', file);
            await api.post(`/issues/${created.id}/upload`, formData, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
          } catch {
            toast.warning(`Photo "${file.name}" could not be uploaded.`);
          }
        }
      }

      devLog('info', 'issue:created', `id=${created.id} severity=${severity}`);
      toast.success('Issue report submitted successfully!');
      navigate('/dashboard');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit issue. Please sign in first.';
      devLog('warn', 'issue:submit_failed', msg);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
          Report a Public Issue
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Step {step} of 3 — Provide clear details so municipal teams can respond quickly.
        </p>
      </div>

      {/* Stepper */}
      <div className="flex items-center gap-2">
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            className={`h-2 flex-1 rounded-full ${
              s <= step ? 'bg-[#176B4D]' : 'bg-[#E5EBE7]'
            }`}
          />
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-[#D94B4B]">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-[#17231E]">1. Issue Details &amp; Category</h2>
              <div className="flex items-center gap-2">
                <label htmlFor="report-language" className="text-xs font-medium text-[#68766F]">
                  Language:
                </label>
                <select
                  id="report-language"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as 'auto' | 'en' | 'bn' | 'hi')}
                  className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-xs font-medium text-[#17231E] focus:border-[#176B4D] focus:outline-none"
                >
                  <option value="auto">Auto-detect (EN / BN / HI)</option>
                  <option value="en">English</option>
                  <option value="bn">বাংলা (Bengali)</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#17231E]">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Large pothole on Oak Avenue"
                className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#17231E]">Description</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the problem, safety impact, and nearby landmarks..."
                className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleAiSuggest}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#176B4D] hover:underline"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Auto-suggest category &amp; priority (AI)
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleAiPolish}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#176B4D] hover:underline disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {aiLoading ? 'Polishing...' : 'Polish Description with AI'}
                </button>
              </div>
              {aiSuggestion && (
                <div className="mt-2 rounded-lg border border-[#176B4D]/20 bg-[#E8F1EC]/50 p-2.5 text-xs text-[#17231E]">
                  <p className="font-medium text-[#176B4D]">{aiSuggestion}</p>
                  {suggestedCategoryMatch?.translatedText && (
                    <p className="mt-1 text-[#68766F]">
                      English preview: <span className="italic">{suggestedCategoryMatch.translatedText}</span>
                    </p>
                  )}
                  {suggestedCategoryMatch && effectiveCategoryId !== suggestedCategoryMatch.id && (
                    <button
                      type="button"
                      onClick={() => setCategoryId(suggestedCategoryMatch.id)}
                      className="mt-1.5 rounded bg-[#176B4D] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#2E8B68]"
                    >
                      Apply Suggested: {suggestedCategoryMatch.name}
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-[#17231E]">Category</label>
                <select
                  value={effectiveCategoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select category...</option>
                  {categories.map((c) => {
                    const sym: Record<string, string> = {
                      'road-damage': '🛣️',
                      'garbage-and-waste': '🗑️',
                      'streetlight-problems': '💡',
                      'water-leakage': '💧',
                      'drainage-problems': '🌊',
                      'public-infrastructure': '🏛️',
                      sanitation: '✨',
                      other: '📌',
                    };
                    return (
                      <option key={c.id} value={c.id}>
                        {sym[c.slug] ?? '📌'} {c.name}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#17231E]">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                  className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
                >
                  <option value="low">🟢 Low</option>
                  <option value="medium">🔵 Medium</option>
                  <option value="high">🟠 High</option>
                  <option value="critical">🔴 Critical</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#17231E]">
                Photographs (Optional)
              </label>
              <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#E5EBE7] bg-[#F8FAF9] px-4 py-4 text-xs font-medium text-[#68766F] hover:border-[#176B4D] hover:text-[#176B4D]">
                <ImagePlus className="h-4 w-4" />
                <span>Click to attach issue photos</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    setPhotos((prev) => [...prev, ...files].slice(0, 4));
                  }}
                />
              </label>
              {photos.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {photos.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="group relative overflow-hidden rounded-lg border border-[#E5EBE7] bg-[#F8FAF9]"
                    >
                      <img
                        src={URL.createObjectURL(file)}
                        alt={file.name}
                        className="h-24 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${file.name}`}
                        className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
                      >
                        <X className="h-3 w-3" />
                      </button>
                      <div className="truncate px-2 py-1 text-[11px] text-[#68766F]">
                        {file.name}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={title.length < 5 || description.length < 10}
                onClick={() => setStep(2)}
                className="rounded-lg bg-[#176B4D] px-5 py-2 text-sm font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
              >
                Next: Select Location
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[#17231E]">2. Pin Location on Map</h2>
            <p className="text-xs text-[#68766F]">
              Click anywhere on the map to set the exact issue coordinates.
            </p>
            <MapPanel
              selectable
              center={coords}
              selectedPosition={coords}
              onSelectPosition={(lat, lng) => {
                setCoords([lat, lng]);
                checkNearbyArea(lat, lng);
              }}
              height="320px"
            />
            {nearbyDuplicates.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-[#17231E]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#D99A27]">
                    Similar reports may already exist near this location.
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-md bg-white px-2.5 py-1 text-[11px] font-medium text-[#17231E] border border-amber-200 hover:bg-amber-100/50"
                  >
                    Continue Submitting New Report
                  </button>
                </div>
                <ul className="mt-2 space-y-2 text-[#68766F]">
                  {nearbyDuplicates.map((d) => (
                    <li
                      key={d.issue_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200/70 bg-white px-3 py-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-medium text-[#17231E]">
                          <span className="font-mono text-[#176B4D]">{d.report_code}</span> — {d.title}
                        </p>
                        {d.translated_title && d.translated_title !== d.title && (
                          <p className="text-[11px] text-[#68766F]">EN: {d.translated_title}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#68766F]">
                          {(d.category_name || d.category_slug) && (
                            <span className="rounded bg-[#E8F1EC] px-1.5 py-0.5 font-medium text-[#176B4D]">
                              {d.category_name || d.category_slug}
                            </span>
                          )}
                          {d.status && (
                            <span className="rounded bg-[#F8FAF9] px-1.5 py-0.5 capitalize border border-[#E5EBE7]">
                              {d.status.replace('_', ' ')}
                            </span>
                          )}
                          <span>~{d.distance_km} km away</span>
                          <span>· {Math.round(d.similarity_score * 100)}% similar</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(supportedDuplicateIds[d.issue_id])}
                        onClick={() => void handleSupportExisting(d.issue_id)}
                        className="shrink-0 rounded-md border border-[#176B4D] px-2.5 py-1 text-[11px] font-medium text-[#176B4D] hover:bg-[#E8F1EC] disabled:border-[#E5EBE7] disabled:bg-[#E8F1EC] disabled:text-[#68766F]"
                      >
                        {supportedDuplicateIds[d.issue_id] ? 'Supported' : 'Support Existing Report'}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-[#17231E]">
                  Pincode (Optional)
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                    placeholder="e.g. 700019"
                    className="w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handlePincodeLookup}
                    className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#E8F1EC]"
                  >
                    Lookup
                  </button>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-[#17231E]">
                  Street Address / Landmark (Optional)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g., 240 Oak Ave, near Central Park"
                  className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-sm font-medium text-[#17231E]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="rounded-lg bg-[#176B4D] px-5 py-2 text-sm font-medium text-white hover:bg-[#2E8B68]"
              >
                Next: Review &amp; Submit
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[#17231E]">3. Review &amp; Submit</h2>
            <div className="space-y-2 rounded-lg bg-[#F8FAF9] p-4 text-sm">
              <p>
                <span className="font-medium text-[#68766F]">Title:</span> {title}
              </p>
              <p>
                <span className="font-medium text-[#68766F]">Severity:</span>{' '}
                <span className="capitalize">{severity}</span>
              </p>
              <p>
                <span className="font-medium text-[#68766F]">Coordinates:</span>{' '}
                {coords[0].toFixed(5)}, {coords[1].toFixed(5)}
              </p>
              {address && (
                <p>
                  <span className="font-medium text-[#68766F]">Address:</span> {address}
                </p>
              )}
              <p className="text-[#68766F]">{description}</p>
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-sm font-medium text-[#17231E]"
              >
                Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-5 py-2 text-sm font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
