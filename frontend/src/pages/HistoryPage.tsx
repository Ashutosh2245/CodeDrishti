import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest, getExportPdfUrl } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Skeleton } from '../components/ui/Skeleton';

interface HistoryItem {
  id: string;
  language: string;
  sourceCode: string;
  createdAt: string;
  analyses: Array<{ id: string; summary: string }>;
  executions: Array<{ id: string; status: string; durationMs: number }>;
  optimizations: Array<{ id: string; validationStatus: string; optimizedComplexity: string }>;
}

export const HistoryPage: React.FC = () => {
  const qc = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [search, setSearch] = useState('');
  const [language, setLanguage] = useState('all');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['history', search, language, page],
    queryFn: () =>
      apiRequest<{
        items: HistoryItem[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/history?page=${page}&language=${language}&search=${encodeURIComponent(search)}`),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/history/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['history'] });
      toast.success('History entry deleted');
    },
  });

  const handleDownloadPdf = async (submissionId: string) => {
    const res = await fetch(getExportPdfUrl(submissionId), {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      toast.error('Failed to generate PDF report');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codedrishti-report-${submissionId.slice(0, 8)}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Analysis & Execution History</h1>
          <p className="text-sm text-zinc-400">Filter past code submissions, optimizations, and export PDF reports.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search code or summary..."
              className="rounded-lg border border-zinc-800 bg-zinc-900 pl-9 pr-3 py-1.5 text-sm text-white"
            />
          </div>
          <select
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-white"
          >
            <option value="all">All Languages</option>
            <option value="python">Python</option>
            <option value="java">Java</option>
            <option value="cpp">C++</option>
            <option value="javascript">JavaScript</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
        </div>
      ) : data?.items.length ? (
        <div className="space-y-3">
          {data.items.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex flex-col justify-between gap-4 pt-5 md:flex-row md:items-center">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="indigo">{item.language}</Badge>
                    {item.executions[0] && (
                      <Badge tone={item.executions[0].status === 'COMPLETED' ? 'green' : 'amber'}>
                        {item.executions[0].status} ({item.executions[0].durationMs}ms)
                      </Badge>
                    )}
                    {item.optimizations[0] && (
                      <Badge tone="purple">
                        Opt: {item.optimizations[0].validationStatus}
                      </Badge>
                    )}
                    <span className="text-xs text-zinc-500">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-200">
                    {item.analyses[0]?.summary || item.sourceCode.slice(0, 120)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => handleDownloadPdf(item.id)}>
                    <Download className="h-3.5 w-3.5" /> PDF Report
                  </Button>
                  <button
                    onClick={() => deleteMutation.mutate(item.id)}
                    className="rounded p-2 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                    title="Delete record"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </CardContent>
            </Card>
          ))}

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="text-xs text-zinc-400">
                Page {data.pagination.page} of {data.pagination.totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      ) : (
        <Card className="p-10 text-center text-sm text-zinc-500">
          No analysis or execution records yet.
        </Card>
      )}
    </div>
  );
};
