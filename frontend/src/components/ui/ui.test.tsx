import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBadge } from './StatusBadge';
import { PriorityBadge } from './PriorityBadge';
import { StatCard } from './StatCard';
import { CheckCircle2 } from 'lucide-react';

describe('CivicFix UI primitives', () => {
  it('renders StatusBadge with readable label', () => {
    render(<StatusBadge status="in_progress" />);
    expect(screen.getByText(/in progress/i)).toBeTruthy();
  });

  it('renders PriorityBadge with severity text', () => {
    render(<PriorityBadge severity="critical" />);
    expect(screen.getByText(/critical/i)).toBeTruthy();
  });

  it('renders StatCard title and numeric value', () => {
    render(<StatCard title="Resolved Reports" value={42} icon={CheckCircle2} accent="green" />);
    expect(screen.getByText('Resolved Reports')).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
  });
});
