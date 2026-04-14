/**
 * Placeholder page - Explorer
 * Phase 1
 */

export default function ExplorerPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="font-serif text-3xl font-bold mb-8">Mode Explorer</h1>
        
        {/* Input Section */}
        <div className="card mb-8">
          <h2 className="font-serif text-xl font-semibold mb-4">Collez votre texte historique</h2>
          <textarea 
            className="input h-48 resize-none"
            placeholder="Ex: La Peste Noire frappa l'Europe en 1347..."
          />
          <div className="mt-4 flex justify-between items-center">
            <div className="flex gap-4">
              <select className="input w-auto">
                <option value="auto">Détection auto</option>
                <option value="fr">Français</option>
                <option value="en">English</option>
                <option value="ar">العربية</option>
              </select>
            </div>
            <button className="btn-primary">
              Analyser
            </button>
          </div>
        </div>

        {/* Placeholder for visualizations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Map placeholder */}
          <div className="card">
            <h3 className="font-serif text-lg font-semibold mb-4">Carte</h3>
            <div className="bg-gray-100 rounded-lg h-96 flex items-center justify-center">
              <span className="text-gray-500">Carte interactive - Phase 2</span>
            </div>
          </div>

          {/* Timeline placeholder */}
          <div className="card">
            <h3 className="font-serif text-lg font-semibold mb-4">Timeline</h3>
            <div className="bg-gray-100 rounded-lg h-96 flex items-center justify-center">
              <span className="text-gray-500">Timeline interactive - Phase 2</span>
            </div>
          </div>
        </div>

        {/* Graph placeholder */}
        <div className="card mt-8">
          <h3 className="font-serif text-lg font-semibold mb-4">Knowledge Graph</h3>
          <div className="bg-gray-100 rounded-lg h-96 flex items-center justify-center">
            <span className="text-gray-500">Graphe de relations - Phase 2</span>
          </div>
        </div>
      </div>
    </div>
  )
}
