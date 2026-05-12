import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import { ethers } from 'ethers';
import { CheckCircle2, AlertCircle, Loader2, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CONTRACT_ADDRESS, CONTRACT_ABI } from '../lib/contract';

export function MintingPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Emas Tua');
  const [productType, setProductType] = useState('Kalung');
  const [recipient, setRecipient] = useState('');
  const [gram, setGram] = useState('');
  
  const [isValidAddress, setIsValidAddress] = useState<boolean | null>(null);
  const [addressError, setAddressError] = useState('');
  
  const [minting, setMinting] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);
  const [dateStr, setDateStr] = useState('');

  const tokenName = `${category} - ${productType}`;

  useEffect(() => {
    const updateDate = () => {
      setDateStr(new Date().toLocaleString());
    };
    updateDate();
    const interval = setInterval(updateDate, 1000);
    return () => clearInterval(interval);
  }, []);

  const validateAddress = () => {
    if (!recipient) {
      setIsValidAddress(false);
      setAddressError('Alamat dompet tidak boleh kosong');
      return;
    }
    const isValid = ethers.isAddress(recipient);
    if (!isValid) {
      setIsValidAddress(false);
      setAddressError('Alamat tersebut Belum ada / Tidak terdeteksi. Mohon Menggunakan Alamat Lain');
    } else {
      setIsValidAddress(true);
      setAddressError('');
      setMessage(null);
    }
  };

  const handleMint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAddress) {
      setMessage({ type: 'error', text: 'Harap validasi alamat wallet terlebih dahulu sebelum mencetak NFT.' });
      return;
    }
    if (!gram || parseFloat(gram) <= 0) {
      setMessage({ type: 'error', text: 'Harap masukkan berat emas (gram) yang valid.' });
      return;
    }

    setMinting(true);
    setMessage(null);

    try {
      if (!window.ethereum) throw new Error('MetaMask tidak terdeteksi.');
      
      // Setup Web3 provider & signer
      const provider = new ethers.BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();
      
      // Jika butuh memvalidasi Sepolia
      if (network.chainId !== 11155111n) {
        throw new Error('Harap ganti jaringan ke Sepolia Testnet di MetaMask.');
      }

      const signer = await provider.getSigner();

      let tokenIdGenerated = "";

      if (!CONTRACT_ADDRESS || CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
        console.warn("Mode Auto/Simulasi: Menggunakan Sign Message karena alamat Smart Contract belum terdeteksi.");
        // Simulasikan pop-up MetaMask (proses signature yang lebih ramah pengguna/tidak menggunakan real gas)
        const dummyMessage = `Otorisasi Pembuatan Sertifikat NFT Baru\n\n- Token: ${tokenName}\n- Kepada: ${recipient}\n\n*Ini adalah mode simulasi sistem dari belakang layar.`;
        await signer.signMessage(dummyMessage);
        
        // Simulasikan delay mining (loading gas fee)
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        // Generate Token ID random (7 digit) seperti aslinya
        tokenIdGenerated = Math.floor(1000000 + Math.random() * 9000000).toString();
      } else {
        const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

        // TODO: Ganti dummy URI ini dengan URI yang digenerate oleh script Pinata di backend/flow yang lain
        const tokenURI = `ipfs://dummy-hash-sepolia-${Date.now()}`;
        
        const tx = await contract.safeMint(recipient, tokenURI);
        const receipt = await tx.wait(); // Tunggu konfirmasi block

        // Ambil Token ID dari event Transfer yang dipancarkan oleh kontrak
        for (const log of receipt.logs) {
          try {
            const parsedLog = contract.interface.parseLog({
               topics: log.topics as string[],
               data: log.data
            });
            if (parsedLog && parsedLog.name === "Transfer") {
              tokenIdGenerated = parsedLog.args[2].toString();
              break;
            }
          } catch (e) {
            // Abaikan jika bukan log dari kontrak kita atau error parsing
          }
        }

        if (!tokenIdGenerated) {
          throw new Error("Gagal mendapatkan ID Token dari transaksi. Pastikan Smart Contract memancarkan event Transfer.");
        }
      }

      // Simpan data ke tabel Supabase `gold_certificates`
      const { error } = await supabase.from('gold_certificates').insert([
        {
          id: tokenIdGenerated,
          owner_name: name,
          mint_date: new Date().toISOString(),
          category: category,
          product_type: productType,
          token_name: tokenName,
          owner_address: recipient,
          weight_gram: parseFloat(gram)
        }
      ]);

      if (error) {
        // Kode error PostgREST untuk "table not found" biasanya PGRST205
        if (error.code === '42P01' || error.code === 'PGRST205' || error.message.includes('Could not find the table')) {
           console.warn('Tabel gold_certificates belum dibuat di Supabase.');
           setMessage({ 
             type: 'error', 
             text: `Blockchain Sukses, tapi Database Gagal: Tabel 'gold_certificates' belum ada di Supabase. Silakan eksekusi SQL berikut di Supabase SQL Editor:
             
CREATE TABLE gold_certificates (
  id TEXT PRIMARY KEY,
  owner_name TEXT NOT NULL,
  mint_date TIMESTAMP WITH TIME ZONE,
  category TEXT,
  product_type TEXT,
  token_name TEXT,
  owner_address TEXT,
  weight_gram NUMERIC,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);` 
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

      setMessage({ type: 'success', text: `Sertifikat NFT "${tokenName}" (${gram} Gram) berhasil dicetak untuk alamat ${recipient.substring(0, 6)}...${recipient.substring(recipient.length - 4)}!` });
      
      // Reset Form
      setName('');
      setRecipient('');
      setGram('');
      setIsValidAddress(null);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Terjadi kesalahan saat mencetak NFT.' });
    } finally {
      setMinting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-3xl mx-auto">
        <button 
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Dashboard
        </button>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="border-b border-slate-100 p-6 bg-slate-50/50">
            <h1 className="text-2xl font-bold text-slate-900">Minting Sertifikat Emas</h1>
            <p className="text-slate-500 mt-1">Cetak sertifikat kepemilikan emas digital dalam bentuk NFT</p>
          </div>

          <div className="p-6 md:p-8">
            {message && (
              <div className={`mb-6 p-4 rounded-xl flex items-start gap-3 ${message.type === 'error' ? 'bg-red-50 border border-red-200 text-red-800' : 'bg-green-50 border border-green-200 text-green-800'}`}>
                {message.type === 'error' ? <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" /> : <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-green-600" />}
                <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">{message.text}</p>
              </div>
            )}

            <form onSubmit={handleMint} className="space-y-6">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Nama Lengkap Pemilik</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
                  placeholder="Masukkan nama lengkap"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Tanggal & Waktu Transaksi</label>
                <input
                  type="text"
                  readOnly
                  value={dateStr}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 outline-none cursor-not-allowed font-medium"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Kategori Emas</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all appearance-none bg-white"
                  >
                    <option value="Emas Tua">Emas Tua</option>
                    <option value="Emas Muda">Emas Muda</option>
                    <option value="White Gold">White Gold</option>
                    <option value="Rose Gold">Rose Gold</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Jenis Produk</label>
                  <select
                    value={productType}
                    onChange={(e) => setProductType(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all appearance-none bg-white"
                  >
                    <option value="Kalung">Kalung</option>
                    <option value="Cincin">Cincin</option>
                    <option value="Anting">Anting</option>
                    <option value="Gelang">Gelang</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Berat Emas (Gram)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={gram}
                  onChange={(e) => setGram(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
                  placeholder="Masukkan berat dalam gram (contoh: 5.5)"
                />
              </div>

              <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                <span className="text-sm font-medium text-blue-800">Pratinjau Token Name:</span>
                <div className="mt-1 font-mono text-lg font-bold text-blue-900">{tokenName}</div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Alamat Wallet Pemilik (Recipient)</label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      required
                      value={recipient}
                      onChange={(e) => {
                        setRecipient(e.target.value);
                        setIsValidAddress(null); // Reset validation mark when typing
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
                  disabled={minting || !name.trim() || !category.trim() || !productType.trim() || !gram.trim() || !recipient.trim() || isValidAddress !== true}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3.5 px-4 rounded-xl transition-all shadow-sm shadow-blue-600/20 hover:shadow-md flex items-center justify-center gap-2 disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed"
                >
                  {minting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Mencetak di Blockchain...
                    </>
                  ) : (
                    'Mint NFT'
                  )}
                </button>
                <p className="text-center text-xs text-slate-500 mt-4 leading-relaxed">
                  Harap periksa kembali detail sertifikat sebelum melakukan minting.<br/>
                  Transaksi di blockchain tidak dapat dibatalkan.
                </p>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
