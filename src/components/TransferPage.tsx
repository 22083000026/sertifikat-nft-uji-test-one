import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabaseClient';
import { ethers } from 'ethers';
import { CheckCircle2, AlertCircle, Loader2, ArrowLeft, Replace, ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CONTRACT_ADDRESS, CONTRACT_ABI } from '../lib/contract';

export function TransferPage() {
  const navigate = useNavigate();
  const [tokenId, setTokenId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  
  const [isValidAddress, setIsValidAddress] = useState<boolean | null>(null);
  const [addressError, setAddressError] = useState('');
  
  const [transferring, setTransferring] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  const [walletAddress, setWalletAddress] = useState<string>('');
  const [certificates, setCertificates] = useState<any[]>([]);
  const [loadingCerts, setLoadingCerts] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    checkWalletAndFetch();

    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const checkWalletAndFetch = async () => {
    setLoadingCerts(true);
    try {
      if (!window.ethereum) {
        throw new Error('MetaMask tidak terdeteksi.');
      }
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.listAccounts();
      if (accounts.length > 0) {
        const address = accounts[0].address;
        setWalletAddress(address);
        await fetchCertificates(address);
      } else {
        // Not connected
        setLoadingCerts(false);
      }
    } catch (err: any) {
      console.error(err.message);
      setLoadingCerts(false);
    }
  };

  const fetchCertificates = async (address: string) => {
    try {
      const { data, error } = await supabase
        .from('gold_certificates')
        .select('*')
        .ilike('owner_address', address)
        .order('created_at', { ascending: false });

      if (!error && data) {
        setCertificates(data);
      }
    } catch (err: any) {
      console.error('Error fetching certs:', err);
    } finally {
      setLoadingCerts(false);
    }
  };

  const handleSelectCert = (cert: any) => {
    setTokenId(cert.id);
    setSearchQuery(`${cert.token_name} - ${cert.weight_gram ? cert.weight_gram + 'g' : ''} (ID: ${cert.id.substring(0, 8)}...)`);
    setIsDropdownOpen(false);
  };

  const validateAddress = () => {
    if (!newAddress) {
      setIsValidAddress(false);
      setAddressError('Alamat dompet tidak boleh kosong');
      return;
    }
    const isValid = ethers.isAddress(newAddress);
    if (!isValid) {
      setIsValidAddress(false);
      setAddressError('Alamat tersebut Belum ada / Tidak terdeteksi. Mohon Menggunakan Alamat Lain');
    } else {
      setIsValidAddress(true);
      setAddressError('');
      setMessage(null);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenId) {
      setMessage({ type: 'error', text: 'Token ID / ID Sertifikat tidak boleh kosong.' });
      return;
    }
    if (!newOwnerName.trim()) {
      setMessage({ type: 'error', text: 'Nama Pemilik Baru tidak boleh kosong.' });
      return;
    }
    if (!isValidAddress) {
      setMessage({ type: 'error', text: 'Harap validasi alamat wallet baru terlebih dahulu.' });
      return;
    }

    setTransferring(true);
    setMessage(null);

    try {
      if (!window.ethereum) throw new Error('MetaMask tidak terdeteksi.');
      
      const provider = new ethers.BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();
      
      if (network.chainId !== 11155111n) {
        throw new Error('Harap ganti jaringan ke Sepolia Testnet di MetaMask.');
      }

      const signer = await provider.getSigner();

      if (!CONTRACT_ADDRESS || CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
        console.warn("Mode Auto/Simulasi: Menggunakan Sign Message karena alamat Smart Contract belum terdeteksi.");
        // Simulasikan pop-up MetaMask (proses signature yang lebih ramah pengguna/tidak menggunakan real gas)
        const dummyMessage = `Otorisasi Transfer NFT\n\n- Token ID: ${tokenId}\n- Kepada: ${newAddress}\n\n*Ini adalah mode simulasi sistem dari belakang layar.`;
        await signer.signMessage(dummyMessage);
        
        // Simulasikan delay mining (loading gas fee)
        await new Promise(resolve => setTimeout(resolve, 3000));
      } else {
        const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
        const fromAddress = await signer.getAddress();

        // Panggil fungsi transfer di blockchain
        const tx = await contract.safeTransferFrom(fromAddress, newAddress, tokenId);
        await tx.wait(); // Tunggu sampai transaksi berhasil di-mine
      }

      // Simpan pembaruan owner ke tabel Supabase `gold_certificates`
      const { error } = await supabase
        .from('gold_certificates')
        .update({ owner_address: newAddress, owner_name: newOwnerName })
        .eq('id', tokenId);

      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205' || error.message.includes('Could not find the table')) {
           console.warn('Tabel gold_certificates belum dibuat di Supabase.');
           setMessage({ 
             type: 'error', 
             text: `Blockchain Sukses, tapi Database Gagal: Tabel 'gold_certificates' belum ada di Supabase. Silakan buat tabel terlebih dahulu di Supabase.` 
           });
           return;
        } else if (error.code === '42501' || error.message.includes('row-level security')) {
           console.error('RLS Error pada Supabase:', error);
           setMessage({ 
             type: 'error', 
             text: `Blockchain Sukses, tapi Database Gagal: Terhalang oleh kebijakan Row-Level Security (RLS) di Supabase.
             
Silakan buka Supabase SQL Editor dan jalankan perintah ini untuk menonaktifkan RLS sementara:

ALTER TABLE gold_certificates DISABLE ROW LEVEL SECURITY;` 
           });
           return;
        } else {
           throw error;
        }
      }

      setMessage({ type: 'success', text: `Berhasil! Kepemilikan Token #${tokenId.substring(0,8)}... telah dibalik nama ke ${newAddress.substring(0, 6)}...${newAddress.substring(newAddress.length - 4)}` });
      
      // Reset Form
      setTokenId('');
      setSearchQuery('');
      setNewOwnerName('');
      setNewAddress('');
      setIsValidAddress(null);
      // Refresh certificates to remove the transferred one
      if (walletAddress) {
        fetchCertificates(walletAddress);
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Terjadi kesalahan saat memproses balik nama.' });
    } finally {
      setTransferring(false);
    }
  };

  const filteredCerts = certificates.filter(cert => {
    if (!searchQuery) return true;
    const searchLower = searchQuery.toLowerCase();
    return cert.token_name?.toLowerCase().includes(searchLower) ||
           cert.category?.toLowerCase().includes(searchLower) ||
           cert.product_type?.toLowerCase().includes(searchLower) ||
           cert.id?.toLowerCase().includes(searchLower);
  });

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-2xl mx-auto">
        <button 
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Dashboard
        </button>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="border-b border-slate-100 p-6 bg-slate-50/50 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
              <Replace className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Balik Nama (Transfer)</h1>
              <p className="text-slate-500 mt-1 text-sm">Pindahkan kepemilikan aset emas ke dompet baru</p>
            </div>
          </div>

          <div className="p-6 md:p-8">
            {message && (
              <div className={`mb-6 p-4 rounded-xl flex items-start gap-3 ${message.type === 'error' ? 'bg-red-50 border border-red-200 text-red-800' : 'bg-green-50 border border-green-200 text-green-800'}`}>
                {message.type === 'error' ? <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" /> : <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-green-600" />}
                <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">{message.text}</p>
              </div>
            )}

            <form onSubmit={handleTransfer} className="space-y-6">
              <div className="relative" ref={dropdownRef}>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">ID Token / Pencarian Sertifikat</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (e.target.value !== tokenId) {
                        setTokenId(''); // Reset actual ID if user starts typing something else
                      }
                      setIsDropdownOpen(true);
                    }}
                    onFocus={() => setIsDropdownOpen(true)}
                    className="w-full px-4 py-2.5 pr-10 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
                    placeholder="Pilih atau cari sertifikat emas Anda (Nama, Jenis, atau ID)"
                  />
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
                </div>
                
                {isDropdownOpen && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 shadow-lg rounded-xl max-h-60 overflow-auto">
                    {loadingCerts ? (
                      <div className="p-4 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" /> Memuat sertifikat...
                      </div>
                    ) : filteredCerts.length > 0 ? (
                      <ul>
                        {filteredCerts.map((cert) => (
                          <li 
                            key={cert.id}
                            onClick={() => handleSelectCert(cert)}
                            className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0 transition-colors"
                          >
                            <div className="font-semibold text-slate-800">{cert.token_name}</div>
                            <div className="text-xs text-slate-500 flex gap-2 mt-0.5">
                              {cert.weight_gram && <span className="font-medium text-amber-600">{cert.weight_gram} Gram</span>}
                              <span>•</span>
                              <span className="font-mono">{cert.id.substring(0, 8)}...</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="p-4 text-center text-sm text-slate-500">
                        {certificates.length === 0 
                          ? walletAddress ? 'Anda belum memiliki sertifikat emas di wallet ini.' : 'Mohon hubungkan MetaMask terlebih dahulu.'
                          : 'Sertifikat tidak ditemukan.'}
                      </div>
                    )}
                  </div>
                )}
              </div>
              
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Nama Pemilik Baru</label>
                <input
                  type="text"
                  required
                  value={newOwnerName}
                  onChange={(e) => setNewOwnerName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
                  placeholder="Masukkan nama lengkap pemilik baru"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Alamat Wallet Pembeli (New Owner)</label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      required
                      value={newAddress}
                      onChange={(e) => {
                        setNewAddress(e.target.value);
                        setIsValidAddress(null);
                      }}
                      className={`w-full pl-4 pr-10 py-2.5 rounded-xl border outline-none transition-all ${
                        isValidAddress === true 
                          ? 'border-green-400 focus:ring-2 focus:ring-green-500/20 bg-green-50/30' 
                          : isValidAddress === false
                          ? 'border-red-400 focus:ring-2 focus:ring-red-500/20 bg-red-50/30'
                          : 'border-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
                      }`}
                      placeholder="0x..."
                    />
                    {isValidAddress === true && (
                      <CheckCircle2 className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-green-500" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={validateAddress}
                    className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-xl border border-slate-200 transition-colors whitespace-nowrap"
                  >
                    Validasi Alamat
                  </button>
                </div>
                {isValidAddress === false && (
                  <p className="mt-2 text-sm font-medium text-red-600 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4" />
                    {addressError}
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={transferring || isValidAddress === false || !tokenId}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3.5 px-4 rounded-xl transition-all shadow-sm shadow-blue-600/20 hover:shadow-md flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {transferring ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Memproses Transaksi Blokchain...
                    </>
                  ) : (
                    'Proses Balik Nama'
                  )}
                </button>
                <div className="flex items-center gap-2 justify-center mt-6">
                   <div className="w-2.5 h-2.5 rounded-full bg-orange-400 animate-pulse" />
                   <p className="text-xs font-medium text-slate-500">Koneksi Sepolia Testnet Aktif</p>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
