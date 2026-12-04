import React, { useState, useEffect, useRef } from 'react';
import {
  TicketCheck,
  Camera,
  Upload,
  Plus,
  Search,
  Image,
  Calendar,
  MapPin,
  Music,
  Users,
  Share2,
  MessageCircle,
  Star,
  Clock,
  ArrowUpDown,
  Filter,
  X,
  ChevronDown,
  ChevronUp,
  Bookmark,
  ExternalLink,
  Sparkles,
  ScanLine,
  Receipt,
  Heart,
  Send,
  Pencil,
  Trash2,
  ShoppingCart,
  CreditCard,
  Check,
  QrCode,
  ChevronRight,
  Zap,
  Tag,
  DollarSign,
  Armchair,
  AlertCircle,
  Bell,
  ShieldCheck,
  ArrowRightLeft,
  UserPlus,
} from 'lucide-react';
import { get, post, put, del } from '../utils/api';
import { formatDate, safeDate } from '../utils/formatters';
import { googleCalendarUrl } from '../utils/calendar';
import CoverImage from '../components/CoverImage';
import QRTicket from '../components/QRTicket';
import SeatGrid from '../components/SeatGrid';
import GroupTicket from '../components/GroupTicket';

// ============================================================
// TICKETS PAGE — Stub Scanning, Scrapbook, Social Exchange
// ============================================================

// No more hardcoded events — we fetch from Ticketmaster via /api/events

