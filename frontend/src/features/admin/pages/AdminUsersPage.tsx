import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageCircle, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useOnlinePresence } from '@/hooks/useOnlinePresence';
import type { Profile } from '@/types';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const onlineIds = useOnlinePresence();

  const { data: allUsers = [], isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get<Profile[]>('/users')).data,
  });

  const toggleUserMutation = useMutation({
    mutationFn: async ({ user }: { user: Profile }) =>
      api.patch(`/users/${user.id}/role`, {
        role: user.role,
        is_active: !user.is_active,
      }),
    onSuccess: () => {
      toast.success('User status updated.');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['field-workers'] });
    },
  });

  if (isLoading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
          Users &amp; Worker Approvals
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Approve pending field worker registrations or manage citizen and worker access.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Phone Verify</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EBE7]">
            {allUsers
              .filter((u) => u.role !== 'administrator')
              .map((u) => (
                <tr key={u.id} className="hover:bg-[#F8FAF9]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        {u.avatar_url ? (
                          <img
                            src={u.avatar_url}
                            alt={u.full_name}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F1EC] text-xs font-semibold text-[#176B4D]">
                            {u.full_name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <span
                          title={onlineIds.has(u.id) ? 'Online' : 'Offline'}
                          className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                            onlineIds.has(u.id) ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                      </div>
                      <div>
                        <div className="font-medium text-[#17231E]">{u.full_name}</div>
                        <div className="text-xs text-[#68766F]">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {u.phone ? (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-[#17231E]">{u.phone}</span>
                        <a
                          href={`tel:${u.phone}`}
                          title="Call to verify"
                          className="rounded bg-[#F8FAF9] p-1 text-[#176B4D] hover:bg-[#E8F1EC]"
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </a>
                        <a
                          href={`https://wa.me/${u.phone.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          title="Verify via WhatsApp"
                          className="rounded bg-[#F8FAF9] p-1 text-[#176B4D] hover:bg-[#E8F1EC]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    ) : (
                      <span className="text-xs text-[#68766F]">Not provided</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs capitalize text-[#68766F]">
                    {u.role.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        u.is_active
                          ? 'bg-[#E8F1EC] text-[#176B4D]'
                          : 'bg-amber-50 text-[#D99A27]'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Pending Approval'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleUserMutation.mutate({ user: u })}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                        u.is_active
                          ? 'bg-red-50 text-[#D94B4B] hover:bg-[#D94B4B] hover:text-white'
                          : 'bg-[#176B4D] text-white hover:bg-[#2E8B68]'
                      }`}
                    >
                      {u.is_active ? 'Deactivate' : 'Approve'}
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
