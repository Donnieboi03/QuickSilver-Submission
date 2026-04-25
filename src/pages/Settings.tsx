import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useWallet } from "@/hooks/useWallet";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { Loader2, KeyRound, LogOut, ExternalLink, Trash2 } from "lucide-react";
import { CircleWalletCard } from "@/components/wallet/CircleWalletCard";

const NOTIF_KEY = "qs.notifications";

interface NotifPrefs {
  runCompletions: boolean;
  lowBalance: boolean;
  weeklySellerDigest: boolean;
}

const defaultPrefs: NotifPrefs = {
  runCompletions: true,
  lowBalance: true,
  weeklySellerDigest: false,
};

export default function Settings() {
  const { user, signOut } = useAuth();
  const { snapshot, refresh } = useWallet();

  // Account
  const [newPassword, setNewPassword] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);

  // Wallet defaults
  const [maxPerTask, setMaxPerTask] = useState(0.5);
  const [maxDaily, setMaxDaily] = useState(5);
  const [savingWallet, setSavingWallet] = useState(false);

  // Notifications
  const [prefs, setPrefs] = useState<NotifPrefs>(defaultPrefs);

  useEffect(() => {
    if (snapshot) {
      setMaxPerTask(snapshot.maxPerTask);
      setMaxDaily(snapshot.maxDailySpend);
    }
  }, [snapshot?.maxPerTask, snapshot?.maxDailySpend]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(NOTIF_KEY);
      if (raw) setPrefs({ ...defaultPrefs, ...JSON.parse(raw) });
    } catch {}
  }, []);

  const updatePref = (k: keyof NotifPrefs, v: boolean) => {
    const next = { ...prefs, [k]: v };
    setPrefs(next);
    localStorage.setItem(NOTIF_KEY, JSON.stringify(next));
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    setSavingPwd(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) toast.error("Could not change password", { description: error.message });
    else {
      toast.success("Password updated");
      setNewPassword("");
    }
    setSavingPwd(false);
  };

  const handleSignOutEverywhere = async () => {
    setSigningOutAll(true);
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) toast.error("Sign-out failed", { description: error.message });
    else toast.success("Signed out from all sessions");
    setSigningOutAll(false);
  };

  const handleSaveWallet = async () => {
    if (!user) return;
    setSavingWallet(true);
    const { error } = await supabase
      .from("wallets")
      .update({ max_per_task: maxPerTask, max_daily_spend: maxDaily })
      .eq("user_id", user.id);
    if (error) toast.error("Could not save wallet defaults", { description: error.message });
    else {
      toast.success("Wallet defaults saved");
      await refresh();
    }
    setSavingWallet(false);
  };

  return (
    <div className="container max-w-3xl py-8 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">Account, safety, and preferences.</p>
      </div>

      <Tabs defaultValue="account" className="space-y-4">
        <TabsList className="grid grid-cols-4 w-full">
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="wallet">Wallet</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="danger">Danger</TabsTrigger>
        </TabsList>

        {/* Account */}
        <TabsContent value="account" className="space-y-4">
          <Card className="glass mercury-border">
            <CardHeader>
              <CardTitle>Change password</CardTitle>
              <CardDescription>Use a strong password unique to QuickSilver.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="pwd">New password</Label>
                <Input
                  id="pwd"
                  type="password"
                  placeholder="At least 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div className="flex justify-end">
                <Button onClick={handleChangePassword} disabled={savingPwd || !newPassword}>
                  {savingPwd ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                  Update password
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="glass mercury-border">
            <CardHeader>
              <CardTitle>Sessions</CardTitle>
              <CardDescription>Sign out from every device where you're logged in.</CardDescription>
            </CardHeader>
            <CardContent className="flex justify-between items-center gap-4">
              <p className="text-sm text-muted-foreground">
                You'll need to sign in again on every device.
              </p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={signOut}>
                  <LogOut className="h-4 w-4" /> Sign out
                </Button>
                <Button variant="destructive" onClick={handleSignOutEverywhere} disabled={signingOutAll}>
                  {signingOutAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                  Sign out everywhere
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Wallet defaults */}
        <TabsContent value="wallet" className="space-y-4">
          <CircleWalletCard />
          <Card className="glass mercury-border">
            <CardHeader>
              <CardTitle>Safety defaults</CardTitle>
              <CardDescription>Caps applied automatically before any agent run.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Max per task</Label>
                  <span className="font-mono text-sm">${maxPerTask.toFixed(3)}</span>
                </div>
                <Slider
                  value={[maxPerTask]}
                  onValueChange={(v) => setMaxPerTask(v[0])}
                  min={0.001}
                  max={5}
                  step={0.001}
                />
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Max daily spend</Label>
                  <span className="font-mono text-sm">${maxDaily.toFixed(2)}</span>
                </div>
                <Slider
                  value={[maxDaily]}
                  onValueChange={(v) => setMaxDaily(v[0])}
                  min={1}
                  max={100}
                  step={1}
                />
              </div>
              <div className="flex items-center justify-between pt-2">
                <Button asChild variant="outline" size="sm">
                  <Link to="/wallet">
                    Open wallet <ExternalLink className="h-4 w-4" />
                  </Link>
                </Button>
                <Button onClick={handleSaveWallet} disabled={savingWallet}>
                  {savingWallet && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save defaults
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notifications */}
        <TabsContent value="notifications" className="space-y-4">
          <Card className="glass mercury-border">
            <CardHeader>
              <CardTitle>Notifications</CardTitle>
              <CardDescription>
                Local preferences — saved on this device only. Cross-device sync coming soon.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { k: "runCompletions" as const, label: "Run completions", desc: "When a workflow finishes." },
                { k: "lowBalance" as const, label: "Low balance", desc: "When your QuickSilver balance is running out." },
                { k: "weeklySellerDigest" as const, label: "Weekly seller digest", desc: "Earnings summary every Monday." },
              ].map((row) => (
                <div key={row.k} className="flex items-center justify-between gap-4 rounded-lg border border-border/60 p-3">
                  <div>
                    <p className="text-sm font-medium">{row.label}</p>
                    <p className="text-xs text-muted-foreground">{row.desc}</p>
                  </div>
                  <Switch checked={prefs[row.k]} onCheckedChange={(v) => updatePref(row.k, v)} />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Danger */}
        <TabsContent value="danger" className="space-y-4">
          <Card className="glass border-destructive/40">
            <CardHeader>
              <CardTitle className="text-destructive">Delete account</CardTitle>
              <CardDescription>
                Permanently remove your QuickSilver account, agents, and run history.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-end">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span tabIndex={0}>
                    <Button variant="destructive" disabled>
                      <Trash2 className="h-4 w-4" /> Delete account
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>Contact support to delete your account.</TooltipContent>
              </Tooltip>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
