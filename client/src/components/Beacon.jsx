import React, { useState, useRef, useEffect } from 'react';
import { X, Send } from 'lucide-react';

// ─── Global animation styles (injected once into <head>) ───
const BEACON_ANIM_ID = 'beacon-guitar-anims';
function ensureAnimStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(BEACON_ANIM_ID)) return;
  const style = document.createElement('style');
  style.id = BEACON_ANIM_ID;
  style.textContent = `
    @keyframes bg-sway {
      0%, 100% { transform: rotate(-5deg); }
      50% { transform: rotate(5deg); }
    }
    @keyframes bg-strum1 {
      0%, 100% { transform: translateX(0); }
      25% { transform: translateX(-2px); }
      75% { transform: translateX(2px); }
    }
    @keyframes bg-strum2 {
      0%, 100% { transform: translateX(0); }
      33% { transform: translateX(1.6px); }
      66% { transform: translateX(-1.6px); }
    }
    @keyframes bg-strum3 {
      0%, 100% { transform: translateX(0); }
      20% { transform: translateX(-1.2px); }
      80% { transform: translateX(1.2px); }
    }
    @keyframes bg-ring1 {
      0% { r: 6; opacity: 0.8; stroke-width: 1.5; }
      100% { r: 22; opacity: 0; stroke-width: 0.3; }
    }
    @keyframes bg-ring2 {
      0% { r: 6; opacity: 0.7; stroke-width: 1.2; }
      100% { r: 20; opacity: 0; stroke-width: 0.3; }
    }
    @keyframes bg-wavyL {
      0%, 100% { opacity: 0.1; }
      40% { opacity: 0.8; }
      70% { opacity: 0.5; }
    }
    @keyframes bg-wavyR {
      0%, 100% { opacity: 0.1; }
      50% { opacity: 0.8; }
      80% { opacity: 0.4; }
    }
  `;
  document.head.appendChild(style);
}

