/**
 * The Temporal Atlas - Main App Component
 * 
 * Features:
 * - Session verification on startup
 * - User-aware navigation bar with role display
 * - Role-based route protection
 * - Session expired toast notifications
 */

import { useEffect, Component, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import toast from 'react-hot-toast'

// ─── Global Error Boundary ────────────────────────────────────────
interface ErrorBoundaryState { hasError: boolean; message: string }

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="max-w-md w-full bg-white rounded-xl shadow-sm p-8 text-center">
            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Une erreur est survenue</h2>
            <p className="text-sm text-gray-500 mb-6">{this.state.message || 'Erreur inattendue.'}</p>
            <button
              onClick={() => window.location.reload()}
              className="bg-gradient-to-r from-cyan-500 to-purple-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:shadow-md transition"
            >
              Recharger la page
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
import HomePage from './pages/HomePage'
import AuthPage from './pages/AuthPage'
import VerifyPage from './pages/VerifyPage'
import ImprovedExplorerPage from './pages/ImprovedExplorerPage'
import ClassroomPage from './pages/ClassroomPage'
import ProtectedRoute from './components/ProtectedRoute'
import { useAuthStore } from './store/authStore'
import { authApi } from './services/api'

// ... (skipping some lines for brevity, actually I'll just replace the whole section properly)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
})

/** Role badge colors */
const roleBadgeStyles: Record<string, string> = {
  professor: 'bg-purple-500/20 text-purple-300 border-purple-400/30',
  student: 'bg-blue-500/20 text-blue-300 border-blue-400/30',
  explorer: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
  admin: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
}

const roleLabels: Record<string, string> = {
  professor: 'Professeur',
  student: 'Étudiant',
  explorer: 'Explorateur',
  admin: 'Admin',
}

/**
 * Session initializer — verifies stored auth on app mount
 */
function AuthInitializer() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const setAuth = useAuthStore((s) => s.setAuth)
  const logout = useAuthStore((s) => s.logout)
  const setInitialized = useAuthStore((s) => s.setInitialized)
  const navigate = useNavigate()

  useEffect(() => {
    if (isInitialized) return

    const verifySession = async () => {
      if (!isAuthenticated) {
        setInitialized(true)
        return
      }

      try {
        const result = await authApi.me()
        if (result.success && result.user) {
          setAuth(result.user, result.token, result.refreshToken)
        } else {
          logout()
        }
      } catch {
        // Token is invalid — clear auth
        logout()
      }

      setInitialized(true)
    }

    verifySession()
  }, [isAuthenticated, isInitialized, setAuth, logout, setInitialized])

  // Listen for session expired events
  useEffect(() => {
    const handler = () => {
      toast.error('Votre session a expiré. Veuillez vous reconnecter.', { duration: 5000 })
      navigate('/auth', { replace: true })
    }

    window.addEventListener('auth:session-expired', handler)
    return () => window.removeEventListener('auth:session-expired', handler)
  }, [navigate])

  return null
}

/**
 * Navigation bar — adapts based on auth state
 */
function Navbar() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)

  const handleLogout = async () => {
    await authApi.logout()
    logout()
    toast.success('Déconnexion réussie.')
  }

  return (
    <nav className="bg-white shadow-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-cyan-500 to-purple-600 rounded-lg flex items-center justify-center shadow-lg">
                <span className="text-white font-bold text-lg">TA</span>
              </div>
              <span className="font-serif text-xl font-semibold text-gray-900">
                The Temporal Atlas
              </span>
            </Link>
            
            <div className="hidden md:flex items-center gap-6">

              {isAuthenticated && user && (user.role === 'professor' || user.role === 'student' || user.role === 'admin') && (
                <Link 
                  to="/classroom" 
                  className="text-gray-600 hover:text-purple-600 font-medium transition-colors"
                >
                  Classroom
                </Link>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isAuthenticated && user ? (
              <>
                {/* Role badge */}
                <span
                  className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                    roleBadgeStyles[user.role] || roleBadgeStyles.explorer
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                  {roleLabels[user.role] || user.role}
                </span>

                {/* User info */}
                <span className="hidden md:inline text-sm text-gray-600">
                  {user.fullName || user.username}
                </span>

                {/* Logout */}
                <button
                  onClick={handleLogout}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-600 transition hover:bg-gray-50 hover:text-red-600 hover:border-red-200"
                >
                  Déconnexion
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="rounded-lg bg-gradient-to-r from-cyan-500 to-purple-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:shadow-md"
              >
                Connexion
              </Link>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}

function MainLayout() {
  const location = useLocation()
  const isAuthPage = location.pathname === '/auth'

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {!isAuthPage && <Navbar />}

      {/* Routes */}
      <main className="flex-grow">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/verify" element={<VerifyPage />} />
          <Route path="/verify-email" element={<VerifyPage />} />
          <Route
            path="/explorer"
            element={<ImprovedExplorerPage />}
          />
          <Route
            path="/classroom"
            element={
              <ProtectedRoute allowedRoles={['student', 'professor', 'admin']}>
                <ClassroomPage />
              </ProtectedRoute>
            }
          />
        </Routes>
      </main>

      {/* Footer */}
      {!isAuthPage && (
        <footer className="bg-gray-900 text-white py-12 mt-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <h3 className="font-serif text-lg font-semibold mb-4">The Temporal Atlas</h3>
                <p className="text-gray-400 text-sm">
                  Transformez des textes historiques en visualisations géospatiales interactives
                </p>
              </div>
              <div>
                <h4 className="font-semibold mb-4">Liens</h4>
                <ul className="space-y-2 text-sm text-gray-400">
                  <li><a href="#" className="hover:text-white transition-colors">Documentation</a></li>
                  <li><a href="#" className="hover:text-white transition-colors">API</a></li>
                  <li><a href="#" className="hover:text-white transition-colors">GitHub</a></li>
                </ul>
              </div>
              <div>
                <h4 className="font-semibold mb-4">À propos</h4>
                <p className="text-gray-400 text-sm">
                  The Temporal Atlas - Une plateforme d'analyse sémantique et cartographique.
                </p>
              </div>
            </div>
            <div className="border-t border-gray-800 mt-8 pt-8 text-center text-gray-500 text-sm">
              © 2026 The Temporal Atlas. MIT License.
            </div>
          </div>
        </footer>
      )}

      {/* Toast notifications */}
      <Toaster 
        position="bottom-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#1f2937',
            color: '#fff',
          },
        }}
      />
    </div>
  )
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthInitializer />
          <MainLayout />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}

export default App
