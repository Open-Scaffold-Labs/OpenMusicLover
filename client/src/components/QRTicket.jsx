import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { Calendar, Clock, MapPin, Armchair, ShieldCheck } from 'lucide-react';
import { get } from '../utils/api';

const VERIFICATION_BASE = 'https://open-music-lover.vercel.app/api/payments/ticket';

function QRTicket({ order, compact = false }) {
  const canvasRef = useRef(null);
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [seatAssignments, setSeatAssignments] = useState([]);

  const confirmationCode = order.confirmation_code || order.confirmationCode;
  const orderId = order.id || order.order_id;
  const verificationUrl = `${VERIFICATION_BASE}/${confirmationCode}`;

  // Fetch seat assignments if order has an ID
  useEffect(() => {
    if (!orderId || compact) return;
    get(`/seats/my-seats/${orderId}`)
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setSeatAssignments(data);
        }
      })
      .catch(() => {}); // silently ignore — order may not have seat assignments
  }, [orderId, compact]);

  useEffect(() => {
    if (!confirmationCode) return;
    QRCode.toDataURL(verificationUrl, {
      width: compact ? 120 : 200,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    }).then(url => setQrDataUrl(url))
      .catch(err => console.error('QR generation failed:', err));
  }, [confirmationCode, verificationUrl, compact]);

  const eventDate = order.event_date
    ? new Date(order.event_date)
    : null;

  const formatTime = (timeStr) => {
    if (!timeStr) return null;
    try {
      return new Date('2000-01-01T' + timeStr).toLocaleTimeString('en-US', {
        hour: 'numeric', minute: '2-digit',
      });
    } catch { return timeStr; }
  };

  if (compact) {
    // Small inline QR for order lists
    return (
      <div className="bg-white rounded-lg p-1.5 flex-shrink-0">
        {qrDataUrl ? (
          <img src={qrDataUrl} alt="QR" className="w-14 h-14" />
        ) : (
          <div className="w-14 h-14 bg-gray-200 animate-pulse rounded" />
        )}
      </div>
    );
  }

  // Full ticket card
  return (
    <div className="bg-gradient-to-b from-[#1a1a2e] to-[#16213e] rounded-2xl overflow-hidden border border-white/10 shadow-2xl max-w-sm mx-auto">
      {/* Header strip */}
      <div className="bg-accent px-5 py-3 flex items-center justify-between">
        <span className="text-white font-bold text-sm tracking-wider">OPEN MUSIC LOVER</span>
        <ShieldCheck className="w-5 h-5 text-white/80" />
      </div>

      {/* Event info */}
      <div className="px-5 pt-5 pb-4">
        <h2 className="text-xl font-bold text-white leading-tight">
          {order.artist_name || order.event_title}
        </h2>
        {order.artist_name && order.event_title && order.event_title !== order.artist_name && (
          <p className="text-gray-400 text-sm mt-0.5">{order.event_title}</p>
        )}

        <div className="grid grid-cols-2 gap-3 mt-4">
          <div className="flex items-center gap-2 text-sm">
            <Calendar className="w-4 h-4 text-accent flex-shrink-0" />
            <span className="text-gray-300">
              {eventDate?.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
          </div>
          {(order.start_time || order.doors_time) && (
            <div className="flex items-center gap-2 text-sm">
              <Clock className="w-4 h-4 text-accent flex-shrink-0" />
              <span className="text-gray-300">
                {order.doors_time && `Doors ${formatTime(order.doors_time)}`}
                {order.doors_time && order.start_time && ' · '}
                {order.start_time && `Show ${formatTime(order.start_time)}`}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 text-sm col-span-2">
            <MapPin className="w-4 h-4 text-accent flex-shrink-0" />
            <span className="text-gray-300">
              {order.venue_name}{order.venue_city && `, ${order.venue_city}`}{order.venue_state && ` ${order.venue_state}`}
            </span>
          </div>
        </div>
      </div>

      {/* Perforated divider */}
      <div className="relative mx-3">
        <div className="border-t border-dashed border-white/15" />
        <div className="absolute -left-6 -top-3 w-6 h-6 bg-primary rounded-full" />
        <div className="absolute -right-6 -top-3 w-6 h-6 bg-primary rounded-full" />
      </div>

      {/* Ticket details */}
      <div className="px-5 pt-4 pb-3">
        <div className="flex justify-between items-center text-sm mb-3">
          <div>
            <p className="text-gray-500 text-xs uppercase tracking-wider">Section</p>
            <p className="text-white font-medium">{order.section_name || 'General'}</p>
          </div>
          <div className="text-center">
            <p className="text-gray-500 text-xs uppercase tracking-wider">Qty</p>
            <p className="text-white font-medium">{order.quantity}</p>
          </div>
          <div className="text-right">
            <p className="text-gray-500 text-xs uppercase tracking-wider">Confirmation</p>
            <p className="text-accent font-mono font-bold">{confirmationCode}</p>
          </div>
        </div>

        {/* Seat assignments */}
        {seatAssignments.length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/10">
            <p className="text-gray-500 text-xs uppercase tracking-wider mb-1.5">Your Seats</p>
            <div className="flex flex-wrap gap-1.5">
              {seatAssignments.map((s, i) => (
                <span key={i} className="px-2 py-0.5 rounded-full text-xs font-medium text-white bg-accent/60 flex items-center gap-1">
                  {s.accessible && <Armchair className="w-3 h-3" />}
                  {s.label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* QR Code */}
      <div className="flex flex-col items-center pb-5 px-5">
        <div className="bg-white rounded-xl p-3 shadow-lg">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="Ticket QR Code" className="w-40 h-40" />
          ) : (
            <div className="w-40 h-40 bg-gray-100 animate-pulse rounded" />
          )}
        </div>
        <p className="text-gray-500 text-xs mt-2">Scan at the door for entry</p>
      </div>
    </div>
  );
}

export default QRTicket;
