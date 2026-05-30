/**
 * RegisterForm Component
 * Inscription uniquement pour le mode Explorer.
 * Les utilisateurs académiques passent par "Email académique" dans Connexion.
 */

import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { authApi } from '@/services/api';

const inputClass =
  'w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-400 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20';

export default function RegisterForm() {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    institution: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!form.fullName.trim()) {
      newErrors.fullName = 'Nom complet requis.';
    }

    if (!form.username.trim()) {
      newErrors.username = "Nom d'utilisateur requis.";
    } else if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(form.username.trim())) {
      newErrors.username = '3-50 caractères : lettres, chiffres, _ . - uniquement.';
    }

    if (!form.email.trim()) {
      newErrors.email = 'Email requis.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      newErrors.email = 'Format email invalide.';
    }

    if (!form.password) {
      newErrors.password = 'Mot de passe requis.';
    } else if (form.password.length < 6) {
      newErrors.password = 'Au moins 6 caractères.';
    }

    if (form.password !== form.confirmPassword) {
      newErrors.confirmPassword = 'Les mots de passe ne correspondent pas.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!validate()) return;

    setIsSubmitting(true);

    try {
      // Inscription для Explorer seulement
      const result = await authApi.register({
        email: form.email.trim().toLowerCase(),
        password: form.password,
        username: form.username.trim(),
        fullName: form.fullName.trim(),
        institution: form.institution.trim() || undefined,
        preferredMode: 'explorer',
      });

      if (result.success) {
        toast.success(
          'Compte créé avec succès ! Connectez-vous pour accéder à l\'interface Explorer.',
          { duration: 6000 }
        );
        navigate('/auth', {
          replace: true,
          state: { tab: 'login', prefillEmail: form.email.trim().toLowerCase() },
        });
      } else {
        toast.error('Échec de la création du compte.');
      }
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string; errors?: string[] } } };
      const message = axiosError?.response?.data?.message || 'Impossible de créer le compte.';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-5">
      <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
        <p className="text-sm text-amber-200">
          <span className="font-semibold">Inscription Explorer :</span> Créez un compte gratuit pour explorer vos propres textes.
          {' '}Pour accéder au Classroom, utilisez l'onglet "Email académique" dans Connexion.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <label htmlFor="register-fullName" className="mb-2 block text-sm font-medium text-slate-200">
            Nom complet
          </label>
          <input
            id="register-fullName"
            type="text"
            value={form.fullName}
            onChange={(e) => handleChange('fullName', e.target.value)}
            className={`${inputClass} ${errors.fullName ? 'border-red-400/60' : ''}`}
            placeholder="Prénom Nom"
            autoComplete="name"
            required
          />
          {errors.fullName && <p className="mt-1 text-xs text-red-400">{errors.fullName}</p>}
        </div>

        <div>
          <label htmlFor="register-username" className="mb-2 block text-sm font-medium text-slate-200">
            Nom d'utilisateur
          </label>
          <input
            id="register-username"
            type="text"
            value={form.username}
            onChange={(e) => handleChange('username', e.target.value)}
            className={`${inputClass} ${errors.username ? 'border-red-400/60' : ''}`}
            placeholder="atlas_user"
            autoComplete="username"
            required
          />
          {errors.username && <p className="mt-1 text-xs text-red-400">{errors.username}</p>}
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <label htmlFor="register-email" className="mb-2 block text-sm font-medium text-slate-200">
            Email
          </label>
          <input
            id="register-email"
            type="email"
            value={form.email}
            onChange={(e) => handleChange('email', e.target.value)}
            className={`${inputClass} ${errors.email ? 'border-red-400/60' : ''}`}
            placeholder="vous@example.com"
            autoComplete="email"
            required
          />
          {errors.email && <p className="mt-1 text-xs text-red-400">{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="register-password" className="mb-2 block text-sm font-medium text-slate-200">
            Mot de passe
          </label>
          <input
            id="register-password"
            type="password"
            value={form.password}
            onChange={(e) => handleChange('password', e.target.value)}
            className={`${inputClass} ${errors.password ? 'border-red-400/60' : ''}`}
            placeholder="Min. 6 caractères"
            autoComplete="new-password"
            required
            minLength={6}
          />
          {errors.password && <p className="mt-1 text-xs text-red-400">{errors.password}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="register-confirmPassword" className="mb-2 block text-sm font-medium text-slate-200">
          Confirmer le mot de passe
        </label>
        <input
          id="register-confirmPassword"
          type="password"
          value={form.confirmPassword}
          onChange={(e) => handleChange('confirmPassword', e.target.value)}
          className={`${inputClass} ${errors.confirmPassword ? 'border-red-400/60' : ''}`}
          placeholder="Retapez votre mot de passe"
          autoComplete="new-password"
          required
        />
        {errors.confirmPassword && <p className="mt-1 text-xs text-red-400">{errors.confirmPassword}</p>}
      </div>

      <div>
        <label htmlFor="register-institution" className="mb-2 block text-sm font-medium text-slate-200">
          Institution <span className="text-slate-500">(optionnel)</span>
        </label>
        <input
          id="register-institution"
          type="text"
          value={form.institution}
          onChange={(e) => handleChange('institution', e.target.value)}
          className={inputClass}
          placeholder="Université, école, laboratoire..."
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-fuchsia-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:shadow-[0_20px_40px_rgba(34,211,238,0.25)] disabled:cursor-not-allowed disabled:opacity-70"
      >
        {isSubmitting ? 'Création du compte...' : 'Créer mon compte Explorer'}
      </button>
    </form>
  );
}