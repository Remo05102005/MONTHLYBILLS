import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import Box from '@mui/material/Box';
import { Provider } from 'react-redux';
import Loader from './components/Loader';
import { store } from './store/store';
import { AuthProvider } from './contexts/AuthContext';
import PrivateRoute from './components/auth/PrivateRoute';
import Login from './components/auth/Login';
import ErrorBoundary from './components/ErrorBoundary';
import lazyPage from './utils/lazyPage';
import theme from './theme';

// Components
import Layout from './components/Layout';
// Home is the app's default landing route, so it's kept in the main bundle
// (no lazy-loading flicker on first paint). Every other route is loaded on
// demand — several of them (Weight in particular) statically pull in heavy
// libraries like html2canvas/jsPDF that a Home-page visit should never have
// to download.
import Home from './pages/Home';
const Signup = lazyPage(() => import('./components/auth/Signup'));
const ForgotPassword = lazyPage(() => import('./components/auth/ForgotPassword'));
const ChangePassword = lazyPage(() => import('./components/auth/ChangePassword'));
const Profile = lazyPage(() => import('./pages/Profile'));
const SharedConversation = lazyPage(() => import('./pages/SharedConversation'));
const SubbaraoTimeline = lazyPage(() => import('./pages/SubbaraoTimeline'));
const TodoList = lazyPage(() => import('./pages/TodoList'));
const Notes = lazyPage(() => import('./pages/Notes'));
const Report = lazyPage(() => import('./pages/Report'));
const Weight = lazyPage(() => import('./pages/Weight'));
const Widgets = lazyPage(() => import('./pages/Widgets'));
const ConnectWidget = lazyPage(() => import('./pages/ConnectWidget'));

// Inside the router, so that going to another page clears an error.
function PageErrors({ children }) {
  return <ErrorBoundary resetKey={useLocation().pathname}>{children}</ErrorBoundary>;
}

function AppContent() {
  // Once the first screen is there, get the other pages ready, so that they open at once.
  React.useEffect(() => {
    const small = setTimeout(() => [TodoList, Notes, Report, Profile].forEach((page) => page.preload()), 2000);
    const others = setTimeout(() => [Weight, Widgets].forEach((page) => page.preload()), 7000);
    return () => { clearTimeout(small); clearTimeout(others); };
  }, []);

  const routeFallback = (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
      <Loader />
    </Box>
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthProvider>
        <Router>
          <PageErrors>
          <Suspense fallback={routeFallback}>
          <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/shared-conversation" element={<SharedConversation />} />

            {/* Protected Routes with Layout */}
            <Route
              path="/"
              element={
                <PrivateRoute>
                  <Layout>
                    <Home />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/todo"
              element={
                <PrivateRoute>
                  <Layout>
                    <TodoList />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/notes"
              element={
                <PrivateRoute>
                  <Layout>
                    <Notes />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/weight"
              element={
                <PrivateRoute>
                  <Layout>
                    <Weight />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <PrivateRoute>
                  <Layout>
                    <Profile />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/report"
              element={
                <PrivateRoute>
                  <Layout>
                    <Report />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/widgets"
              element={
                <PrivateRoute>
                  <Layout>
                    <Widgets />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/connect-widget"
              element={
                <PrivateRoute>
                  <Layout>
                    <ConnectWidget />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/change-password"
              element={
                <PrivateRoute>
                  <Layout>
                    <ChangePassword />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/subbarao/timeline"
              element={
                <PrivateRoute>
                  <Layout>
                    <SubbaraoTimeline />
                  </Layout>
                </PrivateRoute>
              }
            />
            <Route
              path="/chat/timeline"
              element={
                <PrivateRoute>
                  <Layout>
                    <SubbaraoTimeline />
                  </Layout>
                </PrivateRoute>
              }
            />
            {/* An address that does not exist used to show an empty page */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
          </PageErrors>
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
}

function App() {
  return (
    <Provider store={store}>
      <AppContent />
    </Provider>
  );
}

export default App;
