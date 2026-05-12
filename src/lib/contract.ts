export const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || "0x0000000000000000000000000000000000000000"; // Akan mengambil dari .env atau mode auto-simulasi

export const CONTRACT_ABI = [
  "function safeMint(address to, string memory uri) public",
  "function safeTransferFrom(address from, address to, uint256 tokenId) public",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
  "function totalSupply() public view returns (uint256)"
];
