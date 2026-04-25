import { supabase } from "@/integrations/supabase/client";

export async function authenticatedInvoke<TResponse = unknown>(
  functionName: string,
  payload: unknown = {},
): Promise<TResponse> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;

  if (!accessToken) {
    throw new Error("No active session. Please sign in again.");
  }

  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${functionName}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify(payload),
    },
  );

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const reason = data && typeof data === "object" && "reason" in data ? String((data as { reason?: string }).reason) : null;
    throw new Error(reason || `Function failed: ${response.status}`);
  }

  return data as TResponse;
}
