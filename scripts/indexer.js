import { ethers } from 'ethers';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables dari root folder .env
dotenv.config({ path: path.join(__dirname, '../.env') });

// Konfigurasi Supabase
// PENTING: Untuk indexer backend, dianjurkan menggunakan SUPABASE_SERVICE_ROLE_KEY agar bisa bypass RLS Supabase
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://xfoocscvcsgpxgiqfmba.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY; 

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing Supabase credentials in .env");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Konfigurasi RPC URL Blockchain (Gunakan Alchemy atau Infura untuk Sepolia)
const RPC_URL = process.env.RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com';
const provider = new ethers.JsonRpcProvider(RPC_URL);

// Ganti dengan alamat kontrak cerdas NFT Emas Anda nantinya
const CONTRACT_ADDRESS = '0x0000000000000000000000000000000000000000'; 

// Minimal ABI untuk event Transfer (standar ERC721)
// Transfer(address indexed from, address indexed to, uint256 indexed tokenId)
const CONTRACT_ABI = [
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
];

async function main() {
  console.log("Menghubungkan ke node Sepolia...");
  const network = await provider.getNetwork();
  console.log(`Terhubung ke jaringan: ${network.name} (Chain ID: ${network.chainId})`);
  
  if (CONTRACT_ADDRESS === '0x0000000000000000000000000000000000000000') {
      console.warn("PERINGATAN: CONTRACT_ADDRESS belum diatur. Ganti dengan alamat kontrak valid Anda.");
      // Kita kembalikan saja jika script dijalankan untuk demo
      return;
  }

  const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);
  console.log(`Mulai mendengarkan event Transfer dari Smart Contract: ${CONTRACT_ADDRESS}`);

  // Dengarkan event Transfer secara real-time
  contract.on("Transfer", async (from, to, tokenId, event) => {
    const idStr = tokenId.toString(); // ID token bisa berupa BigInt
    console.log(`\n🔔 Event Transfer terdeteksi!`);
    console.log(`TokenID: ${idStr} | Dari: ${from} | Ke: ${to}`);

    try {
      // Abaikan jika dari ZeroAddress (artinya proses Minting yang kemungkinan sudah ditangani di UI)
      if (from === ethers.ZeroAddress) {
        console.log(`-> Token ${idStr} di-mint. Mengabaikan pembaruan database dari sini.`);
        return;
      }

      console.log(`-> Menyinkronkan perubahan ke Supabase...`);
      // Update alamat pemilik di Supabase berdasarkan transfer yang terjadi langsung di Blockchain
      // *Catatan perhitungan ID ini menggunakan kolom 'id', sesuaikan dengan struktur aslinya ('token_id' dll)
      const { data, error } = await supabase
        .from('gold_certificates')
        .update({ 
           owner_address: to,
           owner_name: 'Pemilik Baru (Auto-Sync)' // Opsional, mereset atau menandai nama
        })
        .eq('id', idStr); // Asumsi di sini Anda menggunakan UUID, jika menggunakan ID Token angka, pastikan querynya ke kolom yang tepat, misalnya eq('token_id', idStr)

      if (error) {
        console.error(`❌ Gagal update database untuk TokenID ${idStr}:`, error.message);
      } else {
        console.log(`✅ Sinkronisasi DB Sukses: Kepemilikan TokenID ${idStr} pindah ke ${to}`);
      }
    } catch (err) {
      console.error("❌ Terjadi kesalahan saat sinkronisasi:", err);
    }
  });
}

main().catch(console.error);
