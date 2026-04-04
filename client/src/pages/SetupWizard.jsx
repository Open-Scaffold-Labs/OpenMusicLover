import React, { useState, useRef, useCallback } from 'react';
import { put } from '../utils/api';
import {
  ChevronRight,
  ChevronLeft,
  Disc3,
  Upload,
  Camera,
  FileSpreadsheet,
  Music,
  Headphones,
  Radio,
  Smartphone,
  Monitor,
  User,
  MapPin,
  Check,
  X,
  SkipForward,
  Sparkles,
  Image,
  Link,
  Users,
  TicketCheck,
  Plus,
  Trash2,
  Heart,
  BookOpen,
} from 'lucide-react';
import { post } from '../utils/api';

// ============================================================
// SETUP WIZARD — Apple Setup Assistant style
// Optional steps, skip anything, come back later
// ============================================================

const STEPS = [
  { id: 'welcome', label: 'Welcome', icon: Disc3 },
  { id: 'memory', label: 'First Memory', icon: Heart },
  { id: 'import', label: 'Import Data', icon: FileSpreadsheet },
  { id: 'stubs', label: 'Ticket Stubs', icon: TicketCheck },
  { id: 'tech', label: 'Music Tech', icon: Headphones },
  { id: 'genres', label: 'Genre Journey', icon: Music },
  { id: 'connect', label: 'Connect', icon: Link },
  { id: 'ready', label: 'Music Life Brief', icon: Sparkles },
];

