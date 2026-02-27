# True Markets

True Markets is a decentralized, high-performance prediction market protocol built on the Polygon Network. It enables users to create and trade on future events using an efficient, pool-based pricing mechanism.

---

## 🌟 Overview

True Markets allows users to create and trade on prediction markets in a fully decentralized environment.

- Market Creation: Users can create binary (Yes/No) prediction markets.
- Trading: Real-time outcome trading powered by a constant product-style AMM.
- Resolution: Markets are resolved using a decentralized oracle.

---

## 🏗️ Technical Stack

- Blockchain: Polygon (Mainnet / Mumbai / Amoy — depending on deployment)
- Smart Contracts: Solidity 0.8.26
- Frontend: Next.js 16 (Turbopack)
- Web3 Interface: Wagmi v2, Viem, Privy Wallet
- Oracle: Reality.eth for decentralized resolution

---

## 📂 Project Structure

├── contracts/               # Smart Contracts
│   ├── predict.sol          # Main Market Logic
│   ├── IRealityETH_ERC20.sol# Reality.eth Oracle Interface
│   └── IFantasyERC20.sol    # Token Interfaces
├── frontend/                # Next.js Application
│   ├── app/                 # App Router (Market)
│   ├── components/          # UI Components (TradeCard)
│   └── lib/abi/             # Contract ABIs