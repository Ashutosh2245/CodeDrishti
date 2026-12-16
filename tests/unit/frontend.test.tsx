// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LandingPage } from '../../frontend/src/pages/LandingPage.js';
import { ExecutionVisualizerPanel } from '../../frontend/src/components/workspace/ExecutionVisualizerPanel.js';
import { useWorkspaceStore } from '../../frontend/src/store/workspaceStore.js';

describe('Frontend Component Tests', () => {
  it('renders LandingPage hero and interactive step preview', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(
      screen.getByRole('heading', { name: /Understand Every Line\./i })
    ).toBeInTheDocument();

    const step2Btn = screen.getByRole('button', { name: /Step 2/i });
    fireEvent.click(step2Btn);
    expect(screen.getByText(/i=0, complement=7/i)).toBeInTheDocument();
  });

  it('synchronizes ExecutionVisualizerPanel with ExecutionTrace variable deltas and step controls', () => {
    useWorkspaceStore.getState().setExecutionTrace({
      language: 'python',
      totalSteps: 2,
      truncated: false,
      maxStepsLimit: 500,
      tracerBackend: 'sys.settrace',
      recursionTree: [],
      executionResult: {
        success: true,
        status: 'COMPLETED',
        stdout: '6\n',
        stderr: '',
        compileOutput: '',
        exitCode: 0,
        durationMs: 12,
        memoryKb: 0,
        timedOut: false,
        truncated: false,
        sandboxMode: 'local-restricted',
      },
      steps: [
        {
          stepIndex: 0,
          line: 2,
          event: 'STEP',
          functionName: 'main',
          callStack: [{ functionName: 'main', line: 2, locals: { total: '0' } }],
          variables: {
            total: { name: 'total', current: '0', type: 'int', changed: true },
          },
          stdoutDelta: '',
        },
        {
          stepIndex: 1,
          line: 4,
          event: 'STEP',
          functionName: 'main',
          callStack: [{ functionName: 'main', line: 4, locals: { total: '6' } }],
          variables: {
            total: { name: 'total', previous: '0', current: '6', type: 'int', changed: true },
          },
          stdoutDelta: '6\n',
        },
      ],
    });

    render(<ExecutionVisualizerPanel />);
    expect(screen.getByText(/Step 1\/2/i)).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Next Step'));
    expect(screen.getByText(/Step 2\/2/i)).toBeInTheDocument();
    expect(screen.getAllByText('6').length).toBeGreaterThan(0);
  });
});
