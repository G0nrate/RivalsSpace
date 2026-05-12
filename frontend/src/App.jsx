import { Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import LoginPage from './pages/auth/LoginPage';
import CallbackPage from './pages/auth/CallbackPage';
import ProfilePage from './pages/profile/ProfilePage';
import MatchesPage from './pages/matches/MatchesPage';
import MatchDetailPage from './pages/matches/MatchDetailPage';
import CreateMatchPage from './pages/matches/CreateMatchPage';
import MatchProtocolPage from './pages/matches/MatchProtocolPage';
import TeamPage from './pages/teams/TeamPage';
import TeamsPage from './pages/teams/TeamsPage';
import CreateTeamPage from './pages/teams/CreateTeamPage';
import JoinTeamPage from './pages/teams/JoinTeamPage';
import TournamentsPage from './pages/tournaments/TournamentsPage';
import TournamentDetailPage from './pages/tournaments/TournamentDetailPage';
import CreateTournamentPage from './pages/tournaments/CreateTournamentPage';
import AdminPage from './pages/admin/AdminPage';
import LeaderboardPage from './pages/LeaderboardPage';
import PlayerPage from './pages/PlayerPage';
import VenuesPage from './pages/VenuesPage';
import NotificationsPage from './pages/NotificationsPage';
import JoinMatchPage from './pages/matches/JoinMatchPage';
import FeedPage from './pages/FeedPage';

const NotFoundPage = () => (
  <div className="rs-page" style={{ textAlign: 'center', paddingTop: 48 }}>
    <div className="rs-hero-band" style={{ marginBottom: 28 }}>
      <div className="rs-hero-eyebrow">Ошибка</div>
      <h1 className="rs-hero-title">404</h1>
      <p className="rs-hero-subtitle" style={{ marginTop: 10 }}>
        Страница не найдена — проверьте адрес или вернитесь на главную.
      </p>
    </div>
    <div className="rs-panel rs-empty">
      <a href="/" className="rs-btn-primary" style={{ display: 'inline-block' }}>На главную</a>
    </div>
  </div>
);

export default function App() {
  return (
    <div className="app-root">
      <Header />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/callback" element={<CallbackPage />} />
        <Route path="/matches" element={<MatchesPage />} />
        <Route path="/matches/:id" element={<MatchDetailPage />} />
        <Route path="/teams" element={<TeamsPage />} />
        <Route path="/teams/:id" element={<TeamPage />} />
        <Route path="/teams/join/:inviteCode" element={<JoinTeamPage />} />
        <Route path="/teams/create" element={<ProtectedRoute><CreateTeamPage /></ProtectedRoute>} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/players/:id" element={<PlayerPage />} />
        <Route path="/venues" element={<VenuesPage />} />
        <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
        <Route path="/feed" element={<ProtectedRoute><FeedPage /></ProtectedRoute>} />
        <Route path="/matches/join/:inviteCode" element={<JoinMatchPage />} />
        <Route path="/tournaments" element={<TournamentsPage />} />
        <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
        <Route path="/tournaments/create" element={<ProtectedRoute requireOrganizer><CreateTournamentPage /></ProtectedRoute>} />

        <Route path="/matches/create" element={
          <ProtectedRoute requireOrganizer><CreateMatchPage /></ProtectedRoute>
        } />
        <Route path="/matches/:id/protocol" element={
          <ProtectedRoute requireOrganizer><MatchProtocolPage /></ProtectedRoute>
        } />
        <Route path="/profile" element={
          <ProtectedRoute><ProfilePage /></ProtectedRoute>
        } />
        <Route path="/admin" element={
          <ProtectedRoute requireAdmin><AdminPage /></ProtectedRoute>
        } />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}

