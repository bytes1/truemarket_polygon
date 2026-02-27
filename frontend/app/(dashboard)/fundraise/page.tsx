"use client";

import { useReadContract } from "wagmi";
import { VaultCard } from "@/components/fundraise/VaultCard";
import { factoryABI } from "@/lib/abi/FactoryABI";

const FACTORY_ADDRESS = "0x41bD372c900E2A8aAB437687BB5f4fa8501aa365";

export default function FundraisePage() {
  const { data: vaults, isLoading } = useReadContract({
    address: FACTORY_ADDRESS,
    abi: factoryABI,
    functionName: "getVaults",
  });

  if (isLoading) return <div className="p-10 text-center">Loading Vaults...</div>;

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold mb-8">Active Fundraises</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {vaults?.map((addr) => (
          <VaultCard key={addr} vaultAddress={addr} />
        ))}
      </div>
    </div>
  );
}