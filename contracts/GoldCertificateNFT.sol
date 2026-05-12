// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title GoldCertificateNFT
 * @dev Kontrak pintar untuk mencetak NFT Bukti Kepemilikan Emas.
 * Menggunakan standar ERC721 dengan URI Storage untuk menyimpan metadata desentralisasi (IPFS).
 */
contract GoldCertificateNFT is ERC721, ERC721URIStorage, Ownable {
    // Pengganti Counters (karena Counters difokuskan untuk di-deprecate di OZ v5.x)
    uint256 private _nextTokenId;

    /**
     * @dev Constructor menginisialisasi nama dan simbol koleksi,
     * serta menunjuk `initialOwner` (contoh: alamat Toko/Admin) sebagai pemilik kontrak.
     */
    constructor(address initialOwner) 
        ERC721("Gold Certificate", "GOLD") 
        Ownable(initialOwner) 
    {}

    /**
     * @dev Fungsi untuk mencetak NFT (Hanya dapat diakses oleh Owner/Toko).
     * @param to Alamat wallet pelanggan yang menerima sertifikat emas.
     * @param uri Link IPFS metadata JSON (contoh: ipfs://Qmc....)
     */
    function safeMint(address to, string memory uri) public onlyOwner {
        uint256 tokenId = _nextTokenId++;
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, uri);
    }

    /**
     * @dev Fungsi standar untuk mendapatkan total token yang pernah dicetak.
     */
    function totalSupply() public view returns (uint256) {
        return _nextTokenId;
    }

    // =====================================================================
    // Fungsi Override wajib dari Solidity ketika mewarisi multiple contract
    // =====================================================================

    function tokenURI(uint256 tokenId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
