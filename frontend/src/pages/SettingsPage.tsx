import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Github, Shield, UserCheck, HelpCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { ExplanationLevel, LanguageMode } from '@codedrishti/shared';
import { apiRequest, ApiClientError } from '../services/api';
import { useAuthStore, type AuthUser } from '../store/authStore';
import { useWorkspaceStore } from '../store/workspaceStore';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';

export const SettingsPage: React.FC = () => {
  const { user, setUser } = useAuthStore();
  const { language, code } = useWorkspaceStore();

  const [name, setName] = useState(user?.name || '');
  const [preferredLevel, setPreferredLevel] = useState<ExplanationLevel>(
    user?.preferredLevel || 'INTERMEDIATE'
  );
  const [preferredLangMode, setPreferredLangMode] = useState<LanguageMode>(
    user?.preferredLangMode || 'ENGLISH'
  );

  // Interview Mode Generator
  const [interviewQs, setInterviewQs] = useState<{
    codeExplanationQuestions: string[];
    complexityQuestions: string[];
    edgeCaseQuestions: string[];
    followUpQuestions: string[];
    alternativeApproachQuestions: string[];
  } | null>(null);
  const [generatingInterview, setGeneratingInterview] = useState(false);

  const { data: ghStatus } = useQuery({
    queryKey: ['github-status'],
    queryFn: () =>
      apiRequest<{ oauthConfigured: boolean; connected: boolean; githubUsername: string | null }>(
        '/github/status'
      ),
  });

  const saveProfile = useMutation({
    mutationFn: () =>
      apiRequest<{ user: AuthUser }>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ name, preferredLevel, preferredLangMode }),
      }),
    onSuccess: (res) => {
      setUser(res.user);
      toast.success('Profile settings updated');
    },
    onError: (err) => toast.error(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const handleConnectGithub = async () => {
    try {
      const res = await apiRequest<{ url: string }>('/github/connect-url');
      window.location.href = res.url;
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'GitHub OAuth unavailable');
    }
  };

  const handleGenerateInterview = async () => {
    setGeneratingInterview(true);
    try {
      const res = await apiRequest<{ questions: typeof interviewQs }>('/ai/interview', {
        method: 'POST',
        body: JSON.stringify({ language, code, level: preferredLevel }),
      });
      setInterviewQs(res.questions);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Interview generation failed');
    } finally {
      setGeneratingInterview(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Profile, Settings &amp; Integrations</h1>
        <p className="text-sm text-zinc-400">Configure your tutor preferences, GitHub OAuth connection, and Interview Prep.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* User Profile */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-indigo-400" /> Profile &amp; Preferences
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-xs text-zinc-400">Display Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400">Email</label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-400">Default Depth</label>
                <select
                  value={preferredLevel}
                  onChange={(e) => setPreferredLevel(e.target.value as ExplanationLevel)}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white"
                >
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400">Tutor Language</label>
                <select
                  value={preferredLangMode}
                  onChange={(e) => setPreferredLangMode(e.target.value as LanguageMode)}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white"
                >
                  <option value="ENGLISH">English</option>
                  <option value="HINGLISH">Hinglish</option>
                </select>
              </div>
            </div>
            <Button onClick={() => saveProfile.mutate()} disabled={saveProfile.isPending}>
              {saveProfile.isPending ? 'Saving...' : 'Save Preferences'}
            </Button>
          </CardContent>
        </Card>

        {/* GitHub Integration & Security */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Github className="h-4 w-4 text-purple-400" /> GitHub Repository Integration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <p className="text-zinc-400">
              Authorize read-only access to inspect repository source files with Tree-sitter AST and AI bug detection. CodeDrishti never auto-executes imported repository code.
            </p>
            <div className="flex items-center gap-2">
              <Badge tone={ghStatus?.connected ? 'green' : 'default'}>
                {ghStatus?.connected ? `Connected (@${ghStatus.githubUsername})` : 'Not Connected'}
              </Badge>
              {!ghStatus?.oauthConfigured && (
                <Badge tone="amber">OAuth Keys Not Configured</Badge>
              )}
            </div>
            <Button variant="secondary" onClick={handleConnectGithub}>
              <Github className="h-4 w-4" /> Connect GitHub
            </Button>

            <div className="border-t border-zinc-800 pt-3 flex items-start gap-2 text-zinc-400">
              <Shield className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Sessions are protected with Argon2id hashing, rotating HttpOnly refresh tokens, and tenant-scoped queries.
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Interview Mode */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-sky-400" /> Interview Mode (From Active Workspace Code)
          </CardTitle>
          <Button size="sm" onClick={handleGenerateInterview} disabled={generatingInterview}>
            {generatingInterview ? 'Generating...' : 'Generate Interview Questions'}
          </Button>
        </CardHeader>
        <CardContent>
          {interviewQs ? (
            <div className="grid gap-4 md:grid-cols-2 text-xs">
              {[
                ['Code Explanation', interviewQs.codeExplanationQuestions],
                ['Complexity & Trade-offs', interviewQs.complexityQuestions],
                ['Edge Cases', interviewQs.edgeCaseQuestions],
                ['Follow-Ups & Alternatives', [...interviewQs.followUpQuestions, ...interviewQs.alternativeApproachQuestions]],
              ].map(([heading, list]) => (
                <div key={heading as string} className="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
                  <div className="font-semibold text-indigo-300">{heading as string}</div>
                  <ul className="mt-2 list-disc pl-4 space-y-1 text-zinc-300">
                    {(list as string[]).map((q) => <li key={q}>{q}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500">
              Click <strong>Generate Interview Questions</strong> to produce realistic technical interview prompts grounded in your current editor code.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
