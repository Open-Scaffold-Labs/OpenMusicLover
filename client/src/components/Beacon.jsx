import React, { useState, useRef, useEffect } from 'react';
import { X, Send, ChevronDown } from 'lucide-react';

// ─── Apple-style Guitar SVG with playing strings and sound waves ───
function BeaconGuitar({ size = 56 }) {
  const id = React.useId ? React.useId() : 'bg';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      style={{ overflow: 'visible' }}
    >
      <defs>
        {/* Sunburst gradient — warm amber center to dark brown edges (Apple emoji style) */}
        <radialGradient id={`${id}-body`} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#F5C34B" />
          <stop offset="35%" stopColor="#E8A020" />
          <stop offset="65%" stopColor="#C67A12" />
          <stop offset="100%" stopColor="#6B3A0A" />
        </radialGradient>
        {/* Neck wood grain */}
        <linearGradient id={`${id}-neck`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#D4A04A" />
          <stop offset="50%" stopColor="#E8B860" />
          <stop offset="100%" stopColor="#C89038" />
        </linearGradient>
        {/* Sound hole depth */}
        <radialGradient id={`${id}-hole`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1a0a00" />
          <stop offset="100%" stopColor="#0d0500" />
        </radialGradient>
        {/* String silver sheen */}
        <linearGradient id={`${id}-str`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E8E0D0" />
          <stop offset="50%" stopColor="#F5F0E8" />
          <stop offset="100%" stopColor="#D0C8B8" />
        </linearGradient>
        {/* Sound wave glow */}
        <radialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F5C34B" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#F5C34B" stopOpacity="0" />
        </radialGradient>
      </defs>

      <style>{`
        @keyframes ${id}-strum1 {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-1.8px); }
          75% { transform: translateX(1.8px); }
        }
        @keyframes ${id}-strum2 {
          0%, 100% { transform: translateX(0); }
          33% { transform: translateX(1.4px); }
          66% { transform: translateX(-1.4px); }
        }
        @keyframes ${id}-strum3 {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-1px); }
          80% { transform: translateX(1px); }
        }
        @keyframes ${id}-wave1 {
          0% { r: 8; opacity: 0.6; }
          100% { r: 28; opacity: 0; }
        }
        @keyframes ${id}-wave2 {
          0% { r: 8; opacity: 0.5; }
          100% { r: 32; opacity: 0; }
        }
        @keyframes ${id}-wave3 {
          0% { r: 8; opacity: 0.4; }
          100% { r: 36; opacity: 0; }
        }
        @keyframes ${id}-wave4 {
          0% { r: 8; opacity: 0.35; }
          100% { r: 40; opacity: 0; }
        }
        @keyframes ${id}-pulse {
          0%, 100% { opacity: 0.15; }
          50% { opacity: 0.3; }
        }
      `}</style>

      {/* === Sound waves emanating from guitar body === */}
      {/* These radiate outward from the sound hole area */}
      <circle cx="50" cy="60" style={{
        animation: `${id}-wave1 2s ease-out infinite`,
        transformBox: 'fill-box', transformOrigin: 'center',
      }} stroke="#F5C34B" strokeWidth="1" fill="none" opacity="0" />
      <circle cx="50" cy="60" style={{
        animation: `${id}-wave2 2s ease-out 0.5s infinite`,
        transformBox: 'fill-box', transformOrigin: 'center',
      }} stroke="#E8A020" strokeWidth="0.8" fill="none" opacity="0" />
      <circle cx="50" cy="60" style={{
        animation: `${id}-wave3 2s ease-out 1s infinite`,
        transformBox: 'fill-box', transformOrigin: 'center',
      }} stroke="#F5C34B" strokeWidth="0.6" fill="none" opacity="0" />
      <circle cx="50" cy="60" style={{
        animation: `${id}-wave4 2s ease-out 1.5s infinite`,
        transformBox: 'fill-box', transformOrigin: 'center',
      }} stroke="#E8A020" strokeWidth="0.5" fill="none" opacity="0" />

      {/* Wavy audio lines — left side */}
      <path d="M 22 50 Q 18 55, 22 60 Q 26 65, 22 70" stroke="#F5C34B" strokeWidth="1" fill="none" strokeLinecap="round" style={{
        animation: `${id}-pulse 1.5s ease-in-out infinite`, opacity: 0.2,
      }} />
      <path d="M 17 48 Q 12 55, 17 62 Q 22 69, 17 76" stroke="#E8A020" strokeWidth="0.8" fill="none" strokeLinecap="round" style={{
        animation: `${id}-pulse 1.5s ease-in-out 0.3s infinite`, opacity: 0.15,
      }} />
      <path d="M 13 46 Q 7 55, 13 64 Q 19 73, 13 80" stroke="#F5C34B" strokeWidth="0.6" fill="none" strokeLinecap="round" style={{
        animation: `${id}-pulse 1.5s ease-in-out 0.6s infinite`, opacity: 0.1,
      }} />

      {/* Wavy audio lines — right side */}
      <path d="M 78 50 Q 82 55, 78 60 Q 74 65, 78 70" stroke="#F5C34B" strokeWidth="1" fill="none" strokeLinecap="round" style={{
        animation: `${id}-pulse 1.5s ease-in-out 0.2s infinite`, opacity: 0.2,
      }} />
      <path d="M 83 48 Q 88 55, 83 62 Q 78 69, 83 76" stroke="#E8A020" strokeWidth="0.8" fill="none" strokeLinecap="round" style={{
        animation: `${id}-pulse 1.5s ease-in-out 0.5s infinite`, opacity: 0.15,
      }} />
      <path d="M 87 46 Q 93 55, 87 64 Q 81 73, 87 80" stroke="#F5C34B" strokeWidth="0.6" fill="none" strokeLinecap="round" style={{
        animation: `${id}-pulse 1.5s ease-in-out 0.8s infinite`, opacity: 0.1,
      }} />

      {/* === Guitar body — Apple emoji inspired === */}
      <g>
        {/* Body shadow for depth */}
        <path
          d="M 50 88 C 34 88, 26 78, 26 69 C 26 62, 31 58, 35 55.5 C 31 53, 27 48, 27 41 C 27 32, 35 26, 50 26 C 65 26, 73 32, 73 41 C 73 48, 69 53, 65 55.5 C 69 58, 74 62, 74 69 C 74 78, 66 88, 50 88 Z"
          fill="rgba(0,0,0,0.3)"
          transform="translate(1, 1)"
        />
        {/* Main body */}
        <path
          d="M 50 88 C 34 88, 26 78, 26 69 C 26 62, 31 58, 35 55.5 C 31 53, 27 48, 27 41 C 27 32, 35 26, 50 26 C 65 26, 73 32, 73 41 C 73 48, 69 53, 65 55.5 C 69 58, 74 62, 74 69 C 74 78, 66 88, 50 88 Z"
          fill={`url(#${id}-body)`}
          stroke="#4A2508"
          strokeWidth="1.5"
        />
        {/* Body edge highlight (left) */}
        <path
          d="M 28 68 C 28 63, 32 59, 36 56.5"
          stroke="rgba(255,255,255,0.15)" strokeWidth="1" fill="none" strokeLinecap="round"
        />
        {/* Binding — cream edge line */}
        <path
          d="M 50 86 C 36 86, 28.5 77, 28.5 69 C 28.5 63, 32.5 59, 36 57 C 32.5 54.5, 29 49, 29 42 C 29 34, 36 28, 50 28 C 64 28, 71 34, 71 42 C 71 49, 67.5 54.5, 64 57 C 67.5 59, 71.5 63, 71.5 69 C 71.5 77, 64 86, 50 86 Z"
          stroke="#F5E8C8" strokeWidth="0.6" fill="none" opacity="0.5"
        />

        {/* Pickguard — dark tortoiseshell below sound hole */}
        <path
          d="M 40 63 Q 50 61, 55 64 Q 56 70, 55 76 Q 50 80, 42 78 Q 39 74, 40 63 Z"
          fill="#3D1A04" opacity="0.35"
        />

        {/* Sound hole */}
        <circle cx="50" cy="60" r="8" fill={`url(#${id}-hole)`} />
        {/* Rosette — ornate ring around sound hole */}
        <circle cx="50" cy="60" r="9.5" stroke="#8B5E2F" strokeWidth="1.8" fill="none" />
        <circle cx="50" cy="60" r="10.5" stroke="#F5E8C8" strokeWidth="0.4" fill="none" opacity="0.6" />
        <circle cx="50" cy="60" r="8.5" stroke="#F5E8C8" strokeWidth="0.3" fill="none" opacity="0.4" />
        {/* Rosette detail dots */}
        <circle cx="50" cy="60" r="10" stroke="#D4A04A" strokeWidth="0.3" strokeDasharray="1.2 1.8" fill="none" opacity="0.7" />

        {/* Bridge */}
        <rect x="44" y="74" width="12" height="2.5" rx="1" fill="#3D1A04" stroke="#2A1003" strokeWidth="0.5" />
        {/* Bridge saddle */}
        <rect x="44.5" y="73.5" width="11" height="1" rx="0.5" fill="#F5E8C8" opacity="0.8" />
        {/* Bridge pins */}
        {[45.5, 47.2, 48.9, 50.6, 52.3, 54].map((x, i) => (
          <circle key={i} cx={x} cy="75.5" r="0.6" fill="#F5E8C8" opacity="0.7" />
        ))}

        {/* === Neck === */}
        <rect x="46" y="8" width="8" height="20" rx="1.5"
          fill={`url(#${id}-neck)`} stroke="#4A2508" strokeWidth="1.2" />
        {/* Fretboard — darker overlay */}
        <rect x="46.5" y="8" width="7" height="19" rx="1" fill="#2A1505" opacity="0.6" />
        {/* Frets */}
        {[11, 14, 17, 20, 23].map((y, i) => (
          <line key={i} x1="46.8" y1={y} x2="53.2" y2={y} stroke="#C8B898" strokeWidth="0.5" opacity="0.6" />
        ))}
        {/* Fret dots */}
        <circle cx="50" cy="15.5" r="0.7" fill="#F5E8C8" opacity="0.5" />
        <circle cx="50" cy="21.5" r="0.7" fill="#F5E8C8" opacity="0.5" />

        {/* === Headstock === */}
        <path
          d="M 45 9 L 45 3 Q 45 0.5, 47 0.5 L 53 0.5 Q 55 0.5, 55 3 L 55 9"
          fill={`url(#${id}-neck)`} stroke="#4A2508" strokeWidth="1.2"
        />
        {/* Headstock face */}
        <path
          d="M 45.5 8.5 L 45.5 3.5 Q 45.5 1.5, 47.5 1.5 L 52.5 1.5 Q 54.5 1.5, 54.5 3.5 L 54.5 8.5"
          fill="#2A1505" opacity="0.5"
        />
        {/* Tuning pegs — left */}
        <circle cx="43" cy="3" r="1.6" fill="#C0C0C0" stroke="#888" strokeWidth="0.4" />
        <circle cx="43" cy="6" r="1.6" fill="#C0C0C0" stroke="#888" strokeWidth="0.4" />
        <circle cx="43" cy="9" r="1.6" fill="#C0C0C0" stroke="#888" strokeWidth="0.4" />
        {/* Tuning pegs — right */}
        <circle cx="57" cy="3" r="1.6" fill="#C0C0C0" stroke="#888" strokeWidth="0.4" />
        <circle cx="57" cy="6" r="1.6" fill="#C0C0C0" stroke="#888" strokeWidth="0.4" />
        <circle cx="57" cy="9" r="1.6" fill="#C0C0C0" stroke="#888" strokeWidth="0.4" />
        {/* Peg shafts */}
        {[3, 6, 9].map(y => (
          <React.Fragment key={y}>
            <line x1="44.5" y1={y} x2="46" y2={y} stroke="#888" strokeWidth="0.6" />
            <line x1="54" y1={y} x2="55.5" y2={y} stroke="#888" strokeWidth="0.6" />
          </React.Fragment>
        ))}
        {/* Nut */}
        <rect x="46.5" y="9" width="7" height="1" rx="0.3" fill="#F5E8C8" opacity="0.8" />

        {/* === Six strings — vibrating === */}
        <line style={{ animation: `${id}-strum1 0.14s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="47.5" y1="2" x2="47.5" y2="74" stroke={`url(#${id}-str)`} strokeWidth="0.9" opacity="0.8" />
        <line style={{ animation: `${id}-strum2 0.12s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="48.5" y1="2" x2="48.5" y2="74" stroke={`url(#${id}-str)`} strokeWidth="0.75" opacity="0.8" />
        <line style={{ animation: `${id}-strum3 0.10s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="49.5" y1="2" x2="49.5" y2="74" stroke={`url(#${id}-str)`} strokeWidth="0.6" opacity="0.8" />
        <line style={{ animation: `${id}-strum2 0.11s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="50.5" y1="2" x2="50.5" y2="74" stroke={`url(#${id}-str)`} strokeWidth="0.5" opacity="0.8" />
        <line style={{ animation: `${id}-strum1 0.09s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="51.5" y1="2" x2="51.5" y2="74" stroke={`url(#${id}-str)`} strokeWidth="0.4" opacity="0.8" />
        <line style={{ animation: `${id}-strum3 0.13s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="52.5" y1="2" x2="52.5" y2="74" stroke={`url(#${id}-str)`} strokeWidth="0.35" opacity="0.8" />
      </g>
    </svg>
  );
}

const BEACON_SUGGESTIONS = [
  "What's happening in the community?",
  "Help me find tickets to a show",
  "Tell me about my trust score",
  "Who are similar artists to Pavement?",
  "Summarize my concert history",
];

function Beacon() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: "Hey! I'm Beacon, your Open Music Lover assistant. I can help you explore your collection, find tickets, discover new music, and more. What's on your mind?",
    },
  ]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);
  const handleSend = async (text) => {
    const messageText = text || input.trim();
    if (!messageText) return;

    const userMessage = { role: 'user', content: messageText };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsThinking(true);

    // Simulate AI response with contextual replies
    setTimeout(() => {
      const response = generateResponse(messageText);
      setMessages((prev) => [...prev, { role: 'assistant', content: response }]);
      setIsThinking(false);
    }, 800 + Math.random() * 1200);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* Floating Beacon Button — black circle with guitar + sound waves */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 w-16 h-16 bg-black rounded-full shadow-lg shadow-black/50 flex items-center justify-center hover:scale-105 transition-all border border-white/5"
          style={{ overflow: 'hidden' }}
          title="Open Beacon"
        >
          <BeaconGuitar size={52} />
        </button>
      )}
      {/* Chat Drawer */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-96 h-[520px] bg-primary-light border border-white/10 rounded-2xl shadow-2xl shadow-black/50 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-accent/20 to-accent/5 border-b border-white/10">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 bg-black rounded-full flex items-center justify-center overflow-hidden">
                <BeaconGuitar size={30} />
              </div>
              <div>
                <h3 className="text-white font-semibold text-sm">Beacon</h3>
                <p className="text-gray-500 text-xs">Your music assistant</p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 hover:bg-white/10 rounded-lg transition-colors"
            >
              <X className="w-4 h-4 text-gray-400" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-accent text-white rounded-br-md'
                      : 'bg-white/5 text-gray-300 border border-white/10 rounded-bl-md'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
            {isThinking && (
              <div className="flex justify-start">
                <div className="bg-white/5 border border-white/10 rounded-2xl rounded-bl-md px-4 py-3">
                  <div className="flex gap-1.5">
                    <div className="w-2 h-2 bg-accent/60 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-2 h-2 bg-accent/60 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-2 h-2 bg-accent/60 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Suggestions (only show when few messages) */}
          {messages.length <= 2 && !isThinking && (
            <div className="px-4 pb-2 flex flex-wrap gap-1.5">
              {BEACON_SUGGESTIONS.slice(0, 3).map((s) => (
                <button
                  key={s}
                  onClick={() => handleSend(s)}
                  className="px-2.5 py-1 bg-white/5 border border-white/10 rounded-full text-xs text-gray-400 hover:text-accent hover:border-accent/30 transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          {/* Input */}
          <div className="px-3 py-3 border-t border-white/10">
            <div className="flex items-center gap-2 bg-primary border border-white/10 rounded-xl px-3 py-2 focus-within:border-accent/50 transition-colors">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask Beacon anything..."
                className="flex-1 bg-transparent text-white text-sm placeholder-gray-500 outline-none"
              />
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || isThinking}
                className="p-1.5 bg-accent/20 rounded-lg hover:bg-accent/30 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4 text-accent" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
// ─── Contextual response generator ───
function generateResponse(userMessage) {
  const msg = userMessage.toLowerCase();

  if (msg.includes('trust score') || msg.includes('trust')) {
    return "Your trust score is calculated from your concert history, stories written, connections, and successful ticket exchanges. The more active you are in the community, the higher your score climbs. Check the Exchange tab to see your current score and breakdown.";
  }

  if (msg.includes('ticket') || msg.includes('exchange') || msg.includes('find tickets')) {
    return "Head to the Tickets page and check the Exchange tab. You'll see available listings from the community, all at face value. Friends get priority in the queue. You can also post a 'wanted' listing if you're looking for something specific.";
  }

  if (msg.includes('community') || msg.includes('happening') || msg.includes("what's new")) {
    return "The community exchange is growing! Check the Tickets page for available listings from fellow music lovers. You can also visit your Connections to see who's in your circle and discover new people through shared music taste.";
  }

  if (msg.includes('similar') || msg.includes('recommend') || msg.includes('discover')) {
    return "Based on your collection, I'd suggest exploring the Discover page and checking out artists your connections are into. Your music taste is shaped by real experience, not algorithms. The best recommendations come from people who've been in the same rooms as you.";
  }

  if (msg.includes('concert') || msg.includes('show') || msg.includes('live')) {
    return "Your concert history is in the Collection page under Concerts. Each show is part of your story. You can also scan physical ticket stubs in the Tickets page to build your visual scrapbook.";
  }
  if (msg.includes('story') || msg.includes('stories') || msg.includes('write')) {
    return "Stories are the heart of OML. Head to the Collection page and check out Stories. You can write about discoveries, live shows, the people you've shared music with, or the places where the music found you.";
  }

  if (msg.includes('album') || msg.includes('collection') || msg.includes('vinyl')) {
    return "Your album collection lives in the Collection page. You can organize by artist, rate albums, and track formats. Every album has a place in your autobiographical timeline.";
  }

  if (msg.includes('hello') || msg.includes('hi') || msg.includes('hey')) {
    return "Hey! Good to see you. What can I help with today? I can guide you around OML, help with the ticket exchange, or just talk music.";
  }

  if (msg.includes('help') || msg.includes('what can you do')) {
    return "I can help with a bunch of things: navigating your collection, understanding the ticket exchange system, finding music through your connections, writing stories about your music journey, or just pointing you to the right page. What sounds good?";
  }

  if (msg.includes('face value') || msg.includes('scalp') || msg.includes('markup')) {
    return "Open Ticket enforces face-value-only pricing. No scalpers, no bots, no markups. The Equitable Distribution Engine limits purchases to 4 per event and 10 per day, and friends get priority. Everyone gets a fair shot.";
  }

  // Default contextual response
  const defaults = [
    "That's interesting! You might want to check out the Collection page to dig deeper into your music history, or head to the Exchange if you're looking for tickets.",
    "Good question. The best way to explore that is through your Collection. Your music journey is all documented there, from discovery stories to concert memories.",
    "I'm still learning, but I'd suggest checking the relevant page. Your Dashboard has a quick overview, and each section goes deeper. What specifically are you looking for?",
    "I hear you. Music is personal, and OML is built around that idea. Every feature connects back to your real experience. Want me to point you somewhere specific?",
  ];

  return defaults[Math.floor(Math.random() * defaults.length)];
}

export default Beacon;