// ─── Apple-style Guitar SVG with playing strings and sound waves ───
function BeaconGuitar({ size = 56 }) {
  useEffect(() => { ensureAnimStyles(); }, []);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="bg-grad-body" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#F5C34B" />
          <stop offset="35%" stopColor="#E8A020" />
          <stop offset="65%" stopColor="#C67A12" />
          <stop offset="100%" stopColor="#6B3A0A" />
        </radialGradient>
        <linearGradient id="bg-grad-neck" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#D4A04A" />
          <stop offset="50%" stopColor="#E8B860" />
          <stop offset="100%" stopColor="#C89038" />
        </linearGradient>
        <radialGradient id="bg-grad-hole" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1a0a00" />
          <stop offset="100%" stopColor="#0d0500" />
        </radialGradient>
        <linearGradient id="bg-grad-str" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E8E0D0" />
          <stop offset="50%" stopColor="#F5F0E8" />
          <stop offset="100%" stopColor="#D0C8B8" />
        </linearGradient>
      </defs>

      {/* === Whole guitar sways gently === */}
      <g style={{
        animation: 'bg-sway 3s ease-in-out infinite',
        transformOrigin: '50px 50px',
      }}>

        {/* === Sound wave RINGS expanding from sound hole === */}
        <circle cx="50" cy="57" r="6" stroke="#F5C34B" fill="none"
          style={{ animation: 'bg-ring1 1.8s ease-out 0s infinite' }} />
        <circle cx="50" cy="57" r="6" stroke="#FFD866" fill="none"
          style={{ animation: 'bg-ring1 1.8s ease-out 0.6s infinite' }} />
        <circle cx="50" cy="57" r="6" stroke="#F5C34B" fill="none"
          style={{ animation: 'bg-ring2 1.8s ease-out 1.2s infinite' }} />

        {/* === Bold wavy audio lines — LEFT side === */}
        <path d="M 24 46 Q 19 52, 24 58 Q 29 64, 24 70" stroke="#FFD866" strokeWidth="2" fill="none" strokeLinecap="round"
          style={{ animation: 'bg-wavyL 1.4s ease-in-out 0s infinite' }} />
        <path d="M 17 43 Q 10 52, 17 61 Q 24 70, 17 78" stroke="#F5C34B" strokeWidth="1.8" fill="none" strokeLinecap="round"
          style={{ animation: 'bg-wavyL 1.4s ease-in-out 0.3s infinite' }} />
        <path d="M 10 40 Q 2 52, 10 64 Q 18 76, 10 85" stroke="#E8A020" strokeWidth="1.5" fill="none" strokeLinecap="round"
          style={{ animation: 'bg-wavyL 1.4s ease-in-out 0.6s infinite' }} />

        {/* === Bold wavy audio lines — RIGHT side === */}
        <path d="M 76 46 Q 81 52, 76 58 Q 71 64, 76 70" stroke="#FFD866" strokeWidth="2" fill="none" strokeLinecap="round"
          style={{ animation: 'bg-wavyR 1.4s ease-in-out 0.15s infinite' }} />
        <path d="M 83 43 Q 90 52, 83 61 Q 76 70, 83 78" stroke="#F5C34B" strokeWidth="1.8" fill="none" strokeLinecap="round"
          style={{ animation: 'bg-wavyR 1.4s ease-in-out 0.45s infinite' }} />
        <path d="M 90 40 Q 98 52, 90 64 Q 82 76, 90 85" stroke="#E8A020" strokeWidth="1.5" fill="none" strokeLinecap="round"
          style={{ animation: 'bg-wavyR 1.4s ease-in-out 0.75s infinite' }} />

        {/* === Guitar body === */}
        {/* Shadow */}
        <path
          d="M 50 88 C 34 88, 26 78, 26 69 C 26 62, 31 58, 35 55.5 C 31 53, 27 48, 27 41 C 27 32, 35 26, 50 26 C 65 26, 73 32, 73 41 C 73 48, 69 53, 65 55.5 C 69 58, 74 62, 74 69 C 74 78, 66 88, 50 88 Z"
          fill="rgba(0,0,0,0.3)" transform="translate(1, 1)"
        />
        {/* Main body — warm sunburst */}
        <path
          d="M 50 88 C 34 88, 26 78, 26 69 C 26 62, 31 58, 35 55.5 C 31 53, 27 48, 27 41 C 27 32, 35 26, 50 26 C 65 26, 73 32, 73 41 C 73 48, 69 53, 65 55.5 C 69 58, 74 62, 74 69 C 74 78, 66 88, 50 88 Z"
          fill="url(#bg-grad-body)" stroke="#4A2508" strokeWidth="1.5"
        />
        {/* Cream binding */}
        <path
          d="M 50 86 C 36 86, 28.5 77, 28.5 69 C 28.5 63, 32.5 59, 36 57 C 32.5 54.5, 29 49, 29 42 C 29 34, 36 28, 50 28 C 64 28, 71 34, 71 42 C 71 49, 67.5 54.5, 64 57 C 67.5 59, 71.5 63, 71.5 69 C 71.5 77, 64 86, 50 86 Z"
          stroke="#F5E8C8" strokeWidth="0.6" fill="none" opacity="0.5"
        />

        {/* Pickguard */}
        <path d="M 40 63 Q 50 61, 55 64 Q 56 70, 55 76 Q 50 80, 42 78 Q 39 74, 40 63 Z" fill="#3D1A04" opacity="0.35" />

        {/* Sound hole */}
        <circle cx="50" cy="60" r="8" fill="url(#bg-grad-hole)" />
        {/* Rosette */}
        <circle cx="50" cy="60" r="9.5" stroke="#8B5E2F" strokeWidth="1.8" fill="none" />
        <circle cx="50" cy="60" r="10.5" stroke="#F5E8C8" strokeWidth="0.4" fill="none" opacity="0.6" />
        <circle cx="50" cy="60" r="10" stroke="#D4A04A" strokeWidth="0.3" strokeDasharray="1.2 1.8" fill="none" opacity="0.7" />

        {/* Bridge */}
        <rect x="44" y="74" width="12" height="2.5" rx="1" fill="#3D1A04" stroke="#2A1003" strokeWidth="0.5" />
        <rect x="44.5" y="73.5" width="11" height="1" rx="0.5" fill="#F5E8C8" opacity="0.8" />

        {/* Neck */}
        <rect x="46" y="8" width="8" height="20" rx="1.5" fill="url(#bg-grad-neck)" stroke="#4A2508" strokeWidth="1.2" />
        <rect x="46.5" y="8" width="7" height="19" rx="1" fill="#2A1505" opacity="0.6" />
        {[11, 14, 17, 20, 23].map((y, i) => (
          <line key={`fr-${i}`} x1="46.8" y1={y} x2="53.2" y2={y} stroke="#C8B898" strokeWidth="0.5" opacity="0.6" />
        ))}

        {/* Headstock */}
        <path d="M 45 9 L 45 3 Q 45 0.5, 47 0.5 L 53 0.5 Q 55 0.5, 55 3 L 55 9" fill="url(#bg-grad-neck)" stroke="#4A2508" strokeWidth="1.2" />
        {/* Tuning pegs */}
        {[3, 6, 9].map(y => (
          <React.Fragment key={`tp-${y}`}>
            <circle cx="43" cy={y} r="1.6" fill="#C0C0C0" stroke="#888" strokeWidth="0.4" />
            <circle cx="57" cy={y} r="1.6" fill="#C0C0C0" stroke="#888" strokeWidth="0.4" />
          </React.Fragment>
        ))}
        <rect x="46.5" y="9" width="7" height="1" rx="0.3" fill="#F5E8C8" opacity="0.8" />

        {/* === Six vibrating strings === */}
        {[
          { x: 47.5, w: 0.9, anim: 'bg-strum1', dur: '0.14s' },
          { x: 48.5, w: 0.75, anim: 'bg-strum2', dur: '0.12s' },
          { x: 49.5, w: 0.6, anim: 'bg-strum3', dur: '0.10s' },
          { x: 50.5, w: 0.5, anim: 'bg-strum2', dur: '0.11s' },
          { x: 51.5, w: 0.4, anim: 'bg-strum1', dur: '0.09s' },
          { x: 52.5, w: 0.35, anim: 'bg-strum3', dur: '0.13s' },
        ].map((s, i) => (
          <line key={`s-${i}`}
            x1={s.x} y1="2" x2={s.x} y2="74"
            stroke="url(#bg-grad-str)" strokeWidth={s.w} opacity="0.85"
            style={{
              animation: `${s.anim} ${s.dur} ease-in-out infinite`,
              transformOrigin: `${s.x}px 38px`,
            }}
          />
        ))}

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
      content: "Hey! I'm Beacon, your Rizzona assistant. I can help you explore your collection, find tickets, discover new music, and more. What's on your mind?",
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
      {/* Floating Beacon — black circle, guitar with sound waves */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 w-16 h-16 rounded-full shadow-lg shadow-black/50 flex items-center justify-center hover:scale-110 transition-transform border border-white/5"
          style={{ background: 'rgba(0,0,0,0.5)', overflow: 'visible', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          title="Open Beacon"
        >
          <BeaconGuitar size={54} />
        </button>
      )}
      {/* Chat Drawer */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-96 h-[520px] bg-primary-light border border-white/10 rounded-2xl shadow-2xl shadow-black/50 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-accent/20 to-accent/5 border-b border-white/10">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.5)' }}>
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

          {/* Suggestions */}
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
    return "Stories are the heart of Rizzona. Head to the Collection page and check out Stories. You can write about discoveries, live shows, the people you've shared music with, or the places where the music found you.";
  }
  if (msg.includes('album') || msg.includes('collection') || msg.includes('vinyl')) {
    return "Your album collection lives in the Collection page. You can organize by artist, rate albums, and track formats. Every album has a place in your autobiographical timeline.";
  }
  if (msg.includes('hello') || msg.includes('hi') || msg.includes('hey')) {
    return "Hey! Good to see you. What can I help with today? I can guide you around Rizzona, help with the ticket exchange, or just talk music.";
  }
  if (msg.includes('help') || msg.includes('what can you do')) {
    return "I can help with a bunch of things: navigating your collection, understanding the ticket exchange system, finding music through your connections, writing stories about your music journey, or just pointing you to the right page. What sounds good?";
  }
  if (msg.includes('face value') || msg.includes('scalp') || msg.includes('markup')) {
    return "Open Ticket enforces face-value-only pricing. No scalpers, no bots, no markups. The Equitable Distribution Engine limits purchases to 4 per event and 10 per day, and friends get priority. Everyone gets a fair shot.";
  }

  const defaults = [
    "That's interesting! You might want to check out the Collection page to dig deeper into your music history, or head to the Exchange if you're looking for tickets.",
    "Good question. The best way to explore that is through your Collection. Your music journey is all documented there, from discovery stories to concert memories.",
    "I'm still learning, but I'd suggest checking the relevant page. Your Dashboard has a quick overview, and each section goes deeper. What specifically are you looking for?",
    "I hear you. Music is personal, and Rizzona is built around that idea. Every feature connects back to your real experience. Want me to point you somewhere specific?",
  ];
  return defaults[Math.floor(Math.random() * defaults.length)];
}

export default Beacon;
