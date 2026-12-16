import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '../services/api';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';

interface ConversationSummary {
  id: string;
  title: string;
  level: string;
  languageMode: string;
  updatedAt: string;
  _count: { messages: number };
}

interface ConversationDetail {
  id: string;
  title: string;
  messages: Array<{ id: string; role: 'USER' | 'ASSISTANT'; content: string; selectedLine?: number; createdAt: string }>;
}

export const ConversationsPage: React.FC = () => {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => apiRequest<{ items: ConversationSummary[] }>('/ai/conversations'),
  });

  const { data: detail } = useQuery({
    queryKey: ['conversation-detail', selectedId],
    enabled: Boolean(selectedId),
    queryFn: () => apiRequest<{ conversation: ConversationDetail }>(`/ai/conversations/${selectedId}`),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/ai/conversations/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setSelectedId(null);
      qc.invalidateQueries({ queryKey: ['conversations'] });
      toast.success('Conversation deleted');
    },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div>
        <h1 className="text-2xl font-bold text-white">AI Tutor Conversations</h1>
        <p className="text-sm text-zinc-400">Review saved coding tutor threads and line-specific Q&amp;A.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-4">
          {data?.items.length ? (
            data.items.map((c) => (
              <div
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition ${
                  selectedId === c.id
                    ? 'border-indigo-500 bg-indigo-500/10'
                    : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="truncate text-sm font-medium text-white">{c.title}</div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteMutation.mutate(c.id);
                    }}
                    className="text-zinc-500 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-zinc-400">
                  <Badge>{c.level}</Badge>
                  <span>{c._count.messages} msgs</span>
                </div>
              </div>
            ))
          ) : (
            <Card className="p-6 text-center text-xs text-zinc-500">No tutor conversations yet.</Card>
          )}
        </div>

        <div className="lg:col-span-8">
          {detail?.conversation ? (
            <Card>
              <CardContent className="pt-5 space-y-3">
                <h3 className="font-semibold text-white">{detail.conversation.title}</h3>
                <div className="space-y-3">
                  {detail.conversation.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3 text-xs whitespace-pre-wrap ${
                        m.role === 'USER'
                          ? 'ml-8 border border-indigo-500/30 bg-indigo-500/10 text-indigo-100'
                          : 'mr-8 border border-zinc-800 bg-zinc-950 text-zinc-200'
                      }`}
                    >
                      {m.selectedLine && (
                        <div className="mb-1 text-[10px] font-mono text-indigo-400">
                          Context: Line {m.selectedLine}
                        </div>
                      )}
                      {m.content}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="flex h-64 items-center justify-center text-xs text-zinc-500">
              <div className="text-center">
                <MessageSquare className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
                Select a conversation thread to inspect messages.
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
