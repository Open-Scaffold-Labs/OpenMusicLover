import {
  Compass,
  Music,
  Users,
  MapPin,
  Heart,
  Box,
} from 'lucide-react';

/** Safely parse a date string that may be ISO timestamp or date-only */
export const safeDate = (dateString) => {
  if (!dateString) return null;
  try {
    // If it's already an ISO timestamp, use directly
    const d = new Date(dateString);
    if (!isNaN(d.getTime())) return d;
    // If it's a date-only string, add noon to avoid timezone shift
    const d2 = new Date(dateString + 'T12:00:00');
    return isNaN(d2.getTime()) ? null : d2;
  } catch {
    return null;
  }
};

export const formatDate = (dateString) => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
};

export const formatDateTime = (dateString) => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

export const timeAgo = (dateString) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return '';
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return formatDate(dateString);
};

export const getCategoryColor = (category) => {
  const colors = {
    discovery: 'bg-amber-500/20 text-amber-200 border border-amber-400/30',
    live: 'bg-rose-500/20 text-rose-300 border border-rose-400/30',
    people: 'bg-violet-500/20 text-violet-300 border border-violet-400/30',
    places: 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30',
    moments: 'bg-yellow-500/20 text-yellow-200 border border-yellow-400/30',
    artifacts: 'bg-stone-500/20 text-stone-300 border border-stone-400/30',
  };
  return colors[category] || colors.discovery;
};

export const getCategoryIcon = (category) => {
  const icons = {
    discovery: 'Compass',
    live: 'Music',
    people: 'Users',
    places: 'MapPin',
    moments: 'Heart',
    artifacts: 'Box',
  };
  return icons[category] || 'Compass';
};

export const getRatingStars = (rating) => {
  if (!rating) return '';
  const filled = Math.floor(rating);
  const empty = 5 - filled;
  return '★'.repeat(filled) + '☆'.repeat(empty);
};

export const getFormatLabel = (format) => {
  const labels = {
    vinyl: 'Vinyl',
    cd: 'CD',
    cassette: 'Cassette',
    digital: 'Digital',
  };
  return labels[format] || format;
};
