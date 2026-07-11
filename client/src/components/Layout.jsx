import React, { useState, useEffect, useCallback } from 'react';
import { get } from '../utils/api';
import NotificationBell from './NotificationBell';
import UniversalSearch from './UniversalSearch';
import GuitarIcon from './GuitarIcon';
import {
  Menu,
  X,
  Disc3,
  LayoutDashboard,
  Library,
  BookOpen,
  Ticket,
  Users,
  Compass,
  Settings,
  LogOut,
  Clock,
  Headphones,
  Sparkles,
  CalendarDays,
  Megaphone,
  TrendingUp,
  TicketCheck,
  Flame,
  GitBranch,
  MapPin,
  Heart,
  Mic2,
  Route,
} from 'lucide-react';
import Beacon from './Beacon';

// Context-sensitive widget content per page
const pageWidgets = {
  dashboard: {
    greeting: true,
    widgets: ['announced', 'hotTickets'],
  },
  collection: {
    greeting: false,
    widgets: ['announced', 'newReleases'],
  },
  artists: {
    greeting: false,
    widgets: ['trending', 'announced'],
  },
  stories: {
    greeting: false,
    widgets: ['writingPrompt', 'onThisDay'],
  },
  concerts: {
    greeting: false,
    widgets: ['announced', 'hotTickets'],
  },
  venues: {
    greeting: false,
    widgets: ['hotTickets', 'announced'],
  },
  events: {
    greeting: false,
    widgets: ['announced', 'hotTickets'],
  },
  tickets: {
    greeting: false,
    widgets: ['hotTickets', 'announced'],
  },
  eras: {
    greeting: false,
    widgets: ['onThisDay', 'newReleases'],
  },
  connections: {
    greeting: false,
    widgets: ['friendActivity', 'announced'],
  },
  discover: {
    greeting: false,
    widgets: ['trending', 'hotTickets'],
  },
  gear: {
    greeting: false,
    widgets: ['vinylDrop', 'announced'],
  },
  genreTimeline: {
    greeting: false,
    widgets: ['onThisDay', 'newReleases'],
  },
  profile: {
    greeting: false,
    widgets: ['announced', 'onThisDay'],
  },
};
// Widget data is now fetched live from /api/widgets
// Fallback data used only while loading
const fallbackWidgetData = {
  announced: [],
  announcedWeek: [],
  announcedMonth: [],
  hotTickets: [],
  onThisDay: [],
  trending: [],
  newReleases: [],
  writingPrompt: [],
  friendActivity: [],
  ticketDrop: [],
  vinylDrop: [],
};

