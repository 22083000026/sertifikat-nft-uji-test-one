import { createClient } from '@supabase/supabase-js';

// Mengambil environment variables dari konfigurasi Vite (menggunakan awalan VITE_)
// Jika tidak ada di .env, kita menggunakan nilai default yang diberikan sebagai fallback sementara.
let supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://xfoocscvcsgpxgiqfmba.supabase.co';
let supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhmb29jc2N2Y3NncHhnaXFmbWJhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3NzA2OTgsImV4cCI6MjA5MzM0NjY5OH0.ylfac7tPL__YT5hK2O56D3FlT1sDxgh0r-fpEaGtZqc';

// if import.meta.env gives us empty strings, use the fallback
if (!supabaseUrl) supabaseUrl = 'https://xfoocscvcsgpxgiqfmba.supabase.co';
if (!supabaseAnonKey) supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhmb29jc2N2Y3NncHhnaXFmbWJhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3NzA2OTgsImV4cCI6MjA5MzM0NjY5OH0.ylfac7tPL__YT5hK2O56D3FlT1sDxgh0r-fpEaGtZqc';

// Fix for some environments providing "undefined" or malformed strings
if (typeof supabaseUrl === 'string' && !supabaseUrl.startsWith('http')) {
  supabaseUrl = 'https://xfoocscvcsgpxgiqfmba.supabase.co';
}

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase URL dan Anon Key harus disediakan di environment variables.');
}

// Inisialisasi dan export client Supabase untuk digunakan di komponen React lainnya.
export const supabase = createClient(supabaseUrl, supabaseAnonKey);