function SetupWizard({ user, onComplete }) {
  const [currentStep, setCurrentStep] = useState(0);
  const [wizardData, setWizardData] = useState({
    // Step 1: Welcome
    displayName: user?.username || '',
    hometown: '',
    currentCity: '',
    // Step 2: First Musical Memory
    firstMemory: '',
    firstSong: '',
    firstAge: '',
    musicInfluencer: '',
    // Step 3: Import
    importedFiles: [],
    importedRows: [],
    // Step 3: Stubs
    scannedStubs: [],
    // Step 4: Tech
    ownedDevices: [],
    // Step 5: Genres
    genrePhases: [],
    // Step 6: Connect
    spotifyConnected: false,
    // Summary
    musicLifeBrief: '',
  });

  const updateData = (updates) => {
    setWizardData((prev) => ({ ...prev, ...updates }));
  };

  const next = () => setCurrentStep((s) => Math.min(s + 1, STEPS.length - 1));
  const prev = () => setCurrentStep((s) => Math.max(s - 1, 0));
  const goTo = (idx) => setCurrentStep(idx);

  const handleFinish = () => {
    // Persist wizard completion to server + localStorage fallback
    localStorage.setItem('oml_wizard_complete', 'true');
    localStorage.setItem('oml_wizard_data', JSON.stringify(wizardData));
    put('/settings', { wizard_complete: true, wizard_data: wizardData }).catch(() => {});
    onComplete(wizardData);
  };

  const step = STEPS[currentStep];

  return (
    <div className="min-h-screen bg-primary flex flex-col">
      {/* Progress Bar */}
      <div className="bg-primary-light border-b border-white/10 px-6 py-4">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Disc3 className="w-5 h-5 text-accent" />
              <span className="text-white font-semibold font-display">Rizzona Setup</span>
            </div>
            <button
              onClick={handleFinish}
              className="text-sm text-gray-500 hover:text-gray-300 transition-colors"
            >
              Skip Setup
            </button>
          </div>
          {/* Step indicators */}
          <div className="flex gap-1">
            {STEPS.map((s, i) => (
              <button
                key={s.id}
                onClick={() => goTo(i)}
                className={`flex-1 h-1.5 rounded-full transition-all ${
                  i < currentStep ? 'bg-accent' : i === currentStep ? 'bg-accent/60' : 'bg-white/10'
                }`}
                title={s.label}
              />
            ))}
          </div>
          {/* Step labels */}
          <div className="flex justify-between mt-2">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.id}
                  onClick={() => goTo(i)}
                  className={`flex items-center gap-1 text-xs transition-colors ${
                    i === currentStep ? 'text-accent' : i < currentStep ? 'text-gray-400' : 'text-gray-600'
                  }`}
                >
                  {i < currentStep ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Icon className="w-3 h-3" />
                  )}
                  <span className="hidden md:inline">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Step Content */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl">
          {step.id === 'welcome' && <WelcomeStep data={wizardData} updateData={updateData} />}
          {step.id === 'memory' && <FirstMemoryStep data={wizardData} updateData={updateData} />}
          {step.id === 'import' && <ImportStep data={wizardData} updateData={updateData} />}
          {step.id === 'stubs' && <StubsStep data={wizardData} updateData={updateData} />}
          {step.id === 'tech' && <TechStep data={wizardData} updateData={updateData} />}
          {step.id === 'genres' && <GenresStep data={wizardData} updateData={updateData} />}
          {step.id === 'connect' && <ConnectStep data={wizardData} updateData={updateData} />}
          {step.id === 'ready' && <ReadyStep data={wizardData} />}
        </div>
      </div>

      {/* Navigation */}
      <div className="bg-primary-light border-t border-white/10 px-6 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <button
            onClick={prev}
            disabled={currentStep === 0}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg transition-colors ${
              currentStep === 0
                ? 'text-gray-600 cursor-not-allowed'
                : 'text-gray-300 hover:bg-white/10'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>

          <div className="flex gap-3">
            {currentStep < STEPS.length - 1 && (
              <button
                onClick={next}
                className="flex items-center gap-2 px-3 py-2 text-gray-500 hover:text-gray-300 text-sm transition-colors"
              >
                <SkipForward className="w-4 h-4" />
                Skip
              </button>
            )}
            {currentStep < STEPS.length - 1 ? (
              <button
                onClick={next}
                className="flex items-center gap-2 px-6 py-2.5 bg-accent text-white rounded-lg hover:bg-accent-dark transition-colors"
              >
                Continue
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleFinish}
                className="flex items-center gap-2 px-6 py-2.5 bg-accent text-white rounded-lg hover:bg-accent-dark transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Let's Go
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// STEP 1: WELCOME
// ============================================================
function WelcomeStep({ data, updateData }) {
  return (
    <div className="text-center space-y-8">
      <div>
        <Disc3 className="w-16 h-16 text-accent mx-auto mb-4" />
        <h1 className="text-4xl font-display font-bold text-white mb-3">Welcome to Rizzona</h1>
        <p className="text-gray-400 text-lg max-w-lg mx-auto">
          Let's set up your music life. Every step is optional — skip anything and come back later.
        </p>
      </div>

      <div className="max-w-sm mx-auto space-y-4 text-left">
        <div>
          <label className="text-sm text-gray-400 mb-1 block">Your name</label>
          <input
            type="text"
            value={data.displayName}
            onChange={(e) => updateData({ displayName: e.target.value })}
            placeholder="How should we address you?"
            className="w-full bg-primary-light border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:border-accent focus:outline-none text-lg"
          />
        </div>
        <div>
          <label className="text-sm text-gray-400 mb-1 block flex items-center gap-1">
            <MapPin className="w-3 h-3" /> Where did you grow up?
          </label>
          <input
            type="text"
            value={data.hometown}
            onChange={(e) => updateData({ hometown: e.target.value })}
            placeholder="City, State"
            className="w-full bg-primary-light border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
          />
        </div>
        <div>
          <label className="text-sm text-gray-400 mb-1 block flex items-center gap-1">
            <MapPin className="w-3 h-3" /> Where do you live now?
          </label>
          <input
            type="text"
            value={data.currentCity}
            onChange={(e) => updateData({ currentCity: e.target.value })}
            placeholder="City, State"
            className="w-full bg-primary-light border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}

// ============================================================
// STEP 2: FIRST MUSICAL MEMORY
// ============================================================
function FirstMemoryStep({ data, updateData }) {
  return (
    <div className="space-y-8">
      <div className="text-center">
        <Heart className="w-12 h-12 text-accent mx-auto mb-3" />
        <h2 className="text-3xl font-bold text-white mb-2">Your First Musical Memory</h2>
        <p className="text-gray-400 max-w-lg mx-auto">
          Before playlists and algorithms — what's the earliest moment music meant something to you?
        </p>
      </div>

      <div className="max-w-md mx-auto space-y-5">
        <div>
          <label className="text-sm text-gray-400 mb-1 block">
            What was the first song or album that really hit you?
          </label>
          <input
            type="text"
            value={data.firstSong}
            onChange={(e) => updateData({ firstSong: e.target.value })}
            placeholder="e.g., 'Bohemian Rhapsody' or 'Nevermind'"
            className="w-full bg-primary-light border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label className="text-sm text-gray-400 mb-1 block">
            How old were you?
          </label>
          <input
            type="text"
            value={data.firstAge}
            onChange={(e) => updateData({ firstAge: e.target.value })}
            placeholder="e.g., '8' or 'around 12'"
            className="w-full bg-primary-light border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label className="text-sm text-gray-400 mb-1 block">
            Who introduced you to music? (parent, sibling, friend, radio...)
          </label>
          <input
            type="text"
            value={data.musicInfluencer}
            onChange={(e) => updateData({ musicInfluencer: e.target.value })}
            placeholder="e.g., 'My older brother' or 'College radio'"
            className="w-full bg-primary-light border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label className="text-sm text-gray-400 mb-1 block">
            Tell the story — what happened, where were you, how did it feel?
          </label>
          <textarea
            value={data.firstMemory}
            onChange={(e) => updateData({ firstMemory: e.target.value })}
            placeholder="Take your time. This is your origin story..."
            rows={5}
            className="w-full bg-primary-light border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:border-accent focus:outline-none resize-none"
          />
        </div>
      </div>
    </div>
  );
}

// ============================================================
// STEP 3: IMPORT DATA — Spreadsheet drag & drop
// ============================================================
function ImportStep({ data, updateData }) {
  const fileInputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);

  const handleFiles = useCallback(async (files) => {
    const file = files[0];
    if (!file) return;

    const ext = file.name.split('.').pop().toLowerCase();
    if (!['csv', 'tsv', 'xlsx', 'xls'].includes(ext)) {
      setError('Please upload a CSV, TSV, or Excel file.');
      return;
    }

    setError(null);
    setParsing(true);

    try {
      if (ext === 'csv' || ext === 'tsv') {
        const text = await file.text();
        const delimiter = ext === 'tsv' ? '\t' : ',';
        const lines = text.split('\n').filter((l) => l.trim());
        const headers = lines[0].split(delimiter).map((h) => h.trim().replace(/^"|"$/g, ''));
        const rows = lines.slice(1).map((line) => {
          const vals = line.split(delimiter).map((v) => v.trim().replace(/^"|"$/g, ''));
          const obj = {};
          headers.forEach((h, i) => { obj[h] = vals[i] || ''; });
          return obj;
        });

        setPreview({ filename: file.name, headers, rowCount: rows.length, sampleRows: rows.slice(0, 5) });
        updateData({
          importedFiles: [...data.importedFiles, { name: file.name, type: ext, rowCount: rows.length }],
          importedRows: [...data.importedRows, ...rows],
        });
      } else {
        // For Excel files, we'd use SheetJS in production
        // For now, show a message
        setPreview({ filename: file.name, headers: ['Excel file detected'], rowCount: 0, sampleRows: [] });
        updateData({
          importedFiles: [...data.importedFiles, { name: file.name, type: ext, rowCount: 0 }],
        });
      }
    } catch (err) {
      setError('Error reading file: ' + err.message);
    } finally {
      setParsing(false);
    }
  }, [data, updateData]);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <FileSpreadsheet className="w-12 h-12 text-accent mx-auto mb-3" />
        <h2 className="text-3xl font-bold text-white mb-2">Import Your Data</h2>
        <p className="text-gray-400 max-w-lg mx-auto">
          Got a spreadsheet of your vinyl collection? A CSV of concerts you've attended?
          A list of albums? Drag it here. We'll figure out the rest.
        </p>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all ${
          dragOver
            ? 'border-accent bg-accent/10'
            : 'border-white/20 hover:border-white/40 hover:bg-white/5'
        }`}
      >
        <Upload className={`w-10 h-10 mx-auto mb-3 ${dragOver ? 'text-accent' : 'text-gray-500'}`} />
        <p className="text-white font-medium mb-1">
          {dragOver ? 'Drop it here!' : 'Drag & drop your spreadsheet'}
        </p>
        <p className="text-gray-500 text-sm">or click to browse — CSV, TSV, Excel (.xlsx)</p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.xlsx,.xls"
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-red-400 text-sm">
          {error}
        </div>
      )}

      {parsing && (
        <div className="text-center py-4">
          <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-accent mx-auto mb-2"></div>
          <p className="text-gray-400 text-sm">Reading your file...</p>
        </div>
      )}

      {/* Preview */}
      {preview && !parsing && (
        <div className="bg-primary-light border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-green-400" />
              <span className="text-white font-medium">{preview.filename}</span>
            </div>
            <span className="text-gray-500 text-sm">{preview.rowCount} rows</span>
          </div>
          {preview.sampleRows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    {preview.headers.map((h) => (
                      <th key={h} className="text-left text-xs text-gray-500 uppercase px-2 py-1 border-b border-white/10">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.sampleRows.map((row, i) => (
                    <tr key={i}>
                      {preview.headers.map((h) => (
                        <td key={h} className="text-gray-300 px-2 py-1 border-b border-white/5 truncate max-w-[150px]">{row[h]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.rowCount > 5 && (
                <p className="text-gray-600 text-xs mt-2">Showing first 5 of {preview.rowCount} rows</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Already imported files */}
      {data.importedFiles.length > 0 && !preview && (
        <div className="space-y-2">
          <p className="text-sm text-gray-400">Imported files:</p>
          {data.importedFiles.map((f, i) => (
            <div key={i} className="flex items-center gap-2 bg-primary-light border border-white/10 rounded-lg px-3 py-2">
              <FileSpreadsheet className="w-4 h-4 text-accent" />
              <span className="text-white text-sm">{f.name}</span>
              <span className="text-gray-500 text-xs">({f.rowCount} rows)</span>
            </div>
          ))}
        </div>
      )}

      {/* Helpful hints */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { title: 'Vinyl Collection', desc: 'Artist, album, year, format' },
          { title: 'Concert History', desc: 'Date, artist, venue, city' },
          { title: 'Ratings/Reviews', desc: 'Album, rating, notes' },
        ].map((hint) => (
          <div key={hint.title} className="bg-primary-light/50 border border-white/5 rounded-lg p-3 text-center">
            <p className="text-white text-sm font-medium">{hint.title}</p>
            <p className="text-gray-500 text-xs mt-1">{hint.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// STEP 3: TICKET STUBS — Batch photo upload
// ============================================================
function StubsStep({ data, updateData }) {
  const fileInputRef = useRef(null);

  const handleFiles = (files) => {
    const newStubs = [];
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        newStubs.push({
          id: `stub-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          image: e.target.result,
          filename: file.name,
          artist: '',
          venue: '',
          date: '',
        });
        if (newStubs.length === files.length || newStubs.length === Array.from(files).filter(f => f.type.startsWith('image/')).length) {
          updateData({ scannedStubs: [...data.scannedStubs, ...newStubs] });
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const removeStub = (id) => {
    updateData({ scannedStubs: data.scannedStubs.filter((s) => s.id !== id) });
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <TicketCheck className="w-12 h-12 text-accent mx-auto mb-3" />
        <h2 className="text-3xl font-bold text-white mb-2">Scan Your Ticket Stubs</h2>
        <p className="text-gray-400 max-w-lg mx-auto">
          Got a drawer full of old ticket stubs? Concert wristbands? Receipts?
          Photograph them now or skip this and add them later from the Tickets page.
        </p>
      </div>

      {/* Upload area */}
      <div
        onClick={() => fileInputRef.current?.click()}
        className="border-2 border-dashed border-white/20 rounded-2xl p-8 text-center cursor-pointer hover:border-white/40 hover:bg-white/5 transition-all"
      >
        <Camera className="w-10 h-10 text-gray-500 mx-auto mb-3" />
        <p className="text-white font-medium mb-1">Take photos or upload images</p>
        <p className="text-gray-500 text-sm">Select multiple files at once</p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          capture="environment"
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />
      </div>

      {/* Stub grid */}
      {data.scannedStubs.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm text-gray-400">{data.scannedStubs.length} stub{data.scannedStubs.length !== 1 ? 's' : ''} scanned</p>
          <div className="grid grid-cols-3 gap-3">
            {data.scannedStubs.map((stub) => (
              <div key={stub.id} className="relative group">
                <img
                  src={stub.image}
                  alt={stub.filename}
                  className="w-full h-32 object-cover rounded-lg border border-white/10"
                />
                <button
                  onClick={() => removeStub(stub.id)}
                  className="absolute top-1 right-1 p-1 bg-black/60 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-3 h-3 text-white" />
                </button>
                <p className="text-xs text-gray-500 mt-1 truncate">{stub.filename}</p>
              </div>
            ))}
            {/* Add more button */}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="h-32 border-2 border-dashed border-white/10 rounded-lg flex flex-col items-center justify-center text-gray-500 hover:text-gray-300 hover:border-white/20 transition-colors"
            >
              <Plus className="w-6 h-6" />
              <span className="text-xs mt-1">Add more</span>
            </button>
          </div>
        </div>
      )}

      <p className="text-center text-gray-600 text-sm">
        You can always add more stubs later from the Tickets page
      </p>
    </div>
  );
}

// ============================================================
// STEP 4: MUSIC TECH — Visual device picker
// ============================================================
const DEVICE_OPTIONS = [
  { id: 'vinyl', label: 'Record Player / Turntable', era: '1920s-present', emoji: '🎵' },
  { id: 'radio', label: 'AM/FM Radio', era: '1920s-present', emoji: '📻' },
  { id: '8track', label: '8-Track Player', era: '1960s-80s', emoji: '📼' },
  { id: 'cassette', label: 'Cassette Player / Boombox', era: '1970s-90s', emoji: '📻' },
  { id: 'walkman', label: 'Sony Walkman', era: '1979-2000s', emoji: '🎧' },
  { id: 'cd_home', label: 'Home CD Player', era: '1984-present', emoji: '💿' },
  { id: 'discman', label: 'Discman / Portable CD', era: '1984-2000s', emoji: '💿' },
  { id: 'minidisc', label: 'MiniDisc Player', era: '1992-2000s', emoji: '💽' },
  { id: 'mp3', label: 'MP3 Player (non-iPod)', era: 'Late 1990s-2000s', emoji: '🎵' },
  { id: 'ipod', label: 'iPod Classic', era: '2001-2014', emoji: '🎵' },
  { id: 'ipod_mini', label: 'iPod Mini / Nano', era: '2004-2017', emoji: '🎵' },
  { id: 'ipod_touch', label: 'iPod Touch', era: '2007-2022', emoji: '📱' },
  { id: 'zune', label: 'Microsoft Zune', era: '2006-2012', emoji: '🎵' },
  { id: 'iphone', label: 'iPhone / Smartphone', era: '2007-present', emoji: '📱' },
  { id: 'bluetooth', label: 'Bluetooth Speaker', era: '2010s-present', emoji: '🔊' },
  { id: 'smart_speaker', label: 'Smart Speaker (Alexa, etc.)', era: '2014-present', emoji: '🔊' },
  { id: 'streaming', label: 'Streaming (Spotify, Apple Music)', era: '2008-present', emoji: '☁️' },
  { id: 'vinyl_revival', label: 'Modern Turntable (vinyl revival)', era: '2010s-present', emoji: '🎵' },
  { id: 'dac', label: 'Hi-Fi DAC / Audiophile Setup', era: '2010s-present', emoji: '🎛️' },
];

function TechStep({ data, updateData }) {
  const toggle = (deviceId) => {
    const current = data.ownedDevices;
    if (current.includes(deviceId)) {
      updateData({ ownedDevices: current.filter((d) => d !== deviceId) });
    } else {
      updateData({ ownedDevices: [...current, deviceId] });
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <Headphones className="w-12 h-12 text-accent mx-auto mb-3" />
        <h2 className="text-3xl font-bold text-white mb-2">Your Music Tech</h2>
        <p className="text-gray-400 max-w-lg mx-auto">
          Tap every device you've ever owned or used regularly.
          Your tech history tells the story of how you listened.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {DEVICE_OPTIONS.map((device) => {
          const selected = data.ownedDevices.includes(device.id);
          return (
            <button
              key={device.id}
              onClick={() => toggle(device.id)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all ${
                selected
                  ? 'bg-accent/15 border-accent/40 text-white'
                  : 'bg-primary-light border-white/10 text-gray-400 hover:border-white/20 hover:text-gray-300'
              }`}
            >
              <span className="text-xl flex-shrink-0">{device.emoji}</span>
              <div className="min-w-0">
                <p className={`text-sm font-medium truncate ${selected ? 'text-white' : ''}`}>{device.label}</p>
                <p className="text-xs text-gray-500">{device.era}</p>
              </div>
              {selected && <Check className="w-4 h-4 text-accent flex-shrink-0 ml-auto" />}
            </button>
          );
        })}
      </div>

      {data.ownedDevices.length > 0 && (
        <p className="text-center text-accent text-sm">
          {data.ownedDevices.length} device{data.ownedDevices.length !== 1 ? 's' : ''} selected
        </p>
      )}
    </div>
  );
}

// ============================================================
// STEP 5: GENRE JOURNEY — Timeline builder
// ============================================================
const GENRE_OPTIONS = [
  'Rock', 'Classic Rock', 'Punk', 'Post-Punk', 'Indie Rock', 'Alternative',
  'Grunge', 'Shoegaze', 'Metal', 'Jazz', 'Blues', 'R&B', 'Soul', 'Funk',
  'Hip-Hop', 'Rap', 'Electronic', 'House', 'Techno', 'Ambient',
  'Folk', 'Country', 'Americana', 'Bluegrass',
  'Pop', 'Synth-Pop', 'New Wave', 'Dance',
  'Classical', 'World', 'Reggae', 'Ska',
  'Psychedelic', 'Garage Rock', 'Lo-Fi', 'Noise', 'Experimental',
  'Emo', 'Hardcore', 'Post-Rock', 'Math Rock', 'Prog',
];

function GenresStep({ data, updateData }) {
  const [newPhase, setNewPhase] = useState({ era: '', genres: [], trigger: '' });

  const addPhase = () => {
    if (!newPhase.era || newPhase.genres.length === 0) return;
    updateData({
      genrePhases: [...data.genrePhases, { ...newPhase, id: Date.now() }],
    });
    setNewPhase({ era: '', genres: [], trigger: '' });
  };

  const removePhase = (id) => {
    updateData({ genrePhases: data.genrePhases.filter((p) => p.id !== id) });
  };

  const toggleGenre = (genre) => {
    setNewPhase((prev) => ({
      ...prev,
      genres: prev.genres.includes(genre)
        ? prev.genres.filter((g) => g !== genre)
        : [...prev.genres, genre],
    }));
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <Music className="w-12 h-12 text-accent mx-auto mb-3" />
        <h2 className="text-3xl font-bold text-white mb-2">Your Genre Journey</h2>
        <p className="text-gray-400 max-w-lg mx-auto">
          Most people don't stay in one genre forever. Map the phases of your musical life —
          what you listened to and when.
        </p>
      </div>

      {/* Existing phases */}
      {data.genrePhases.length > 0 && (
        <div className="space-y-2">
          {data.genrePhases.map((phase, i) => (
            <div key={phase.id} className="flex items-center gap-3 bg-primary-light border border-white/10 rounded-xl px-4 py-3">
              <div className="w-8 h-8 bg-accent/20 rounded-full flex items-center justify-center text-accent text-sm font-bold flex-shrink-0">
                {i + 1}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white font-medium">{phase.era}</p>
                <p className="text-gray-400 text-sm truncate">{phase.genres.join(', ')}</p>
                {phase.trigger && <p className="text-gray-500 text-xs italic">{phase.trigger}</p>}
              </div>
              <button onClick={() => removePhase(phase.id)} className="p-1 hover:bg-white/10 rounded">
                <Trash2 className="w-4 h-4 text-gray-500" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Add new phase */}
      <div className="bg-primary-light border border-white/10 rounded-xl p-4 space-y-4">
        <p className="text-white font-medium text-sm">
          {data.genrePhases.length === 0 ? 'Add your first music phase:' : 'Add another phase:'}
        </p>

        <input
          type="text"
          value={newPhase.era}
          onChange={(e) => setNewPhase({ ...newPhase, era: e.target.value })}
          placeholder="Era (e.g., 'High school 1992-96' or '2000s Brooklyn')"
          className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2.5 text-white placeholder-gray-500 focus:border-accent focus:outline-none"
        />

        <div>
          <p className="text-xs text-gray-500 mb-2">Tap genres from this era:</p>
          <div className="flex flex-wrap gap-1.5">
            {GENRE_OPTIONS.map((genre) => {
              const selected = newPhase.genres.includes(genre);
              return (
                <button
                  key={genre}
                  onClick={() => toggleGenre(genre)}
                  className={`px-2.5 py-1 rounded-full text-xs transition-colors ${
                    selected
                      ? 'bg-accent text-white'
                      : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-gray-300'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </div>

        <input
          type="text"
          value={newPhase.trigger}
          onChange={(e) => setNewPhase({ ...newPhase, trigger: e.target.value })}
          placeholder="What triggered this shift? (optional — a person, album, city, event)"
          className="w-full bg-primary border border-white/10 rounded-lg px-3 py-2.5 text-white placeholder-gray-500 focus:border-accent focus:outline-none text-sm"
        />

        <button
          onClick={addPhase}
          disabled={!newPhase.era || newPhase.genres.length === 0}
          className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg transition-colors ${
            newPhase.era && newPhase.genres.length > 0
              ? 'bg-accent text-white hover:bg-accent-dark'
              : 'bg-white/5 text-gray-600 cursor-not-allowed'
          }`}
        >
          <Plus className="w-4 h-4" />
          Add Phase
        </button>
      </div>
    </div>
  );
}

// ============================================================
// STEP 6: CONNECT — Spotify, friends
// ============================================================
function ConnectStep({ data, updateData }) {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <Link className="w-12 h-12 text-accent mx-auto mb-3" />
        <h2 className="text-3xl font-bold text-white mb-2">Connect Your World</h2>
        <p className="text-gray-400 max-w-lg mx-auto">
          Link your streaming accounts and invite friends. Everything here is optional.
        </p>
      </div>

      <div className="space-y-3 max-w-md mx-auto">
        {/* Spotify */}
        <button
          onClick={() => updateData({ spotifyConnected: !data.spotifyConnected })}
          className={`w-full flex items-center gap-4 px-5 py-4 rounded-xl border transition-all ${
            data.spotifyConnected
              ? 'bg-green-500/10 border-green-500/30'
              : 'bg-primary-light border-white/10 hover:border-white/20'
          }`}
        >
          <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center flex-shrink-0">
            <Music className="w-5 h-5 text-white" />
          </div>
          <div className="text-left flex-1">
            <p className="text-white font-medium">Spotify</p>
            <p className="text-gray-400 text-sm">Import listening history and playlists</p>
          </div>
          {data.spotifyConnected ? (
            <Check className="w-5 h-5 text-green-400" />
          ) : (
            <ChevronRight className="w-5 h-5 text-gray-500" />
          )}
        </button>

        {/* Apple Music */}
        <button className="w-full flex items-center gap-4 px-5 py-4 rounded-xl border bg-primary-light border-white/10 hover:border-white/20 transition-all">
          <div className="w-10 h-10 bg-gradient-to-br from-red-500 to-pink-500 rounded-full flex items-center justify-center flex-shrink-0">
            <Music className="w-5 h-5 text-white" />
          </div>
          <div className="text-left flex-1">
            <p className="text-white font-medium">Apple Music</p>
            <p className="text-gray-400 text-sm">Coming soon</p>
          </div>
          <span className="text-xs text-gray-600 bg-white/5 px-2 py-1 rounded">Soon</span>
        </button>

        {/* Last.fm */}
        <button className="w-full flex items-center gap-4 px-5 py-4 rounded-xl border bg-primary-light border-white/10 hover:border-white/20 transition-all">
          <div className="w-10 h-10 bg-red-600 rounded-full flex items-center justify-center flex-shrink-0">
            <Radio className="w-5 h-5 text-white" />
          </div>
          <div className="text-left flex-1">
            <p className="text-white font-medium">Last.fm</p>
            <p className="text-gray-400 text-sm">Import scrobble history</p>
          </div>
          <span className="text-xs text-gray-600 bg-white/5 px-2 py-1 rounded">Soon</span>
        </button>

        {/* Invite friends */}
        <div className="border-t border-white/10 pt-4 mt-4">
          <button className="w-full flex items-center gap-4 px-5 py-4 rounded-xl border bg-primary-light border-white/10 hover:border-white/20 transition-all">
            <div className="w-10 h-10 bg-accent/20 rounded-full flex items-center justify-center flex-shrink-0">
              <Users className="w-5 h-5 text-accent" />
            </div>
            <div className="text-left flex-1">
              <p className="text-white font-medium">Invite Friends</p>
              <p className="text-gray-400 text-sm">Share your invite link</p>
            </div>
            <ChevronRight className="w-5 h-5 text-gray-500" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// STEP 8: MUSIC LIFE BRIEF — AI-synthesized summary
// ============================================================
function ReadyStep({ data }) {
  const deviceCount = data.ownedDevices.length;
  const genreCount = data.genrePhases.length;
  const stubCount = data.scannedStubs.length;
  const fileCount = data.importedFiles.length;
  const name = data.displayName || 'music lover';

  // Build the Music Life Brief — synthesized from all wizard data
  const briefParts = [];

  // Opening
  if (data.hometown) {
    briefParts.push(`${name} grew up in ${data.hometown}`);
  } else {
    briefParts.push(`${name}'s music story`);
  }

  // First memory
  if (data.firstSong) {
    const ageStr = data.firstAge ? ` at age ${data.firstAge}` : '';
    const whoStr = data.musicInfluencer ? `, introduced by ${data.musicInfluencer}` : '';
    briefParts[0] += `, and it all started with "${data.firstSong}"${ageStr}${whoStr}`;
  }

  // Tech journey
  if (deviceCount > 0) {
    const devices = data.ownedDevices
      .map(id => DEVICE_OPTIONS.find(d => d.id === id)?.label)
      .filter(Boolean);
    const first = devices[0]?.toLowerCase();
    const last = devices[devices.length - 1]?.toLowerCase();
    if (devices.length > 1) {
      briefParts.push(`The tech journey went from ${first} to ${last}, spanning ${devices.length} devices`);
    } else {
      briefParts.push(`Started on ${first}`);
    }
  }

  // Genre evolution
  if (genreCount > 0) {
    const allGenres = data.genrePhases.flatMap(p => p.genres || []);
    const unique = [...new Set(allGenres)].slice(0, 5);
    if (unique.length > 0) {
      briefParts.push(`A taste that moved through ${unique.join(', ')}`);
    }
  }

  // Current city
  if (data.currentCity && data.currentCity !== data.hometown) {
    briefParts.push(`Now based in ${data.currentCity}, still listening, still discovering`);
  }

  const musicLifeBrief = briefParts.join('. ') + '.';

  return (
    <div className="space-y-8">
      <div className="text-center">
        <div className="w-20 h-20 bg-accent/20 rounded-full flex items-center justify-center mx-auto mb-4">
          <BookOpen className="w-10 h-10 text-accent" />
        </div>
        <h2 className="text-4xl font-bold text-white mb-3">Your Music Life Brief</h2>
        <p className="text-gray-400">A portrait assembled from everything you shared</p>
      </div>

      {/* The Brief */}
      <div className="bg-gradient-to-br from-accent/10 to-secondary/10 border border-accent/20 rounded-2xl p-6 max-w-lg mx-auto">
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="w-4 h-4 text-accent" />
          <span className="text-xs text-accent font-medium uppercase tracking-wider">AI-Synthesized Brief</span>
        </div>
        <p className="text-gray-200 leading-relaxed text-lg italic">
          "{musicLifeBrief}"
        </p>
      </div>

      {/* First memory highlight */}
      {data.firstMemory && (
        <div className="bg-white/5 border border-white/10 rounded-xl p-5 max-w-lg mx-auto">
          <div className="flex items-center gap-2 mb-2">
            <Heart className="w-4 h-4 text-accent" />
            <span className="text-sm text-gray-400 font-medium">First Musical Memory</span>
          </div>
          <p className="text-gray-300 text-sm leading-relaxed">"{data.firstMemory}"</p>
        </div>
      )}

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
        {[
          { label: 'Files Imported', value: fileCount, show: fileCount > 0 },
          { label: 'Stubs Scanned', value: stubCount, show: stubCount > 0 },
          { label: 'Devices Owned', value: deviceCount, show: deviceCount > 0 },
          { label: 'Genre Phases', value: genreCount, show: genreCount > 0 },
        ]
          .filter((s) => s.show)
          .map((stat) => (
            <div key={stat.label} className="bg-primary-light border border-white/10 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-accent">{stat.value}</p>
              <p className="text-xs text-gray-400">{stat.label}</p>
            </div>
          ))}
      </div>

      <p className="text-gray-500 text-sm text-center">
        Everything is editable later. Your brief evolves as your collection grows.
      </p>
    </div>
  );
}

export default SetupWizard;
