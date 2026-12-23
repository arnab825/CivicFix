import type { Profile } from '@/types';

interface UserAvatarProps {
  profile: Pick<Profile, 'full_name' | 'avatar_url'>;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-8 w-8 text-xs',
  lg: 'h-9 w-9 text-sm',
};

export function UserAvatar({ profile, size = 'md' }: UserAvatarProps) {
  const cls = SIZE_CLASSES[size];

  if (profile.avatar_url) {
    return (
      <img
        src={profile.avatar_url}
        alt={profile.full_name}
        referrerPolicy="no-referrer"
        className={`${cls} shrink-0 rounded-full object-cover`}
      />
    );
  }

  return (
    <span
      className={`${cls} flex shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] font-semibold text-[#176B4D]`}
    >
      {profile.full_name.charAt(0).toUpperCase()}
    </span>
  );
}
