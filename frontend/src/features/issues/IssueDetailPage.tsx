import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calendar, MapPin } from 'lucide-react';
import { api } from '@/lib/api';
import type { Issue } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { MapPanel } from '@/components/map/MapPanel';
import { IssueTimeline } from '@/components/issues/IssueTimeline';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

export function IssueDetailPage() {
  const { id } = useParams<{ id: string }>();

  const { data: issue, isLoading, isError } = useQuery({
    queryKey: ['issue-detail', id],
    queryFn: async () => (await api.get<Issue>(`/issues/${id}`)).data,
    enabled: Boolean(id),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (isError || !issue) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-[#17231E]">Issue not found</h1>
        <p className="mt-2 text-sm text-[#68766F]">
          The requested issue could not be loaded or does not exist.
        </p>
        <Link
          to="/issues"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Issue Explorer
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/issues"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#68766F] hover:text-[#176B4D]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Public Issues
      </Link>

      <div className="rounded-2xl border border-[#E5EBE7] bg-white p-6 shadow-2xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-xs font-medium text-[#68766F]">
            {issue.report_code}
          </span>
          <div className="flex items-center gap-2">
            <PriorityBadge severity={issue.severity} />
            <StatusBadge status={issue.status} />
          </div>
        </div>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#17231E] sm:text-3xl">
          {issue.title}
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#68766F]">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" />
            Reported {new Date(issue.created_at).toLocaleDateString()}
          </span>
          {issue.address && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {issue.address}
            </span>
          )}
          {issue.category && (
            <span className="rounded-md bg-[#E8F1EC] px-2 py-0.5 font-medium text-[#176B4D]">
              {issue.category.name}
            </span>
          )}
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[#17231E]">{issue.description}</p>

        {issue.images && issue.images.length > 0 && (
          <div className="mt-6 border-t border-[#E5EBE7] pt-5">
            <h2 className="text-sm font-semibold text-[#17231E]">
              Uploaded Evidence ({issue.images.length})
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {issue.images.map((img) => (
                <a
                  key={img.id}
                  href={img.public_url}
                  target="_blank"
                  rel="noreferrer"
                  className="group overflow-hidden rounded-xl border border-[#E5EBE7] bg-[#F8FAF9]"
                >
                  <img
                    src={img.public_url}
                    alt={issue.title}
                    className="h-36 w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-[#17231E]">Location</h2>
          <MapPanel
            issues={[issue]}
            center={[issue.latitude, issue.longitude]}
            zoom={15}
            height="320px"
          />
        </div>

        <div className="rounded-2xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
          <h2 className="mb-4 text-lg font-semibold text-[#17231E]">Status Timeline</h2>
          <IssueTimeline history={issue.status_history ?? []} />
        </div>
      </div>
    </div>
  );
}
