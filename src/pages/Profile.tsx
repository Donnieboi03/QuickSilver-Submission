import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Loader2, Store, Save } from "lucide-react";
import { format } from "date-fns";

function getInitials(name?: string | null, email?: string | null) {
  const src = name || email?.split("@")[0] || "QS";
  return src.slice(0, 2).toUpperCase();
}

export default function Profile() {
  const { user, roles, becomeSeller, refreshRoles } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [becomingSeller, setBecomingSeller] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("profiles")
        .select("display_name, avatar_url, created_at")
        .eq("id", user.id)
        .maybeSingle();
      if (error) toast.error("Failed to load profile");
      setDisplayName(data?.display_name ?? "");
      setAvatarUrl(data?.avatar_url ?? "");
      setCreatedAt(data?.created_at ?? null);
      setLoading(false);
    })();
  }, [user?.id]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error: pErr } = await supabase
      .from("profiles")
      .update({ display_name: displayName || null, avatar_url: avatarUrl || null })
      .eq("id", user.id);
    if (pErr) {
      toast.error("Could not save profile", { description: pErr.message });
      setSaving(false);
      return;
    }
    const { error: uErr } = await supabase.auth.updateUser({
      data: { display_name: displayName || null, avatar_url: avatarUrl || null },
    });
    if (uErr) toast.error("Profile saved, but session metadata failed", { description: uErr.message });
    else toast.success("Profile saved");
    setSaving(false);
  };

  const handleBecomeSeller = async () => {
    setBecomingSeller(true);
    try {
      await becomeSeller();
      await refreshRoles();
      toast.success("You're now a seller", { description: "Visit the Seller dashboard to list agents." });
    } catch (e: any) {
      toast.error("Could not enable seller mode", { description: e?.message });
    }
    setBecomingSeller(false);
  };

  const initials = getInitials(displayName, user?.email);
  const isSeller = roles.includes("seller");

  return (
    <div className="container max-w-3xl py-8 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Profile</h1>
        <p className="text-muted-foreground text-sm mt-1">Manage how you appear across QuickSilver.</p>
      </div>

      <Card className="glass mercury-border">
        <CardHeader>
          <CardTitle>Personal info</CardTitle>
          <CardDescription>Your display name and avatar are visible to others.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-5">
            <Avatar className="h-20 w-20 mercury-border">
              {avatarUrl && <AvatarImage src={avatarUrl} alt={displayName || "avatar"} />}
              <AvatarFallback className="bg-gradient-mercury text-primary-foreground text-lg font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 space-y-2">
              <Label htmlFor="avatar">Avatar URL</Label>
              <Input
                id="avatar"
                placeholder="https://…/avatar.png"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">Paste an image URL. File uploads coming soon.</p>
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <Label htmlFor="name">Display name</Label>
            <Input
              id="name"
              placeholder="Your name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={loading}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={user?.email ?? ""} disabled />
            </div>
            <div className="space-y-2">
              <Label>Member since</Label>
              <Input value={createdAt ? format(new Date(createdAt), "PP") : "—"} disabled />
            </div>
          </div>

          <div className="flex justify-end">
            <Button onClick={handleSave} disabled={saving || loading}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save changes
            </Button>
          </div>
        </CardContent>
      </Card>

      {!isSeller && (
        <Card className="glass mercury-border">
          <CardHeader>
            <CardTitle>Become a seller</CardTitle>
            <CardDescription>List your own agents and earn from every run.</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-end">
            <Button onClick={handleBecomeSeller} disabled={becomingSeller} variant="default">
              {becomingSeller ? <Loader2 className="h-4 w-4 animate-spin" /> : <Store className="h-4 w-4" />}
              Enable seller mode
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
