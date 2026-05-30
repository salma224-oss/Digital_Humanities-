import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { authApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

export default function VerifyPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const location = useLocation();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');

  useEffect(() => {
    const token = searchParams.get('token');

    if (!token) {
      toast.error('Lien de vérification manquant.');
      setStatus('error');
      setTimeout(() => navigate('/auth'), 2000);
      return;
    }

    // Determine which verification endpoint to use based on the path
    const isEmailVerification = location.pathname === '/verify-email';
    const verifyFn = isEmailVerification ? authApi.verifyEmail : authApi.verifyMagicLink;

    const verifyToken = async () => {
      try {
        const result = await verifyFn(token);
        if (result.success && result.user && result.token) {
          setAuth(result.user, result.token, result.refreshToken);
          setStatus('success');
          toast.success(`Bienvenue, ${result.user.fullName || result.user.username} !`);
          
          // Redirect based on user mode
          const redirectTo = result.user.preferredMode === 'classroom' ? '/classroom' : '/explorer';
          setTimeout(() => navigate(redirectTo, { replace: true }), 1500);
        } else {
          throw new Error('Échec de la vérification');
        }
      } catch (err) {
        console.error('Verify error:', err);
        toast.error('Lien invalide ou expiré.');
        setStatus('error');
        setTimeout(() => navigate('/auth'), 3000);
      }
    };

    verifyToken();
  }, [searchParams, navigate, setAuth, location.pathname]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 text-white p-6 text-center">
      <div className="relative h-20 w-20">
        <div className="absolute inset-0 rounded-full border-4 border-cyan-500/20" />
        <div className="absolute inset-0 rounded-full border-4 border-t-cyan-500 animate-spin" />
      </div>
      
      <h1 className="mt-8 text-2xl font-semibold">
        {status === 'verifying' ? 'Vérification de votre accès...' : 'Oups ! Quelque chose a mal tourné'}
      </h1>
      
      <p className="mt-4 max-w-md text-slate-400">
        {status === 'verifying' 
          ? 'Nous préparons votre cockpit d\'analyse. Un instant s\'il vous plaît.' 
          : 'Le lien que vous avez utilisé est peut-être expiré ou déjà utilisé. Vous allez être redirigé vers la page de connexion.'}
      </p>
    </div>
  );
}
