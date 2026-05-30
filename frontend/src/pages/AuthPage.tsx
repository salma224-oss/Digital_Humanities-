import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import LoginForm from '@/components/auth/LoginForm';
import RegisterForm from '@/components/auth/RegisterForm';

const glassPanelClass =
  'rounded-3xl border border-white/10 bg-white/5 shadow-[0_20px_80px_rgba(15,23,42,0.45)] backdrop-blur-xl';

type AppMode = null | 'explorer' | 'classroom';

export default function AuthPage() {
  const location = useLocation();
  const stateTab = (location.state as { tab?: 'login' | 'register' } | null)?.tab;

  // Start on explorer-login if redirected from registration success
  const [selectedMode, setSelectedMode] = useState<AppMode>(
    stateTab ? 'explorer' : null
  );
  const [activeTab, setActiveTab] = useState<'login' | 'register'>(stateTab || 'login');

  // ── Mode selection screen ────────────────────────────────────────
  if (!selectedMode) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-slate-950 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(34,211,238,0.16),transparent_30%),radial-gradient(circle_at_top_right,rgba(168,85,247,0.18),transparent_26%),radial-gradient(circle_at_bottom,rgba(14,165,233,0.12),transparent_28%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(2,6,23,0.65),rgba(2,6,23,0.92))]" />

        <div className="relative mx-auto flex min-h-screen max-w-5xl flex-col px-6 py-8 lg:px-8">
          <header className="mb-10 flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10"
            >
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.8)]" />
              Temporal Atlas
            </Link>
            <Link
              to="/"
              className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:border-white/20 hover:bg-white/5 hover:text-white"
            >
              Retour à l'accueil
            </Link>
          </header>

          <main className="flex flex-1 flex-col items-center justify-center gap-12">
            <div className="text-center">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-4 py-2 text-xs font-medium uppercase tracking-[0.24em] text-cyan-200">
                Choisissez votre mode
              </div>
              <h1 className="text-4xl font-semibold text-white md:text-5xl">
                Comment souhaitez-vous accéder ?
              </h1>
              <p className="mt-4 text-slate-400">
                Deux expériences distinctes, adaptées à vos besoins.
              </p>
            </div>

            <div className="grid w-full max-w-3xl gap-6 md:grid-cols-2">
              {/* Mode Explorer */}
              <button
                onClick={() => { setSelectedMode('explorer'); setActiveTab('login'); }}
                className="group relative flex flex-col items-start overflow-hidden rounded-3xl border border-cyan-400/20 bg-cyan-400/5 p-8 text-left transition hover:border-cyan-400/50 hover:bg-cyan-400/10 hover:shadow-[0_20px_60px_rgba(34,211,238,0.12)]"
              >
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-400/15">
                  <svg className="h-7 w-7 text-cyan-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <h2 className="mb-2 text-xl font-semibold text-white">Mode Explorer</h2>
                <p className="mb-5 text-sm leading-6 text-slate-400">
                  Analysez vos propres textes historiques avec notre moteur NER. Accessible à tous, sans email académique.
                </p>
                <ul className="mb-6 space-y-2 text-sm text-slate-400">
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                    Connexion avec email + mot de passe
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                    Inscription gratuite et immédiate
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                    Analyses NER illimitées
                  </li>
                </ul>
                <span className="inline-flex items-center gap-2 rounded-full bg-cyan-400/20 px-4 py-2 text-sm font-medium text-cyan-300 transition group-hover:bg-cyan-400/30">
                  Accéder à l'Explorer
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                </span>
              </button>

              {/* Mode Classroom */}
              <button
                onClick={() => setSelectedMode('classroom')}
                className="group relative flex flex-col items-start overflow-hidden rounded-3xl border border-purple-500/20 bg-purple-500/5 p-8 text-left transition hover:border-purple-500/40 hover:bg-purple-500/10 hover:shadow-[0_20px_60px_rgba(168,85,247,0.12)]"
              >
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/15">
                  <svg className="h-7 w-7 text-purple-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 14l9-5-9-5-9 5 9 5z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
                  </svg>
                </div>
                <h2 className="mb-2 text-xl font-semibold text-white">Mode Classroom</h2>
                <p className="mb-5 text-sm leading-6 text-slate-400">
                  Espace pédagogique pour professeurs et étudiants. Nécessite un email institutionnel vérifié.
                </p>
                <ul className="mb-6 space-y-2 text-sm text-slate-400">
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />
                    Connexion par email académique
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />
                    Vérification institutionnelle sécurisée
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />
                    Sessions partagées prof / étudiant
                  </li>
                </ul>
                <span className="inline-flex items-center gap-2 rounded-full bg-purple-500/20 px-4 py-2 text-sm font-medium text-purple-300 transition group-hover:bg-purple-500/30">
                  Accéder au Classroom
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                </span>
              </button>
            </div>
          </main>
        </div>
      </div>
    );
  }

  // ── Explorer auth screen ─────────────────────────────────────────
  if (selectedMode === 'explorer') {
    return (
      <div className="relative min-h-screen overflow-hidden bg-slate-950 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(34,211,238,0.12),transparent_30%),radial-gradient(circle_at_bottom,rgba(14,165,233,0.08),transparent_28%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(2,6,23,0.65),rgba(2,6,23,0.92))]" />

        <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-6 py-8 lg:px-8">
          <header className="mb-10 flex items-center justify-between">
            <Link to="/" className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.8)]" />
              Temporal Atlas
            </Link>
            <button
              onClick={() => setSelectedMode(null)}
              className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:border-white/20 hover:bg-white/5 hover:text-white"
            >
              ← Changer de mode
            </button>
          </header>

          <main className="grid flex-1 gap-8 lg:grid-cols-[1.1fr_0.9fr]">
            <section className="flex flex-col justify-center">
              <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-4 py-2 text-xs font-medium uppercase tracking-[0.2em] text-cyan-300">
                Mode Explorer
              </div>
              <h1 className="text-4xl font-semibold leading-tight text-white md:text-5xl">
                Explorez vos textes historiques.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-300">
                Inscrivez-vous gratuitement ou connectez-vous pour analyser vos propres documents avec notre moteur de reconnaissance d'entités nommées.
              </p>
              <div className="mt-8 grid gap-4 md:grid-cols-2">
                <div className={`${glassPanelClass} p-5`}>
                  <p className="text-sm font-semibold text-cyan-300">Inscription gratuite</p>
                  <p className="mt-2 text-sm leading-6 text-slate-300">
                    Créez un compte en quelques secondes avec n'importe quelle adresse email.
                  </p>
                </div>
                <div className={`${glassPanelClass} p-5`}>
                  <p className="text-sm font-semibold text-cyan-300">Analyses NER locales</p>
                  <p className="mt-2 text-sm leading-6 text-slate-300">
                    Détection de personnes, lieux, organisations et dates dans vos textes.
                  </p>
                </div>
              </div>
            </section>

            <section className={`${glassPanelClass} p-4 sm:p-6 lg:p-8`}>
              <div className="flex rounded-2xl border border-white/10 bg-slate-950/50 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('login')}
                  className={`flex-1 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                    activeTab === 'login'
                      ? 'bg-white text-slate-950 shadow-lg'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Connexion
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('register')}
                  className={`flex-1 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                    activeTab === 'register'
                      ? 'bg-white text-slate-950 shadow-lg'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Inscription
                </button>
              </div>
              {activeTab === 'login' && <LoginForm explorerMode />}
              {activeTab === 'register' && <RegisterForm />}
            </section>
          </main>
        </div>
      </div>
    );
  }

  // ── Classroom auth screen ────────────────────────────────────────
  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(168,85,247,0.18),transparent_26%),radial-gradient(circle_at_bottom_left,rgba(139,92,246,0.12),transparent_28%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(2,6,23,0.65),rgba(2,6,23,0.92))]" />

      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-6 py-8 lg:px-8">
        <header className="mb-10 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:border-purple-400/40 hover:bg-white/10">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-purple-400 shadow-[0_0_18px_rgba(168,85,247,0.8)]" />
            Temporal Atlas
          </Link>
          <button
            onClick={() => setSelectedMode(null)}
            className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:border-white/20 hover:bg-white/5 hover:text-white"
          >
            ← Changer de mode
          </button>
        </header>

        <main className="grid flex-1 gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="flex flex-col justify-center">
            <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-purple-500/20 bg-purple-500/10 px-4 py-2 text-xs font-medium uppercase tracking-[0.2em] text-purple-300">
              Mode Classroom
            </div>
            <h1 className="text-4xl font-semibold leading-tight text-white md:text-5xl">
              Accès réservé aux établissements d'enseignement.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300">
              Professeurs et étudiants : connectez-vous avec votre email institutionnel pour accéder à votre espace pédagogique collaboratif.
            </p>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              <div className={`${glassPanelClass} border-purple-500/10 p-5`}>
                <p className="text-sm font-semibold text-purple-300">Vérification académique</p>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Un lien de vérification est envoyé à votre email institutionnel (.ac.ma, .edu, etc.)
                </p>
              </div>
              <div className={`${glassPanelClass} border-purple-500/10 p-5`}>
                <p className="text-sm font-semibold text-purple-300">Sessions collaboratives</p>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Professeurs créent des sessions, étudiants rejoignent et collaborent en temps réel.
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border border-purple-500/20 bg-purple-500/5 p-4">
              <p className="text-sm text-purple-200">
                <strong>Domaines acceptés :</strong> *.ac.ma, *.edu, *.ac.uk, *.univ-*.fr, et autres domaines académiques reconnus.
              </p>
            </div>
          </section>

          <section className={`${glassPanelClass} p-4 sm:p-6 lg:p-8`}>
            <div className="mb-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/15">
                <svg className="h-6 w-6 text-purple-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <h2 className="text-lg font-semibold text-white">Connexion par email académique</h2>
              <p className="mt-1 text-sm text-slate-400">
                Entrez votre email institutionnel pour recevoir un lien de connexion sécurisé.
              </p>
            </div>
            <LoginForm classroomMode />
          </section>
        </main>
      </div>
    </div>
  );
}
