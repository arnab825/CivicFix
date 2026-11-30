import { Outlet } from 'react-router-dom';
import { AnnouncementBar } from './AnnouncementBar';
import { PublicNavbar } from './PublicNavbar';
import { PublicFooter } from './PublicFooter';
import { CIVIC_IMAGES } from '@/features/public/assets/images';

export function PublicLayout() {
  return (
    <div className="relative flex min-h-screen flex-col bg-[#F8FAF9] text-[#17231E]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center opacity-[0.04]"
        style={{ backgroundImage: `url(${CIVIC_IMAGES.ctaNeighborhood.url})` }}
      />
      <div className="relative z-10 flex min-h-screen flex-col">
        <AnnouncementBar />
        <PublicNavbar />
        <main className="flex-1">
          <Outlet />
        </main>
        <PublicFooter />
      </div>
    </div>
  );
}
