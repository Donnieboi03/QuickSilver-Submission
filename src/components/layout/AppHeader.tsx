import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useCircleArcUsdc } from "@/hooks/useCircleArcUsdc";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Compass,
  Workflow,
  Store,
  Wallet as WalletIcon,
  LogOut,
  User as UserIcon,
  Settings,
  ShieldAlert,
} from "lucide-react";
import { brandHeaderLogoUrl } from "@/lib/brand";
import { RollingBalance } from "@/components/wallet/RollingBalance";
import { ConnectButtonCompact } from "@/components/wallet/ConnectButtonCompact";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const baseNav = [
  { to: "/", label: "Discover", icon: Compass },
  { to: "/canvas", label: "Canvas", icon: Workflow },
];

function getInitials(email?: string | null) {
  if (!email) return "QS";
  const name = email.split("@")[0];
  return name.slice(0, 2).toUpperCase();
}

export function AppHeader() {
  const { user, signOut, roles } = useAuth();
  const { balance: arcBalance } = useCircleArcUsdc();
  const inAppBalance = arcBalance;
  const { pathname } = useLocation();
  const nav = roles.includes("seller")
    ? [...baseNav, { to: "/seller", label: "Seller", icon: Store }]
    : baseNav;

  const handleGlobalStop = () => {
    toast.warning("Global Stop engaged", {
      description: "All running pipelines have been frozen.",
    });
  };

  const displayName =
    (user?.user_metadata?.display_name as string | undefined) ??
    user?.email?.split("@")[0] ??
    "Account";
  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;

  return (
    <header className="sticky top-0 z-40 glass border-b border-border/60 backdrop-blur-xl">
      <div className="container flex items-center h-16 gap-6">
        <Link
          to="/"
          className="flex items-center shrink-0 h-9 py-1"
          aria-label="QuickSilver home"
        >
          <img
            src={brandHeaderLogoUrl}
            alt="QuickSilver"
            width={137}
            height={36}
            className="h-9 w-auto max-w-[140px] sm:max-w-[180px] object-contain object-left"
          />
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {nav.map((n) => {
            const active = pathname === n.to || (n.to !== "/" && pathname.startsWith(n.to));
            return (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors",
                  active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary/50",
                )}
              >
                <n.icon className="h-4 w-4" />
                {n.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex-1" />

        {user && (
          <>
            <ConnectButtonCompact />

            {inAppBalance !== null && (
              <Link
                to="/wallet"
                className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-md glass mercury-border text-sm font-mono"
                title="Topped-up in-app balance"
              >
                <WalletIcon className="h-3.5 w-3.5 text-muted-foreground" />
                <RollingBalance value={inAppBalance} />
              </Link>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="flex items-center gap-2 rounded-full p-0.5 pr-1 transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Open profile menu"
                >
                  <Avatar className="h-8 w-8 mercury-border">
                    {avatarUrl && <AvatarImage src={avatarUrl} alt={displayName} />}
                    <AvatarFallback className="bg-gradient-mercury text-primary-foreground text-xs font-semibold">
                      {getInitials(user.email)}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 glass mercury-border">
                <DropdownMenuLabel className="flex items-center gap-3 py-2">
                  <Avatar className="h-9 w-9">
                    {avatarUrl && <AvatarImage src={avatarUrl} alt={displayName} />}
                    <AvatarFallback className="bg-gradient-mercury text-primary-foreground text-xs font-semibold">
                      {getInitials(user.email)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-medium truncate">{displayName}</span>
                    <span className="text-xs text-muted-foreground truncate font-normal">
                      {user.email}
                    </span>
                  </div>
                </DropdownMenuLabel>

                <DropdownMenuSeparator />

                <DropdownMenuItem asChild>
                  <Link to="/seller" className="cursor-pointer">
                    <Store className="mr-2 h-4 w-4" />
                    <span>Seller dashboard</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/profile" className="cursor-pointer">
                    <UserIcon className="mr-2 h-4 w-4" />
                    <span>Profile</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings" className="cursor-pointer">
                    <Settings className="mr-2 h-4 w-4" />
                    <span>Settings</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  onClick={handleGlobalStop}
                  className="cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10"
                >
                  <ShieldAlert className="mr-2 h-4 w-4" />
                  <span>Global Stop</span>
                  <span className="ml-auto text-[10px] text-muted-foreground">⌘.</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={signOut}
                  className="cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    </header>
  );
}
