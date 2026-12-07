import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download, Eye, FileSpreadsheet, FileText, ScrollText } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface ReportPreviewResponse {
  report_type: string;
  counts: Record<string, number>;
  headers: string[];
  rows: string[][];
  total_rows: number;
}

const REPORT_TYPES = [
  { id: 'monthly', title: 'Monthly Issue Report', desc: 'Complete municipal issue log and resolution statuses.' },
  { id: 'department', title: 'Department Performance Report', desc: 'Department-wise resolution throughput and backlog.' },
  { id: 'ward', title: 'Ward Performance Report', desc: 'Ward-level issue volume and unresolved complaints.' },
  { id: 'sla', title: 'SLA Compliance Report', desc: 'Issues with target turnaround deadlines and breach status.' },
  { id: 'pending', title: 'Pending Complaint Report', desc: 'All currently open and in-progress municipal issues.' },
  { id: 'hotspots', title: 'Infrastructure Hotspot Report', desc: 'Recurring complaint locations and severity clusters.' },
] as const;

export function GovernmentReportsPage() {
  const [selectedType, setSelectedType] = useState<string>('monthly');
  const [downloading, setDownloading] = useState<string | null>(null);

  const {
    data: preview,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['government-report-preview', selectedType],
    queryFn: async () =>
      (
        await api.get<ReportPreviewResponse>('/government/reports/preview', {
          params: { report_type: selectedType },
        })
      ).data,
  });

  const handleDownload = async (reportType: string, format: 'csv' | 'pdf') => {
    const key = `${reportType}:${format}`;
    setDownloading(key);
    try {
      const res = await api.get('/government/reports/export', {
        params: { report_type: reportType, format },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `civicfix-${reportType}-report.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${reportType} (${format.toUpperCase()})`);
    } catch {
      toast.error('Failed to export report.');
    } finally {
      setDownloading(null);
    }
  };

  const activeReport = REPORT_TYPES.find((r) => r.id === selectedType) ?? REPORT_TYPES[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">
            Reports &amp; Analytics
          </h1>
          <p className="text-xs text-[#68766F]">
            Live organization-scoped operational reports with instant preview and CSV/PDF export.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/analytics"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#176B4D]" />
            Analytics Charts
          </Link>
          <Link
            to="/admin/audit-logs"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <ScrollText className="h-3.5 w-3.5 text-[#176B4D]" />
            Audit Logs
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {REPORT_TYPES.map((rep) => {
          const isSelected = selectedType === rep.id;
          const count = preview?.counts?.[rep.id];
          const csvBusy = downloading === `${rep.id}:csv`;
          const pdfBusy = downloading === `${rep.id}:pdf`;
          return (
            <div
              key={rep.id}
              className={`flex flex-col justify-between space-y-3 rounded-xl border bg-white p-4 shadow-2xs transition-colors ${
                isSelected ? 'border-[#176B4D] ring-1 ring-[#176B4D]/20' : 'border-[#E5EBE7]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#17231E]">{rep.title}</h2>
                  <span className="shrink-0 rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[10px] font-semibold text-[#176B4D]">
                    {count !== undefined ? `${count} rows` : '...'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#68766F]">{rep.desc}</p>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedType(rep.id)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-[#176B4D] bg-[#E8F1EC] text-[#176B4D]'
                      : 'border-[#E5EBE7] bg-white text-[#68766F] hover:text-[#17231E]'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </button>
                <button
                  type="button"
                  disabled={csvBusy}
                  onClick={() => void handleDownload(rep.id, 'csv')}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-2.5 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#E8F1EC] disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#176B4D]" />
                  {csvBusy ? 'Exporting...' : 'CSV'}
                </button>
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => void handleDownload(rep.id, 'pdf')}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#176B4D] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {pdfBusy ? 'Exporting...' : 'PDF'}
                  <Download className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Report Preview Table */}
      <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EBE7] px-4 py-2.5">
          <div>
            <h2 className="text-xs font-semibold text-[#17231E]">
              Live Preview: {activeReport.title}
            </h2>
            <p className="text-[11px] text-[#68766F]">
              {preview
                ? `Showing ${preview.rows.length} of ${preview.total_rows} live records`
                : 'Loading live data...'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={downloading === `${selectedType}:csv`}
              onClick={() => void handleDownload(selectedType, 'csv')}
              className="rounded-md border border-[#E5EBE7] bg-[#F8FAF9] px-2.5 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#E8F1EC] disabled:opacity-50"
            >
              Download CSV
            </button>
            <button
              type="button"
              disabled={downloading === `${selectedType}:pdf`}
              onClick={() => void handleDownload(selectedType, 'pdf')}
              className="rounded-md bg-[#176B4D] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
            >
              Download PDF
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="p-4">
            <LoadingSkeleton rows={4} />
          </div>
        ) : isError ? (
          <div className="flex items-center justify-between p-4 text-xs text-[#D94B4B]">
            <span>Failed to load report preview.</span>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-md border border-[#E5EBE7] bg-white px-3 py-1 font-medium text-[#17231E]"
            >
              Retry
            </button>
          </div>
        ) : !preview || preview.rows.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[#68766F]">
            No matching records yet for {activeReport.title}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
                <tr>
                  {preview.headers.map((h) => (
                    <th key={h} className="whitespace-nowrap px-3.5 py-2.5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EBE7]">
                {preview.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F8FAF9]">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="whitespace-nowrap px-3.5 py-2 text-[#17231E]">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
