"use client";

import React, { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { 
  useAccount, 
  useReadContract, 
  useWriteContract, 
  useWaitForTransactionReceipt 
} from "wagmi";
import { parseEther, formatEther, maxUint256, erc20Abi } from "viem";
import { Loader2 } from "lucide-react";
import { ConnectButton } from "@rainbow-me/rainbowkit";

import { predictionMarketABI } from "@/lib/abi/PredictionMarketABI";
import { TimelineCard } from "./TimelineCard";
import { type Market } from "@/lib/data";

// --- CONFIGURATION ---
const PREDICTION_MARKET_ADDRESS = "0xA2172761344cC7FAb531132E8f174B4473173130";
const COLLATERAL_TOKEN_ADDRESS = "0x445c9329F1F3E659aa5B9067A97B07e4D8750a2c";
const SLIPPAGE_TOLERANCE = 98n; // 2% slippage tolerance for buying

export const TradeCard = ({ market }: { market: Market }) => {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const [tradeMode, setTradeMode] = useState("buy");
  const [outcome, setOutcome] = useState("yes");
  const [amountStr, setAmountStr] = useState("");
  const [amountWei, setAmountWei] = useState<bigint>(0n);

  const { address, isConnected } = useAccount();
  const outcomeId = outcome === "yes" ? 0n : 1n;

  // --- CONTRACT READS ---

  // 1. ERC20 Balance
  const { data: rawBalance, refetch: refetchBalance } = useReadContract({
    abi: erc20Abi,
    address: COLLATERAL_TOKEN_ADDRESS,
    functionName: "balanceOf",
    args: [address!],
    query: { enabled: isConnected && !!address },
  });

  // 2. YES Price (Outcome 0)
  const { data: yesPriceData, refetch: refetchYesPrice } = useReadContract({
    abi: predictionMarketABI,
    address: PREDICTION_MARKET_ADDRESS,
    functionName: "getOutcomePrice",
    args: [BigInt(market.market_id), 0n],
  });

  // 3. NO Price (Outcome 1)
  const { data: noPriceData, refetch: refetchNoPrice } = useReadContract({
    abi: predictionMarketABI,
    address: PREDICTION_MARKET_ADDRESS,
    functionName: "getOutcomePrice",
    args: [BigInt(market.market_id), 1n],
  });

  // 4. User Share Holdings
  const { data: userSharesData, refetch: refetchUserShares } = useReadContract({
    abi: predictionMarketABI,
    address: PREDICTION_MARKET_ADDRESS,
    functionName: "getUserShares",
    args: [BigInt(market.market_id), address!],
    query: { enabled: isConnected && !!address },
  });

  // 5. ERC20 Allowance
  const { data: allowanceData, refetch: refetchAllowance } = useReadContract({
    abi: erc20Abi,
    address: COLLATERAL_TOKEN_ADDRESS,
    functionName: "allowance",
    args: [address!, PREDICTION_MARKET_ADDRESS],
    query: { enabled: isConnected && !!address },
  });

  // 6. AMM Calculations for Slippage/Estimates
  const { data: estBuyShares } = useReadContract({
    abi: predictionMarketABI,
    address: PREDICTION_MARKET_ADDRESS,
    functionName: "calcBuyAmount",
    args: [amountWei, BigInt(market.market_id), outcomeId],
    query: { enabled: tradeMode === "buy" && amountWei > 0n },
  });

  const { data: estSellShares } = useReadContract({
    abi: predictionMarketABI,
    address: PREDICTION_MARKET_ADDRESS,
    functionName: "calcSellAmount",
    args: [amountWei, BigInt(market.market_id), outcomeId],
    query: { enabled: tradeMode === "sell" && amountWei > 0n },
  });

  // --- DATA DERIVATION ---
  const allowance = (allowanceData as bigint) ?? 0n;
  const balanceValue = (rawBalance as bigint) ?? 0n;

  const userHoldings = useMemo(() => {
    if (!userSharesData) return { yes: "0.00", no: "0.00" };
    const [_, outcomeShares] = userSharesData as [bigint, bigint[]];
    return {
      yes: parseFloat(formatEther(outcomeShares[0] || 0n)).toFixed(2),
      no: parseFloat(formatEther(outcomeShares[1] || 0n)).toFixed(2),
    };
  }, [userSharesData]);

  const tradeDetails = useMemo(() => {
    const yesPrice = yesPriceData ? parseFloat(formatEther(yesPriceData as bigint)).toFixed(4) : "0.5000";
    const noPrice = noPriceData ? parseFloat(formatEther(noPriceData as bigint)).toFixed(4) : "0.5000";
    
    const displayShares = tradeMode === "buy" 
      ? (estBuyShares ? formatEther(estBuyShares as bigint) : "0.0000")
      : (estSellShares ? formatEther(estSellShares as bigint) : "0.0000");

    return {
      yesPrice,
      noPrice,
      currentPrice: outcome === "yes" ? yesPrice : noPrice,
      estShares: parseFloat(displayShares).toFixed(4),
    };
  }, [tradeMode, outcome, yesPriceData, noPriceData, estBuyShares, estSellShares]);

  // --- WRITES ---
  const { data: buyHash, isPending: isBuying, writeContract: buy } = useWriteContract();
  const { data: sellHash, isPending: isSelling, writeContract: sell } = useWriteContract();
  const { data: approveHash, isPending: isApproving, writeContract: approve } = useWriteContract();

  const { isSuccess: isActionSuccess } = useWaitForTransactionReceipt({ 
    hash: buyHash || sellHash || approveHash 
  });

  useEffect(() => {
    if (isActionSuccess) {
      refetchBalance();
      refetchAllowance();
      refetchYesPrice();
      refetchNoPrice();
      refetchUserShares();
    }
  }, [isActionSuccess]);

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setAmountStr(val);
    try { setAmountWei(val ? parseEther(val) : 0n); } catch { setAmountWei(0n); }
  };

  const onAction = () => {
    if (tradeMode === "buy") {
      if (allowance < amountWei) {
        approve({
          abi: erc20Abi,
          address: COLLATERAL_TOKEN_ADDRESS,
          functionName: "approve",
          args: [PREDICTION_MARKET_ADDRESS, maxUint256],
        });
        return;
      }
      const minSharesOut = estBuyShares ? ((estBuyShares as bigint) * SLIPPAGE_TOLERANCE) / 100n : 0n;
      buy({
        abi: predictionMarketABI,
        address: PREDICTION_MARKET_ADDRESS,
        functionName: "buy",
        args: [BigInt(market.market_id), outcomeId, minSharesOut, amountWei],
      });
    } else {
      const maxSharesToSell = estSellShares ? ((estSellShares as bigint) * 105n) / 100n : maxUint256;
      sell({
        abi: predictionMarketABI,
        address: PREDICTION_MARKET_ADDRESS,
        functionName: "sell",
        args: [BigInt(market.market_id), outcomeId, amountWei, maxSharesToSell],
      });
    }
  };

  if (!mounted) return <Card className="w-full h-[400px] animate-pulse bg-muted" />;

  return (
    <Card className="sticky top-8">
      <Tabs value={tradeMode} onValueChange={setTradeMode}>
        <CardHeader className="p-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="buy">Buy</TabsTrigger>
            <TabsTrigger value="sell">Sell</TabsTrigger>
          </TabsList>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-4 pb-4">
          <ToggleGroup type="single" value={outcome} onValueChange={(v) => v && setOutcome(v)} className="grid grid-cols-2 gap-2">
            <ToggleGroupItem value="yes" className="h-16 border data-[state=on]:bg-cyan-500/10 flex flex-col items-start px-3 py-2">
              <div className="flex justify-between w-full mb-1">
                <span className="text-xs font-medium uppercase">{market.outcome_a}</span>
                <span className="font-bold">${tradeDetails.yesPrice}</span>
              </div>
              <div className="text-[10px] text-muted-foreground italic">
                Held: {userHoldings.yes}
              </div>
            </ToggleGroupItem>

            <ToggleGroupItem value="no" className="h-16 border data-[state=on]:bg-pink-500/10 flex flex-col items-start px-3 py-2">
              <div className="flex justify-between w-full mb-1">
                <span className="text-xs font-medium uppercase">{market.outcome_b}</span>
                <span className="font-bold">${tradeDetails.noPrice}</span>
              </div>
              <div className="text-[10px] text-muted-foreground italic">
                Held: {userHoldings.no}
              </div>
            </ToggleGroupItem>
          </ToggleGroup>

          <div className="relative">
            <label className="text-sm font-medium">{tradeMode === "buy" ? "Investment" : "Target Payout"}</label>
            <Input type="number" value={amountStr} onChange={handleAmountChange} placeholder="0.00" className="h-12 pr-16" />
            <span className="absolute right-4 top-[2.1rem] text-sm text-muted-foreground font-medium">USD</span>
            {isConnected && (
              <div className="absolute right-0 top-0 text-[10px] text-muted-foreground">
                Wallet: {parseFloat(formatEther(balanceValue)).toFixed(2)}
              </div>
            )}
          </div>

          <div className="space-y-2 text-sm border-t pt-4">
            <div className="flex justify-between text-muted-foreground">
              <span>{tradeMode === "buy" ? "Est. Shares to Receive" : "Shares required to sell"}</span>
              <span className="text-foreground font-medium">{tradeDetails.estShares}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span className="flex items-center gap-1">Price per Share</span>
              <span className="text-foreground font-medium">${tradeDetails.currentPrice}</span>
            </div>
          </div>

          {!isConnected ? (
            <div className="flex justify-center w-full"><ConnectButton /></div>
          ) : (
            <Button 
              className="w-full h-12 text-base font-bold" 
              onClick={onAction} 
              disabled={isBuying || isSelling || isApproving || amountWei === 0n || (tradeMode === "buy" && balanceValue < amountWei)}
            >
              {(isBuying || isSelling || isApproving) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {balanceValue < amountWei && tradeMode === "buy"
                ? "Insufficient Balance"
                : allowance < amountWei && tradeMode === "buy"
                ? "Approve USD" 
                : `${tradeMode === "buy" ? "Buy" : "Sell"} ${outcome}`}
            </Button>
          )}
        </CardContent>
      </Tabs>
      <Separator />
      <CardFooter className="p-4">
        <TimelineCard market={market} />
      </CardFooter>
    </Card>
  );
};