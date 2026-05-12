import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import { ethers } from 'ethers';
import { ArrowLeft, Loader2, Award, AlertCircle, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function MyCertificatesPage() {
  const navigate = useNavigate();
  const [certificates, setCertificates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [walletAddress, setWalletAddress] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string>('customer');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const role = session?.user?.user_metadata?.role || 'customer';
      setUserRole(role);
      checkWalletAndFetch(role);
    });
  }, []);

  const checkWalletAndFetch = async (role: string) => {
    try {
      let address = '';
      if (window.ethereum) {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const accounts = await provider.listAccounts();
        if (accounts.length > 0) {
          address = accounts[0].address;
          setWalletAddress(address);
        }
      }
      
      // Jika pengguna adalah Toko, mereka bisa melihat semua tanpa dompet terhubung
      if (!address && role !== 'shop') {
        throw new Error('Wallet belum terhubung. Silakan kembali ke Dashboard dan hubungkan wallet Anda.');
      }
      
      await fetchCertificates(address, role);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const fetchCertificates = async (address: string, role: string) => {
    try {
      let query = supabase
        .from('gold_certificates')
        .select('*')
        .order('created_at', { ascending: false });

      if (role !== 'shop' && address) {
        query = query.ilike('owner_address', address); // Hanya sertifikat milik dompet ini
      }

      const { data: qData, error: qError } = await query;

      if (qError) {
        if (qError.code === '42P01' || qError.code === 'PGRST205' || qError.message.includes('Could not find the table')) {
          setCertificates([]);
        } else {
          throw qError;
        }
      } else {
        setCertificates(qData || []);
      }
    } catch (err: any) {
      setError('Gagal mengambil data sertifikat dari database: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, tokenName: string) => {
    if (!window.confirm(`Yakin ingin menghapus sertifikat "${tokenName}" permanen dari sistem?`)) {
      return;
    }

    setDeletingId(id);
    try {
      const { error } = await supabase.from('gold_certificates').delete().eq('id', id);
      if (error) throw error;
      setCertificates(prev => prev.filter(c => c.id !== id));
    } catch (err: any) {
      alert('Gagal menghapus sertifikat: ' + err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-5xl mx-auto">
        <button 
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Dashboard
        </button>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="border-b border-slate-100 p-6 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  {userRole === 'shop' ? 'Manajemen Sertifikat' : 'Sertifikat Saya'}
                </h1>
                <p className="text-slate-500 mt-1 text-sm">
                  {userRole === 'shop' ? 'Kelola semua NFT Emas yang terdaftar di sistem' : 'Daftar kepemilikan NFT Emas di wallet Anda'}
                </p>
              </div>
            </div>
            
            {walletAddress && (
              <div className="bg-white px-4 py-2 rounded-lg border border-slate-200 inline-flex items-center gap-2 max-w-fit">
                <span className="w-2 h-2 rounded-full bg-green-500"></span>
                <span className="font-mono text-sm font-medium text-slate-700">
                  {walletAddress.substring(0, 6)}...{walletAddress.substring(walletAddress.length - 4)}
                </span>
              </div>
            )}
          </div>

          <div className="p-6 md:p-8">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                <Loader2 className="w-8 h-8 animate-spin mb-4 text-blue-600" />
                <p>Memuat data sertifikat dari Blockchain & Supabase...</p>
              </div>
            ) : error ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <p className="text-sm font-medium text-red-800">{error}</p>
              </div>
            ) : certificates.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50">
                <Award className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-bold text-slate-900 mb-2">Belum ada Sertifikat</h3>
                <p className="text-slate-500 text-sm max-w-md mx-auto">
                  {userRole === 'shop' 
                    ? 'Belum ada data sertifikat NFT Emas yang diterbitkan di dalam sistem.' 
                    : `Wallet Anda (${walletAddress.substring(0, 6)}...${walletAddress.substring(walletAddress.length - 4)}) belum memiliki NFT Sertifikat Emas. Sertifikat akan muncul di sini setelah alamat dompet ini didaftarkan.`}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {certificates.map((cert) => (
                  <div key={cert.id} className="bg-gradient-to-br from-amber-50 to-orange-50 border-4 border-double border-amber-300 text-center rounded-xl overflow-hidden hover:shadow-xl transition-shadow group relative p-4 lg:p-6 font-serif">
                    <div className="absolute top-4 right-4 z-10 flex gap-2">
                      {userRole === 'shop' && (
                        <button
                          onClick={() => handleDelete(cert.id, cert.token_name)}
                          disabled={deletingId === cert.id}
                          className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 p-1.5 rounded-md shadow-sm transition-colors"
                          title="Hapus Sertifikat"
                        >
                          {deletingId === cert.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        </button>
                      )}
                    </div>
                    
                    <div className="flex flex-col items-center justify-center p-6 border border-amber-200 bg-white/80 backdrop-blur shadow-inner min-h-[360px] relative h-full">
                      <Award className="w-14 h-14 text-amber-500 mb-3 opacity-90 drop-shadow-sm" />
                      
                      <h4 className="text-amber-800 tracking-[0.2em] uppercase text-xs font-bold mb-4 font-sans">Certificate of Authenticity</h4>
                      
                      <h3 className="font-serif italic text-3xl lg:text-4xl text-slate-900 mb-2">{cert.token_name}</h3>
                      <p className="text-slate-500 text-sm mb-6 font-sans">{cert.category}</p>
                      
                      <div className="w-24 h-[1px] bg-amber-300 mb-6 mx-auto"></div>
                      
                      <div className="mb-4">
                        <span className="block text-xs uppercase tracking-widest text-slate-400 mb-1 font-sans">Berada Atas Nama</span>
                        <div className="font-serif text-2xl text-slate-900 font-medium">{cert.owner_name}</div>
                      </div>

                      <div className="mb-8">
                        <span className="block text-xs uppercase tracking-widest text-slate-400 mb-1 font-sans">Berat Fisik</span>
                        <div className="font-serif text-3xl text-amber-600 font-bold">{cert.weight_gram ? `${cert.weight_gram} Gram` : '-'}</div>
                      </div>
                      
                      <div className="flex flex-col sm:flex-row justify-between w-full mt-auto pt-6 border-t border-amber-100/50 text-left gap-4">
                         <div className="max-w-[50%]">
                           <div className="text-[10px] uppercase tracking-widest text-slate-400 font-sans">Token ID</div>
                           <div className="text-[11px] text-slate-600 font-mono truncate" title={cert.id}>{cert.id || 'Pending Sync'}</div>
                         </div>
                         <div className="sm:text-right">
                           <div className="text-[10px] uppercase tracking-widest text-slate-400 font-sans">Tanggal Terbit</div>
                           <div className="text-[11px] text-slate-600 font-mono">{new Date(cert.mint_date || cert.created_at).toLocaleDateString('id-ID', {day: '2-digit', month: 'short', year: 'numeric'})}</div>
                         </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
