import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { ErrorBox, Loading } from './components/ui.jsx';
import { useApp } from './lib/app.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Matches from './pages/Matches.jsx';
import Predictions from './pages/Predictions.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Chat from './pages/Chat.jsx';
import Ask from './pages/Ask.jsx';
import Notifications from './pages/Notifications.jsx';
import Settings from './pages/Settings.jsx';
import Admin from './pages/Admin.jsx';
import MyPredictions from './pages/MyPredictions.jsx';
import BallByBall from './pages/BallByBall.jsx';

// Pages that draw charts load on demand.
const MatchDetails = lazy(() => import('./pages/MatchDetails.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));

export default function App() {
  const { user, bootError } = useApp();
  if (user === undefined) return <Loading label="Starting Krikbuzz Live" />;
  if (!user) {
    return (
      <>
        {bootError && <div className="p-3"><ErrorBox message={bootError} /></div>}
        <Routes><Route path="/login" element={<Login />} /><Route path="*" element={<Navigate to="/login" replace />} /></Routes>
      </>
    );
  }
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="matches" element={<Matches />} />
          <Route path="matches/:id" element={<MatchDetails />} />
          <Route path="ball-by-ball" element={<BallByBall />} />
          <Route path="predictions" element={<Predictions />} />
          <Route path="my-predictions" element={<MyPredictions />} />
          <Route path="leaderboard" element={<Leaderboard />} />
          <Route path="chat" element={<Chat />} />
          <Route path="ask" element={<Ask />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="admin" element={user.role === 'admin' ? <Admin /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
