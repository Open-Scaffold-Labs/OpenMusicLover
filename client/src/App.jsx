import React, { useState, useEffect, Suspense, lazy } from 'react';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import { ToastProvider } from './components/Toast';
import Login from './pages/Login';
import SetupWizard from './pages/SetupWizard';
import { get, clearToken, getToken } from './utils/api';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Collection = lazy(() => import('./pages/Collection'));
const Artists = lazy(() => import('./pages/Artists'));
const ArtistDetail = lazy(() => import('./pages/ArtistDetail'));
const Stories = lazy(() => import('./pages/Stories'));
const Concerts = lazy(() => import('./pages/Concerts'));
const Connections = lazy(() => import('./pages/Connections'));
const Profile = lazy(() => import('./pages/Profile'));
const Eras = lazy(() => import('./pages/Eras'));
const Discover = lazy(() => import('./pages/Discover'));
const Gear = lazy(() => import('./pages/Gear'));
const GenreTimeline = lazy(() => import('./pages/GenreTimeline'));
const Tickets = lazy(() => import('./pages/Tickets'));
const Venues = lazy(() => import('./pages/Venues'));
const Feed = lazy(() => import('./pages/Feed'));
const Events = lazy(() => import('./pages/Events'));
const Trips = lazy(() => import('./pages/Trips'));

const LoadingFallback = () => (
  <div className="flex items-center justify-center h-screen bg-primary">
    <div className="text-center">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-accent mx-auto mb-4"></div>
      <p className="text-gray-400">Loading...</p>
    </div>
  </div>
);

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [selectedArtistId, setSelectedArtistId] = useState(null);
  const [selectedCatalogArtistId, setSelectedCatalogArtistId] = useState(null);
  const [showWizard, setShowWizard] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      const token = getToken();
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await get('/auth/me');
        setUser(response.data || response.user || response);
        setIsAuthenticated(true);

        // Check wizard completion from server first, then localStorage
        try {
          const settingsRes = await get('/settings/wizard_complete');
          const serverWizard = settingsRes?.data?.wizard_complete ?? settingsRes?.wizard_complete;
          if (!serverWizard && !localStorage.getItem('oml_wizard_complete')) {
            setShowWizard(true);
          }
        } catch {
          if (!localStorage.getItem('oml_wizard_complete')) {
            setShowWizard(true);
          }
        }
      } catch (error) {
        clearToken();
        setIsAuthenticated(false);
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  const handleLogout = () => {
    clearToken();
    setIsAuthenticated(false);
    setUser(null);
    setCurrentPage('dashboard');
  };

  const handleNavigateTo = (page, artistId = null) => {
    if (page === 'setup') {
      setShowWizard(true);
      return;
    }
    if (artistId) {
      if (page === 'catalogArtist') {
        setSelectedCatalogArtistId(artistId);
      } else if (page === 'artistDetail') {
        setSelectedArtistId(artistId);
      } else {
        setSelectedArtistId(artistId);
      }
    }
    setCurrentPage(page);
  };

  const handleWizardComplete = (wizardData) => {
    setShowWizard(false);
    setCurrentPage('dashboard');
  };

  if (loading) {
    return <LoadingFallback />;
  }

  if (!isAuthenticated) {
    return <Login onLoginSuccess={(newUser) => {
      setUser(newUser);
      setIsAuthenticated(true);

      // Check wizard on login — server check happens in checkAuth effect
      if (!localStorage.getItem('oml_wizard_complete')) {
        setShowWizard(true);
      }
      setCurrentPage('dashboard');
    }} />;
  }

  // Show wizard if it hasn't been completed
  if (showWizard) {
    return <SetupWizard user={user} onComplete={handleWizardComplete} />;
  }

  return (
    <ErrorBoundary>
      <ToastProvider>
      <Layout currentPage={currentPage} onNavigate={handleNavigateTo} user={user} onLogout={handleLogout}>
        <Suspense fallback={<LoadingFallback />}>
          {currentPage === 'dashboard' && <Dashboard user={user} onNavigate={handleNavigateTo} />}
          {currentPage === 'collection' && <Collection onSelectArtist={handleNavigateTo} />}
          {currentPage === 'artists' && <Artists onNavigate={handleNavigateTo} />}
          {currentPage === 'artistDetail' && <ArtistDetail artistId={selectedArtistId} onNavigate={handleNavigateTo} />}
          {currentPage === 'catalogArtist' && <ArtistDetail catalogArtistId={selectedCatalogArtistId} onNavigate={handleNavigateTo} />}
          {currentPage === 'stories' && <Stories />}
          {currentPage === 'concerts' && <Concerts />}
          {currentPage === 'tickets' && <Tickets />}
          {currentPage === 'connections' && <Connections />}
          {currentPage === 'eras' && <Eras />}
          {currentPage === 'discover' && <Discover />}
          {currentPage === 'gear' && <Gear />}
          {currentPage === 'genreTimeline' && <GenreTimeline />}
          {currentPage === 'venues' && <Venues onNavigate={handleNavigateTo} />}
          {currentPage === 'events' && <Events onNavigate={handleNavigateTo} user={user} />}
          {currentPage === 'trips' && <Trips onNavigate={handleNavigateTo} />}
          {currentPage === 'feed' && <Feed user={user} />}
          {currentPage === 'profile' && <Profile user={user} />}
        </Suspense>
      </Layout>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