function HeaderWidget({ type, widgetData }) {
  const icons = {
    announced: Megaphone,
    onThisDay: CalendarDays,
    trending: TrendingUp,
    newReleases: Disc3,
    writingPrompt: Sparkles,
    friendActivity: Users,
    ticketDrop: TicketCheck,
    vinylDrop: Disc3,
  };

  const Icon = icons[type] || Sparkles;

  // ANNOUNCED: pick best tier — last 7 days first, then last 30 days
  if (type === 'announced') {
    let data, label;
    if (widgetData.announcedWeek && widgetData.announcedWeek.length > 0) {
      data = widgetData.announcedWeek;
      label = 'Last 7 Days';
    } else if (widgetData.announcedMonth && widgetData.announcedMonth.length > 0) {
      data = widgetData.announcedMonth;
      label = 'Last 30 Days';
    } else {
      return null;
    }
    const item = data[Math.floor(Math.random() * data.length)];
    return (
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Megaphone className="w-4 h-4 text-accent flex-shrink-0" />
        <span className="text-xs text-gray-500 uppercase tracking-wider flex-shrink-0">{label}</span>
        <span className="text-gray-600 flex-shrink-0">|</span>
        <span className="text-gray-300 text-sm truncate">
          <span className="text-accent font-medium">{item.artist}</span>
          {' — '}{item.venue}, {item.date}
        </span>
      </div>
    );
  }

  // HOT TICKETS: AI-matched personalized deals
  if (type === 'hotTickets') {
    const data = widgetData.hotTickets;
    if (!data || data.length === 0) return null;
    const item = data[Math.floor(Math.random() * data.length)];
    return (
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Flame className="w-4 h-4 text-warm flex-shrink-0" />
        <span className="text-xs text-gray-500 uppercase tracking-wider flex-shrink-0">Hot Tickets</span>
        <span className="text-gray-600 flex-shrink-0">|</span>
        <span className="text-gray-300 text-sm truncate">
          <span className="text-accent font-medium">{item.artist}</span>
          {' — '}{item.price}
          {item.inCollection && <span className="text-green-400 ml-1">★</span>}
          <span className="text-gray-500 ml-1">({item.reason})</span>
        </span>
      </div>
    );
  }

  // All other widget types
  const data = widgetData[type];
  if (!data || data.length === 0) return null;

  const labels = {
    onThisDay: 'On This Day',
    trending: 'Trending Near You',
    newReleases: 'New Releases',
    writingPrompt: 'Story Prompt',
    friendActivity: 'Friend Activity',
    ticketDrop: 'Ticket Drops',
    vinylDrop: 'Vinyl Drops',
  };

  const label = labels[type] || type;
  const item = data[Math.floor(Math.random() * data.length)];

  const renderContent = () => {
    switch (type) {
      case 'onThisDay':
        return (
          <span className="text-gray-300 text-sm truncate">
            <span className="text-accent font-medium">{item.year}</span>
            {' — '}{item.text}
          </span>
        );
      case 'trending':
        return (
          <span className="text-gray-300 text-sm truncate">
            {item.hot && <span className="text-warm mr-1">●</span>}
            {item.text}
          </span>
        );
      case 'newReleases':
        return (
          <span className="text-gray-300 text-sm truncate">
            <span className="text-accent font-medium">{item.artist}</span>
            {' — '}{item.title}
            <span className="text-gray-500 ml-1">({item.note})</span>
          </span>
        );
      case 'writingPrompt':
        return (
          <span className="text-gray-300 text-sm italic truncate">"{item.text}"</span>
        );
      case 'friendActivity':
        return (
          <span className="text-gray-300 text-sm truncate">
            <span className="text-accent font-medium">{item.user}</span>
            {' '}{item.text}
          </span>
        );
      case 'ticketDrop':
        return (
          <span className="text-gray-300 text-sm truncate">
            {item.urgent && <span className="text-red-400 mr-1">●</span>}
            {item.text}
          </span>
        );
      case 'vinylDrop':
        return (
          <span className="text-gray-300 text-sm truncate">{item.text}</span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex items-center gap-2 min-w-0 flex-1">
      <Icon className="w-4 h-4 text-accent flex-shrink-0" />
      <span className="text-xs text-gray-500 uppercase tracking-wider flex-shrink-0">{label}</span>
      <span className="text-gray-600 flex-shrink-0">|</span>
      {renderContent()}
    </div>
  );
}

const TAGLINES = [
  'Every album tells a chapter of your life',
  'The soundtrack to who you are',
  'Face value. Fair access. Real fans.',
  'Music is the autobiography you write with your ears',
  'Where every ticket tells a story',
  'Built by music lovers, for music lovers',
  'The songs you keep define the life you lead',
];

function RollingTagline() {
  const [index, setIndex] = useState(0);
  const [fade, setFade] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => {
      setFade(false);
      setTimeout(() => {
        setIndex(prev => (prev + 1) % TAGLINES.length);
        setFade(true);
      }, 600);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="px-6 py-1.5 border-t border-white/5 overflow-hidden">
      <p
        className="text-center text-xs italic transition-opacity duration-500"
        style={{ color: '#3b82f6', opacity: fade ? 1 : 0 }}
      >
        {TAGLINES[index]}
      </p>
    </div>
  );
}

function Layout({ currentPage, onNavigate, user, onLogout, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [widgetKey, setWidgetKey] = useState(0);
  const [liveWidgetData, setLiveWidgetData] = useState(fallbackWidgetData);

  // Fetch widget data from API on mount
  const fetchWidgets = useCallback(async () => {
    try {
      const data = await get('/widgets');
      setLiveWidgetData(data);
    } catch (err) {
      console.warn('Failed to load widget data, using fallback:', err);
    }
  }, []);

  useEffect(() => {
    fetchWidgets();
  }, [fetchWidgets]);

  // Refresh widgets when page changes
  useEffect(() => {
    setWidgetKey(prev => prev + 1);
  }, [currentPage]);

  const navItems = [
    {
      label: 'My Music',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'collection', label: 'Collection', icon: Library },
        { id: 'artists', label: 'Artists', icon: Mic2 },
        { id: 'stories', label: 'Stories', icon: BookOpen },
        { id: 'concerts', label: 'Concerts', icon: Ticket },
        { id: 'venues', label: 'Venues', icon: MapPin },
        { id: 'events', label: "What's On", icon: Megaphone },
        { id: 'trips', label: 'Trip Planner', icon: Route },
        { id: 'tickets', label: 'Tickets', icon: TicketCheck },
        { id: 'eras', label: 'Eras', icon: Clock },
        { id: 'genreTimeline', label: 'Genre Evolution', icon: GitBranch },
      ],
    },
    {
      label: 'Community',
      items: [
        { id: 'feed', label: 'Feed', icon: Heart },
        { id: 'connections', label: 'Connections', icon: Users },
        { id: 'discover', label: 'Discover', icon: Compass },
      ],
    },
    {
      label: 'Tools',
      items: [
        { id: 'gear', label: 'Gear & Rituals', icon: Headphones },
        { id: 'profile', label: 'Profile', icon: Settings },
      ],
    },
  ];

  const config = pageWidgets[currentPage] || pageWidgets.dashboard;
  const greeting = config.greeting && user
    ? getGreeting(user.username)
    : null;

  return (
    <div className="flex h-screen bg-primary">
      {/* Sidebar */}
      <div className={`bg-primary-light border-r border-white/10 transition-all duration-300 flex flex-col ${sidebarOpen ? 'w-60' : 'w-16'}`}>
        {/* Logo */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div className={`${!sidebarOpen && 'hidden'}`}>
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                <svg viewBox="0 0 32 32" className="w-6 h-6">
                  <defs>
                    <linearGradient id="rz-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#3b82f6" />
                      <stop offset="100%" stopColor="#ec4899" />
                    </linearGradient>
                  </defs>
                  <path d="M4 24 Q4 8 16 8 Q28 8 28 24" fill="none" stroke="url(#rz-grad)" strokeWidth="3" strokeLinecap="round" />
                  <circle cx="4" cy="24" r="2.5" fill="#3b82f6" />
                  <circle cx="28" cy="24" r="2.5" fill="#ec4899" />
                </svg>
              </div>
              <div>
                <span style={{ fontFamily: "'Outfit', sans-serif", fontWeight: 700, fontSize: '18px', color: '#fff', letterSpacing: '-0.025em' }}>rizzona</span>
                <div style={{ fontFamily: "'Outfit', sans-serif", fontSize: '9px', color: '#3b82f6', letterSpacing: '0.04em', marginTop: '1px' }}>a music world, reimagined</div>
              </div>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1 hover:bg-white/10 rounded transition-colors"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto p-4 space-y-6">
          {navItems.map((group) => (
            <div key={group.label}>
              {sidebarOpen && (
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                  {group.label}
                </h3>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentPage === item.id;
                  return (                    <button
                      key={item.id}
                      onClick={() => onNavigate(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                        isActive
                          ? 'bg-accent text-white'
                          : 'text-gray-300 hover:bg-white/10'
                      }`}
                      title={!sidebarOpen ? item.label : ''}
                    >
                      <Icon className="w-5 h-5 flex-shrink-0" />
                      {sidebarOpen && <span>{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User Info & Logout */}
        <div className="p-4 border-t border-white/10 space-y-3">
          {sidebarOpen && user && (
            <div className="text-sm">
              <p className="text-gray-400 text-xs">Logged in as</p>
              <p className="text-white font-medium truncate">{user.username}</p>
            </div>
          )}
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2 text-gray-300 hover:bg-white/10 rounded-lg transition-colors"
            title="Logout"
          >
            <LogOut className="w-5 h-5 flex-shrink-0" />
            {sidebarOpen && <span>Logout</span>}
          </button>
        </div>
      </div>
      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* ===== ENHANCED TOP MENU BAR ===== */}
        <div className="bg-primary-light border-b border-white/10 flex-shrink-0">
          {/* Top row: branding + date */}
          <div className="px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '20px', fontWeight: 700, color: '#fff', lineHeight: 1, letterSpacing: '-0.025em', whiteSpace: 'nowrap', margin: 0 }}>Rizzona</h1>
              {greeting && (
                <span className="text-gray-400 text-sm hidden md:inline">— {greeting}</span>
              )}
            </div>
            <div className="flex items-center gap-4">
              <UniversalSearch onNavigate={onNavigate} />
              <div className="text-gray-400 text-sm">
                {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
              </div>
              {/* Notification Bell */}
              <NotificationBell onNavigate={onNavigate} />
            </div>
          </div>

          {/* Rolling tagline */}
          <RollingTagline />

          {/* Widget ticker row */}
          <div key={widgetKey} className="px-6 py-2 border-t border-white/5 flex items-center gap-6 overflow-hidden">
            {config.widgets.map((widgetType, i) => (
              <React.Fragment key={`${widgetType}-${widgetKey}`}>
                {i > 0 && <div className="w-px h-4 bg-white/10 flex-shrink-0" />}
                <HeaderWidget type={widgetType} widgetData={liveWidgetData} />
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-auto">
          {children}
        </div>
      </div>

      {/* Beacon AI Assistant Component */}
      <Beacon />


    </div>
  );
}

function getGreeting(username) {
  const hour = new Date().getHours();
  const name = username.charAt(0).toUpperCase() + username.slice(1);
  if (hour < 12) return `Good morning, ${name}`;
  if (hour < 17) return `Good afternoon, ${name}`;
  return `Good evening, ${name}`;
}

export default Layout;