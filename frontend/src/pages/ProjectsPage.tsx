import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, Search, Trash2, Code2 } from 'lucide-react';
import { toast } from 'sonner';
import type { SupportedLanguage } from '@codedrishti/shared';
import { apiRequest, ApiClientError } from '../services/api';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';

interface ProjectItem {
  id: string;
  title: string;
  description?: string;
  language: SupportedLanguage;
  updatedAt: string;
  files: Array<{ id: string; name: string }>;
}

export const ProjectsPage: React.FC = () => {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState<SupportedLanguage>('python');

  const { data, isLoading } = useQuery({
    queryKey: ['projects', search],
    queryFn: () =>
      apiRequest<{ items: ProjectItem[] }>(`/projects?search=${encodeURIComponent(search)}`),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/projects', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim() || 'New Algorithm Project', language }),
      }),
    onSuccess: () => {
      setTitle('');
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Project created');
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Failed to create'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/projects/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Project deleted');
    },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Saved Projects</h1>
          <p className="text-sm text-zinc-400">Manage multi-file coding projects and reopen them in the Workspace.</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New project title..."
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm text-white"
          >
            <option value="python">Python</option>
            <option value="java">Java 21</option>
            <option value="cpp">C++</option>
            <option value="javascript">JavaScript</option>
          </select>
          <Button type="submit" disabled={createMutation.isPending}>
            <FolderPlus className="h-4 w-4" /> Create
          </Button>
        </form>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search projects..."
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 pl-9 pr-3 py-2 text-sm text-white"
        />
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)}
        </div>
      ) : data?.items.length ? (
        <div className="grid gap-4 md:grid-cols-3">
          {data.items.map((p) => (
            <Card key={p.id}>
              <CardContent className="pt-5 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-white">{p.title}</h3>
                    <p className="mt-1 text-xs text-zinc-500">
                      {p.files.length} file(s) • Updated {new Date(p.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge tone="indigo">{p.language}</Badge>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <Link to={`/workspace?projectId=${p.id}`}>
                    <Button size="sm" variant="secondary">
                      <Code2 className="h-3.5 w-3.5" /> Open
                    </Button>
                  </Link>
                  <button
                    onClick={() => deleteMutation.mutate(p.id)}
                    className="rounded p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                    title="Delete project"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-10 text-center text-sm text-zinc-500">
          No projects found. Create your first project above!
        </Card>
      )}
    </div>
  );
};
