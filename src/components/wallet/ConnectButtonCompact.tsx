import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Button } from "@/components/ui/button";
import { Wallet as WalletIcon, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Compact connect pill for the AppHeader.
 * - Disconnected: "Connect" button.
 * - Wrong network: red "Wrong network" pill.
 * - Connected: shortened address + chain icon.
 */
export function ConnectButtonCompact() {
  return (
    <ConnectButton.Custom>
      {({ account, chain, openAccountModal, openChainModal, openConnectModal, mounted }) => {
        const ready = mounted;
        const connected = ready && account && chain;

        return (
          <div
            aria-hidden={!ready}
            className={cn("flex items-center", !ready && "opacity-0 pointer-events-none select-none")}
          >
            {(() => {
              if (!connected) {
                return (
                  <Button
                    onClick={openConnectModal}
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 mercury-border bg-gradient-mercury text-primary-foreground border-transparent hover:opacity-90"
                  >
                    <WalletIcon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Connect</span>
                  </Button>
                );
              }

              if (chain.unsupported) {
                return (
                  <Button
                    onClick={openChainModal}
                    size="sm"
                    variant="destructive"
                    className="h-8 gap-1.5"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Wrong network</span>
                  </Button>
                );
              }

              return (
                <button
                  onClick={openAccountModal}
                  type="button"
                  className="flex items-center gap-1.5 h-8 px-2.5 rounded-md glass mercury-border text-xs font-mono hover:bg-secondary/60 transition-colors"
                  title={account.address}
                >
                  {chain.hasIcon && chain.iconUrl && (
                    <img
                      src={chain.iconUrl}
                      alt={chain.name ?? ""}
                      className="h-3.5 w-3.5 rounded-full"
                    />
                  )}
                  <span>{account.displayName}</span>
                </button>
              );
            })()}
          </div>
        );
      }}
    </ConnectButton.Custom>
  );
}
