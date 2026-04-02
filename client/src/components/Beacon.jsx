import React, { useState, useRef, useEffect } from 'react';
import { X, Send, ChevronDown } from 'lucide-react';

const beaconStyles = `
@keyframes beacon-rock {
  0%, 100% { transform: rotate(-6deg); }
  50% { transform: rotate(6deg); }
}
@keyframes beacon-vibe {
  0%, 100% { transform: scale(1) rotate(-6deg); }
  25% { transform: scale(1.03) rotate(0deg); }
  50% { transform: scale(1) rotate(6deg); }
  75% { transform: scale(0.97) rotate(0deg); }
}
`;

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
      <style>{beaconStyles}</style>
      {/* Floating Beacon Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 w-14 h-14 bg-accent rounded-full shadow-lg shadow-accent/30 flex items-center justify-center hover:bg-accent-dark hover:scale-105 transition-all group"
          title="Open Beacon"
        >
          <span
            style={{
              fontSize: '28px',
              lineHeight: 1,
              display: 'inline-block',
              animation: 'beacon-vibe 4s ease-in-out infinite',
              transformOrigin: 'center center',
            }}
            role="img"
            aria-label="guitar"
          >🎸</span>
          <span className="absolute -top-1 -right-1 w-3 h-3 bg-green-400 rounded-full border-2 border-primary" />
        </button>
      )}
      {/* Chat Drawer */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-96 h-[520px] bg-primary-light border border-white/10 rounded-2xl shadow-2xl shadow-black/50 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-accent/20 to-accent/5 border-b border-white/10">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-accent/20 rounded-full flex items-center justify-center">
                <span
                  style={{
                    fontSize: '18px',
                    lineHeight: 1,
                    display: 'inline-block',
                    animation: 'beacon-rock 4s ease-in-out infinite',
                    transformOrigin: 'center center',
                  }}
                  role="img"
                  aria-label="guitar"
                >🎸</span>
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