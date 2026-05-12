import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createClient } from '@supabase/supabase-js';
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  // API Route: Meminta OTP untuk Lupa Password
  app.post('/api/request-otp', async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) return res.status(400).json({ error: 'Email diperlukan' });

      // Cek ketersediaan user di Supabase Auth melalui Supabase Admin API
      const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
      const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

      if (!supabaseServiceKey || !supabaseUrl) {
        throw new Error('SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di backend, tidak dapat mereset sandi.');
      }

      const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false }
      });

      const { data: { users }, error: listError } = await supabaseAdmin.auth.admin.listUsers();
      if (listError) throw listError;
      
      const user = users.find(u => u.email === email);
      if (!user) {
        return res.status(404).json({ error: 'Email tidak ditemukan di sistem' });
      }

      // Generate 6 digit OTP
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // Berlaku 10 menit

      // Simpan ke database (Supabase)
      const { error: insertError } = await supabaseAdmin.from('otp_codes').insert([
        { email, otp: otpCode, expires_at: expiresAt }
      ]);

      if (insertError) {
         if (insertError.code === '42P01' || insertError.message.includes('find the table')) {
            throw new Error(`Tabel 'otp_codes' belum dibuat di Supabase. Silakan jalankan kueri SQL untuk membuat tabel tersebut.`);
         }
         throw insertError;
      }

      // Kirim EmailJS secara server-side
      const serviceId = process.env.VITE_EMAILJS_SERVICE_ID;
      const templateId = process.env.VITE_EMAILJS_TEMPLATE_ID;
      const publicKey = process.env.VITE_EMAILJS_PUBLIC_KEY;

      if (serviceId && templateId && publicKey) {
        await axios.post('https://api.emailjs.com/api/v1.0/email/send', {
          service_id: serviceId,
          template_id: templateId,
          user_id: publicKey,
          template_params: {
            to_email: email,
            Token: otpCode, // Menyesuaikan dengan {{ .Token }} di template OTP sebelumnya
            otp: otpCode    
          }
        });
        console.log(`[EmailJS] OTP reset sandi berhasil dikirim ke ${email}`);
      } else {
        console.warn(`[WARNING] Konfigurasi EmailJS tidak lengkap. OTP adalah: ${otpCode}`);
      }

      res.json({ success: true, message: 'OTP dikirim' });
    } catch (err: any) {
      console.error('/api/request-otp error:', err);
      res.status(500).json({ error: err.message || 'Gagal mengirim OTP' });
    }
  });

  // API Route: Verifikasi ringan sebelum mengganti sandi
  app.post('/api/verify-otp', async (req, res) => {
    try {
      const { email, otp } = req.body;
      
      const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
      const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const supabaseAdmin = createClient(supabaseUrl!, supabaseServiceKey!, {
        auth: { autoRefreshToken: false, persistSession: false }
      });
  
      // Cari record OTP terbaru untuk email ini
      const { data: records, error } = await supabaseAdmin
        .from('otp_codes')
        .select('*')
        .eq('email', email)
        .order('created_at', { ascending: false })
        .limit(1);
  
      if (error || !records || records.length === 0) {
        return res.status(400).json({ error: 'Kode OTP tidak ditemukan.' });
      }
  
      const record = records[0];
      const now = new Date();
      const expiresAt = new Date(record.expires_at);
  
      if (record.otp !== otp || now > expiresAt) {
        return res.status(400).json({ error: 'Kode OTP tidak valid atau sudah kadaluarsa.' });
      }
  
      res.json({ success: true });
    } catch (err: any) {
      console.error('/api/verify-otp error:', err);
      res.status(500).json({ error: 'Terjadi kesalahan sistem' });
    }
  });

  // API Route: Reset Password dengan OTP
  app.post('/api/reset-password', async (req, res) => {
    try {
      const { email, otp, newPassword } = req.body;
      
      const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
      const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const supabaseAdmin = createClient(supabaseUrl!, supabaseServiceKey!, {
        auth: { autoRefreshToken: false, persistSession: false }
      });

      // Verify OTP anew
      const { data: records, error: fetchError } = await supabaseAdmin
        .from('otp_codes')
        .select('*')
        .eq('email', email)
        .order('created_at', { ascending: false })
        .limit(1);

      if (fetchError || !records || records.length === 0) {
        return res.status(400).json({ error: 'Kode OTP tidak ditemukan.' });
      }

      const record = records[0];
      const now = new Date();
      const expiresAt = new Date(record.expires_at);

      if (record.otp !== otp || now > expiresAt) {
        return res.status(400).json({ error: 'Kode OTP tidak valid atau sudah kadaluarsa.' });
      }

      // Lakukan pencarian user untuk diupdate
      const { data: { users }, error: listError } = await supabaseAdmin.auth.admin.listUsers();
      if (listError) throw listError;
      
      const user = users.find(u => u.email === email);
      if (!user) {
        return res.status(404).json({ error: 'User tidak ditemukan' });
      }

      // Update password (MEMBUTUHKAN SERVICE ROLE KEY)
      const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
        user.id,
        { password: newPassword }
      );

      if (updateError) throw updateError;

      // Hapus OTP setelah berhasil mengubah password
      await supabaseAdmin.from('otp_codes').delete().eq('id', record.id);

      res.json({ success: true, message: 'Password berhasil diperbarui' });
    } catch (err: any) {
      console.error('/api/reset-password error:', err);
      res.status(500).json({ error: err.message || 'Gagal mengubah password' });
    }
  });

  // Vite middleware for development (SPAs)
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server backend siap dan berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer();
