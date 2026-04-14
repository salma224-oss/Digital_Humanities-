/**
 * Placeholder page - Home
 * Phase 1
 */

export default function HomePage() {
  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900 text-white py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="font-serif text-5xl md:text-6xl font-bold mb-6">
              The Temporal Atlas
            </h1>
            <p className="text-xl md:text-2xl text-primary-100 max-w-3xl mx-auto mb-8">
              Transformez n'importe quel texte historique en carte animée, 
              timeline interactive et knowledge graph
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <button className="btn-primary bg-white text-primary-800 hover:bg-primary-50">
                Commencer maintenant
              </button>
              <button className="btn-secondary border-white text-white hover:bg-white/10">
                Voir la démo
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-serif text-3xl font-bold text-center mb-16">
            Fonctionnalités principales
          </h2>
          <div className="grid md:grid-cols-3 gap-8">
            <div className="card text-center">
              <div className="w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                </svg>
              </div>
              <h3 className="font-serif text-xl font-semibold mb-2">Carte Géospatiale</h3>
              <p className="text-gray-600">
                Visualisez les événements historiques sur une carte interactive 
                avec un slider temporel animé
              </p>
            </div>

            <div className="card text-center">
              <div className="w-16 h-16 bg-historical-gold/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-historical-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="font-serif text-xl font-semibold mb-2">Timeline Interactive</h3>
              <p className="text-gray-600">
                Explorez la chronologie des événements avec zoom, filtres 
                et navigation intuitive
              </p>
            </div>

            <div className="card text-center">
              <div className="w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
              </div>
              <h3 className="font-serif text-xl font-semibold mb-2">Knowledge Graph</h3>
              <p className="text-gray-600">
                Découvrez les relations cachées entre personnages, lieux 
                et événements
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Tech Stack */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-serif text-3xl font-bold text-center mb-4">
            Technologies utilisées
          </h2>
          <p className="text-center text-gray-600 mb-12 max-w-2xl mx-auto">
            100% Open Source & Gratuit — Aucune API payante requise
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {['React + Vite', 'FastAPI', 'Neo4j', 'Mistral (Ollama)', 
              'Mapbox GL', 'D3.js', 'spaCy', 'HuggingFace'].map((tech) => (
              <div key={tech} className="bg-white rounded-lg px-4 py-3 text-center font-medium text-gray-700 shadow-sm">
                {tech}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
