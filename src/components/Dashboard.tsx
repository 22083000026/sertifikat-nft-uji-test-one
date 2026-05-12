import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import { ethers } from 'ethers';
import { LogOut, Wallet, AlertCircle, Loader2 } from 'lucide-react';

// TypeScript declaration for window.ethereum
declare global {
  interface Window {
    ethereum?: any;
  }
}

const SEPOLIA_CHAIN_ID = 11155111n; // 11155111 as BigInt
const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7';

export function Dashboard() {
  const [walletAddress, setWalletAddress] = useState<string>('');
  const [balance, setBalance] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string>('customer');
  const [userName, setUserName] = useState<string>('Pengguna');

  useEffect(() => {
    // Get user role
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.user_metadata) {
        setUserRole(session.user.user_metadata.role || 'customer');
        setUserName(session.user.user_metadata.nama_panggilan || session.user.user_metadata.username || 'Pengguna');
      }
    });

    // Check if wallet was already connected when the component mounts
    checkIfWalletIsConnected();

    // Listen to account and network changes
    if (window.ethereum) {
      window.ethereum.on('accountsChanged', handleAccountsChanged);
      window.ethereum.on('chainChanged', handleChainChanged);
    }

    return () => {
      if (window.ethereum) {
        window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
        window.ethereum.removeListener('chainChanged', handleChainChanged);
      }
    };
  }, []);

  const handleAccountsChanged = (accounts: string[]) => {
    if (accounts.length === 0) {
      // User disconnected their wallet
      setWalletAddress('');
      setBalance('');
    } else {
      setWalletAddress(accounts[0]);
      fetchBalance(accounts[0]);
    }
  };

  const handleChainChanged = () => {
    // Reload the page whenever the chain changes, as recommended by MetaMask
    window.location.reload();
  };

  const checkIfWalletIsConnected = async () => {
    if (!window.ethereum) return;
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.listAccounts();
      if (accounts.length > 0) {
        const network = await provider.getNetwork();
        if (network.chainId === SEPOLIA_CHAIN_ID) {
          setWalletAddress(accounts[0].address);
          fetchBalance(accounts[0].address);
        }
      }
    } catch (err) {
      console.error('Error checking wallet connection:', err);
    }
  };

  const fetchBalance = async (address: string) => {
    if (!window.ethereum) return;
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const balanceWei = await provider.getBalance(address);
      const balanceEth = ethers.formatEther(balanceWei);
      // Limit to 4 decimal places for cleaner UI
      setBalance(Number(balanceEth).toFixed(4));
    } catch (err) {
      console.error('Error fetching balance:', err);
      // We don't necessarily set error state here to avoid interrupting the user too aggressively
    }
  };

  const connectWallet = async () => {
    setError(null);
    setLoading(true);

    try {
      if (!window.ethereum) {
        throw new Error('MetaMask tidak terdeteksi. Silakan install ekstensi MetaMask di browser Anda.');
      }

      // Request account access
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      const address = accounts[0];

      const provider = new ethers.BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();

      if (network.chainId !== SEPOLIA_CHAIN_ID) {
        // Try to switch to Sepolia
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
          });
        } catch (switchError: any) {
          // This error code indicates that the chain has not been added to MetaMask.
          // MetaMask will typically prompt the user to add the Sepolia network.
          if (switchError.code === 4902) {
             throw new Error('Jaringan Sepolia Testnet belum ada di MetaMask. Silakan tambahkan terlebih dahulu.');
          } else {
             throw new Error('Gagal beralih ke jaringan Sepolia. Harap pilih jaringan Sepolia di MetaMask Anda.');
          }
        }
      }

      setWalletAddress(address);
      await fetchBalance(address);

    } catch (err: any) {
      console.error(err);
      if (err.code === 4001) {
        // EIP-1193 userRejectedRequest error
        setError('Anda menolak koneksi ke MetaMask.');
      } else {
        setError(err.message || 'Terjadi kesalahan saat menghubungkan dompet kripto.');
      }
    } finally {
      setLoading(false);
    }
  };

  const formatAddress = (address: string) => {
    if (!address) return '';
    return `${address.substring(0, 6)}...${address.substring(address.length - 4)}`;
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return { text: 'Hi, Good Morning,', emoji: '☀️' };
    if (hour < 18) return { text: 'Hi, Good Afternoon,', emoji: '🌤️' };
    return { text: 'Hi, Good Evening,', emoji: '🌙' };
  };

  const greeting = getGreeting();

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Navbar Minimalis */}
      <nav className="bg-white border-b border-slate-200 px-6 py-4 flex justify-between items-center">
        <h1 className="text-xl font-bold text-slate-900">Emas NFT</h1>
        <button 
          onClick={async () => await supabase.auth.signOut()}
          className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-red-600 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </nav>

      {/* Konten Utama */}
      <main className="max-w-4xl mx-auto p-6 mt-8">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-8 border-b border-slate-100">
            <h2 className="text-2xl font-bold text-slate-900 mb-2">{greeting.text} {userName} {greeting.emoji}</h2>
            <p className="text-slate-500">
              Hubungkan MetaMask Anda ke jaringan Sepolia untuk memulai transaksi kepemilikan emas digital Anda.
            </p>
          </div>
          
          <div className="p-8">
            {error && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}

            {!walletAddress ? (
              <div className="flex flex-col items-center justify-center p-12 bg-slate-50 rounded-xl border-2 border-dashed border-slate-200">
                <Wallet className="w-12 h-12 text-slate-400 mb-4" />
                <button
                  onClick={connectWallet}
                  disabled={loading}
                  className="bg-orange-500 hover:bg-orange-600 text-white font-medium py-3 px-8 rounded-xl transition-all shadow-sm hover:shadow-md flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <img src="https://upload.wikimedia.org/wikipedia/commons/3/36/MetaMask_Fox.svg" alt="MetaMask" className="w-5 h-5" />
                  )}
                  {loading ? 'Menghubungkan...' : 'Hubungkan ke MetaMask'}
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 flex flex-col justify-between h-40">
                    <div className="text-sm font-medium text-slate-500 mb-2">ID Token (Alamat Wallet)</div>
                    <div className="text-xl font-mono tracking-tight text-slate-900 font-semibold break-all">
                      {formatAddress(walletAddress)}
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-green-500"></span>
                      <span className="text-xs font-medium text-green-700">Terhubung ke Sepolia</span>
                    </div>
                  </div>

                  <div className="bg-blue-50 p-6 rounded-xl border border-blue-200 flex flex-col justify-between h-40">
                    <div className="text-sm font-medium text-blue-800 font-semibold mb-2">Coin Sepolia Tersedia</div>
                    <div className="text-4xl font-bold text-blue-900 flex items-end gap-2">
                      {balance ? balance : '0.0000'}
                      <span className="text-lg font-medium text-blue-700 mb-1">ETH</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-slate-100">
                  <a 
                    href="/user/my-certificates"
                    className="block group bg-white border border-slate-200 p-6 rounded-xl hover:border-emerald-400 hover:shadow-md transition-all text-left"
                  >
                    <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center mb-4 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mb-1">
                      {userRole === 'shop' ? 'Semua Sertifikat' : 'Sertifikat Saya'}
                    </h3>
                    <p className="text-sm text-slate-500">
                      {userRole === 'shop' ? 'Kelola dan lihat semua NFT Sertifikat Emas.' : 'Lihat NFT Sertifikat yang ada di wallet Anda.'}
                    </p>
                  </a>

                  {userRole === 'shop' && (
                    <a 
                      href="/admin/mint-nft"
                      className="block group bg-white border border-slate-200 p-6 rounded-xl hover:border-blue-400 hover:shadow-md transition-all text-left"
                    >
                      <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mb-1">Minting Sertifikat</h3>
                      <p className="text-sm text-slate-500">Input pendataan baru dan cetak Sertifikat NFT Emas.</p>
                    </a>
                  )}
                  
                  <a 
                    href="/user/transfer-gold"
                    className="block group bg-white border border-slate-200 p-6 rounded-xl hover:border-purple-400 hover:shadow-md transition-all text-left"
                  >
                    <div className="w-12 h-12 bg-purple-50 text-purple-600 rounded-lg flex items-center justify-center mb-4 group-hover:bg-purple-600 group-hover:text-white transition-colors">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mb-1">Balik Nama (Transfer)</h3>
                    <p className="text-sm text-slate-500">Pemindahan kepemilikan NFT Emas ke wallet lain.</p>
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
