-- Supabase SQL Database Schema
-- Eksekusi semua script di bawah ini di SQL Editor Supabase Anda.

-- ==========================================
-- 1. TABEL: user_profiles
-- Menyimpan data profil tambahan pengguna termasuk username unik dan role
-- ==========================================
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY, -- Menggunakan ID bawaan dari auth.users
  username TEXT UNIQUE NOT NULL,
  email TEXT,
  role TEXT,
  nickname TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Menonaktifkan Row-Level Security (RLS) sementara untuk memudahkan operasi CRUD dari klien.
-- Catatan: Untuk masuk ke Production yang aman, Anda harus mengaktifkan RLS dan membuat Policies-nya.
ALTER TABLE user_profiles DISABLE ROW LEVEL SECURITY;


-- ==========================================
-- 2. TABEL: gold_certificates
-- Menyimpan rincian meta-data sertifikat emas yang tercatat di blockchain
-- ==========================================
CREATE TABLE IF NOT EXISTS gold_certificates (
  id TEXT PRIMARY KEY, -- Menggunakan TEXT karena Token ID blockchain bisa berformat string atau angka panjang
  owner_name TEXT NOT NULL,
  mint_date TIMESTAMP WITH TIME ZONE,
  category TEXT,
  product_type TEXT,
  token_name TEXT,
  owner_address TEXT,
  weight_gram NUMERIC,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Menonaktifkan Row-Level Security (RLS)
ALTER TABLE gold_certificates DISABLE ROW LEVEL SECURITY;


-- ==========================================
-- 3. TABEL: otp_codes
-- Menyimpan data OTP sementara untuk fitur reset/lupa sandi
-- ==========================================
CREATE TABLE IF NOT EXISTS otp_codes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT NOT NULL,
  otp TEXT NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Menonaktifkan Row-Level Security (RLS)
ALTER TABLE otp_codes DISABLE ROW LEVEL SECURITY;
