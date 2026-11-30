import { Link } from 'react-router-dom';
import { CIVIC_IMAGES } from '@/features/public/assets/images';

const ROLES = [
  {
    title: 'Citizens',
    desc: 'Residents reporting neighborhood problems with clear photos and locations.',
    image: CIVIC_IMAGES.communityCitizens,
  },
  {
    title: 'Community Volunteers',
    desc: 'Local volunteers supporting awareness and neighborhood cleanups.',
    image: CIVIC_IMAGES.communityVolunteers,
  },
  {
    title: 'Field Workers',
    desc: 'Municipal technicians resolving infrastructure issues on the ground.',
    image: CIVIC_IMAGES.fieldWorkers,
  },
  {
    title: 'Administrators',
    desc: 'Operations coordinators routing reports to the right departments.',
    image: CIVIC_IMAGES.administrators,
  },
];

export function CommunityPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-14 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <span className="inline-block rounded-full border border-[#E5EBE7] bg-[#E8F1EC] px-3 py-1 text-xs font-medium text-[#176B4D]">
          Community
        </span>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#17231E]">
          Better Communities Start With People Like You.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#68766F]">
          CivicFix brings together residents, volunteers, field workers, and municipal
          administrators to keep neighborhoods safe and well-maintained.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {ROLES.map((r) => (
          <div
            key={r.title}
            className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs"
          >
            <img
              src={r.image.url}
              alt={r.image.alt}
              loading="lazy"
              className="h-44 w-full object-cover"
            />
            <div className="p-4">
              <h2 className="text-sm font-semibold text-[#17231E]">{r.title}</h2>
              <p className="mt-1 text-xs text-[#68766F]">{r.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <Link
        to="/login"
        className="inline-flex items-center rounded-lg bg-[#176B4D] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2E8B68]"
      >
        Be Part of the Change
      </Link>
    </div>
  );
}
