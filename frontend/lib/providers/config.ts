// frontend/lib/providers/config.ts
import { createConfig, http } from "wagmi";
import { polygonAmoy } from "../chains"; // Updated import
import { injected } from "wagmi/connectors";

export const config = createConfig({
  chains: [polygonAmoy], // Updated to use polygonAmoy
  connectors: [injected()], 
  transports: {
    [polygonAmoy.id]: http(), // Updated transport key
  },
  ssr: true,
});