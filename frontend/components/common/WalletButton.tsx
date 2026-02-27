// frontendv2/components/common/WalletButton.tsx
"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";

export function WalletButton() {
  return (
    <div className="flex items-center gap-2">
      <ConnectButton 
        accountStatus="address"
        showBalance={false}
        chainStatus="icon"
      />
    </div>
  );
}