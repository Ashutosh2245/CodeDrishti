import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Code2,
  Cpu,
  FolderGit2,
  MessageSquare,
  Play,
  Sparkles,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';

interface StatsResponse {
  totals: {
    analyses: number;
    executions: number;
    optimizations: number;
    projects: number;
    conversations: number;
    tokensUsed: number;
  };
  languageUsage: Array<{ language: string; count: number }>;
  recentProjects: Array<{ id: string; title: string; language: string; updatedAt: string; _count: { files: number } }>;
  recentAnalyses: Array<{ id: string; submissionId: string; summary: string; language: string; createdAt: string }>;
  recentConversations: Array<{ id: string; title: string; updatedAt: string; _count: { messages: number } }>;
}

export const DashboardPage: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const { data, isLoading, error } = useQuery({
    queryKey: ['user-stats'],
    queryFn: () => apiRequest<StatsResponse>('/users/me/stats'),
  });

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-6 py-8">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-800 bg-gradient-to-r from-zinc-900 via-zinc-900 to-indigo-950/30 p-6 sm:flex-row sm:items-center">
        <div>
          <Badge tone="indigo" className="mb-2">Developer Intelligence Hub</Badge>
          <h1 className="text-2xl font-bold text-white">
            Welcome back, {user?.name || 'Developer'}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Jump into the 3-panel AI Code Workspace or review your recent analyses and traces.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/dsa">
            <Button variant="outline">DSA Learning Mode</Button>
          </Link>
          <Link to="/workspace">
            <Button className="gap-2">
              <Code2 className="h-4 w-4" /> Open Code Workspace
            </Button>
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : error ? (
        <Card className="border-red-500/30 bg-red-500/5 p-6 text-sm text-red-300">
          Failed to load dashboard statistics. Make sure the backend API and PostgreSQL database are running.
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Code Analyses', value: data?.totals.analyses ?? 0, icon: Sparkles, tone: 'text-indigo-400' },
              { label: 'Sandbox Executions', value: data?.totals.executions ?? 0, icon: Play, tone: 'text-emerald-400' },
              { label: 'Optimizations', value: data?.totals.optimizations ?? 0, icon: Zap, tone: 'text-purple-400' },
              { label: 'Saved Projects', value: data?.totals.projects ?? 0, icon: FolderGit2, tone: 'text-sky-400' },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <Card key={stat.label}>
                  <CardContent className="flex items-center justify-between pt-5">
                    <div>
                      <p className="text-xs text-zinc-400">{stat.label}</p>
                      <p className="mt-1 text-3xl font-bold text-white">{stat.value}</p>
                    </div>
                    <div className={`rounded-xl bg-zinc-800/80 p-3 ${stat.tone}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Recent Projects */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Recent Projects</CardTitle>
                <Link to="/projects" className="text-xs text-indigo-400 hover:underline">
                  View all
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {data?.recentProjects.length ? (
                  data.recentProjects.map((p) => (
                    <Link
                      key={p.id}
                      to={`/workspace?projectId=${p.id}`}
                      className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 hover:border-indigo-500/40"
                    >
                      <div>
                        <div className="text-sm font-medium text-white">{p.title}</div>
                        <div className="text-xs text-zinc-500">
                          {p.language} • {p._count.files} file(s)
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-zinc-500" />
                    </Link>
                  ))
                ) : (
                  <div className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                    No saved projects yet. Save one from the Workspace!
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent Analyses */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Recent Analyses</CardTitle>
                <Link to="/history" className="text-xs text-indigo-400 hover:underline">
                  History
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {data?.recentAnalyses.length ? (
                  data.recentAnalyses.map((a) => (
                    <Link
                      key={a.id}
                      to={`/history?id=${a.submissionId}`}
                      className="block rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 hover:border-indigo-500/40"
                    >
                      <div className="flex items-center justify-between">
                        <Badge tone="indigo">{a.language}</Badge>
                        <span className="text-[11px] text-zinc-500">
                          {new Date(a.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs text-zinc-300">{a.summary}</p>
                    </Link>
                  ))
                ) : (
                  <div className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                    Run Analyze or Explain in the Workspace to see insights here.
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Language Usage & Conversations */}
            <Card>
              <CardHeader>
                <CardTitle>Language Usage & Tutor</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  {data?.languageUsage.length ? (
                    data.languageUsage.map((l) => (
                      <div key={l.language} className="flex items-center justify-between text-xs">
                        <span className="font-mono uppercase text-zinc-300">{l.language}</span>
                        <span className="text-zinc-400">{l.count} submissions</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-zinc-500">No submissions recorded yet.</p>
                  )}
                </div>

                <div className="border-t border-zinc-800 pt-4">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-300">
                    <span className="flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5 text-purple-400" /> Recent Tutor Threads
                    </span>
                    <Link to="/conversations" className="text-indigo-400 hover:underline">All</Link>
                  </div>
                  {data?.recentConversations.length ? (
                    <div className="space-y-2">
                      {data.recentConversations.map((c) => (
                        <div key={c.id} className="rounded border border-zinc-800/80 bg-zinc-950/50 px-3 py-2 text-xs text-zinc-300">
                          <div className="truncate font-medium">{c.title}</div>
                          <div className="text-[11px] text-zinc-500">{c._count.messages} messages</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500">No AI Tutor conversations yet.</p>
                  )}
                </div>

                <div className="flex items-center gap-2 rounded-lg bg-zinc-950/80 px-3 py-2 text-[11px] text-zinc-400">
                  <Cpu className="h-3.5 w-3.5 text-indigo-400" />
                  Total AI Tokens Tracked: <strong className="text-white">{data?.totals.tokensUsed ?? 0}</strong>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
