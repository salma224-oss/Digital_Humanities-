import { Link } from 'react-router-dom';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto flex min-h-screen max-w-6xl items-center justify-center px-6 py-16">
        <div className="text-center">
<div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-4 py-2 text-xs uppercase tracking-[0.24em] text-cyan-200">
            Temporal Atlas
          </div>
          <h1 className="text-4xl font-semibold md:text-6xl">Explorez, apprenez, structurez.</h1>
          <p className="mx-auto mt-6 max-w-2xl text-slate-300">
            Une interface premium pour analyser des contenus, cartographier des idées et accélérer
            l'apprentissage.
          </p>
          <div className="mt-8">
            <Link
              to="/auth"
              className="rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-fuchsia-500 px-6 py-3 font-medium text-slate-950"
            >
              Connexion
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}