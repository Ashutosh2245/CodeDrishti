import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { apiRequest } from '../services/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Skeleton } from '../components/ui/Skeleton';

interface StatsData {
  totals: {
    analyses: number;
    executions: number;
    optimizations: number;
    projects: number;
    conversations: number;
    tokensUsed: number;
    executionMs: number;
  };
  languageUsage: Array<{ language: string; count: number }>;
}

export const UsageStatsPage: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['usage-stats'],
    queryFn: () => apiRequest<StatsData>('/users/me/stats'),
  });

  const maxLang = Math.max(1, ...(data?.languageUsage.map((l) => l.count) ?? [1]));

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-8">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-6 w-6 text-indigo-400" />
        <h1 className="text-2xl font-bold text-white">Learning Analytics &amp; Usage</h1>
      </div>

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Language Distribution</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data?.languageUsage.length ? (
                data.languageUsage.map((l) => (
                  <div key={l.language} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-mono uppercase text-zinc-200">{l.language}</span>
                      <span className="text-zinc-400">{l.count} submissions</span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-800">
                      <div
                        className="h-2 rounded-full bg-gradient-to-r from-indigo-500 to-purple-500"
                        style={{ width: `${Math.round((l.count / maxLang) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-zinc-500">No usage recorded yet.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Compute &amp; Token Telemetry</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between border-b border-zinc-800 pb-2">
                <span className="text-zinc-400">Total Analyses</span>
                <strong className="text-white">{data?.totals.analyses ?? 0}</strong>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-2">
                <span className="text-zinc-400">Total Sandbox Executions</span>
                <strong className="text-white">{data?.totals.executions ?? 0}</strong>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-2">
                <span className="text-zinc-400">Verified/Evaluated Optimizations</span>
                <strong className="text-white">{data?.totals.optimizations ?? 0}</strong>
              </div>
              <div className="flex justify-between border-b border-zinc-800 pb-2">
                <span className="text-zinc-400">Cumulative AI Tokens</span>
                <strong className="text-indigo-300">{data?.totals.tokensUsed ?? 0}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Cumulative Execution Time</span>
                <strong className="text-emerald-300">{data?.totals.executionMs ?? 0} ms</strong>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
