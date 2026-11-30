export function LegalPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const sections = [
    {
      heading: '1. Data Collection & Purpose',
      body: 'CivicFix collects only the information necessary to submit, verify, assign, and track public infrastructure reports—including report descriptions, category selections, uploaded photographs, and map coordinates.',
    },
    {
      heading: '2. Authentication & Account Security',
      body: 'User authentication is managed through Supabase Auth with JWT verification on every protected backend endpoint. Passwords and OAuth tokens are never stored in application tables.',
    },
    {
      heading: '3. Public Map Privacy',
      body: 'The Public Issue Explorer displays issue locations, categories, and resolution statuses to support community transparency while keeping private citizen contact details hidden from public views.',
    },
    {
      heading: '4. Accessibility & Standards',
      body: 'CivicFix is designed with WCAG 2.2 AA-oriented practices, including keyboard navigation, visible focus indicators, semantic HTML, and icon + text status labels rather than color alone.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-14 sm:px-6 lg:px-8">
      <div>
        <span className="inline-block rounded-full border border-[#E5EBE7] bg-[#E8F1EC] px-3 py-1 text-xs font-medium text-[#176B4D]">
          CivicFix Documentation
        </span>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#17231E]">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#68766F]">{description}</p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {sections.map((s) => (
          <div
            key={s.heading}
            className="rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-2xs"
          >
            <h2 className="text-base font-semibold text-[#17231E]">{s.heading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#68766F]">{s.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
