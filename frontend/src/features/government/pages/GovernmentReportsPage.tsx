import { Link } from 'react-router-dom';
import { BarChart3, Download, FileSpreadsheet, FileText, ScrollText } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';

const REPORT_TYPES = [
  { id: 'monthly', title: 'Monthly Issue Report', desc: 'Complete municipal issue log and resolution statuses.' },
  { id: 'department', title: 'Department Performance Report', desc: 'Department-wise resolution throughput and backlog.' },
  { id: 'ward', title: 'Ward Performance Report', desc: 'Ward-level issue volume and unresolved complaints.' },
  { id: 'sla', title: 'SLA Compliance Report', desc: 'Issues exceeding target turnaround deadlines.' },
  { id: 'pending', title: 'Pending Complaint Report', desc: 'All currently open and in-progress municipal issues.' },
  { id: 'hotspots', title: 'Infrastructure Hotspot Report', desc: 'Recurring complaint locations and severity clusters.' },
];

export function GovernmentReportsPage() {
  const handleDownload = async (reportType: string, format: 'csv' | 'pdf') => {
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
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">Reports &amp; Analytics</h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Export organization-scoped operational reports in CSV or PDF format.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/analytics"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#176B4D]" />
            Analytics Charts
          </Link>
          <Link
            to="/admin/audit-logs"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <ScrollText className="h-3.5 w-3.5 text-[#176B4D]" />
            Audit Logs
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {REPORT_TYPES.map((rep) => (
          <div
            key={rep.id}
            className="flex flex-col justify-between rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs space-y-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-[#17231E]">{rep.title}</h2>
              <p className="mt-1 text-xs text-[#68766F]">{rep.desc}</p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => void handleDownload(rep.id, 'csv')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#E8F1EC]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#176B4D]" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => void handleDownload(rep.id, 'pdf')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#176B4D] px-3 py-2 text-xs font-medium text-white hover:bg-[#2E8B68]"
              >
                <FileText className="h-3.5 w-3.5" />
                PDF
                <Download className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