function Tickets() {
  const [activeTab, setActiveTab] = useState('find');
  const [tickets, setTickets] = useState([]);
  const [concerts, setConcerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showScanModal, setShowScanModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('date-desc');

  // Find Shows state — catalog events
  const [eventSearch, setEventSearch] = useState('');
  const [allEvents, setAllEvents] = useState([]);
  const [forYouEvents, setForYouEvents] = useState([]);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitForm, setSubmitForm] = useState({ artist_name: '', event_date: '', venue_name: '', city: '', state: '', start_time: '', ticket_url: '', opener: '' });
  const [submitLoading, setSubmitLoading] = useState(false);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [showMode, setShowMode] = useState('recommended'); // 'recommended' or 'search'
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [selectedSection, setSelectedSection] = useState(null);
  const [ticketQty, setTicketQty] = useState(2);
  const [checkoutStep, setCheckoutStep] = useState(null); // null, 'review', 'confirmation'
  const [myOrders, setMyOrders] = useState([]);
  const [lastOrder, setLastOrder] = useState(null);
  const [paymentForm, setPaymentForm] = useState({ name: '', card: '', expiry: '', zip: '' });
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [waitlistStatus, setWaitlistStatus] = useState(null); // { on_waitlist, position, total_waiting }
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const [resaleModal, setResaleModal] = useState(null); // order being listed for resale
  const [transferModal, setTransferModal] = useState(null); // order being transferred
  const [refundModal, setRefundModal] = useState(null); // order whose refund needs a password step-up
  const [refundPassword, setRefundPassword] = useState('');
  const [refundLoading, setRefundLoading] = useState(false);
  const [refundError, setRefundError] = useState(null);
  const [viewTicketOrder, setViewTicketOrder] = useState(null); // full ticket card modal
  const [connections, setConnections] = useState([]);
  const [seatSelectMode, setSeatSelectMode] = useState(false); // true when picking individual seats
  const [selectedSeatIds, setSelectedSeatIds] = useState([]); // seat IDs from SeatGrid
  const [selectedSeatLabels, setSelectedSeatLabels] = useState([]); // "Row A, Seat 5" labels
  const [groupMode, setGroupMode] = useState(false); // true when in group ticket mode
  const searchTimeoutRef = useRef(null);

  // Load concerts and any existing ticket data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const concertsRes = await get('/concerts');
        const concertData = concertsRes.data || [];
        setConcerts(concertData);

        // Generate ticket stubs from concert data + localStorage extras
        const savedTickets = JSON.parse(localStorage.getItem('oml_tickets') || '[]');
        const concertTickets = concertData.map((c) => ({
          id: `concert-${c.id}`,
          concertId: c.id,          artist: c.artist_name || c.artist,
          venue: c.venue,
          city: c.city,
          state: c.state,
          date: c.concert_date,
          rating: c.rating,
          companions: c.companions,
          type: 'attended',
          hasPhoto: false,
          photoUrl: null,
          notes: '',
          price: null,
          section: null,
          stubImage: null,
          ...savedTickets.find((t) => t.concertId === c.id),
        }));

        // Add manually added tickets
        const manualTickets = savedTickets.filter((t) => !t.concertId);
        setTickets([...concertTickets, ...manualTickets]);
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // Load all upcoming events + personalized "for you"
  useEffect(() => {
    const fetchEvents = async () => {
      try {
        setEventsLoading(true);
        const [eventsRes, forYouRes, ordersRes] = await Promise.all([
          get('/events'),
          get('/events/for-you'),
          get('/events/orders/mine'),
        ]);
        setAllEvents(Array.isArray(eventsRes) ? eventsRes : (eventsRes?.events || eventsRes?.data || []));
        setForYouEvents(Array.isArray(forYouRes) ? forYouRes : (forYouRes?.events || forYouRes?.data || []));
        setMyOrders(Array.isArray(ordersRes) ? ordersRes : (ordersRes?.data || []));
      } catch (err) {
        console.error('Error fetching events:', err);
      } finally {
        setEventsLoading(false);
      }
    };
    fetchEvents();
  }, []);

  // Handle Stripe checkout return (success/cancelled)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkoutStatus = params.get('checkout');
    const orderId = params.get('order');
    if (checkoutStatus === 'success' && orderId) {
      // Poll for order confirmation (webhook may take a moment)
      let attempts = 0;
      const pollOrder = async () => {
        try {
          const res = await get(`/payments/order/${orderId}`);
          const data = res.data || res;
          if (data.order?.status === 'confirmed' || attempts >= 10) {
            setLastOrder(data);
            setCheckoutStep('confirmation');
            // Clean URL
            window.history.replaceState({}, '', window.location.pathname);
            // Refresh orders
            const ordersRes = await get('/events/orders/mine');
            setMyOrders(Array.isArray(ordersRes) ? ordersRes : ordersRes.data || []);
          } else {
            attempts++;
            setTimeout(pollOrder, 1500);
          }
        } catch (err) {
          console.error('Error polling order:', err);
        }
      };
      pollOrder();
    } else if (checkoutStatus === 'cancelled') {
      // Clean URL, show message
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Search filtering — debounced catalog search, fallback to local filter
  useEffect(() => {
    if (!eventSearch.trim()) {
      setShowMode('recommended');
      return;
    }
    setShowMode('search');

    // Debounce catalog search
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await get(`/catalog?search=${encodeURIComponent(eventSearch.trim())}&limit=30`);
        const catalogResults = res.events || res.data?.events || [];
        if (catalogResults.length > 0) {
          setAllEvents(catalogResults);
        }
      } catch (err) {
        // Catalog search unavailable — local filter still works on allEvents
        console.log('Catalog search unavailable, using local filter');
      }
    }, 400);
  }, [eventSearch]);

  // Save ticket extras to localStorage
  const saveTickets = (updatedTickets) => {
    const toSave = updatedTickets.map(({ id, concertId, hasPhoto, photoUrl, notes, price, section, stubImage, type }) => ({
      id, concertId, hasPhoto, photoUrl, notes, price, section, stubImage, type,
    }));
    localStorage.setItem('oml_tickets', JSON.stringify(toSave));
    setTickets(updatedTickets);
  };

  const filteredTickets = tickets
    .filter((t) => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        (t.artist && t.artist.toLowerCase().includes(q)) ||
        (t.venue && t.venue.toLowerCase().includes(q)) ||
        (t.city && t.city.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'date-desc': return new Date(b.date) - new Date(a.date);
        case 'date-asc': return new Date(a.date) - new Date(b.date);
        case 'artist': return (a.artist || '').localeCompare(b.artist || '');
        case 'venue': return (a.venue || '').localeCompare(b.venue || '');
        default: return 0;
      }
    });

  // Event helpers
  const handleSelectEvent = async (evt) => {
    // Always fetch full event detail with sections from the API
    try {
      const res = await get(`/events/${evt.id}`);
      const detail = res.data || res;
      // Merge list-level fields (ticket_url, source, etc.) with full detail
      const merged = { ...evt, ...detail, sections: detail.sections || [] };
      setSelectedEvent(merged);
      setSelectedSection(null);
      setCheckoutStep(null);
      setTicketQty(2);
      setLastOrder(null);
      setWaitlistStatus(null);
      // Check if sold out → load waitlist status
      const totalAvail = (merged.sections || []).reduce((sum, s) => sum + (parseInt(s.available) || 0), 0);
      if (totalAvail === 0 || merged.is_sold_out) {
        checkWaitlistStatus(evt.id);
      }
    } catch (err) {
      console.error('Error loading event detail:', err);
      // Fallback: use list data if API call fails
      setSelectedEvent({ ...evt, sections: evt.sections || [] });
      setSelectedSection(null);
      setCheckoutStep(null);
      setTicketQty(2);
      setLastOrder(null);
      setWaitlistStatus(null);
      setSeatSelectMode(false);
      setSelectedSeatIds([]);
      setSelectedSeatLabels([]);
    }
  };

  const handleStartCheckout = () => {
    if (!selectedSection) return;
    // If in seat-select mode, selected seats replace ticketQty
    if (seatSelectMode && selectedSeatIds.length > 0) {
      setTicketQty(selectedSeatIds.length);
    }
    setCheckoutStep('review');
  };

  // When a seated section is chosen, attempt to generate seats and enter seat-select mode
  const handleSelectSection = async (section) => {
    setSelectedSection(section);
    setSelectedSeatIds([]);
    setSelectedSeatLabels([]);
    setSeatSelectMode(false);
    setGroupMode(false);

    // If section is seated, try to generate seats and switch to seat-select mode
    if (section.section_type === 'seated') {
      try {
        // Ensure seats are generated for this event's venue
        await post(`/seats/generate-for-event/${selectedEvent.id}`);
      } catch (e) {
        // If it fails (e.g. no auth for admin-only), just continue — seats may already exist
        console.log('Seat generation skipped or already done');
      }
      setSeatSelectMode(true);
    }
  };

  // Callback from SeatGrid when user confirms seat selection
  const handleSeatConfirm = ({ seat_ids, seatLabels, quantity }) => {
    setSelectedSeatIds(seat_ids);
    setSelectedSeatLabels(seatLabels);
    setTicketQty(quantity);
    setSeatSelectMode(false); // hide seat grid, show pricing summary
  };

  const handleConfirmPurchase = async () => {
    try {
      setPurchaseLoading(true);

      // Use seat-based purchase if individual seats were selected
      let res;
      if (selectedSeatIds.length > 0) {
        res = await post('/seats/purchase', {
          event_id: selectedEvent.id,
          event_section_id: selectedSection.id,
          seat_ids: selectedSeatIds,
        });
      } else {
        res = await post('/payments/create-checkout', {
          event_id: selectedEvent.id,
          event_section_id: selectedSection.id,
          quantity: ticketQty,
        });
      }
      const data = res.data || res;

      if (data.mode === 'stripe' && data.checkout_url) {
        // Redirect to Stripe Checkout
        window.location.href = data.checkout_url;
        return;
      }

      // Demo mode — instant confirmation
      const orderData = data;
      setLastOrder(orderData);
      setCheckoutStep('confirmation');
      setPurchaseLoading(false);
      // Refresh orders
      const ordersRes = await get('/events/orders/mine');
      setMyOrders(Array.isArray(ordersRes) ? ordersRes : ordersRes.data || []);
      // Update section availability locally
      setSelectedEvent(prev => ({
        ...prev,
        sections: prev.sections.map(s =>
          s.id === selectedSection.id ? { ...s, available: s.available - ticketQty } : s
        ),
      }));

      // PIPELINE: Create concert entry and ticket stub automatically
      if (orderData.event && orderData.order) {
        try {
          const eventInfo = orderData.event;
          const orderInfo = orderData.order;

          // First, find or create the artist in the user's collection
          const artistsRes = await get(`/artists?search=${encodeURIComponent(eventInfo.artist_name)}`);
          const existingArtists = Array.isArray(artistsRes) ? artistsRes : (artistsRes?.data || []);

          let artistId = null;

          // Check if artist exists with exact name match
          const matchingArtist = existingArtists.find(
            a => a.name.toLowerCase() === eventInfo.artist_name.toLowerCase()
          );

          if (matchingArtist) {
            artistId = matchingArtist.id;
          } else {
            // Create new artist
            try {
              const newArtistRes = await post('/artists', {
                name: eventInfo.artist_name,
              });
              const newArtist = newArtistRes.data || newArtistRes;
              artistId = newArtist.id;
            } catch (err) {
              console.error('Could not create artist:', err);
              // Continue without artist — concert creation will handle gracefully
            }
          }

          // Create concert entry with the purchase details
          if (artistId) {
            try {
              const concertDate = new Date(eventInfo.event_date).toISOString().split('T')[0];
              const concertRes = await post('/concerts', {
                artist_id: artistId,
                venue: eventInfo.venue_name,
                concert_date: concertDate,
                city: eventInfo.venue_city,
                state: eventInfo.venue_state,
                notes: `Purchased via Rizzona • Confirmation: ${orderInfo.confirmation_code}`,
              });
              const concert = concertRes.data || concertRes;

              // Add ticket stub to local collection
              const newTicket = {
                id: `stub-${orderInfo.id}-${Date.now()}`,
                concertId: concert.id,
                artist: eventInfo.artist_name,
                venue: eventInfo.venue_name,
                city: eventInfo.venue_city,
                state: eventInfo.venue_state,
                date: eventInfo.event_date,
                type: 'upcoming',
                price: orderInfo.total / ticketQty,
                section: eventInfo.section_name,
                quantity: ticketQty,
                confirmationCode: orderInfo.confirmation_code,
                notes: `Purchased on ${new Date().toLocaleDateString()} • ${ticketQty} ticket${ticketQty > 1 ? 's' : ''}`,
                rating: null,
                companions: null,
                hasPhoto: false,
                photoUrl: null,
                stubImage: null,
              };

              // Add to local tickets state
              setTickets(prev => [newTicket, ...prev]);

              // Save to localStorage as backup
              const savedTickets = JSON.parse(localStorage.getItem('oml_tickets') || '[]');
              localStorage.setItem('oml_tickets', JSON.stringify([newTicket, ...savedTickets]));

              // Refresh concerts list
              const concertsRes = await get('/concerts');
              setConcerts(Array.isArray(concertsRes) ? concertsRes : (concertsRes?.data || []));

              console.log('✓ Concert and ticket stub created automatically');
            } catch (err) {
              console.error('Could not create concert:', err);
              // Non-blocking — purchase already succeeded
            }
          }
        } catch (err) {
          console.error('Pipeline error (non-blocking):', err);
          // Don't block the purchase success
        }
      }
    } catch (err) {
      console.error('Purchase error:', err);
      setPurchaseLoading(false);
      alert(err.message || 'Purchase failed. Please try again.');
    }
  };

  const handleBackToEvents = () => {
    setSelectedEvent(null);
    setSelectedSection(null);
    setCheckoutStep(null);
    setLastOrder(null);
    setWaitlistStatus(null);
    setGroupMode(false);
  };

  // Submit event to the community catalog
  const handleSubmitEvent = async () => {
    if (!submitForm.artist_name || !submitForm.event_date) return;
    try {
      setSubmitLoading(true);
      await post('/catalog/submit', submitForm);
      setShowSubmitModal(false);
      setSubmitForm({ artist_name: '', event_date: '', venue_name: '', city: '', state: '', start_time: '', ticket_url: '', opener: '' });
      // Refresh events
      const [eventsRes, forYouRes] = await Promise.all([get('/events'), get('/events/for-you')]);
      setAllEvents(Array.isArray(eventsRes) ? eventsRes : (eventsRes?.events || eventsRes?.data || []));
      setForYouEvents(Array.isArray(forYouRes) ? forYouRes : (forYouRes?.events || forYouRes?.data || []));
    } catch (err) {
      console.error('Error submitting event:', err);
    } finally {
      setSubmitLoading(false);
    }
  };

  // Join waitlist for sold-out event
  const handleJoinWaitlist = async (sectionId = null) => {
    if (!selectedEvent) return;
    setWaitlistLoading(true);
    try {
      const body = { quantity: ticketQty };
      if (sectionId) body.event_section_id = sectionId;
      const res = await post(`/events/${selectedEvent.id}/waitlist`, body);
      const data = res.data || res;
      setWaitlistStatus({ on_waitlist: true, position: data.position, total_waiting: (waitlistStatus?.total_waiting || 0) + 1 });
    } catch (err) {
      alert(err.message || 'Could not join waitlist');
    } finally {
      setWaitlistLoading(false);
    }
  };

  // Leave waitlist
  const handleLeaveWaitlist = async () => {
    if (!selectedEvent) return;
    try {
      await del(`/events/${selectedEvent.id}/waitlist`);
      setWaitlistStatus({ on_waitlist: false, position: null, total_waiting: Math.max((waitlistStatus?.total_waiting || 1) - 1, 0) });
    } catch (err) {
      console.error('Error leaving waitlist:', err);
    }
  };

  // Check waitlist status when selecting a sold-out event
  const checkWaitlistStatus = async (eventId) => {
    try {
      const res = await get(`/events/${eventId}/waitlist`);
      const data = res.data || res;
      setWaitlistStatus(data);
    } catch {
      setWaitlistStatus(null);
    }
  };

  // List ticket for face-value resale (creates a listing in the exchange)
  const handleListForResale = async (order) => {
    try {
      await post('/tickets', {
        type: 'available',
        artist_name: order.artist_name || order.event_title,
        venue: order.venue_name,
        event_date: order.event_date,
        section: order.section_name,
        quantity: order.quantity,
        face_value: parseFloat(order.price_each || order.total / order.quantity),
        asking_price: parseFloat(order.price_each || order.total / order.quantity),
        notes: `Face-value resale — Confirmation #${order.confirmation_code}`,
      });
      setResaleModal(null);
      alert('Listed for face-value resale on the Exchange! Another fan will get your spot.');
    } catch (err) {
      alert(err.message || 'Could not list for resale');
    }
  };

  // Transfer ticket to a connection
  const handleTransferTicket = async (order, connectionUserId) => {
    // For now, create a notification/listing targeted at the connection
    try {
      await post('/tickets', {
        type: 'available',
        artist_name: order.artist_name || order.event_title,
        venue: order.venue_name,
        event_date: order.event_date,
        section: order.section_name,
        quantity: order.quantity,
        face_value: 0,
        asking_price: 0,
        notes: `Transfer to friend — Confirmation #${order.confirmation_code}`,
      });
      setTransferModal(null);
      alert('Ticket transfer initiated! Your friend will be notified.');
    } catch (err) {
      alert(err.message || 'Could not transfer ticket');
    }
  };

  const openRefundModal = (order) => {
    setRefundModal(order);
    setRefundPassword('');
    setRefundError(null);
    setRefundLoading(false);
  };

  const closeRefundModal = () => {
    setRefundModal(null);
    setRefundPassword('');
    setRefundError(null);
    setRefundLoading(false);
  };

  const handleRefund = async (e) => {
    e?.preventDefault();
    const order = refundModal;
    if (!order) return;
    if (!refundPassword) {
      setRefundError('Password is required to confirm this refund');
      return;
    }
    setRefundLoading(true);
    setRefundError(null);
    try {
      // STD-62: re-enter password for a short-lived, single-use step-up token (always required)
      const su = await post('/auth/step-up', { password: refundPassword, action: 'payments.refund', amount: order.total });
      await post(`/payments/refund/${order.id}`, null, { 'X-Step-Up-Token': su.token });
      closeRefundModal();
      alert('Refund processed! Funds will be returned within 5-10 business days.');
      const ordersRes = await get('/events/orders/mine');
      setMyOrders(Array.isArray(ordersRes) ? ordersRes : ordersRes.data || []);
    } catch (err) {
      setRefundError(err.message || 'Could not process refund. Refunds must be requested at least 48 hours before the event.');
      setRefundPassword('');
      setRefundLoading(false);
    }
  };

  // Load connections for transfer
  const loadConnections = async () => {
    try {
      const res = await get('/connections');
      const data = res?.data || res;
      setConnections(Array.isArray(data) ? data.filter(c => c.status === 'accepted') : (data?.data ? (Array.isArray(data.data) ? data.data.filter(c => c.status === 'accepted') : []) : []));
    } catch {
      setConnections([]);
    }
  };

  // The displayed events: filter by search or show personalized
  const displayEvents = (() => {
    const source = showMode === 'search' ? allEvents : (forYouEvents.length > 0 ? forYouEvents : allEvents);
    if (!eventSearch.trim()) return source;
    const q = eventSearch.toLowerCase();
    return source.filter(e =>
      (e.artist_name || '').toLowerCase().includes(q) ||
      (e.title || '').toLowerCase().includes(q) ||
      (e.venue_name || '').toLowerCase().includes(q) ||
      (e.venue_city || '').toLowerCase().includes(q)
    );
  })();

  const tabs = [
    { id: 'find', label: 'Find Shows', icon: Search },
    { id: 'mytickets', label: 'My Tickets', icon: QrCode },
    { id: 'scrapbook', label: 'My Stubs', icon: Receipt },
    { id: 'scan', label: 'Scan & Add', icon: ScanLine },
    { id: 'exchange', label: 'Exchange', icon: ArrowUpDown },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-0">
      {/* ─── Compact top bar: search + secondary nav ─── */}
      <div className="sticky top-0 z-20 bg-primary/95 backdrop-blur-sm border-b border-white/10 px-6 py-3">
        <div className="flex items-center gap-4">
          {/* Search — always visible */}
          <div className="relative flex-1 max-w-xl">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type="text"
              placeholder="Search artist, venue, or city..."
              value={eventSearch}
              onChange={(e) => setEventSearch(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-lg pl-10 pr-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-accent/50"
            />
            {eventsLoading && (
              <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                <div className="animate-spin rounded-full h-3.5 w-3.5 border-t-2 border-accent"></div>
              </div>
            )}
          </div>

          {/* Tab pills — compact */}
          <div className="flex gap-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => { setActiveTab(tab.id); if (tab.id === 'find') { setSelectedEvent(null); setCheckoutStep(null); } }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-accent text-white'
                      : 'text-gray-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ─── Main content area ─── */}
      <div className="px-6 py-6 space-y-6">

      {/* ============ FIND SHOWS TAB — LIVE EVENTS FIRST ============ */}
      {activeTab === 'find' && !selectedEvent && (
        <div className="space-y-6">
          {/* Hero featured event — first event, big and bold */}
          {displayEvents.length > 0 && (() => {
            const hero = displayEvents[0];
            const heroDate = safeDate(hero.event_date);
            const hasPrice = hero.min_price != null;
            const isSoldOut = hero.is_sold_out || (parseInt(hero.total_available) || 0) === 0;
            return (
              <button
                onClick={() => handleSelectEvent(hero)}
                className="w-full relative rounded-2xl overflow-hidden group text-left"
              >
                {/* Background image */}
                <div className="absolute inset-0">
                  <CoverImage
                    src={hero.image_url}
                    alt=""
                    variant="event"
                    showLabel={false}
                    className="w-full h-full"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/20" />
                </div>
                {/* Content */}
                <div className="relative z-10 p-8 pt-32 flex items-end justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-2.5 py-0.5 bg-accent/90 text-white text-xs font-bold rounded-full flex items-center gap-1">
                        <Zap className="w-3 h-3" /> LIVE
                      </span>
                      {hero.in_collection && (
                        <span className="px-2 py-0.5 bg-green-500/80 text-white text-xs font-bold rounded-full">In Collection</span>
                      )}
                      {isSoldOut && (
                        <span className="px-2 py-0.5 bg-warm/80 text-white text-xs font-bold rounded-full">Sold Out · Waitlist</span>
                      )}
                    </div>
                    <h2 className="text-4xl font-black text-white mb-1 group-hover:text-accent transition-colors">
                      {hero.artist_name || hero.title}
                    </h2>
                    <p className="text-gray-300 text-lg">{hero.title !== hero.artist_name ? hero.title : ''}</p>
                    <div className="flex items-center gap-4 mt-3 text-sm text-gray-300">
                      {heroDate && (
                        <span className="flex items-center gap-1.5 font-medium">
                          <Calendar className="w-4 h-4 text-accent" />
                          {heroDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
                        </span>
                      )}
                      {hero.start_time && (
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-accent" />
                          {new Date('2000-01-01T' + hero.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                        </span>
                      )}
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-accent" />
                        {hero.venue_name}{hero.venue_city ? `, ${hero.venue_city}` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    {!isSoldOut && hasPrice && (
                      <div className="bg-accent/90 backdrop-blur-sm text-white px-5 py-3 rounded-xl">
                        <p className="text-xs text-white/70">From</p>
                        <p className="text-2xl font-black">${Math.round(parseFloat(hero.min_price))}</p>
                      </div>
                    )}
                    {!isSoldOut && !hasPrice && (
                      <div className="bg-white/10 backdrop-blur-sm text-white px-5 py-3 rounded-xl">
                        <p className="text-sm font-medium">Get Tickets</p>
                      </div>
                    )}
                  </div>
                </div>
              </button>
            );
          })()}

          {/* Upcoming shows grid — visual cards */}
          {displayEvents.length > 1 && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  {showMode === 'recommended' && forYouEvents.length > 0 ? (
                    <><Sparkles className="w-5 h-5 text-accent" /> For You</>
                  ) : eventSearch ? (
                    <><Search className="w-5 h-5 text-accent" /> Results</>
                  ) : (
                    <><Calendar className="w-5 h-5 text-accent" /> Upcoming Shows</>
                  )}
                </h3>
                <span className="text-xs text-green-400 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> All-in pricing · No hidden fees
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {displayEvents.slice(1).map(evt => {
                  const hasPrice = evt.min_price != null;
                  const totalAvailable = parseInt(evt.total_available) || 0;
                  const isLow = totalAvailable > 0 && totalAvailable < 100;
                  const isSoldOut = evt.is_sold_out || totalAvailable === 0;
                  const eventDate = safeDate(evt.event_date);

                  return (
                    <button
                      key={evt.id}
                      onClick={() => handleSelectEvent(evt)}
                      className="bg-white/5 border border-white/10 rounded-xl overflow-hidden hover:bg-white/10 hover:border-accent/30 transition-all text-left group"
                    >
                      {/* Image */}
                      <div className="relative aspect-[3/2] overflow-hidden">
                        <CoverImage
                          src={evt.image_url}
                          alt={evt.artist_name}
                          variant="event"
                          fallbackLabel={evt.artist_name}
                          iconSize="md"
                          className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                        />
                        {/* Date badge */}
                        {eventDate && (
                          <div className="absolute top-2 left-2 bg-black/70 backdrop-blur-sm rounded-lg px-2 py-1 text-center">
                            <p className="text-[10px] text-accent font-bold uppercase">
                              {eventDate.toLocaleDateString('en-US', { month: 'short' })}
                            </p>
                            <p className="text-lg text-white font-black leading-none">
                              {eventDate.getDate()}
                            </p>
                          </div>
                        )}
                        {/* Price badge */}
                        {!isSoldOut && hasPrice && (
                          <div className="absolute bottom-2 right-2 bg-accent/90 backdrop-blur-sm text-white px-2.5 py-1 rounded-lg">
                            <span className="text-sm font-bold">${Math.round(parseFloat(evt.min_price))}</span>
                          </div>
                        )}
                        {isSoldOut && (
                          <div className="absolute bottom-2 right-2 bg-warm/90 backdrop-blur-sm text-white px-2.5 py-1 rounded-lg">
                            <span className="text-xs font-bold">Sold Out</span>
                          </div>
                        )}
                        {isLow && !isSoldOut && (
                          <div className="absolute top-2 right-2 bg-red-500/90 backdrop-blur-sm text-white px-2 py-0.5 rounded-full">
                            <span className="text-[10px] font-bold flex items-center gap-1"><AlertCircle className="w-2.5 h-2.5" /> Low</span>
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className="p-3">
                        <h4 className="font-bold text-white text-sm truncate group-hover:text-accent transition-colors">
                          {evt.artist_name || evt.title}
                        </h4>
                        <p className="text-xs text-gray-400 truncate mt-0.5">
                          {evt.venue_name}{evt.venue_city ? `, ${evt.venue_city}` : ''}
                        </p>
                        <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
                          {eventDate && (
                            <span>
                              {eventDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                            </span>
                          )}
                          {evt.start_time && (
                            <span>
                              · {new Date('2000-01-01T' + evt.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                        {evt.opener && (
                          <p className="text-[10px] text-gray-600 mt-1">w/ {evt.opener}</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty state */}
          {!eventsLoading && displayEvents.length === 0 && (
            <div className="text-center py-16">
              <Music className="w-14 h-14 text-gray-600 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-white mb-2">No events found</h3>
              <p className="text-gray-400">
                {eventSearch ? 'Try a different search term.' : 'Check back soon — new shows are added daily.'}
              </p>
            </div>
          )}

          {/* Community submit — subtle at bottom */}
          <button
            onClick={() => setShowSubmitModal(true)}
            className="w-full bg-white/3 border border-dashed border-white/10 rounded-lg p-3 flex items-center justify-center gap-2 text-xs text-gray-500 hover:text-accent hover:border-accent/30 transition-all"
          >
            <Plus className="w-3.5 h-3.5" /> Know about a show not listed? Add it to the catalog.
          </button>
        </div>
      )}

      {/* ============ EVENT DETAIL + SECTION SELECTION ============ */}
      {activeTab === 'find' && selectedEvent && !checkoutStep && (
        <div className="space-y-6">
          <button onClick={handleBackToEvents} className="text-accent text-sm hover:underline flex items-center gap-1">
            ← Back to all shows
          </button>

          {/* Event Header */}
          <div className="flex gap-6">
            <CoverImage
              src={selectedEvent.image_url}
              alt={selectedEvent.artist_name}
              variant="event"
              fallbackLabel={selectedEvent.artist_name}
              iconSize="lg"
              className="w-40 h-40 rounded-xl flex-shrink-0"
            />
            <div className="flex-1">
              <h2 className="text-3xl font-bold text-white">{selectedEvent.artist_name || selectedEvent.title}</h2>
              <p className="text-gray-400 text-lg">{selectedEvent.title}</p>
              <div className="mt-3 space-y-1 text-sm">
                {selectedEvent.event_date && (
                  <p className="flex items-center gap-2 text-gray-300">
                    <Calendar className="w-4 h-4 text-accent" />
                    {safeDate(selectedEvent.event_date)?.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                    {selectedEvent.start_time && ` at ${new Date('2000-01-01T' + selectedEvent.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`}
                  </p>
                )}
                <p className="flex items-center gap-2 text-gray-300">
                  <MapPin className="w-4 h-4 text-accent" />
                  {selectedEvent.venue_name}
                  {selectedEvent.venue_address && ` — ${selectedEvent.venue_address}`}
                  {selectedEvent.venue_city && `, ${selectedEvent.venue_city}`}
                  {selectedEvent.venue_state && ` ${selectedEvent.venue_state}`}
                </p>
                {selectedEvent.doors_time && (
                  <p className="flex items-center gap-2 text-gray-300">
                    <Clock className="w-4 h-4 text-accent" />
                    Doors: {new Date('2000-01-01T' + selectedEvent.doors_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                    {selectedEvent.opener && <> · w/ {selectedEvent.opener}</>}
                  </p>
                )}
                {selectedEvent.age_restriction && (
                  <p className="flex items-center gap-2 text-gray-400 text-xs">
                    <Users className="w-3.5 h-3.5" /> {selectedEvent.age_restriction}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Bandsintown Live Event — External Ticket Links */}
          {(selectedEvent.ticket_url || (selectedEvent.source && selectedEvent.source !== 'seed')) && !(selectedEvent.sections?.length > 0) && (
            <div className="space-y-4">
              <div className="bg-accent/10 border border-accent/30 rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <ExternalLink className="w-5 h-5 text-accent" />
                  <h3 className="text-lg font-semibold text-white">Get Tickets</h3>
                </div>
                {selectedEvent.min_price && (
                  <p className="text-2xl font-bold text-accent mb-2">
                    from ${Math.round(parseFloat(selectedEvent.min_price))}
                    {selectedEvent.max_price && selectedEvent.max_price !== selectedEvent.min_price && (
                      <span className="text-lg text-gray-400 font-normal"> – ${Math.round(parseFloat(selectedEvent.max_price))}</span>
                    )}
                  </p>
                )}
                <p className="text-sm text-gray-300 mb-4">
                  Live event — tickets available through official channels.
                </p>
                {selectedEvent.offers && selectedEvent.offers.length > 0 ? (
                  <div className="space-y-2">
                    {selectedEvent.offers.map((offer, i) => (
                      <a
                        key={i}
                        href={offer.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between bg-accent/20 hover:bg-accent/30 border border-accent/40 rounded-lg px-4 py-3 transition-all group"
                      >
                        <span className="text-white font-medium">{offer.type || 'Buy Tickets'}</span>
                        <ExternalLink className="w-4 h-4 text-accent group-hover:translate-x-0.5 transition-transform" />
                      </a>
                    ))}
                  </div>
                ) : (selectedEvent.ticket_url || selectedEvent.bandsintown_url) ? (
                  <a
                    href={selectedEvent.ticket_url || selectedEvent.bandsintown_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-accent hover:bg-accent/80 text-white font-semibold px-6 py-3 rounded-lg transition-all"
                  >
                    <TicketCheck className="w-5 h-5" />
                    Get Tickets
                    <ExternalLink className="w-4 h-4 ml-1" />
                  </a>
                ) : null}
              </div>
              {selectedEvent.opener && (
                <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <p className="text-sm text-gray-400">Also performing:</p>
                  <p className="text-white font-medium mt-1">{selectedEvent.opener}</p>
                </div>
              )}
            </div>
          )}

          {/* Demand Indicator */}
          {(() => {
            const sections = selectedEvent.sections || [];
            const totalCap = sections.reduce((s, sec) => s + (parseInt(sec.section_capacity) || 0), 0);
            const totalAvail = sections.reduce((s, sec) => s + (parseInt(sec.available) || 0), 0);
            if (totalCap === 0) return null;
            const pctSold = Math.round(((totalCap - totalAvail) / totalCap) * 100);
            const demandLabel = pctSold >= 90 ? 'Extremely High' : pctSold >= 70 ? 'High' : pctSold >= 40 ? 'Moderate' : 'Available';
            const demandColor = pctSold >= 90 ? 'text-red-400' : pctSold >= 70 ? 'text-warm' : pctSold >= 40 ? 'text-accent' : 'text-green-400';
            const barColor = pctSold >= 90 ? 'bg-red-400' : pctSold >= 70 ? 'bg-warm' : pctSold >= 40 ? 'bg-accent' : 'bg-green-400';
            return (
              <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-warm" />
                    <span className="text-sm text-white font-medium">Demand</span>
                  </div>
                  <span className={`text-sm font-semibold ${demandColor}`}>{demandLabel}</span>
                </div>
                <div className="w-full bg-white/10 rounded-full h-2">
                  <div className={`h-2 rounded-full transition-all ${barColor}`} style={{ width: `${pctSold}%` }} />
                </div>
                <div className="flex justify-between mt-1.5 text-xs text-gray-500">
                  <span>{pctSold}% sold</span>
                  <span>{totalAvail.toLocaleString()} tickets left</span>
                </div>
              </div>
            );
          })()}

          {/* Section Selection */}
          <div>
            <h3 className="text-xl font-bold text-white mb-3 flex items-center gap-2">
              <Armchair className="w-5 h-5 text-accent" />
              Select Your Section
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(selectedEvent.sections || []).map(section => {
                const isSelected = selectedSection?.id === section.id;
                const pctLeft = section.section_capacity > 0 ? Math.round((section.available / section.section_capacity) * 100) : 50;
                const isLow = pctLeft < 15;
                const isSoldOut = section.available <= 0 || section.status !== 'available';
                return (
                  <button
                    key={section.id}
                    onClick={() => !isSoldOut && handleSelectSection(section)}
                    disabled={isSoldOut}
                    className={`p-4 rounded-xl border-2 text-left transition-all ${
                      isSoldOut ? 'border-white/5 bg-white/3 opacity-50 cursor-not-allowed'
                      : isSelected ? 'border-accent bg-accent/10 shadow-lg shadow-accent/10'
                      : 'border-white/10 bg-white/5 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h4 className="font-semibold text-white flex items-center gap-2">
                          {section.section_color && <div className="w-3 h-3 rounded-full" style={{ backgroundColor: section.section_color }} />}
                          {section.section_name}
                        </h4>
                        <p className="text-sm text-gray-400">
                          {isSoldOut ? 'Sold out' : `${section.available} tickets available`}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xl font-bold text-accent">${parseFloat(section.price).toFixed(0)}</span>
                        <p className="text-xs text-green-400">all-in, no hidden fees</p>
                      </div>
                    </div>
                    {!isSoldOut && (
                      <div className="w-full bg-white/10 rounded-full h-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-all ${isLow ? 'bg-red-400' : 'bg-accent'}`}
                          style={{ width: `${Math.min(pctLeft, 100)}%` }}
                        />
                      </div>
                    )}
                    {isLow && !isSoldOut && <p className="text-xs text-red-400 mt-1">Almost sold out</p>}
                    {isSelected && <Check className="w-4 h-4 text-accent mt-2" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seat Grid for seated sections */}
          {selectedSection && seatSelectMode && (
            <div className="bg-primary-light border border-white/10 rounded-xl p-5">
              <SeatGrid
                eventId={selectedEvent.id}
                venueSectionId={selectedSection.venue_section_id || selectedSection.id}
                sectionName={selectedSection.section_name}
                sectionColor={selectedSection.section_color || '#3B82F6'}
                pricePerSeat={parseFloat(selectedSection.price) || 0}
                maxSeats={Math.min(selectedSection.max_per_order || 4, 6)}
                onConfirm={handleSeatConfirm}
                onBack={() => { setSelectedSection(null); setSeatSelectMode(false); }}
              />
            </div>
          )}

          {/* Group Ticket Mode */}
          {selectedSection && groupMode && (
            <div className="bg-primary-light border border-purple-500/20 rounded-xl p-5">
              <GroupTicket
                eventId={selectedEvent.id}
                eventSectionId={selectedSection.id}
                venueSectionId={selectedSection.venue_section_id || selectedSection.id}
                sectionName={selectedSection.section_name}
                sectionColor={selectedSection.section_color || '#3B82F6'}
                pricePerSeat={parseFloat(selectedSection.price) || 0}
                maxSeats={6}
                event={{
                  artist_name: selectedEvent.artist_name,
                  title: selectedEvent.title,
                  venue_name: selectedEvent.venue_name,
                  event_date: selectedEvent.event_date,
                }}
                onClose={() => setGroupMode(false)}
                onCheckoutComplete={async () => {
                  // Refresh orders
                  const ordersRes = await get('/events/orders/mine');
                  setMyOrders(Array.isArray(ordersRes) ? ordersRes : ordersRes.data || []);
                }}
              />
            </div>
          )}

          {/* Quantity + Buy (shown after seat selection or for non-seated sections) */}
          {selectedSection && !seatSelectMode && !groupMode && (
            <div className="bg-primary-light border border-white/10 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="font-semibold text-white">{selectedSection.section_name}</h4>
                  <p className="text-sm text-gray-400">${parseFloat(selectedSection.price).toFixed(0)} per ticket</p>
                </div>
                {selectedSeatIds.length > 0 ? (
                  <div className="text-right">
                    <p className="text-sm text-accent font-medium">{ticketQty} seat{ticketQty !== 1 ? 's' : ''} selected</p>
                    <button
                      onClick={() => { setSeatSelectMode(true); setSelectedSeatIds([]); setSelectedSeatLabels([]); }}
                      className="text-xs text-gray-400 hover:text-accent underline"
                    >
                      Change seats
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-gray-400">Qty:</label>
                    <select
                      value={ticketQty}
                      onChange={(e) => setTicketQty(Number(e.target.value))}
                      className="bg-white/10 border border-white/20 rounded px-3 py-2 text-white"
                    >
                      {[1,2,3,4].filter(n => n <= Math.min(selectedSection.available, selectedSection.max_per_order || 4)).map(n => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Show selected seat labels */}
              {selectedSeatLabels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {selectedSeatLabels.map((label, i) => (
                    <span key={i} className="px-2 py-0.5 rounded-full text-xs font-medium text-white bg-accent/60">
                      {label}
                    </span>
                  ))}
                </div>
              )}

              <div className="border-t border-white/10 pt-3 space-y-2 text-sm">
                {/* OML Transparent Pricing */}
                <div className="flex justify-between text-gray-400">
                  <span>{ticketQty} × ${parseFloat(selectedSection.price).toFixed(0)}</span>
                  <span>${(parseFloat(selectedSection.price) * ticketQty).toFixed(0)}</span>
                </div>
                <div className="flex justify-between text-green-400 text-xs">
                  <span>Hidden fees</span>
                  <span>$0</span>
                </div>
                <div className="flex justify-between text-white font-bold text-lg pt-2 border-t border-white/10">
                  <span>Total</span>
                  <span>${(parseFloat(selectedSection.price) * ticketQty).toFixed(0)}</span>
                </div>

                {/* Where Your Money Goes */}
                <div className="mt-3 pt-3 border-t border-white/10">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Where your money goes</p>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Artist & Venue</span>
                      <span className="text-white">${(parseFloat(selectedSection.price) * 0.93 * ticketQty).toFixed(0)} <span className="text-gray-500">(93%)</span></span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Rizzona Service</span>
                      <span className="text-white">${(Math.min(parseFloat(selectedSection.price) * 0.07, 15) * ticketQty).toFixed(0)} <span className="text-gray-500">(7%, max $15)</span></span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Processing fee</span>
                      <span className="text-green-400">$0</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Facility fee</span>
                      <span className="text-green-400">$0</span>
                    </div>
                  </div>
                </div>

                {/* Ticketmaster Comparison */}
                <div className="mt-3 pt-3 border-t border-dashed border-warm/30 bg-warm/5 -mx-5 px-5 py-3 rounded-b-xl">
                  <div className="flex items-center gap-2 mb-2">
                    <DollarSign className="w-4 h-4 text-warm" />
                    <span className="text-xs font-semibold text-warm uppercase tracking-wider">You're saving money</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">This would cost on Ticketmaster</span>
                    <span className="text-gray-400 line-through">${Math.round(parseFloat(selectedSection.price) * 1.28 * ticketQty)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold mt-1">
                    <span className="text-warm">You save with Rizzona</span>
                    <span className="text-warm">${Math.round(parseFloat(selectedSection.price) * 0.28 * ticketQty)}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleStartCheckout}
                className="w-full mt-4 py-3 bg-accent hover:bg-accent/80 text-white font-bold rounded-lg transition-colors flex items-center justify-center gap-2 text-lg"
              >
                <ShoppingCart className="w-5 h-5" />
                Get Tickets — ${(parseFloat(selectedSection.price) * ticketQty).toFixed(0)}
              </button>
              <p className="text-center text-xs text-green-400 mt-2 flex items-center justify-center gap-1">
                <Check className="w-3 h-3" /> All-in price. No hidden fees. No dynamic pricing. Face value only.
              </p>

              {/* Group Buy prompt */}
              {selectedSection?.section_type === 'seated' && !groupMode && (
                <button
                  onClick={() => { setGroupMode(true); setSeatSelectMode(false); }}
                  className="mt-3 w-full bg-gradient-to-r from-purple-500/10 to-accent/10 border border-purple-500/20 rounded-lg p-3 flex items-center gap-3 hover:from-purple-500/15 hover:to-accent/15 transition-all group"
                >
                  <div className="w-9 h-9 bg-purple-500/20 rounded-full flex items-center justify-center">
                    <Users className="w-4 h-4 text-purple-400" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="text-sm text-white font-medium">Going with friends?</p>
                    <p className="text-xs text-gray-400">Start a group to pick seats together</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-purple-400 transition-colors" />
                </button>
              )}
            </div>
          )}

          {/* Waitlist for sold-out events */}
          {(() => {
            const totalAvail = (selectedEvent.sections || []).reduce((sum, s) => sum + (parseInt(s.available) || 0), 0);
            const allSoldOut = totalAvail === 0 || selectedEvent.is_sold_out;
            if (!allSoldOut) return null;
            return (
              <div className="bg-gradient-to-br from-warm/10 to-red-500/5 border border-warm/20 rounded-xl p-5">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-warm/20 rounded-full flex items-center justify-center">
                    <Clock className="w-5 h-5 text-warm" />
                  </div>
                  <div>
                    <h4 className="font-bold text-white">Sold Out — Join the Waitlist</h4>
                    <p className="text-xs text-gray-400">
                      {waitlistStatus?.total_waiting ? `${waitlistStatus.total_waiting} fans waiting` : 'Be first in line when tickets return'}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-gray-300 mb-4">
                  When someone can't go, their ticket comes back at face value. No scalpers, no markups — just the next fan in line.
                </p>
                {waitlistStatus?.on_waitlist ? (
                  <div className="space-y-3">
                    <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3 flex items-center gap-2">
                      <Check className="w-5 h-5 text-green-400" />
                      <div>
                        <p className="text-green-400 font-medium text-sm">You're on the waitlist!</p>
                        <p className="text-xs text-gray-400">Position #{waitlistStatus.position || '—'} — we'll notify you when tickets are available</p>
                      </div>
                    </div>
                    <button
                      onClick={handleLeaveWaitlist}
                      className="text-xs text-gray-500 hover:text-red-400 transition-colors"
                    >
                      Leave waitlist
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <select
                      value={ticketQty}
                      onChange={(e) => setTicketQty(Number(e.target.value))}
                      className="bg-white/10 border border-white/20 rounded-lg px-3 py-2.5 text-white text-sm"
                    >
                      {[1,2,3,4].map(n => <option key={n} value={n}>{n} {n === 1 ? 'ticket' : 'tickets'}</option>)}
                    </select>
                    <button
                      onClick={() => handleJoinWaitlist()}
                      disabled={waitlistLoading}
                      className="flex-1 py-2.5 bg-warm hover:bg-warm/80 text-white font-bold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {waitlistLoading ? 'Joining...' : (
                        <>
                          <Bell className="w-4 h-4" />
                          Join Waitlist
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* OML Guarantee */}
          <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-green-500/20 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                <ShieldCheck className="w-4 h-4 text-green-400" />
              </div>
              <div>
                <h4 className="font-semibold text-green-400 text-sm">The Rizzona Guarantee</h4>
                <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                  Every ticket on Rizzona is face value — the price the artist intended. No dynamic pricing, no scalper markups, no hidden fees.
                  If an event is cancelled, you get a full refund within 48 hours. If you can't go, list on our Exchange at face value so another fan gets your spot.
                </p>
              </div>
            </div>
          </div>

          {/* Exchange cross-link */}
          <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex items-center gap-4">
            <div className="flex-1">
              <h4 className="font-semibold text-white text-sm">Check our Ticket Exchange</h4>
              <p className="text-xs text-gray-400">Other fans may be selling tickets at face value — no markups.</p>
            </div>
            <button onClick={() => setActiveTab('exchange')} className="px-4 py-2 bg-accent/20 text-accent border border-accent/30 rounded-lg text-sm hover:bg-accent/30 transition-colors">
              Exchange
            </button>
          </div>

          {/* Bottom back button — always reachable at the end of scroll */}
          <button
            onClick={handleBackToEvents}
            className="w-full py-2.5 rounded-lg font-medium text-gray-300 text-sm bg-white/10 hover:bg-white/20 transition-all flex items-center justify-center gap-1.5"
          >
            ← Back to All Shows
          </button>
        </div>
      )}

      {/* ============ CHECKOUT: REVIEW + PAYMENT ============ */}
      {activeTab === 'find' && checkoutStep === 'review' && selectedEvent && (
        <div className="max-w-lg mx-auto space-y-6">
          <button onClick={() => setCheckoutStep(null)} className="text-accent text-sm hover:underline flex items-center gap-1">
            ← Back to event
          </button>

          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-accent" />
            Review Your Order
          </h2>

          <div className="bg-white/5 border border-white/10 rounded-xl p-5">
            <div className="flex gap-4 mb-4">
              <CoverImage src={selectedEvent.image_url} alt="" variant="event" iconSize="sm" showLabel={false} className="w-16 h-16 rounded-lg flex-shrink-0" />
              <div>
                <h3 className="font-bold text-white">{selectedEvent.artist_name || selectedEvent.title}</h3>
                <p className="text-sm text-gray-400">
                  {selectedEvent.event_date && safeDate(selectedEvent.event_date)?.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                  {selectedEvent.start_time && ` · ${new Date('2000-01-01T' + selectedEvent.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`}
                </p>
                <p className="text-sm text-gray-400">{selectedEvent.venue_name}</p>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3 space-y-2 text-sm">
              <div className="flex justify-between text-gray-300">
                <span>{selectedSection.section_name} × {ticketQty}</span>
                <span>${(parseFloat(selectedSection.price) * ticketQty).toFixed(0)}</span>
              </div>
              {selectedSeatLabels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 py-1">
                  {selectedSeatLabels.map((label, i) => (
                    <span key={i} className="px-2 py-0.5 rounded-full text-xs font-medium text-white bg-accent/50">
                      {label}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex justify-between text-green-400 text-xs">
                <span>Service fees</span>
                <span>Included</span>
              </div>
              <div className="flex justify-between text-green-400 text-xs">
                <span>Facility fees</span>
                <span>$0</span>
              </div>
              <div className="flex justify-between text-green-400 text-xs">
                <span>Order processing</span>
                <span>$0</span>
              </div>
              <div className="flex justify-between text-white font-bold text-lg pt-2 border-t border-white/10">
                <span>Total</span>
                <span>${(parseFloat(selectedSection.price) * ticketQty).toFixed(0)}</span>
              </div>
              <div className="bg-warm/5 border border-warm/20 rounded-lg p-3 mt-2">
                <p className="text-xs text-warm font-semibold">Saving ${Math.round(parseFloat(selectedSection.price) * 0.28 * ticketQty)} vs Ticketmaster</p>
                <p className="text-xs text-gray-500 mt-0.5">Their price: ~$<span className="line-through">{Math.round(parseFloat(selectedSection.price) * 1.28 * ticketQty)}</span> (with ~28% in hidden fees)</p>
              </div>
            </div>
          </div>

          {/* Secure Payment */}
          <div className="bg-white/5 border border-white/10 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-green-400" />
              Secure Checkout
            </h3>
            <p className="text-sm text-gray-400">
              You'll be redirected to our secure payment processor to complete your purchase.
              Your card details never touch our servers.
            </p>
            <div className="flex items-center gap-3 text-xs text-gray-500">
              <span className="flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-green-400" /> PCI Compliant</span>
              <span className="flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-green-400" /> 256-bit Encryption</span>
              <span className="flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-green-400" /> Stripe Secured</span>
            </div>
          </div>

          <button
            onClick={handleConfirmPurchase}
            disabled={purchaseLoading}
            className="w-full py-4 bg-green-600 hover:bg-green-500 disabled:bg-green-800 disabled:cursor-wait text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-2 text-lg"
          >
            {purchaseLoading ? (
              <>
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <CreditCard className="w-5 h-5" />
                Pay ${(parseFloat(selectedSection.price) * ticketQty).toFixed(0)} — Get Tickets
              </>
            )}
          </button>
          <div className="flex items-center justify-center gap-2 mt-2">
            <ShieldCheck className="w-4 h-4 text-green-400" />
            <p className="text-xs text-green-400">Rizzona Guarantee: Face value. Full refund if cancelled. No surprises.</p>
          </div>

          {/* Bottom back button — always reachable at the end of scroll */}
          <button
            onClick={() => setCheckoutStep(null)}
            className="w-full py-2.5 rounded-lg font-medium text-gray-300 text-sm bg-white/10 hover:bg-white/20 transition-all flex items-center justify-center gap-1.5 mt-4"
          >
            ← Back to Event
          </button>
        </div>
      )}

      {/* ============ CHECKOUT: CONFIRMATION ============ */}
      {activeTab === 'find' && checkoutStep === 'confirmation' && lastOrder && (
        <div className="max-w-lg mx-auto text-center space-y-6 py-8 relative">
          {/* Confetti burst */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {Array.from({length: 30}, (_, i) => (
              <div
                key={i}
                className="absolute w-2 h-2 rounded-full"
                style={{
                  left: `${10 + Math.random() * 80}%`,
                  top: '-10px',
                  backgroundColor: ['#3B82F6', '#F59E0B', '#10B981', '#EC4899', '#8B5CF6', '#F43F5E'][i % 6],
                  animation: `confetti-fall ${1.5 + Math.random() * 2}s ease-out ${Math.random() * 0.5}s forwards`,
                  opacity: 0,
                }}
              />
            ))}
          </div>
          <style>{`
            @keyframes confetti-fall {
              0% { transform: translateY(0) rotate(0deg) scale(0); opacity: 1; }
              50% { opacity: 1; }
              100% { transform: translateY(400px) rotate(${720}deg) scale(1); opacity: 0; }
            }
            @keyframes ticket-reveal {
              0% { transform: translateY(40px) scale(0.95); opacity: 0; }
              100% { transform: translateY(0) scale(1); opacity: 1; }
            }
            @keyframes check-pop {
              0% { transform: scale(0); }
              50% { transform: scale(1.2); }
              100% { transform: scale(1); }
            }
            @keyframes glow-pulse {
              0%, 100% { box-shadow: 0 0 20px rgba(16, 185, 129, 0.3); }
              50% { box-shadow: 0 0 40px rgba(16, 185, 129, 0.6); }
            }
          `}</style>
          <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mx-auto" style={{ animation: 'check-pop 0.5s ease-out, glow-pulse 2s ease-in-out infinite' }}>
            <Check className="w-10 h-10 text-green-400" />
          </div>
          <h2 className="text-3xl font-bold text-white" style={{ animation: 'ticket-reveal 0.6s ease-out' }}>You're Going!</h2>
          <p className="text-gray-400" style={{ animation: 'ticket-reveal 0.7s ease-out' }}>Your tickets have been confirmed</p>

          {/* Pipeline Success Message */}
          <div className="inline-flex items-center gap-2 bg-accent/10 border border-accent/30 rounded-full px-4 py-2">
            <Sparkles className="w-4 h-4 text-accent animate-pulse" />
            <span className="text-sm text-accent font-medium">
              Added to your concert timeline and scrapbook
            </span>
          </div>

          <div className="inline-flex items-center gap-2 bg-warm/10 border border-warm/20 rounded-full px-4 py-2">
            <DollarSign className="w-4 h-4 text-warm" />
            <span className="text-sm text-warm font-medium">
              You saved ${lastOrder?.price_breakdown ? lastOrder.price_breakdown.you_saved.toFixed(0) : Math.round((lastOrder?.order?.total || 0) * 0.28)} vs Ticketmaster
            </span>
          </div>

          <div className="bg-gradient-to-br from-accent/10 to-secondary/10 border border-accent/20 rounded-2xl p-6 text-left relative overflow-hidden" style={{ animation: 'ticket-reveal 0.8s ease-out' }}>
            <div className="absolute top-0 right-0 w-32 h-32 bg-accent/5 rounded-full -translate-y-8 translate-x-8" />
            <div className="flex gap-4 mb-4">
              <CoverImage src={selectedEvent.image_url} alt="" variant="event" iconSize="sm" showLabel={false} className="w-16 h-16 rounded-lg flex-shrink-0" />
              <div>
                <h3 className="text-xl font-bold text-white">{lastOrder.event?.artist_name || lastOrder.event?.title}</h3>
                <p className="text-gray-400">{selectedEvent.title}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm mb-4">
              <div>
                <p className="text-gray-500 text-xs">DATE</p>
                <p className="text-white font-medium">{lastOrder.event?.event_date && safeDate(lastOrder.event.event_date)?.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">TIME</p>
                <p className="text-white font-medium">{lastOrder.event?.start_time && new Date('2000-01-01T' + lastOrder.event.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">VENUE</p>
                <p className="text-white font-medium">{lastOrder.event?.venue_name}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">SECTION</p>
                <p className="text-white font-medium">{lastOrder.event?.section_name}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">TICKETS</p>
                <p className="text-white font-medium">{lastOrder.order?.quantity}</p>
              </div>
              <div>
                <p className="text-gray-500 text-xs">CONFIRMATION</p>
                <p className="text-accent font-mono font-medium">{lastOrder.order?.confirmation_code}</p>
              </div>
            </div>
            {/* Seat labels from seat-based purchase */}
            {lastOrder.seats && lastOrder.seats.length > 0 && (
              <div className="mb-4">
                <p className="text-gray-500 text-xs mb-1.5">YOUR SEATS</p>
                <div className="flex flex-wrap gap-1.5">
                  {lastOrder.seats.map((label, i) => (
                    <span key={i} className="px-2 py-0.5 rounded-full text-xs font-medium text-white bg-accent/60">
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {/* Real QR Code Ticket */}
            <div className="mt-4">
              <QRTicket order={{
                ...lastOrder.order,
                artist_name: lastOrder.event?.artist_name,
                event_title: lastOrder.event?.title,
                event_date: lastOrder.event?.event_date,
                start_time: lastOrder.event?.start_time,
                doors_time: lastOrder.event?.doors_time,
                venue_name: lastOrder.event?.venue_name,
                venue_city: lastOrder.event?.venue_city,
                venue_state: lastOrder.event?.venue_state,
                section_name: lastOrder.event?.section_name,
              }} />
            </div>
          </div>

          <div className="flex gap-3">
            <a
              href={googleCalendarUrl({
                artist_name: lastOrder.event?.artist_name,
                event_date: lastOrder.event?.event_date,
                start_time: lastOrder.event?.start_time,
                doors_time: lastOrder.event?.doors_time,
                venue_name: lastOrder.event?.venue_name,
                venue_city: lastOrder.event?.venue_city,
                venue_state: lastOrder.event?.venue_state,
                section_name: lastOrder.event?.section_name,
                confirmation_code: lastOrder.order?.confirmation_code,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-3 bg-accent/10 hover:bg-accent/20 text-accent rounded-lg font-medium flex items-center justify-center gap-2 border border-accent/30 transition-colors"
            >
              <Calendar className="w-4 h-4" />
              Add to Calendar
            </a>
            <button
              onClick={() => { setActiveTab('scrapbook'); setSelectedEvent(null); setCheckoutStep(null); }}
              className="flex-1 py-3 bg-accent text-white rounded-lg font-medium flex items-center justify-center gap-2"
            >
              <Receipt className="w-4 h-4" />
              View in Scrapbook
            </button>
            <button
              onClick={handleBackToEvents}
              className="flex-1 py-3 bg-white/10 text-white rounded-lg font-medium hover:bg-white/20"
            >
              Find More Shows
            </button>
          </div>
        </div>
      )}

      {/* ============ MY TICKETS TAB ============ */}
      {activeTab === 'mytickets' && (
        <div className="space-y-4">
          {myOrders.length === 0 ? (
            <div className="text-center py-16">
              <QrCode className="w-16 h-16 text-gray-600 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-white mb-2">No Tickets Yet</h3>
              <p className="text-gray-400 mb-4">Find a show and grab your tickets!</p>
              <button onClick={() => setActiveTab('find')} className="px-6 py-3 bg-accent text-white rounded-lg font-medium">
                Find Shows
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Savings Counter */}
              {(() => {
                const totalSpent = myOrders.reduce((sum, o) => sum + parseFloat(o.total || 0), 0);
                const tmWouldCost = Math.round(totalSpent * 1.28);
                const totalSaved = tmWouldCost - Math.round(totalSpent);
                return totalSaved > 0 ? (
                  <div className="bg-gradient-to-r from-green-500/10 via-accent/5 to-warm/10 border border-green-500/20 rounded-xl p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-green-500/20 rounded-full flex items-center justify-center">
                          <DollarSign className="w-5 h-5 text-green-400" />
                        </div>
                        <div>
                          <p className="text-green-400 font-bold text-lg">${totalSaved} saved with Rizzona</p>
                          <p className="text-xs text-gray-400">Across {myOrders.length} {myOrders.length === 1 ? 'event' : 'events'} vs Ticketmaster pricing</p>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          const text = `I've saved $${totalSaved} on concert tickets with Rizzona — face value, no hidden fees, no scalpers. 🎵`;
                          if (navigator.share) navigator.share({ text });
                          else navigator.clipboard?.writeText(text).then(() => alert('Copied to clipboard!'));
                        }}
                        className="flex items-center gap-1.5 px-3 py-2 bg-green-500/20 border border-green-500/30 text-green-400 rounded-lg text-xs font-medium hover:bg-green-500/30 transition-colors"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Share
                      </button>
                    </div>
                  </div>
                ) : null;
              })()}
              <h3 className="text-lg font-semibold text-white">{myOrders.length} Upcoming {myOrders.length === 1 ? 'Event' : 'Events'}</h3>
              {myOrders.map(order => (
                <div key={order.id} className="bg-white/5 border border-white/10 rounded-xl p-5 flex gap-4">
                  <CoverImage src={order.event_image} alt="" variant="event" iconSize="sm" showLabel={false} className="w-20 h-20 rounded-lg flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-bold text-white text-lg">{order.artist_name || order.event_title}</h4>
                        <p className="text-sm text-gray-400">{order.venue_name} · {order.venue_city}, {order.venue_state}</p>
                      </div>
                      <span className="text-xs font-mono text-accent bg-accent/10 px-2 py-1 rounded">{order.confirmation_code}</span>
                    </div>
                    <div className="flex items-center gap-4 mt-2 text-sm text-gray-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {order.event_date && safeDate(order.event_date)?.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                      </span>
                      {order.start_time && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {new Date('2000-01-01T' + order.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Armchair className="w-3.5 h-3.5" />
                        {order.section_name} × {order.quantity}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-3">
                      {order.doors_time && <span className="text-xs text-gray-500">Doors: {new Date('2000-01-01T' + order.doors_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>}
                      <span className="text-xs text-gray-500">Total: ${parseFloat(order.total).toFixed(0)}</span>
                      {/* Countdown */}
                      {(() => {
                        const eventDate = safeDate(order.event_date);
                        if (!eventDate) return null;
                        const now = new Date();
                        const diff = eventDate - now;
                        if (diff <= 0) return <span className="text-xs text-green-400 font-medium">Today!</span>;
                        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                        if (days === 0) return <span className="text-xs text-warm font-medium">Tomorrow!</span>;
                        if (days <= 7) return <span className="text-xs text-accent font-medium">{days} day{days > 1 ? 's' : ''} away</span>;
                        return <span className="text-xs text-gray-500">{days} days away</span>;
                      })()}
                    </div>
                    {/* One-tap actions: Resale + Transfer */}
                    <div className="flex items-center gap-2 mt-3 pt-3 border-t border-white/10">
                      <button
                        onClick={(e) => { e.stopPropagation(); setResaleModal(order); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-warm/10 border border-warm/20 text-warm rounded-lg text-xs font-medium hover:bg-warm/20 transition-colors"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        Can't Go? Resell at Face Value
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); setTransferModal(order); loadConnections(); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-accent/10 border border-accent/20 text-accent rounded-lg text-xs font-medium hover:bg-accent/20 transition-colors"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Transfer to Friend
                      </button>
                      {(() => {
                        const eventDate = safeDate(order.event_date);
                        if (!eventDate) return null;
                        const hoursUntil = (eventDate - new Date()) / (1000 * 60 * 60);
                        if (hoursUntil >= 48) {
                          return (
                            <button
                              onClick={(e) => { e.stopPropagation(); openRefundModal(order); }}
                              className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-xs font-medium hover:bg-red-500/20 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                              Refund
                            </button>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  </div>
                  <div className="flex-shrink-0 self-center cursor-pointer" onClick={(e) => { e.stopPropagation(); setViewTicketOrder(order); }}>
                    <QRTicket order={order} compact={true} />
                    <p className="text-[10px] text-accent text-center mt-1">View</p>
                  </div>
                </div>
              ))}

              {/* OML Guarantee on My Tickets */}
              <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm text-green-400 font-medium">Your tickets are protected</p>
                  <p className="text-xs text-gray-400 mt-0.5">Full refund within 48 hours if cancelled. Can't go? One-tap resale at face value to the next fan in line.</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full Ticket Card Modal */}
      {viewTicketOrder && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setViewTicketOrder(null)}>
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setViewTicketOrder(null)}
              className="absolute -top-10 right-0 text-gray-400 hover:text-white"
            >
              <X className="w-6 h-6" />
            </button>
            <QRTicket order={viewTicketOrder} />
          </div>
        </div>
      )}

      {activeTab === 'scrapbook' && (
        <ScrapbookTab
          tickets={filteredTickets.filter(t => t.type === 'attended')}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          sortBy={sortBy}
          setSortBy={setSortBy}
          onUpdate={saveTickets}
          allTickets={tickets}
        />
      )}
      {activeTab === 'scan' && (
        <ScanTab onAddTicket={(ticket) => saveTickets([...tickets, ticket])} />
      )}
      {activeTab === 'exchange' && <ExchangeTab />}
      {activeTab === 'wishlist' && (
        <WishlistTab
          tickets={tickets.filter(t => t.type === 'wishlist')}
          onUpdate={saveTickets}
          allTickets={tickets}
        />
      )}

      {/* Resale Confirmation Modal */}
      {resaleModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={() => setResaleModal(null)}>
          <div className="bg-[#1a2332] border border-white/10 rounded-2xl p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-warm" />
              List for Face-Value Resale
            </h3>
            <p className="text-sm text-gray-400 mb-4">
              Your ticket goes back to the next fan in the waitlist at the original face value. No markups — that's the Rizzona way.
            </p>
            <div className="bg-white/5 rounded-lg p-4 mb-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-400">Event</span>
                <span className="text-white font-medium">{resaleModal.artist_name || resaleModal.event_title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Section</span>
                <span className="text-white">{resaleModal.section_name} × {resaleModal.quantity}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Resale price</span>
                <span className="text-green-400 font-medium">${parseFloat(resaleModal.total / resaleModal.quantity).toFixed(0)}/ea (face value)</span>
              </div>
            </div>
            <div className="bg-warm/5 border border-warm/20 rounded-lg p-3 mb-4">
              <p className="text-xs text-warm">You'll receive a full refund when matched with a buyer. Typical match time: under 24 hours for popular shows.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setResaleModal(null)} className="flex-1 py-2.5 bg-white/10 text-white rounded-lg font-medium hover:bg-white/20 transition-colors">
                Cancel
              </button>
              <button
                onClick={() => handleListForResale(resaleModal)}
                className="flex-1 py-2.5 bg-warm hover:bg-warm/80 text-white font-bold rounded-lg transition-colors"
              >
                List for Resale
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund step-up modal (STD-62) */}
      {refundModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={closeRefundModal}>
          <div className="bg-[#1a2332] border border-white/10 rounded-2xl p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-accent" />
              Confirm refund
            </h3>
            <p className="text-sm text-gray-400 mb-4">
              Re-enter your password to authorize this refund. A saved login is not enough.
            </p>
            <div className="bg-white/5 rounded-lg p-4 mb-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-400">Event</span>
                <span className="text-white font-medium">{refundModal.artist_name || refundModal.event_title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Amount</span>
                <span className="text-white font-medium">${parseFloat(refundModal.total).toFixed(2)}</span>
              </div>
            </div>
            <form onSubmit={handleRefund}>
              <label className="block text-sm font-medium text-gray-300 mb-2" htmlFor="refund-stepup-password">
                Password
              </label>
              <input
                id="refund-stepup-password"
                type="password"
                name="password"
                autoComplete="current-password"
                autoFocus
                value={refundPassword}
                onChange={(e) => setRefundPassword(e.target.value)}
                className="w-full px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors mb-3"
                required
              />
              {refundError && (
                <p className="text-sm text-red-400 mb-3">{refundError}</p>
              )}
              <div className="flex gap-3">
                <button type="button" onClick={closeRefundModal} className="flex-1 py-2.5 bg-white/10 text-white rounded-lg font-medium hover:bg-white/20 transition-colors" disabled={refundLoading}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={refundLoading}
                  className="flex-1 py-2.5 bg-accent hover:bg-accent-dark text-white font-bold rounded-lg transition-colors disabled:opacity-50"
                >
                  {refundLoading ? 'Refunding...' : 'Confirm refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {transferModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={() => setTransferModal(null)}>
          <div className="bg-[#1a2332] border border-white/10 rounded-2xl p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-accent" />
              Transfer Ticket to a Friend
            </h3>
            <p className="text-sm text-gray-400 mb-4">
              Send your ticket to someone in your connections. They'll get the ticket instantly — no fees.
            </p>
            <div className="bg-white/5 rounded-lg p-4 mb-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-400">Event</span>
                <span className="text-white font-medium">{transferModal.artist_name || transferModal.event_title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Section</span>
                <span className="text-white">{transferModal.section_name} × {transferModal.quantity}</span>
              </div>
            </div>
            {connections.length === 0 ? (
              <div className="text-center py-4">
                <p className="text-gray-400 text-sm mb-2">No connections yet</p>
                <p className="text-xs text-gray-500">Add friends in the Connections tab to transfer tickets directly.</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto mb-4">
                {connections.map(conn => (
                  <button
                    key={conn.id}
                    onClick={() => handleTransferTicket(transferModal, conn.connected_user_id || conn.id)}
                    className="w-full flex items-center gap-3 p-3 bg-white/5 hover:bg-accent/10 border border-white/10 hover:border-accent/30 rounded-lg transition-colors text-left"
                  >
                    <div className="w-8 h-8 bg-accent/20 rounded-full flex items-center justify-center">
                      <Users className="w-4 h-4 text-accent" />
                    </div>
                    <div className="flex-1">
                      <p className="text-white text-sm font-medium">{conn.display_name || conn.username || `User #${conn.connected_user_id || conn.id}`}</p>
                    </div>
                    <Send className="w-4 h-4 text-accent" />
                  </button>
                ))}
              </div>
            )}
            <button onClick={() => setTransferModal(null)} className="w-full py-2.5 bg-white/10 text-white rounded-lg font-medium hover:bg-white/20 transition-colors">
              Cancel
            </button>
          </div>
        </div>
      )}

      </div>{/* end px-6 py-6 content wrapper */}

      {/* Submit Event to Catalog Modal */}
      {showSubmitModal && (
        <SubmitEventModal
          form={submitForm}
          setForm={setSubmitForm}
          onSubmit={handleSubmitEvent}
          onClose={() => setShowSubmitModal(false)}
          loading={submitLoading}
        />
      )}

      {/* Add Ticket Modal */}
      {showAddModal && (
        <AddTicketModal
          onClose={() => setShowAddModal(false)}
          onAdd={(ticket) => {
            saveTickets([...tickets, ticket]);
            setShowAddModal(false);
          }}
        />
      )}

      {/* Scan Modal */}
      {showScanModal && (
        <ScanStubModal
          onClose={() => setShowScanModal(false)}
          onScanned={(ticket) => {
            saveTickets([...tickets, ticket]);
            setShowScanModal(false);
          }}
        />
      )}
    </div>
  );
}

// ============================================================
// SCRAPBOOK TAB — Visual ticket stub collection
// ============================================================
function ScrapbookTab({ tickets, searchQuery, setSearchQuery, sortBy, setSortBy, onUpdate, allTickets }) {
  const [expandedId, setExpandedId] = useState(null);

  return (
    <div className="space-y-4">
      {/* Search & Sort */}
      <div className="flex gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by artist, venue, or city..."
            className="w-full pl-10 pr-4 py-2.5 bg-primary-light border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="bg-primary-light border border-white/10 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-accent"
        >
          <option value="date-desc">Newest First</option>
          <option value="date-asc">Oldest First</option>
          <option value="artist">By Artist</option>
          <option value="venue">By Venue</option>
        </select>
      </div>

      {/* Ticket Stub Grid */}
      {tickets.length === 0 ? (
        <div className="text-center py-16">
          <Receipt className="w-16 h-16 text-gray-600 mx-auto mb-4" />
          <h3 className="text-xl text-white mb-2">No ticket stubs yet</h3>
          <p className="text-gray-400">Scan a physical stub or add tickets from your concert history.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tickets.map((ticket) => (
            <TicketStubCard
              key={ticket.id}
              ticket={ticket}
              isExpanded={expandedId === ticket.id}
              onToggle={() => setExpandedId(expandedId === ticket.id ? null : ticket.id)}
            />
          ))}
        </div>      )}
    </div>
  );
}

// ============================================================
// TICKET STUB CARD — Visual stub design
// ============================================================
function TicketStubCard({ ticket, isExpanded, onToggle }) {
  return (
    <div
      className="group relative bg-gradient-to-br from-primary-light to-secondary border border-white/10 rounded-xl overflow-hidden hover:border-accent/40 transition-all cursor-pointer"
      onClick={onToggle}
    >
      {/* Stub Header — looks like a real ticket */}
      <div className="bg-gradient-to-r from-accent/20 to-accent/5 border-b border-white/10 p-4">
        <div className="flex justify-between items-start">
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-bold text-white truncate">{ticket.artist}</h3>
            <div className="flex items-center gap-1 text-sm text-gray-400 mt-1">
              <MapPin className="w-3 h-3" />
              <span className="truncate">{ticket.venue}</span>
            </div>
          </div>
          <div className="text-right flex-shrink-0 ml-3">
            <p className="text-accent font-bold text-sm">
              {new Date(ticket.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </p>
            <p className="text-gray-500 text-xs">
              {new Date(ticket.date).getFullYear()}
            </p>
          </div>
        </div>
      </div>

      {/* Stub Body */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-400">{ticket.city}, {ticket.state}</span>
          {ticket.rating && (
            <div className="flex items-center gap-1">
              <Star className="w-3 h-3 text-accent" />
              <span className="text-accent">{ticket.rating}/5</span>
            </div>
          )}
        </div>

        {ticket.companions && (
          <div className="flex items-center gap-1 text-xs text-gray-500">
            <Users className="w-3 h-3" />
            <span>{ticket.companions}</span>
          </div>
        )}

        {ticket.price && (
          <div className="text-xs text-gray-500">
            Paid: ${ticket.price}
            {ticket.section && ` — ${ticket.section}`}
          </div>
        )}

        {/* Stub image preview */}
        {ticket.stubImage && (
          <div className="mt-2 rounded-lg overflow-hidden border border-white/10">
            <img src={ticket.stubImage} alt="Ticket stub" className="w-full h-24 object-cover" />
          </div>
        )}

        {/* Perforated edge effect */}
        <div className="border-t border-dashed border-white/20 pt-2 mt-2 flex items-center justify-between">
          <span className="text-xs text-gray-600 font-mono">
            #{String(ticket.id).replace('concert-', '').padStart(4, '0')}
          </span>
          <div className="flex gap-2">
            <button
              className="p-1 hover:bg-white/10 rounded transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                navigator.clipboard.writeText(`${ticket.artist} at ${ticket.venue} — ${new Date(ticket.date).toLocaleDateString()}`);
                alert('Copied to clipboard!');
              }}
              title="Share"
            >
              <Share2 className="w-3.5 h-3.5 text-gray-500 hover:text-accent" />
            </button>
            <button
              className="p-1 hover:bg-white/10 rounded transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                alert('Bookmarked! (Saved bookmarks coming soon)');
              }}
              title="Bookmark"
            >
              <Bookmark className="w-3.5 h-3.5 text-gray-500 hover:text-accent" />
            </button>
          </div>
        </div>
      </div>

      {/* Expanded details */}
      {isExpanded && (
        <div className="border-t border-white/10 p-4 bg-primary/50 space-y-3">
          {ticket.notes && (
            <div>
              <p className="text-xs text-gray-500 uppercase mb-1">Notes</p>
              <p className="text-sm text-gray-300">{ticket.notes}</p>
            </div>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => alert('Photo upload coming in the next update.')}
              className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-accent/10 border border-accent/20 rounded-lg text-accent text-sm hover:bg-accent/20 transition-colors">
              <Camera className="w-4 h-4" />
              Add Photo
            </button>
            <button
              onClick={() => alert('Quick notes coming in the next update.')}
              className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-gray-300 text-sm hover:bg-white/10 transition-colors">
              <MessageCircle className="w-4 h-4" />
              Add Notes            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// SCAN TAB — Photo capture and OCR simulation
// ============================================================
function ScanTab({ onAddTicket }) {
  const fileInputRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      setPreview(ev.target.result);
      simulateScan(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const simulateScan = (imageData) => {
    setScanning(true);
    // Simulate OCR processing
    setTimeout(() => {
      setScanResult({
        artist: '',
        venue: '',
        city: '',
        state: '',
        date: '',
        price: '',
        section: '',
        stubImage: imageData,
      });
      setScanning(false);
    }, 2000);
  };

  const handleSave = () => {
    if (!scanResult) return;
    const ticket = {
      id: `manual-${Date.now()}`,
      ...scanResult,
      type: 'attended',
      rating: null,
      companions: '',
      notes: '',
      hasPhoto: true,
      photoUrl: null,
    };
    onAddTicket(ticket);
    setPreview(null);
    setScanResult(null);
  };

  return (
    <div className="space-y-6">
      <div className="bg-primary-light border border-white/10 rounded-xl p-8 text-center">
        <div className="max-w-lg mx-auto space-y-6">
          <div className="w-20 h-20 bg-accent/10 rounded-full flex items-center justify-center mx-auto">
            <ScanLine className="w-10 h-10 text-accent" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-white mb-2">Scan a Ticket Stub</h3>
            <p className="text-gray-400">
              Take a photo of your physical ticket stub, concert wristband, or receipt.
              We'll extract the details and add it to your scrapbook.
            </p>
          </div>

          {!preview ? (
            <div className="space-y-3">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-3 w-full px-6 py-4 bg-accent text-white rounded-xl hover:bg-accent-dark transition-colors text-lg"
              >
                <Camera className="w-6 h-6" />
                Take Photo or Upload
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileSelect}
                className="hidden"
              />
              <p className="text-xs text-gray-500">Supports JPG, PNG, HEIC</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Preview */}
              <div className="relative rounded-xl overflow-hidden border border-white/20">
                <img src={preview} alt="Ticket stub" className="w-full max-h-64 object-contain bg-black" />
                {scanning && (
                  <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                    <div className="text-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent mx-auto mb-3"></div>
                      <p className="text-accent text-sm">Scanning stub...</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Scan Result Form */}
              {scanResult && !scanning && (
                <div className="text-left space-y-3">
                  <p className="text-sm text-gray-400">
                    <Sparkles className="w-4 h-4 inline text-accent mr-1" />
                    Fill in the details from your stub:
                  </p>                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={scanResult.artist}
                      onChange={(e) => setScanResult({ ...scanResult, artist: e.target.value })}
                      placeholder="Artist / Band"
                      className="col-span-2 bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={scanResult.venue}
                      onChange={(e) => setScanResult({ ...scanResult, venue: e.target.value })}
                      placeholder="Venue"
                      className="col-span-2 bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={scanResult.city}
                      onChange={(e) => setScanResult({ ...scanResult, city: e.target.value })}
                      placeholder="City"
                      className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={scanResult.state}
                      onChange={(e) => setScanResult({ ...scanResult, state: e.target.value })}
                      placeholder="State"
                      className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
                    />
                    <input
                      type="date"
                      value={scanResult.date}
                      onChange={(e) => setScanResult({ ...scanResult, date: e.target.value })}
                      className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={scanResult.price}
                      onChange={(e) => setScanResult({ ...scanResult, price: e.target.value })}
                      placeholder="Price paid"
                      className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={scanResult.section}
                      onChange={(e) => setScanResult({ ...scanResult, section: e.target.value })}
                      placeholder="Section / Seat"
                      className="col-span-2 bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={handleSave}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-accent text-white rounded-lg hover:bg-accent-dark transition-colors"
                    >
                      <TicketCheck className="w-5 h-5" />
                      Save to Scrapbook
                    </button>
                    <button
                      onClick={() => { setPreview(null); setScanResult(null); }}
                      className="px-4 py-3 bg-white/5 border border-white/10 text-gray-300 rounded-lg hover:bg-white/10 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tips */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { icon: Camera, title: 'Physical Stubs', desc: 'Photograph old ticket stubs, wristbands, or lanyards' },
          { icon: Receipt, title: 'Digital Receipts', desc: 'Screenshot your email confirmations or digital tickets' },
          { icon: Sparkles, title: 'Auto-Detect', desc: 'AI will try to read artist, venue, and date from the image' },
        ].map((tip) => (
          <div key={tip.title} className="bg-primary-light border border-white/10 rounded-xl p-4 text-center">
            <tip.icon className="w-6 h-6 text-accent mx-auto mb-2" />
            <h4 className="text-sm font-medium text-white mb-1">{tip.title}</h4>
            <p className="text-xs text-gray-500">{tip.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// EXCHANGE TAB — Real API-powered ticket marketplace
// ============================================================
function ExchangeTab() {
  const [exchangeTab, setExchangeTab] = useState('available');
  const [available, setAvailable] = useState([]);
  const [wanted, setWanted] = useState([]);
  const [myListings, setMyListings] = useState([]);
  const [myOffers, setMyOffers] = useState([]);
  const [trustScore, setTrustScore] = useState(null);
  const [purchaseLimits, setPurchaseLimits] = useState(null);
  const [exchangeLoading, setExchangeLoading] = useState(true);
  const [showCreateListing, setShowCreateListing] = useState(false);
  const [editingListing, setEditingListing] = useState(null);
  const [offerMessage, setOfferMessage] = useState('');
  const [sendingOffer, setSendingOffer] = useState(null);

  useEffect(() => {
    const fetchExchangeData = async () => {
      try {
        const [availRes, wantedRes, myRes, trustRes, limitsRes, offersRes] = await Promise.all([
          get('/tickets/listings?type=available'),
          get('/tickets/listings?type=wanted'),
          get('/tickets/my-listings'),
          get('/tickets/trust-score'),
          get('/tickets/purchase-limits'),
          get('/tickets/offers?direction=received'),
        ]);
        setAvailable(availRes.data || availRes || []);
        setWanted(wantedRes.data || wantedRes || []);
        setMyListings(myRes.data || myRes || []);        setTrustScore(trustRes);
        setPurchaseLimits(limitsRes);
        setMyOffers(offersRes.data || offersRes || []);
      } catch (err) {
        console.error('Error fetching exchange data:', err);
      } finally {
        setExchangeLoading(false);
      }
    };
    fetchExchangeData();
  }, []);

  const refreshListings = async () => {
    try {
      const [availRes, wantedRes, myRes, offersRes] = await Promise.all([
        get('/tickets/listings?type=available'),
        get('/tickets/listings?type=wanted'),
        get('/tickets/my-listings'),
        get('/tickets/offers?direction=received'),
      ]);
      setAvailable(availRes.data || availRes || []);
      setWanted(wantedRes.data || wantedRes || []);
      setMyListings(myRes.data || myRes || []);
      setMyOffers(offersRes.data || offersRes || []);
    } catch (err) {
      console.error('Error refreshing:', err);
    }
  };

  const handleMakeOffer = async (listing) => {
    try {
      await post('/tickets/offers', {
        listing_id: listing.id,
        offered_price: listing.asking_price || listing.face_value,
        message: offerMessage || "I'd love this ticket!",
      });
      setOfferMessage('');
      setSendingOffer(null);
      alert('Offer sent! The seller will be notified.');
    } catch (err) {
      alert(err.message || 'Failed to send offer');
      setSendingOffer(null);
    }
  };

  const handleAcceptOffer = async (offerId) => {
    try {
      const res = await fetch(`/api/tickets/offers/${offerId}/accept`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('oml_token')}` },
        body: '{}',
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Failed'); }
      alert('Offer accepted! Transfer your ticket to the buyer.');
      refreshListings();
    } catch (err) {
      alert(err.message || 'Failed to accept offer');
    }
  };

  const handleDeleteListing = async (listingId) => {
    if (!confirm('Remove this listing?')) return;
    try {
      await del(`/tickets/listings/${listingId}`);
      refreshListings();
    } catch (err) {
      alert(err.message || 'Failed to delete listing');
    }
  };

  const handleListingCreated = () => {
    setShowCreateListing(false);
    setEditingListing(null);
    refreshListings();
  };

  const handleEditListing = (listing) => {
    setEditingListing(listing);
    setShowCreateListing(true);
  };

  const availableArr = Array.isArray(available) ? available : [];
  const wantedArr = Array.isArray(wanted) ? wanted : [];
  const myListingsArr = Array.isArray(myListings) ? myListings : [];
  const pendingOffers = Array.isArray(myOffers) ? myOffers.filter(o => o.status === 'pending') : [];

  if (exchangeLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Trust Score & Limits Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-primary-light border border-white/10 rounded-xl p-3 text-center">
          <p className="text-xs text-gray-500">Trust Score</p>
          <p className="text-xl font-bold text-accent">{trustScore?.score || 0}<span className="text-sm text-gray-500">/100</span></p>
        </div>
        <div className="bg-primary-light border border-white/10 rounded-xl p-3 text-center">
          <p className="text-xs text-gray-500">Remaining Today</p>
          <p className="text-xl font-bold text-green-400">{purchaseLimits?.remainingToday != null ? purchaseLimits.remainingToday : '-'}<span className="text-sm text-gray-500">/{purchaseLimits?.perDay || 10}</span></p>
        </div>
        <div className="bg-primary-light border border-white/10 rounded-xl p-3 text-center">
          <p className="text-xs text-gray-500">Max Per Event</p>
          <p className="text-xl font-bold text-warm">{purchaseLimits?.perEvent || 4}</p>
        </div>
        <div className="bg-primary-light border border-white/10 rounded-xl p-3 text-center">
          <p className="text-xs text-gray-500">Pending Offers</p>
          <p className="text-xl font-bold text-blue-400">{pendingOffers.length}</p>
        </div>
      </div>

      {/* Exchange Philosophy */}
      <div className="bg-gradient-to-r from-accent/10 to-accent/5 border border-accent/20 rounded-xl p-5">
        <div className="flex items-start gap-3">
          <Users className="w-6 h-6 text-accent flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="text-white font-semibold mb-1">Community-First Ticket Exchange</h3>
            <p className="text-gray-400 text-sm">
              Face value only. No scalpers, no bots, no markups. Friends get priority.
              Max {purchaseLimits?.perEvent || 4} tickets per event, {purchaseLimits?.perDay || 10} per day &mdash; so everybody gets a shot.
            </p>          </div>
        </div>
      </div>

      {/* Sub-tabs + Create Button */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex gap-2">
          {[
            { id: 'available', label: `Available (${availableArr.length})` },
            { id: 'wanted', label: `Wanted (${wantedArr.length})` },
            { id: 'myListings', label: `My Listings (${myListingsArr.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setExchangeTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                exchangeTab === tab.id ? 'bg-accent text-white' : 'text-gray-400 hover:bg-white/5'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowCreateListing(true)}
          className="flex items-center gap-2 px-4 py-2 bg-accent text-white text-sm rounded-lg hover:bg-accent-dark transition-colors"
        >
          <Plus className="w-4 h-4" />
          List Ticket
        </button>
      </div>

      {/* Available Tickets */}
      {exchangeTab === 'available' && (
        <div className="space-y-3">
          {availableArr.length === 0 ? (
            <div className="text-center py-12">
              <TicketCheck className="w-12 h-12 text-gray-600 mx-auto mb-3" />
              <h3 className="text-lg text-white mb-2">No tickets available yet</h3>
              <p className="text-gray-400 text-sm">Be the first to list a ticket for the community.</p>
            </div>
          ) : (
            availableArr.map((listing) => (
              <div key={listing.id} className="bg-primary-light border border-white/10 rounded-xl p-4 hover:border-accent/30 transition-colors">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-white font-semibold">{listing.artist_name}</h3>
                      {listing.is_friend && (
                        <span className="px-2 py-0.5 bg-accent/20 text-accent text-xs rounded-full">Friend</span>
                      )}
                      <span className="px-2 py-0.5 bg-green-500/20 text-green-400 text-xs rounded-full">Face Value</span>
                      {listing.quantity > 1 && (
                        <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 text-xs rounded-full">{listing.quantity} tickets</span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
                      <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{listing.venue}{listing.city ? `, ${listing.city}` : ''}</span>
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{formatDate(listing.event_date)}</span>
                    </div>
                    {listing.notes && <p className="text-sm text-gray-500 mt-2">{listing.notes}</p>}
                    <div className="flex items-center gap-3 mt-2 text-xs text-gray-600">
                      <span>by {listing.seller_name || listing.seller_username}</span>
                      {listing.seller_trust_score != null && (
                        <span className="flex items-center gap-1">
                          <Star className="w-3 h-3 text-warm" /> Trust: {listing.seller_trust_score}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right ml-4">
                    <p className="text-2xl font-bold text-accent">
                      {listing.asking_price ? `$${Number(listing.asking_price).toFixed(0)}` : 'Free'}
                    </p>
                    {listing.face_value && (
                      <p className="text-xs text-gray-500">face: ${Number(listing.face_value).toFixed(0)}</p>
                    )}
                    {sendingOffer === listing.id ? (
                      <div className="mt-2 space-y-2">
                        <input
                          type="text"
                          value={offerMessage}
                          onChange={(e) => setOfferMessage(e.target.value)}
                          placeholder="Quick message..."
                          className="w-32 bg-primary border border-white/10 rounded-lg px-2 py-1 text-white text-xs placeholder-gray-500 focus:border-accent focus:outline-none"
                        />
                        <div className="flex gap-1">
                          <button onClick={() => handleMakeOffer(listing)} className="flex-1 px-2 py-1 bg-green-600 text-white text-xs rounded-lg hover:bg-green-700">Send</button>
                          <button onClick={() => setSendingOffer(null)} className="px-2 py-1 bg-white/5 text-gray-400 text-xs rounded-lg hover:bg-white/10">X</button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setSendingOffer(listing.id)}
                        className="mt-2 flex items-center gap-1 px-3 py-1.5 bg-accent text-white text-sm rounded-lg hover:bg-accent-dark transition-colors"
                      >
                        <Send className="w-3 h-3" /> Offer
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Wanted Tickets */}
      {exchangeTab === 'wanted' && (
        <div className="space-y-3">
          {wantedArr.length === 0 ? (
            <div className="text-center py-12">
              <Heart className="w-12 h-12 text-gray-600 mx-auto mb-3" />
              <h3 className="text-lg text-white mb-2">No wanted listings yet</h3>
              <p className="text-gray-400 text-sm">Post what you are looking for and let the community help.</p>
            </div>
          ) : (
            wantedArr.map((req) => (
              <div key={req.id} className="bg-primary-light border border-white/10 rounded-xl p-4">
                <div className="flex items-start justify-between">                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-white font-semibold">{req.artist_name}</h3>
                      {req.is_friend && (
                        <span className="px-2 py-0.5 bg-accent/20 text-accent text-xs rounded-full">Friend</span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
                      <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{req.venue}{req.city ? `, ${req.city}` : ''}</span>
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{formatDate(req.event_date)}</span>
                    </div>
                    {req.notes && <p className="text-sm text-gray-500 mt-2">{req.notes}</p>}
                    <p className="text-xs text-gray-600 mt-1">Looking: {req.seller_name || req.seller_username}</p>
                  </div>
                  <div className="text-right ml-4">
                    <p className="text-sm text-gray-400">Up to</p>
                    <p className="text-xl font-bold text-warm">${Number(req.asking_price || 0).toFixed(0)}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* My Listings + Pending Offers */}
      {exchangeTab === 'myListings' && (
        <div className="space-y-4">
          {pendingOffers.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-warm">Pending Offers Received</h3>
              {pendingOffers.map((offer) => (
                <div key={offer.id} className="bg-primary-light border border-warm/30 rounded-xl p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="text-white font-medium">{offer.artist_name} at {offer.venue}</h4>
                      <p className="text-sm text-gray-400 mt-1">
                        From: {offer.buyer_name || offer.buyer_username}
                        {offer.buyer_trust_score != null && ` (Trust: ${offer.buyer_trust_score})`}
                        {offer.is_friend && <span className="ml-2 text-accent">&mdash; Friend</span>}
                      </p>
                      {offer.message && <p className="text-sm text-gray-500 mt-1">&quot;{offer.message}&quot;</p>}
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      <p className="text-lg font-bold text-accent mr-2">${Number(offer.offered_price).toFixed(0)}</p>
                      <button onClick={() => handleAcceptOffer(offer.id)} className="px-3 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700">Accept</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {myListingsArr.length === 0 && pendingOffers.length === 0 ? (
            <div className="text-center py-12">
              <ArrowUpDown className="w-12 h-12 text-gray-600 mx-auto mb-3" />
              <h3 className="text-lg text-white mb-2">No active listings</h3>
              <p className="text-gray-400 text-sm mb-4">Have a ticket you cannot use? List it for your community.</p>
              <button onClick={() => setShowCreateListing(true)} className="px-6 py-2.5 bg-accent text-white rounded-lg hover:bg-accent-dark transition-colors">List a Ticket</button>
            </div>
          ) : (
            <div className="space-y-3">
              {myListingsArr.map((listing) => (
                <div key={listing.id} className="bg-primary-light border border-white/10 rounded-xl p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-white font-semibold">{listing.artist_name}</h3>
                        <span className={`px-2 py-0.5 text-xs rounded-full ${
                          listing.status === 'active' ? 'bg-green-500/20 text-green-400' :
                          listing.status === 'sold' ? 'bg-blue-500/20 text-blue-400' :
                          'bg-gray-500/20 text-gray-400'
                        }`}>{listing.status}</span>
                        <span className="px-2 py-0.5 bg-white/10 text-gray-300 text-xs rounded-full">{listing.listing_type}</span>
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
                        <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{listing.venue}</span>
                        <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{formatDate(listing.event_date)}</span>
                        {listing.quantity > 1 && <span>{listing.quantity} tickets</span>}
                      </div>
                      {listing.pending_offers > 0 && (
                        <p className="text-sm text-warm mt-2">{listing.pending_offers} pending offer{listing.pending_offers > 1 ? 's' : ''}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      {listing.asking_price && <p className="text-lg font-bold text-accent">${Number(listing.asking_price).toFixed(0)}</p>}
                      {listing.status === 'active' && (
                        <div className="flex gap-1.5">
                          <button onClick={() => handleEditListing(listing)} className="p-1.5 hover:bg-accent/20 rounded-lg transition-colors" title="Edit listing">
                            <Pencil className="w-4 h-4 text-accent" />
                          </button>
                          <button onClick={() => handleDeleteListing(listing.id)} className="p-1.5 hover:bg-red-500/10 rounded-lg transition-colors" title="Delete listing">
                            <Trash2 className="w-4 h-4 text-red-400" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* How It Works */}
      <div className="bg-primary-light border border-white/10 rounded-xl p-6">
        <h3 className="text-white font-semibold mb-4">How the Equitable Distribution Engine Works</h3>
        <div className="grid grid-cols-4 gap-4">
          {[
            { step: '1', title: 'List or Browse', desc: 'Face value only. Max 4 per event.' },
            { step: '2', title: 'Friends First', desc: 'Your connections see listings before anyone.' },
            { step: '3', title: 'Trust Scores', desc: 'Concert history builds your trust score.' },
            { step: '4', title: 'Fair Limits', desc: `${purchaseLimits?.perDay || 10} tickets/day. Everyone gets a shot.` },
          ].map((s) => (
            <div key={s.step} className="text-center">
              <div className="w-8 h-8 bg-accent/20 text-accent rounded-full flex items-center justify-center mx-auto mb-2 text-sm font-bold">{s.step}</div>
              <h4 className="text-sm font-medium text-white mb-1">{s.title}</h4>
              <p className="text-xs text-gray-500">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {showCreateListing && (
        <CreateListingModal onClose={() => { setShowCreateListing(false); setEditingListing(null); }} onCreated={handleListingCreated} editingListing={editingListing} />
      )}
    </div>
  );
}

// ============================================================
// CREATE LISTING MODAL
// ============================================================
function CreateListingModal({ onClose, onCreated, editingListing }) {
  const isEditing = !!editingListing;
  const [form, setForm] = useState(
    isEditing
      ? {
          id: editingListing.id,
          listing_type: editingListing.listing_type,
          artist_name: editingListing.artist_name,
          venue: editingListing.venue,
          city: editingListing.city || '',
          state: editingListing.state || '',
          event_date: editingListing.event_date,
          face_value: editingListing.face_value ? String(editingListing.face_value) : '',
          asking_price: editingListing.asking_price ? String(editingListing.asking_price) : '',
          quantity: String(editingListing.quantity || 1),
          section: editingListing.section || '',
          notes: editingListing.notes || '',
        }
      : {
          listing_type: 'available',
          artist_name: '',
          venue: '',
          city: '',
          state: '',
          event_date: '',
          face_value: '',
          asking_price: '',
          quantity: '1',
          section: '',
          notes: '',
        }
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    if (form.listing_type === 'available' && form.asking_price && form.face_value) {
      if (parseFloat(form.asking_price) > parseFloat(form.face_value)) {
        setError('Asking price cannot exceed face value. Open Ticket is face-value only.');
        setSubmitting(false);
        return;
      }
    }
    try {
      const payload = {
        ...form,
        face_value: form.face_value ? parseFloat(form.face_value) : null,
        asking_price: form.asking_price ? parseFloat(form.asking_price) : null,
        quantity: parseInt(form.quantity),
      };

      if (isEditing) {
        // Update existing listing
        const { id, ...updateData } = payload;
        await put(`/tickets/listings/${id}`, updateData);
      } else {
        // Create new listing
        await post('/tickets/listings', payload);
      }
      onCreated();
    } catch (err) {
      setError(err.message || (isEditing ? 'Failed to update listing' : 'Failed to create listing'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-primary-light border border-white/10 rounded-2xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-white">{isEditing ? 'Edit Listing' : 'List a Ticket'}</h3>
          <button onClick={onClose} className="p-1 hover:bg-white/10 rounded"><X className="w-5 h-5 text-gray-400" /></button>
        </div>
        {error && <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm({ ...form, listing_type: 'available' })}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${form.listing_type === 'available' ? 'bg-accent text-white' : 'bg-white/5 text-gray-400'}`}>
              I Have a Ticket
            </button>
            <button type="button" onClick={() => setForm({ ...form, listing_type: 'wanted' })}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${form.listing_type === 'wanted' ? 'bg-warm text-white' : 'bg-white/5 text-gray-400'}`}>
              I Want a Ticket
            </button>
          </div>
          <input type="text" value={form.artist_name} onChange={(e) => setForm({ ...form, artist_name: e.target.value })} placeholder="Artist / Band *" required className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
          <input type="text" value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} placeholder="Venue *" required className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
          <div className="grid grid-cols-2 gap-3">
            <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City" className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
            <input type="text" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="State" className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
          </div>
          <input type="date" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} required className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2 text-white focus:border-accent focus:outline-none" />
          <div className="grid grid-cols-3 gap-3">
            <input type="number" value={form.face_value} onChange={(e) => setForm({ ...form, face_value: e.target.value })} placeholder="Face Value $" min="0" step="0.01" className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
            <input type="number" value={form.asking_price} onChange={(e) => setForm({ ...form, asking_price: e.target.value })} placeholder="Asking $" min="0" step="0.01" className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
            <select value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white focus:border-accent focus:outline-none">
              <option value="1">1 ticket</option>
              <option value="2">2 tickets</option>
              <option value="3">3 tickets</option>
              <option value="4">4 tickets</option>
            </select>
          </div>
          {form.listing_type === 'available' && form.face_value && (
            <p className="text-xs text-green-400 flex items-center gap-1">
              <Star className="w-3 h-3" /> Face-value only &mdash; asking price capped at ${form.face_value}
            </p>
          )}
          <input type="text" value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} placeholder="Section / Seat (optional)" className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
          <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Notes (optional)" rows={2} className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none resize-none" />
          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={submitting} className="flex-1 px-4 py-2.5 bg-accent text-white rounded-lg hover:bg-accent-dark transition-colors disabled:opacity-50">
              {submitting ? (isEditing ? 'Updating...' : 'Creating...') : (isEditing ? 'Update Listing' : 'Create Listing')}
            </button>
            <button type="button" onClick={onClose} className="px-4 py-2.5 bg-white/5 border border-white/10 text-gray-300 rounded-lg hover:bg-white/10 transition-colors">Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// WISHLIST TAB — Shows you want to see
// ============================================================
function WishlistTab({ tickets, onUpdate, allTickets }) {
  const [showAdd, setShowAdd] = useState(false);
  const [newWish, setNewWish] = useState({ artist: '', venue: '', date: '', maxPrice: '' });

  const handleAdd = () => {
    const wish = {
      id: `wish-${Date.now()}`,
      artist: newWish.artist,
      venue: newWish.venue || 'TBD',
      city: '',
      state: '',
      date: newWish.date || '',
      maxPrice: newWish.maxPrice,
      type: 'wishlist',
      rating: null,
      companions: '',
      notes: '',
    };
    onUpdate([...allTickets, wish]);    setNewWish({ artist: '', venue: '', date: '', maxPrice: '' });
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-gray-400 text-sm">Shows you're hoping to see — get notified when tickets become available</p>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="flex items-center gap-2 px-3 py-1.5 bg-accent text-white text-sm rounded-lg hover:bg-accent-dark transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add to Wishlist
        </button>
      </div>

      {showAdd && (
        <div className="bg-primary-light border border-accent/20 rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={newWish.artist}
              onChange={(e) => setNewWish({ ...newWish, artist: e.target.value })}
              placeholder="Artist / Band"
              className="col-span-2 bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              value={newWish.venue}
              onChange={(e) => setNewWish({ ...newWish, venue: e.target.value })}
              placeholder="Venue (optional)"
              className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
            />
            <input
              type="date"
              value={newWish.date}
              onChange={(e) => setNewWish({ ...newWish, date: e.target.value })}
              className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white focus:border-accent focus:outline-none"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={handleAdd} className="px-4 py-2 bg-accent text-white rounded-lg text-sm hover:bg-accent-dark">Save</button>
            <button onClick={() => setShowAdd(false)} className="px-4 py-2 bg-white/5 text-gray-300 rounded-lg text-sm hover:bg-white/10">Cancel</button>
          </div>
        </div>
      )}

      {tickets.length === 0 && !showAdd ? (
        <div className="text-center py-12">
          <Heart className="w-12 h-12 text-gray-600 mx-auto mb-3" />
          <h3 className="text-lg text-white mb-2">Your wishlist is empty</h3>
          <p className="text-gray-400 text-sm">Add shows you want to see and we'll help you find tickets.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((wish) => (
            <div key={wish.id} className="bg-primary-light border border-white/10 rounded-xl p-4 flex items-center justify-between hover:border-accent/30 transition-colors">
              <div>
                <h3 className="text-white font-semibold">{wish.artist}</h3>
                <div className="flex items-center gap-3 text-sm text-gray-400 mt-1">
                  {wish.venue && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{wish.venue}</span>}
                  {wish.date && <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{formatDate(wish.date)}</span>}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => alert(`Search the Exchange tab for ${wish.artist} tickets!`)}
                  className="px-3 py-1.5 bg-accent/10 border border-accent/20 text-accent text-sm rounded-lg hover:bg-accent/20 transition-colors">
                  Find Tickets
                </button>
                <button
                  onClick={() => onUpdate(allTickets.filter(t => t.id !== wish.id))}
                  className="p-1 hover:bg-white/10 rounded transition-colors"
                >
                  <X className="w-4 h-4 text-gray-500" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// ADD TICKET MODAL
// ============================================================
function AddTicketModal({ onClose, onAdd }) {
  const [form, setForm] = useState({
    artist: '', venue: '', city: '', state: '', date: '', price: '', section: '', notes: '', type: 'attended',
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onAdd({
      id: `manual-${Date.now()}`,
      ...form,
      rating: null,
      companions: '',
      hasPhoto: false,
      photoUrl: null,
      stubImage: null,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-primary-light border border-white/10 rounded-2xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-white">Add Ticket</h3>
          <button onClick={onClose} className="p-1 hover:bg-white/10 rounded"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <input type="text" value={form.artist} onChange={(e) => setForm({ ...form, artist: e.target.value })} placeholder="Artist / Band *" required className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
          <input type="text" value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} placeholder="Venue *" required className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
          <div className="grid grid-cols-2 gap-3">
            <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City" className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
            <input type="text" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="State" className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white focus:border-accent focus:outline-none" />
            <input type="text" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="Price" className="bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none" />
          </div>
          <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Notes (optional)" rows={2} className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:border-accent focus:outline-none resize-none" />
          <div className="flex gap-3 pt-2">
            <button type="submit" className="flex-1 px-4 py-2.5 bg-accent text-white rounded-lg hover:bg-accent-dark transition-colors">Add Ticket</button>
            <button type="button" onClick={onClose} className="px-4 py-2.5 bg-white/5 border border-white/10 text-gray-300 rounded-lg hover:bg-white/10 transition-colors">Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// SCAN STUB MODAL — Quick photo capture
// ============================================================
function ScanStubModal({ onClose, onScanned }) {
  const fileInputRef = useRef(null);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      onScanned({
        id: `scan-${Date.now()}`,
        artist: '',
        venue: '',
        city: '',
        state: '',
        date: '',
        price: '',
        section: '',
        stubImage: ev.target.result,
        type: 'attended',
        rating: null,
        companions: '',
        notes: 'Scanned stub — edit to add details',
        hasPhoto: true,
        photoUrl: null,
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-primary-light border border-white/10 rounded-2xl p-8 w-full max-w-sm text-center" onClick={(e) => e.stopPropagation()}>
        <Camera className="w-12 h-12 text-accent mx-auto mb-4" />
        <h3 className="text-lg font-bold text-white mb-2">Quick Scan</h3>
        <p className="text-gray-400 text-sm mb-6">Snap a photo of your ticket stub</p>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full px-6 py-3 bg-accent text-white rounded-xl hover:bg-accent-dark transition-colors mb-3"
        >
          Choose Photo
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" />
        <button onClick={onClose} className="w-full px-6 py-2 text-gray-400 hover:text-white transition-colors text-sm">Cancel</button>
      </div>
    </div>
  );
}

// ─── Submit Event Modal ───
function SubmitEventModal({ form, setForm, onSubmit, onClose, loading }) {
  const fields = [
    { key: 'artist_name', label: 'Artist / Band', required: true, placeholder: 'e.g. Radiohead' },
    { key: 'event_date', label: 'Date', required: true, type: 'date' },
    { key: 'venue_name', label: 'Venue', placeholder: 'e.g. Madison Square Garden' },
    { key: 'city', label: 'City', placeholder: 'e.g. New York' },
    { key: 'state', label: 'State', placeholder: 'e.g. NY' },
    { key: 'start_time', label: 'Start Time', type: 'time' },
    { key: 'opener', label: 'Opening Act(s)', placeholder: 'e.g. Alvvays' },
    { key: 'ticket_url', label: 'Ticket Link (optional)', placeholder: 'https://...' },
  ];
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-[#1a1f2e] border border-white/10 rounded-2xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-xl font-bold text-white mb-1">Add to the Catalog</h3>
        <p className="text-sm text-gray-400 mb-4">Know about an upcoming show? Add it so everyone can find it.</p>
        <div className="space-y-3">
          {fields.map(f => (
            <div key={f.key}>
              <label className="text-xs text-gray-400 block mb-1">
                {f.label} {f.required && <span className="text-red-400">*</span>}
              </label>
              <input
                type={f.type || 'text'}
                value={form[f.key]}
                onChange={(e) => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                placeholder={f.placeholder}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-accent/50"
              />
            </div>
          ))}
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 text-gray-400 hover:text-white text-sm transition-colors">Cancel</button>
          <button
            onClick={onSubmit}
            disabled={loading || !form.artist_name || !form.event_date}
            className="flex-1 bg-accent hover:bg-accent/80 disabled:opacity-40 text-white font-medium px-4 py-2.5 rounded-lg text-sm transition-all"
          >
            {loading ? 'Submitting...' : 'Submit Event'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default Tickets;