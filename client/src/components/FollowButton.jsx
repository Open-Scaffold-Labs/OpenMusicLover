import React, { useState, useEffect } from 'react';
import { UserPlus, UserCheck, Loader } from 'lucide-react';
import { get, post, del } from '../utils/api';

// Follow/unfollow any social actor: user, artist, or venue.
export default function FollowButton({ followeeType, followeeId, small = false, onChange }) {
  const [following, setFollowing] = useState(null); // null = loading
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    get(`/follows/status/${followeeType}/${followeeId}`)
      .then((res) => { if (alive) setFollowing((res?.data || res)?.following ?? false); })
      .catch(() => { if (alive) setFollowing(false); });
    return () => { alive = false; };
  }, [followeeType, followeeId]);

  const toggle = async (e) => {
    e.stopPropagation();
    if (busy || following === null) return;
    setBusy(true);
    try {
      if (following) {
        await del(`/follows/${followeeType}/${followeeId}`);
        setFollowing(false);
        onChange && onChange(false);
      } else {
        await post('/follows', { followee_type: followeeType, followee_id: followeeId });
        setFollowing(true);
        onChange && onChange(true);
      }
    } catch { /* leave state as-is */ }
    setBusy(false);
  };

  const base = small
    ? 'px-2.5 py-1 text-xs rounded-lg font-medium flex items-center gap-1 transition'
    : 'px-4 py-2 text-sm rounded-lg font-semibold flex items-center gap-1.5 transition';

  if (following === null) {
    return <button className={`${base} bg-white/5 text-gray-500`} disabled><Loader size={small ? 12 : 14} className="animate-spin" /></button>;
  }
  return following ? (
    <button onClick={toggle} disabled={busy} className={`${base} bg-white/10 text-gray-300 hover:bg-red-500/10 hover:text-red-400`}>
      <UserCheck size={small ? 12 : 14} /> Following
    </button>
  ) : (
    <button onClick={toggle} disabled={busy} className={`${base} bg-accent hover:bg-accent-dark text-white`}>
      <UserPlus size={small ? 12 : 14} /> Follow
    </button>
  );
}
