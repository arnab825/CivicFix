import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQ_ITEMS = [
  {
    q: 'What is CivicFix?',
    a: 'CivicFix is a civic issue reporting and resolution platform that connects citizens, municipal administrators, and field workers so public infrastructure problems can be reported, verified, assigned, and tracked transparently.',
  },
  {
    q: 'Who can report an issue?',
    a: 'Any registered citizen can submit an issue report with a description, category, severity, photographs, and map location. Public visitors can also browse the public issue map without registering.',
  },
  {
    q: 'What types of issues can be reported?',
    a: 'You can report Road Damage, Garbage and Waste, Streetlight Problems, Water Leakage, Drainage Problems, Public Infrastructure damage, Sanitation issues, and Other local concerns.',
  },
  {
    q: 'Can I upload photographs?',
    a: 'Yes. Citizens can attach photographs when submitting a report, and field workers can upload before-and-after evidence photographs when completing repairs.',
  },
  {
    q: 'How can I track my complaint?',
    a: 'Every report receives a unique tracking code (such as CF-2026-0001). You can follow its status through Submitted, Under Review, Verified, Assigned, In Progress, Resolved, and Closed in your Citizen Dashboard.',
  },
  {
    q: 'Who verifies reported issues?',
    a: 'Authorized municipal administrators review incoming reports, verify their validity, set priority and resolution deadlines, and assign them to the appropriate department and field worker.',
  },
  {
    q: 'Can I see public reports without registering?',
    a: 'Yes. The Public Issue Explorer and interactive OpenStreetMap view are accessible without an account so anyone can view reported issues and community statistics.',
  },
  {
    q: 'What happens if an issue is not resolved?',
    a: 'Administrators monitor overdue reports against SLA targets and can reassign or escalate them. Citizens can also add comments or request a review if a problem persists.',
  },
  {
    q: 'Can I reopen a complaint?',
    a: 'Yes. If an issue marked Resolved or Closed has not been satisfactorily fixed, the original reporter can submit a reopen request, which moves the report back into the review workflow.',
  },
  {
    q: 'How does CivicFix protect user information?',
    a: 'Authentication is handled securely through Supabase Auth with JWT verification on every protected API endpoint. Private account details are never exposed on the public issue map.',
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="divide-y divide-[#E5EBE7] rounded-xl border border-[#E5EBE7] bg-white">
      {FAQ_ITEMS.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={item.q}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9] focus:outline-none"
            >
              <span>{item.q}</span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#68766F] transition-transform ${
                  isOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
            {isOpen && (
              <div className="px-5 pb-4 text-sm leading-relaxed text-[#68766F]">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
