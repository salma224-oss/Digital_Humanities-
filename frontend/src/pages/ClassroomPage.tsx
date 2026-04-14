/**
 * Placeholder page - Classroom
 * Phase 1
 */

export default function ClassroomPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="font-serif text-3xl font-bold mb-8">Mode Classroom</h1>
        
        <div className="grid md:grid-cols-2 gap-8">
          {/* Create session */}
          <div className="card">
            <h2 className="font-serif text-xl font-semibold mb-4">Créer une session</h2>
            <p className="text-gray-600 mb-4">
              Créez une session collaborative pour vos étudiants
            </p>
            <button className="btn-primary w-full">
              Nouvelle session
            </button>
          </div>

          {/* Join session */}
          <div className="card">
            <h2 className="font-serif text-xl font-semibold mb-4">Rejoindre une session</h2>
            <input 
              type="text" 
              className="input mb-4" 
              placeholder="Code de session"
            />
            <button className="btn-secondary w-full">
              Rejoindre
            </button>
          </div>
        </div>

        {/* Session dashboard placeholder */}
        <div className="card mt-8">
          <h3 className="font-serif text-lg font-semibold mb-4">Tableau de bord</h3>
          <div className="bg-gray-100 rounded-lg h-64 flex items-center justify-center">
            <span className="text-gray-500">Sessions actives - Phase 4</span>
          </div>
        </div>
      </div>
    </div>
  )
}
