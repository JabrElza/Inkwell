import { HolidayThemeProvider } from './context/HolidayThemeContext.jsx'
import { Route, Routes, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import { GuestOnlyRoute, AuthOnlyRoute } from './components/RouteGuards.jsx'
import Layout from './components/Layout.jsx'
import Landing from './pages/Landing.jsx'
import SignIn from './pages/SignIn.jsx'
import SignUp from './pages/SignUp.jsx'
import Home from './pages/Home.jsx'
import Following from './pages/Following.jsx'
import Search from './pages/Search.jsx'
import Messages from './pages/Messages.jsx'
import NotFound from './pages/NotFound.jsx'
import Editor from './pages/Editor.jsx'
import StoryView from './pages/StoryView.jsx'
import Profile from './pages/Profile.jsx'
import Statistics from './pages/Statistics.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import MyStories from './pages/MyStories.jsx'
import About from './pages/About.jsx'
import Terms from './pages/Terms.jsx'
import Privacy from './pages/Privacy.jsx'
import { LocaleProvider } from './i18n/LocaleContext.jsx'

export default function App() {
  return (
    <AuthProvider>
      <LocaleProvider>
      <HolidayThemeProvider>
        <Routes>
        <Route element={<Layout />}>
          <Route path="/about" element={<About />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route
            path="/"
            element={(
              <GuestOnlyRoute>
                <Landing />
              </GuestOnlyRoute>
            )}
          />
          <Route
            path="/sign-in"
            element={(
              <GuestOnlyRoute>
                <SignIn />
              </GuestOnlyRoute>
            )}
          />
          <Route
            path="/sign-up"
            element={(
              <GuestOnlyRoute>
                <SignUp />
              </GuestOnlyRoute>
            )}
          />
          <Route
            path="/home"
            element={(
              <AuthOnlyRoute>
                <Home />
              </AuthOnlyRoute>
            )}
          />
          <Route
            path="/following"
            element={(
              <AuthOnlyRoute>
                <Following />
              </AuthOnlyRoute>
            )}
          />
          <Route
            path="/story/:storyId"
            element={(
              <AuthOnlyRoute>
                <StoryView />
              </AuthOnlyRoute>
            )}
          />
          <Route path="/statistics/:storyId" element={<AuthOnlyRoute><Statistics /></AuthOnlyRoute>} />
          <Route
            path="/profile"
            element={(
              <AuthOnlyRoute>
                <Profile />
              </AuthOnlyRoute>
            )}
          />
          <Route
            path="/profile/:username"
            element={(
              <AuthOnlyRoute>
                <Profile />
              </AuthOnlyRoute>
            )}
          />
          <Route
            path="/search"
            element={(
              <AuthOnlyRoute>
                <Search />
              </AuthOnlyRoute>
            )}
          />
          <Route
            path="/group-messages"
            element={(
              <AuthOnlyRoute>
                <Navigate to="/messages" replace />
              </AuthOnlyRoute>
            )}
          />
          <Route
            path="/messages"
            element={(
              <AuthOnlyRoute>
                <Messages />
              </AuthOnlyRoute>
            )}
          />
        <Route
          path="/write"
          element={(
            <AuthOnlyRoute>
              <MyStories />
            </AuthOnlyRoute>
          )}
        />

        <Route
          path="/editor"
          element={(
            <AuthOnlyRoute>
              <Editor />
            </AuthOnlyRoute>
          )}
        />
          <Route path="/forgot-password" element={<GuestOnlyRoute redirectTo="/404"><ForgotPassword /></GuestOnlyRoute>} />
          <Route path="/reset-password" element={<GuestOnlyRoute redirectTo="/404"><ResetPassword /></GuestOnlyRoute>} />
          <Route path="/404" element={<NotFound />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Route>
        </Routes>
      </HolidayThemeProvider>
      </LocaleProvider>
    </AuthProvider>
  )
}
