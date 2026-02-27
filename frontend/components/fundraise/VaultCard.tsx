"use client";

import React, { useState, useMemo } from "react";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { formatUnits, parseUnits, erc20Abi, maxUint256 } from "viem";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Loader2 } from "lucide-react";
import { vaultABI } from "@/lib/abi/VaultABI";

// Update this to your project's USD/Collateral token address
const TOKEN_ADDRESS = "0x76382c34A687382e9FAE86F971ab190A693B5CA3";

export function VaultCard({ vaultAddress }: { vaultAddress: `0x${string}` }) {
  const [amount, setAmount] = useState("");
  const { address, isConnected } = useAccount();

  // 1. Fetch Vault Metadata
  const { data: name } = useReadContract({ address: vaultAddress, abi: vaultABI, functionName: "marketName" });
  const { data: raised } = useReadContract({ address: vaultAddress, abi: vaultABI, functionName: "totalRaised" });
  const { data: target } = useReadContract({ address: vaultAddress, abi: vaultABI, functionName: "targetLiquidity" });

  // 2. CHECK ALLOWANCE
  const { data: allowanceData, refetch: refetchAllowance } = useReadContract({
    abi: erc20Abi,
    address: TOKEN_ADDRESS,
    functionName: "allowance",
    args: [address!, vaultAddress],
    query: { enabled: isConnected && !!address },
  });

  const allowance = (allowanceData as bigint) ?? 0n;
  const amountWei = useMemo(() => (amount ? parseUnits(amount, 18) : 0n), [amount]);
  const needsApproval = isConnected && amountWei > 0n && allowance < amountWei;

  // 3. Transactions
  const { writeContract, data: hash } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  // 4. Refetch allowance after approval success
  React.useEffect(() => {
    if (isSuccess) refetchAllowance();
  }, [isSuccess, refetchAllowance]);

  const handleAction = () => {
    if (needsApproval) {
      // Step 1: Approve
      writeContract({
        abi: erc20Abi,
        address: TOKEN_ADDRESS,
        functionName: "approve",
        args: [vaultAddress, maxUint256],
      });
    } else {
      // Step 2: Provide Liquidity
      writeContract({
        address: vaultAddress,
        abi: vaultABI,
        functionName: "provideLiquidity",
        args: [amountWei],
      });
    }
  };

  // UI Calculations
  const totalRaised = (raised as bigint) ?? 0n;
  const targetAmount = (target as bigint) ?? 0n;
  const progress = targetAmount > 0n ? Number((totalRaised * 100n) / targetAmount) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{name as string}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Progress value={progress} />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{formatUnits(totalRaised, 18)} USD raised</span>
            <span>Target: {formatUnits(targetAmount, 18)}</span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Input 
            type="number" 
            placeholder="0.00" 
            value={amount} 
            onChange={(e) => setAmount(e.target.value)} 
            disabled={isConfirming}
          />
          <Button 
            onClick={handleAction} 
            disabled={!isConnected || isConfirming || !amount || amountWei === 0n}
            variant={needsApproval ? "outline" : "default"}
          >
            {isConfirming && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {!isConnected 
              ? "Connect Wallet" 
              : needsApproval 
              ? "Approve USD" 
              : "Fund Market"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}