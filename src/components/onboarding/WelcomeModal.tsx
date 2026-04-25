import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Compass, Workflow, Wallet as WalletIcon, ShieldCheck, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useCircleWallet } from "@/hooks/useCircleWallet";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";

const KEY = "qs.welcome.seen.v2";

const slides = [
  { icon: Compass,    title: "Discover agents",    body: "Browse a marketplace of LLMs, data feeds, compute, and storage. Hire in one click — no API keys to wire." },
  { icon: Workflow,   title: "Build a Canvas",     body: "Drag Skill Blocks onto the Ghost Canvas. The orchestrator hires the best agent for each step at runtime." },
  { icon: WalletIcon, title: "Fund & go live",     body: "Your simulated wallet starts at $25. When you're ready, fund with USDC, Apple Pay, or card — pipelines go live instantly." },
  { icon: ShieldCheck, title: "Provisioning your Circle wallet", body: "We're spinning up a programmable Circle wallet so you can settle payments on-chain via x402. This takes a few seconds." },
];

export function WelcomeModal() {
  const { user } = useAuth();
  const provisioningEnabled = useFeatureFlag("circle_wallet_provisioning");
  const { wallet, provision } = useCircleWallet();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [provisioning, setProvisioning] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    if (typeof window === "undefined") return;
    if (!localStorage.getItem(KEY)) {
      const t = setTimeout(() => setOpen(true), 600);
      return () => clearTimeout(t);
    }
  }, [user?.id]);

  // Kick off Circle wallet provisioning the first time the wallet slide is shown.
  useEffect(() => {
    if (!open) return;
    if (i !== 3) return;
    if (!provisioningEnabled.enabled) return;
    if (wallet?.status === "active") return;
    if (provisioning) return;
    setProvisioning(true);
    void provision().finally(() => setProvisioning(false));
  }, [open, i, provisioningEnabled.enabled, wallet?.status, provisioning, provision]);

  const close = () => {
    localStorage.setItem(KEY, "1");
    setOpen(false);
  };

  const tryIt = () => {
    close();
    navigate("/canvas");
  };

  const Slide = slides[i];
  const Icon = Slide.icon;
  const isProvisioningSlide = i === 3;
  const provisioned = wallet?.status === "active";

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="glass mercury-border max-w-md">
        <DialogHeader>
          <div className="h-12 w-12 rounded-xl bg-gradient-mercury shadow-mercury flex items-center justify-center mb-2">
            <Icon className="h-5 w-5 text-primary-foreground" />
          </div>
          <DialogTitle className="font-display">{Slide.title}</DialogTitle>
          <DialogDescription className="leading-relaxed">{Slide.body}</DialogDescription>
        </DialogHeader>

        {isProvisioningSlide && (
          <div className="rounded-lg border border-border bg-secondary/40 p-4 space-y-2 text-sm">
            <ProvisionRow label="Creating Circle wallet" done={!!wallet} active={!wallet} />
            <ProvisionRow
              label="Linking to your account"
              done={!!wallet?.address}
              active={!!wallet && !wallet.address}
            />
            <ProvisionRow
              label="Funding sandbox balance"
              done={provisioned}
              active={!!wallet?.address && !provisioned}
            />
            <ProvisionRow label="Ready" done={provisioned} active={false} />
          </div>
        )}

        <div className="flex items-center gap-1.5 justify-center">
          {slides.map((_, idx) => (
            <span key={idx} className={`h-1.5 rounded-full transition-all ${idx === i ? "w-6 bg-foreground" : "w-1.5 bg-border"}`} />
          ))}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="ghost" onClick={close}>Skip</Button>
          {i < slides.length - 1 ? (
            <Button onClick={() => setI((x) => x + 1)} className="bg-gradient-mercury text-primary-foreground hover:opacity-90">
              Next
            </Button>
          ) : (
            <Button
              onClick={tryIt}
              disabled={isProvisioningSlide && provisioningEnabled.enabled && !provisioned}
              className="bg-gradient-mercury text-primary-foreground hover:opacity-90"
            >
              {isProvisioningSlide && provisioningEnabled.enabled && !provisioned ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Provisioning…
                </>
              ) : (
                "Try the Sandbox"
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProvisionRow({ label, done, active }: { label: string; done: boolean; active: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-4 w-4 flex items-center justify-center">
        {done ? (
          <ShieldCheck className="h-4 w-4 text-verified" />
        ) : active ? (
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
        ) : (
          <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30" />
        )}
      </div>
      <span className={done || active ? "text-foreground" : "text-muted-foreground"}>{label}</span>
    </div>
  );
}
