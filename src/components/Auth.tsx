import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { sendWelcomeEmail } from '../lib/emailService';
import { Loader2, AlertCircle, CheckCircle2, Store, User } from 'lucide-react';

type AuthState = 'login' | 'register' | 'forgot_password' | 'forgot_password_otp' | 'forgot_password_reset';
type Role = 'customer' | 'shop';

export function Auth() {
  const [authState, setAuthState] = useState<AuthState>('login');
  const [role, setRole] = useState<Role>('customer');
  const navigate = useNavigate();

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');

  // Recovery states
  const [recoveryInput, setRecoveryInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resolvedEmail, setResolvedEmail] = useState('');

  // UI states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const clearMessages = () => {
    setError(null);
    setSuccess(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          setError('Akun tidak ditemukan atau kata sandi salah. Silakan periksa kembali email dan kata sandi Anda.');
        } else {
          setError(error.message);
        }
        return;
      }

      if (data.user) {
        // Cek apakah role sesuai dengan yang dipilih
        const userRole = data.user.user_metadata?.role || 'customer';
        
        if (role === 'shop' && userRole !== 'shop') {
           setError('Akses Ditolak: Akun ini tidak memiliki hak akses sebagai Admin Toko');
           await supabase.auth.signOut();
           return;
        } else if (role === 'customer' && userRole === 'shop') {
           setError('Akses Ditolak: Akun ini terdaftar sebagai Admin Toko. Silakan pilih tab "Akun Toko" untuk login.');
           await supabase.auth.signOut();
           return;
        }
        
        navigate('/dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    if (password.length < 6) {
      setError('Password harus memiliki minimal 6 karakter');
      return;
    }

    setLoading(true);

    try {
      // Cek keunikan username di database (memerlukan tabel user_profiles)
      const { data: existingUser, error: checkError } = await supabase
        .from('user_profiles')
        .select('username')
        .ilike('username', username)
        .limit(1);

      if (checkError) {
         if (checkError.code === '42P01' || checkError.message.includes('find the table') || checkError.code === 'PGRST205') {
            setError(`Database Gagal: Tabel 'user_profiles' belum ada di Supabase untuk validasi username. Silakan eksekusi SQL berikut:
            
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  email TEXT,
  role TEXT,
  nickname TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);`);
            setLoading(false);
            return;
         } else if (checkError.code === '42501' || checkError.message.includes('row-level security')) {
            setError(`Terhalang oleh kebijakan Row-Level Security (RLS) di tabel user_profiles.\nSilakan nonaktifkan sementara: ALTER TABLE user_profiles DISABLE ROW LEVEL SECURITY;`);
            setLoading(false);
            return;
         }
      }

      if (existingUser && existingUser.length > 0) {
         setError('Username ini sudah digunakan, silakan gunakan Username lain');
         setLoading(false);
         return;
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            username: username,
            nama_panggilan: nickname,
            role: role // Menyimpan tipe akun di metadata
          },
        },
      });

      if (error) {
        setError(error.message);
        return;
      }

      if (data.user) {
        // Menyimpan data profile ke database agar bisa digunakan untuk validasi user berikutnya
        if (!checkError) {
           const { error: insertError } = await supabase.from('user_profiles').insert([
             {
               id: data.user.id,
               username: username,
               email: email,
               role: role,
               nickname: nickname
             }
           ]);
           if (insertError && insertError.message.includes('email')) {
             console.warn("Kolom email belum ada di tabel user_profiles. Harap jalankan: ALTER TABLE user_profiles ADD COLUMN email TEXT;");
           }
        }

        // --- MENGIRIM EMAIL ALTERNATIF DENGAN EMAILJS ---
        // Proses ini memanggil fungsi EmailJS di latar belakang (tidak memblokir UI)
        sendWelcomeEmail(email, username);

        setSuccess('Registrasi berhasil! Silakan periksa email Anda untuk verifikasi (jika diaktifkan) atau login.');
        setTimeout(() => setAuthState('login'), 3000);
      }
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    setLoading(true);

    try {
      let targetEmail = recoveryInput;
      const isEmail = recoveryInput.includes('@');

      // Jika user menginput username (tidak ada @), coba cari email di db
      if (!isEmail) {
        const { data, error } = await supabase
          .from('user_profiles')
          .select('email')
          .eq('username', recoveryInput)
          .single();

        if (error || !data?.email) {
           setError(error?.message?.includes('email') 
             ? "Sistem memerlukan pembaruan database untuk mencari via Username. Silakan gunakan alamat Email Anda, atau infokan ke Admin untuk menjalankan: ALTER TABLE user_profiles ADD COLUMN email TEXT;" 
             : 'Username tidak ditemukan atau email belum tertaut pada profil ini. Harap gunakan alamat Email yang terdaftar.');
           setLoading(false);
           return;
        }
        targetEmail = data.email;
      }

      setResolvedEmail(targetEmail);
      
      const res = await fetch('/api/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail })
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Gagal mengirim kode OTP.');

      setSuccess('Kode OTP 6-digit telah dikirim melalui EmailJS ke email Anda.');
      setAuthState('forgot_password_otp');
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    setLoading(true);

    try {
      const res = await fetch('/api/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resolvedEmail, otp: otpCode })
      });
      
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Kode tidak valid');

      setSuccess('Kode verifikasi berhasil divalidasi. Silakan masukkan kata sandi baru.');
      setAuthState('forgot_password_reset');
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    
    if (newPassword.length < 6) {
      setError('Password harus memiliki minimal 6 karakter');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resolvedEmail, otp: otpCode, newPassword })
      });
      
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Gagal mengubah password');

      setSuccess('Kata sandi berhasil diubah! Silakan login dengan kata sandi baru Anda.');
      setTimeout(() => {
        setAuthState('login');
        setRecoveryInput('');
        setOtpCode('');
        setNewPassword('');
      }, 3000);
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-slate-900 mb-2">
          {authState === 'login' && 'Masuk ke Akun'}
          {authState === 'register' && 'Buat Akun Baru'}
          {authState === 'forgot_password' && 'Reset Password'}
        </h2>
        <p className="text-slate-500 text-sm">
          Sistem Emas NFT
        </p>
      </div>

      <div className="flex p-1 mb-8 bg-slate-100 rounded-lg">
        <button
          className={`flex-1 flex justify-center items-center gap-2 py-2 text-sm font-medium rounded-md transition-all ${
            role === 'customer' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
          onClick={() => { setRole('customer'); clearMessages(); }}
        >
          <User className="w-4 h-4" />
          Akun Pengguna
        </button>
        <button
          className={`flex-1 flex justify-center items-center gap-2 py-2 text-sm font-medium rounded-md transition-all ${
            role === 'shop' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
          onClick={() => { setRole('shop'); clearMessages(); }}
        >
          <Store className="w-4 h-4" />
          Akun Toko
        </button>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <p className="text-sm text-red-800 whitespace-pre-wrap">{error}</p>
        </div>
      )}

      {success && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
          <p className="text-sm text-green-800">{success}</p>
        </div>
      )}

      <form 
        onSubmit={
          authState === 'login' ? handleLogin : 
          authState === 'register' ? handleRegister : 
          authState === 'forgot_password' ? handleForgotPassword :
          authState === 'forgot_password_otp' ? handleVerifyOtp :
          handleResetPassword
        }
        className="space-y-4"
      >
        {authState === 'register' && (
          <>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Username</label>
              <input
                type="text"
                required
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
                placeholder="cth: john_doe"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nama Panggilan</label>
              <input
                type="text"
                required
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
                placeholder="cth: John"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </div>
          </>
        )}

        {(authState === 'login' || authState === 'register') && (
          <>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </>
        )}

        {authState === 'forgot_password' && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email atau Username</label>
            <input
              type="text"
              required
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
              placeholder="Masukkan Email atau Username Anda"
              value={recoveryInput}
              onChange={(e) => setRecoveryInput(e.target.value)}
            />
          </div>
        )}

        {authState === 'forgot_password_otp' && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Kode OTP 6-Digit</label>
            <input
              type="text"
              required
              maxLength={6}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors tracking-widest text-center text-lg uppercase"
              placeholder="000000"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
            />
          </div>
        )}

        {authState === 'forgot_password_reset' && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password Baru</label>
            <input
              type="password"
              required
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
              placeholder="••••••••"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center disabled:opacity-70"
        >
          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <>
              {authState === 'login' && 'Masuk'}
              {authState === 'register' && 'Daftar'}
              {authState === 'forgot_password' && 'Kirim Kode OTP'}
              {authState === 'forgot_password_otp' && 'Verifikasi Kode OTP'}
              {authState === 'forgot_password_reset' && 'Simpan Password Baru'}
            </>
          )}
        </button>
      </form>

      <div className="mt-6 text-center text-sm space-y-2">
        {authState === 'login' && (
          <>
            <p>
              <button 
                onClick={() => { setAuthState('forgot_password'); clearMessages(); }}
                className="text-blue-600 hover:underline font-medium"
                type="button"
              >
                Lupa password?
              </button>
            </p>
            <p className="text-slate-600">
              Belum punya akun?{' '}
              <button 
                onClick={() => { setAuthState('register'); clearMessages(); }}
                className="text-blue-600 hover:underline font-medium"
                type="button"
              >
                Daftar sekarang
              </button>
            </p>
          </>
        )}

        {authState === 'register' && (
          <p className="text-slate-600">
            Sudah punya akun?{' '}
            <button 
              onClick={() => { setAuthState('login'); clearMessages(); }}
              className="text-blue-600 hover:underline font-medium"
              type="button"
            >
              Masuk
            </button>
          </p>
        )}

        {authState.startsWith('forgot_password') && (
          <p className="text-slate-600">
            Ingat password Anda?{' '}
            <button 
              onClick={() => { setAuthState('login'); clearMessages(); }}
              className="text-blue-600 hover:underline font-medium"
              type="button"
            >
              Kembali ke Login
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
