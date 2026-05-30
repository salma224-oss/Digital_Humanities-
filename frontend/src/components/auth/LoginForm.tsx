/**
 * LoginForm Component
 * Handles email/password login (explorerMode) or magic-link (classroomMode).
 */

import { FormEvent, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { authApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useStore } from '@/store';

const inputClass =
  'w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-400 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20';

const inputClassPurple =
  'w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-400 focus:border-purple-400/60 focus:ring-2 focus:ring-purple-400/20';

interface LoginFormProps {
  explorerMode?: boolean;
  classroomMode?: boolean;
}

export default function LoginForm({ explorerMode, classroomMode }: LoginFormProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((state) => state.setAuth);
  const getDefaultRoute = useAuthStore((state) => state.getDefaultRoute);

  const locationState = location.state as { from?: { pathname: string }; prefillEmail?: string } | null;
  const from = locationState?.from?.pathname;

  const [email, setEmail] = useState(locationState?.prefillEmail || '');
  const [password, setPassword] = useState('');
  const [magicEmail, setMagicEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [magicSent, setMagicSent] = useState(false);

  // ── Password login (Explorer) ──────────────────────────────────────
  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const result = await authApi.login({ email, password });

      if (result.success && result.user && result.token) {
        // Clear all analysis state when a different user (or first-ever login) logs in
        const lastUserId = localStorage.getItem('temporal-atlas:lastUserId');
        if (!lastUserId || lastUserId !== String(result.user.id)) {
          localStorage.removeItem('temporal-atlas:history');
          localStorage.removeItem('temporal-atlas-explorer-storage');
          useStore.getState().reset();
        }
        localStorage.setItem('temporal-atlas:lastUserId', String(result.user.id));

        setAuth(result.user, result.token, result.refreshToken);

        const roleLabel =
          result.user.role === 'professor' ? 'Professeur'
            : result.user.role === 'student' ? 'Étudiant'
              : result.user.role === 'admin' ? 'Administrateur'
                : 'Explorateur';

        toast.success(`Bienvenue, ${result.user.fullName || result.user.username} ! (${roleLabel})`);

        const destination = from || getDefaultRoute();
        navigate(destination, { replace: true });
      } else {
        toast.error('Échec de la connexion.');
      }
    } catch (error: any) {
      const code = error.response?.data?.code;
      const message = error.response?.data?.message || 'Impossible de se connecter.';

      if (code === 'MAGIC_LINK_ONLY' || code === 'NO_PASSWORD_SET') {
        toast('Ce compte utilise la connexion académique. Utilisez le Mode Classroom.', { icon: 'ℹ️', duration: 6000 });
      } else if (code === 'EMAIL_VERIFICATION_REQUIRED') {
        toast(message, { icon: '📧', duration: 6000 });
      } else {
        toast.error(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Magic-link login (Classroom) ───────────────────────────────────
  const handleMagicLink = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const result = await authApi.requestMagicLink(magicEmail);
      if (result.success && result.user && result.token) {
        setAuth(result.user, result.token, result.refreshToken);
        const roleLabel = result.user.role === 'professor' ? 'Professeur'
          : result.user.role === 'student' ? 'Étudiant'
            : 'Explorateur';
        toast.success(`Bienvenue, ${result.user.fullName || result.user.username} ! (${roleLabel})`);
        navigate('/classroom', { replace: true });
      } else if (result.success) {
        setMagicSent(true);
      }
    } catch (error: any) {
      const message = error.response?.data?.message || 'Erreur lors de l\'envoi du lien.';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Classroom-only view ────────────────────────────────────────────
  if (classroomMode) {
    if (magicSent) {
      return (
        <div className="mt-6 rounded-2xl border border-purple-500/20 bg-purple-500/5 p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-purple-500/15">
            <svg className="h-6 w-6 text-purple-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h3 className="font-semibold text-white">Email envoyé !</h3>
          <p className="mt-2 text-sm text-slate-400">
            Vérifiez votre boîte mail à <strong className="text-purple-300">{magicEmail}</strong> et cliquez sur le lien de connexion.
          </p>
          <button
            onClick={() => setMagicSent(false)}
            className="mt-4 text-sm text-purple-400 hover:text-purple-300"
          >
            Renvoyer l'email
          </button>
        </div>
      );
    }

    return (
      <form onSubmit={handleMagicLink} className="mt-6 space-y-5">
        <div>
          <label htmlFor="magic-email" className="mb-2 block text-sm font-medium text-slate-200">
            Email académique ou institutionnel
          </label>
          <input
            id="magic-email"
            type="email"
            value={magicEmail}
            onChange={(e) => setMagicEmail(e.target.value)}
            className={inputClassPurple}
            placeholder="votre.nom@universite.ac.ma"
            autoComplete="email"
            required
          />
          <p className="mt-2 text-xs text-slate-400">
            Vous recevrez un lien de connexion sécurisé dans votre boîte mail institutionnelle.
          </p>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-2xl bg-gradient-to-r from-purple-500 to-violet-500 px-5 py-3 text-sm font-semibold text-white transition hover:shadow-[0_15px_30px_rgba(168,85,247,0.25)] disabled:opacity-70"
        >
          {isSubmitting ? 'Envoi en cours...' : 'Recevoir mon lien de connexion'}
        </button>
      </form>
    );
  }

  // ── Explorer-only view (password login) ───────────────────────────
  return (
    <form onSubmit={handlePasswordLogin} className="mt-8 space-y-5">
      <div>
        <label htmlFor="login-email" className="mb-2 block text-sm font-medium text-slate-200">
          Email ou Nom d'utilisateur
        </label>
        <input
          id="login-email"
          type="text"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
          placeholder="vous@example.com ou votre pseudo"
          autoComplete="username"
          required
        />
      </div>

      <div>
        <label htmlFor="login-password" className="mb-2 block text-sm font-medium text-slate-200">
          Mot de passe
        </label>
        <input
          id="login-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
          placeholder="Votre mot de passe"
          autoComplete="current-password"
          required
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:shadow-[0_20px_40px_rgba(255,255,255,0.15)] disabled:opacity-70"
      >
        {isSubmitting ? 'Connexion...' : 'Se connecter'}
      </button>

      {!explorerMode && (
        <p className="text-center text-xs text-slate-500">
          Compte académique ?{' '}
          <a href="/auth" className="text-cyan-400 hover:underline">
            Utilisez le Mode Classroom
          </a>
        </p>
      )}
    </form>
  );
}
