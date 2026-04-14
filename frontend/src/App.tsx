/**
 * The Temporal Atlas - Main App Component
 * Phase 1: Structure de base React
 */

import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import HomePage from './pages/HomePage'
import ExplorerPage from './pages/ExplorerPage'
import ClassroomPage from './pages/ClassroomPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
})

function App() {
  const [isLoading, setIsLoading] = useState(false)

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <div className="min-h-screen bg-gray-50">
          {/* Navigation */}
          <nav className="bg-white shadow-sm sticky top-0 z-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex justify-between h-16 items-center">
                <div className="flex items-center gap-8">
                  <Link to="/" className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
                      <span className="text-white font-bold text-lg">TA</span>
                    </div>
                    <span className="font-serif text-xl font-semibold text-gray-900">
                      The Temporal Atlas
                    </span>
                  </Link>
                  
                  <div className="hidden md:flex items-center gap-6">
                    <Link 
                      to="/explorer" 
                      className="text-gray-600 hover:text-primary-600 font-medium transition-colors"
                    >
                      Explorer
                    </Link>
                    <Link 
                      to="/classroom" 
                      className="text-gray-600 hover:text-primary-600 font-medium transition-colors"
                    >
                      Classroom
                    </Link>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <button className="btn-secondary text-sm">
                    Connexion
                  </button>
                </div>
              </div>
            </div>
          </nav>

          {/* Routes */}
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/explorer" element={<ExplorerPage />} />
            <Route path="/classroom" element={<ClassroomPage />} />
          </Routes>

          {/* Footer */}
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
                  <h4 className="font-semibold mb-4">Projet</h4>
                  <p className="text-gray-400 text-sm">
                    Projet de Fin d'Études - 2026
                  </p>
                </div>
              </div>
              <div className="border-t border-gray-800 mt-8 pt-8 text-center text-gray-500 text-sm">
                © 2026 The Temporal Atlas. MIT License.
              </div>
            </div>
          </footer>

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
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
