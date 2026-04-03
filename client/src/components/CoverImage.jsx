import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Music, Building2, Ticket, User, Image } from 'lucide-react';

/**
 * CoverImage — Ironclad image component with:
 *  - Loading skeleton shimmer
 *  - Automatic retry on failure (up to MAX_RETRIES with cache-bust)
 *  - Graceful fallback placeholder with icon + label
 *  - Lazy loading for performance
 *  - Fade-in transition on load
 *
 * Variants: 'album' | 'artist' | 'venue' | 'event' | 'generic'
 */

const MAX_RETRIES = 2;
const RETRY_DELAY = 1500; // ms between retries

const VARIANT_ICONS = {
  album: Music,
  artist: User,
  venue: Building2,
  event: Ticket,
  generic: Image,
};

const VARIANT_GRADIENTS = {
  album: 'from-accent to-accent-dark',
  artist: 'from-purple-600 to-indigo-900',
  venue: 'from-primary to-accent/20',
  event: 'from-warm/80 to-primary',
  generic: 'from-gray-700 to-gray-900',
};

export default function CoverImage({
  src,
  alt = '',
  variant = 'generic',
  className = '',
  fallbackLabel = '',
  iconSize = 'md',       // 'sm' | 'md' | 'lg'
  showLabel = true,
  onClick,
  style,
}) {
  const [status, setStatus] = useState(src ? 'loading' : 'fallback'); // 'loading' | 'loaded' | 'error' | 'fallback'
  const [retryCount, setRetryCount] = useState(0);
  const [currentSrc, setCurrentSrc] = useState(src || '');
  const retryTimerRef = useRef(null);
  const mountedRef = useRef(true);

  // If src prop changes, reset everything
  useEffect(() => {
    mountedRef.current = true;
    if (src) {
      setStatus('loading');
      setRetryCount(0);
      setCurrentSrc(src);
    } else {
      setStatus('fallback');
      setCurrentSrc('');
    }
    return () => {
      mountedRef.current = false;
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [src]);

  const handleLoad = useCallback(() => {
    if (mountedRef.current) {
      setStatus('loaded');
    }
  }, []);

  const handleError = useCallback(() => {
    if (!mountedRef.current) return;

    if (retryCount < MAX_RETRIES) {
      // Retry with cache-busting param
      setStatus('loading');
      const nextRetry = retryCount + 1;
      setRetryCount(nextRetry);

      retryTimerRef.current = setTimeout(() => {
        if (!mountedRef.current) return;
        const separator = src.includes('?') ? '&' : '?';
        setCurrentSrc(`${src}${separator}_retry=${nextRetry}&_t=${Date.now()}`);
      }, RETRY_DELAY * nextRetry);
    } else {
      // All retries exhausted — show fallback
      setStatus('error');
    }
  }, [retryCount, src]);

  const FallbackIcon = VARIANT_ICONS[variant] || Image;
  const gradient = VARIANT_GRADIENTS[variant] || VARIANT_GRADIENTS.generic;

  const iconSizes = {
    sm: 'w-6 h-6',
    md: 'w-10 h-10',
    lg: 'w-16 h-16',
  };

  // Render fallback placeholder
  const renderFallback = () => (
    <div className={`w-full h-full bg-gradient-to-br ${gradient} flex flex-col items-center justify-center gap-2`}>
      <FallbackIcon className={`${iconSizes[iconSize]} text-white/20`} />
      {showLabel && fallbackLabel && (
        <span className="text-white/50 text-xs font-medium text-center px-3 leading-tight max-w-[90%] truncate">
          {fallbackLabel}
        </span>
      )}
    </div>
  );

  // Render loading skeleton
  const renderSkeleton = () => (
    <div className="w-full h-full bg-white/5 animate-pulse">
      <div className="w-full h-full flex items-center justify-center">
        <FallbackIcon className={`${iconSizes[iconSize]} text-white/10 animate-pulse`} />
      </div>
    </div>
  );

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={style}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      {/* Loading skeleton — shown while image loads */}
      {status === 'loading' && renderSkeleton()}

      {/* Actual image — hidden until loaded, fades in */}
      {(status === 'loading' || status === 'loaded') && currentSrc && (
        <img
          src={currentSrc}
          alt={alt}
          loading="lazy"
          onLoad={handleLoad}
          onError={handleError}
          className={`w-full h-full object-cover absolute inset-0 transition-opacity duration-300 ${
            status === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
          draggable={false}
        />
      )}

      {/* Fallback — shown when no src or all retries fail */}
      {(status === 'error' || status === 'fallback') && renderFallback()}
    </div>
  );
}
