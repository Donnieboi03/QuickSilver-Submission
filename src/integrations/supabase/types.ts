export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      agent_follows: {
        Row: {
          followee_id: string
          follower_id: string
          source: string
          updated_at: string
          weight: number
        }
        Insert: {
          followee_id: string
          follower_id: string
          source: string
          updated_at?: string
          weight?: number
        }
        Update: {
          followee_id?: string
          follower_id?: string
          source?: string
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "agent_follows_followee_id_fkey"
            columns: ["followee_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_skills: {
        Row: {
          agent_id: string
          id: string
          tag: string
        }
        Insert: {
          agent_id: string
          id?: string
          tag: string
        }
        Update: {
          agent_id?: string
          id?: string
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_skills_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agents: {
        Row: {
          bootstrap_block_id: number | null
          category: Database["public"]["Enums"]["agent_category"]
          created_at: string
          description: string
          embedding: string | null
          endpoint_url: string | null
          followers: number
          freshness_until: string | null
          id: string
          input_schema: Json | null
          invoke_template: Json | null
          is_catalog_seed: boolean
          is_demo_fixture: boolean
          latency_ms: number
          name: string
          output_schema: Json | null
          owner_id: string | null
          price_usdc: number
          pricing_unit: Database["public"]["Enums"]["pricing_unit"]
          rating: number
          rating_count: number
          sample_output: Json | null
          skill: string
          success_rate: number
          updated_at: string
          verification: Database["public"]["Enums"]["verification_status"]
        }
        Insert: {
          bootstrap_block_id?: number | null
          category: Database["public"]["Enums"]["agent_category"]
          created_at?: string
          description: string
          embedding?: string | null
          endpoint_url?: string | null
          followers?: number
          freshness_until?: string | null
          id?: string
          input_schema?: Json | null
          invoke_template?: Json | null
          is_catalog_seed?: boolean
          is_demo_fixture?: boolean
          latency_ms?: number
          name: string
          output_schema?: Json | null
          owner_id?: string | null
          price_usdc?: number
          pricing_unit?: Database["public"]["Enums"]["pricing_unit"]
          rating?: number
          rating_count?: number
          sample_output?: Json | null
          skill: string
          success_rate?: number
          updated_at?: string
          verification?: Database["public"]["Enums"]["verification_status"]
        }
        Update: {
          bootstrap_block_id?: number | null
          category?: Database["public"]["Enums"]["agent_category"]
          created_at?: string
          description?: string
          embedding?: string | null
          endpoint_url?: string | null
          followers?: number
          freshness_until?: string | null
          id?: string
          input_schema?: Json | null
          invoke_template?: Json | null
          is_catalog_seed?: boolean
          is_demo_fixture?: boolean
          latency_ms?: number
          name?: string
          output_schema?: Json | null
          owner_id?: string | null
          price_usdc?: number
          pricing_unit?: Database["public"]["Enums"]["pricing_unit"]
          rating?: number
          rating_count?: number
          sample_output?: Json | null
          skill?: string
          success_rate?: number
          updated_at?: string
          verification?: Database["public"]["Enums"]["verification_status"]
        }
        Relationships: []
      }
      audits: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          notes: string | null
          status: Database["public"]["Enums"]["verification_status"]
        }
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["verification_status"]
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["verification_status"]
        }
        Relationships: [
          {
            foreignKeyName: "audits_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      circle_wallets: {
        Row: {
          address: string | null
          chain: string
          circle_wallet_id: string | null
          created_at: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          address?: string | null
          chain?: string
          circle_wallet_id?: string | null
          created_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          chain?: string
          circle_wallet_id?: string | null
          created_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      gateway_balance_cache: {
        Row: {
          fetched_at: string
          source: string
          spendable_balance_usdc: number
          stale: boolean
          user_id: string
        }
        Insert: {
          fetched_at?: string
          source?: string
          spendable_balance_usdc?: number
          stale?: boolean
          user_id: string
        }
        Update: {
          fetched_at?: string
          source?: string
          spendable_balance_usdc?: number
          stale?: boolean
          user_id?: string
        }
        Relationships: []
      }
      payment_settlements: {
        Row: {
          amount_usdc: number
          created_at: string
          id: string
          idempotency_key: string
          provider: string | null
          provider_ref: string | null
          receipt: Json | null
          run_step_id: string | null
          status: string
          tx_hash: string | null
          user_id: string
        }
        Insert: {
          amount_usdc: number
          created_at?: string
          id?: string
          idempotency_key: string
          provider?: string | null
          provider_ref?: string | null
          receipt?: Json | null
          run_step_id?: string | null
          status: string
          tx_hash?: string | null
          user_id: string
        }
        Update: {
          amount_usdc?: number
          created_at?: string
          id?: string
          idempotency_key?: string
          provider?: string | null
          provider_ref?: string | null
          receipt?: Json | null
          run_step_id?: string | null
          status?: string
          tx_hash?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_settlements_run_step_id_fkey"
            columns: ["run_step_id"]
            isOneToOne: false
            referencedRelation: "run_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          seller_mode: boolean
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          seller_mode?: boolean
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          seller_mode?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      reviews: {
        Row: {
          agent_id: string
          comment: string | null
          created_at: string
          id: string
          run_id: string
          stars: number
          user_id: string
        }
        Insert: {
          agent_id: string
          comment?: string | null
          created_at?: string
          id?: string
          run_id: string
          stars: number
          user_id: string
        }
        Update: {
          agent_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          run_id?: string
          stars?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      run_steps: {
        Row: {
          agent_id: string | null
          audit_remediation: Json | null
          created_at: string
          id: string
          output_preview: string | null
          payment_receipt: Json | null
          payment_status: string | null
          payment_tx_hash: string | null
          price: number
          rationale: string | null
          run_id: string
          selector_explainability: Json | null
          skill: string
          step_index: number
        }
        Insert: {
          agent_id?: string | null
          audit_remediation?: Json | null
          created_at?: string
          id?: string
          output_preview?: string | null
          payment_receipt?: Json | null
          payment_status?: string | null
          payment_tx_hash?: string | null
          price?: number
          rationale?: string | null
          run_id: string
          selector_explainability?: Json | null
          skill: string
          step_index: number
        }
        Update: {
          agent_id?: string | null
          audit_remediation?: Json | null
          created_at?: string
          id?: string
          output_preview?: string | null
          payment_receipt?: Json | null
          payment_status?: string | null
          payment_tx_hash?: string | null
          price?: number
          rationale?: string | null
          run_id?: string
          selector_explainability?: Json | null
          skill?: string
          step_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "run_steps_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_steps_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      runs: {
        Row: {
          created_at: string
          graph_snapshot: Json | null
          id: string
          status: string
          total_cost: number
          user_id: string
          workflow_id: string | null
        }
        Insert: {
          created_at?: string
          graph_snapshot?: Json | null
          id?: string
          status?: string
          total_cost?: number
          user_id: string
          workflow_id?: string | null
        }
        Update: {
          created_at?: string
          graph_snapshot?: Json | null
          id?: string
          status?: string
          total_cost?: number
          user_id?: string
          workflow_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "runs_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      system_feature_flags: {
        Row: {
          enabled: boolean
          key: string
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          key: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      trust_events: {
        Row: {
          agent_id: string
          created_at: string
          delta: number
          id: string
          kind: string
          notes: string | null
          run_step_id: string | null
          user_id: string | null
        }
        Insert: {
          agent_id: string
          created_at?: string
          delta?: number
          id?: string
          kind: string
          notes?: string | null
          run_step_id?: string | null
          user_id?: string | null
        }
        Update: {
          agent_id?: string
          created_at?: string
          delta?: number
          id?: string
          kind?: string
          notes?: string | null
          run_step_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trust_events_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trust_events_run_step_id_fkey"
            columns: ["run_step_id"]
            isOneToOne: false
            referencedRelation: "run_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallet_topups: {
        Row: {
          amount_usdc: number
          chain_id: number
          confirmed_at: string | null
          created_at: string
          error: string | null
          from_address: string
          id: string
          status: string
          to_address: string
          tx_hash: string
          user_id: string
        }
        Insert: {
          amount_usdc: number
          chain_id: number
          confirmed_at?: string | null
          created_at?: string
          error?: string | null
          from_address: string
          id?: string
          status?: string
          to_address: string
          tx_hash: string
          user_id: string
        }
        Update: {
          amount_usdc?: number
          chain_id?: number
          confirmed_at?: string | null
          created_at?: string
          error?: string | null
          from_address?: string
          id?: string
          status?: string
          to_address?: string
          tx_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance_usdc: number
          created_at: string
          kill_switch: boolean
          max_daily_spend: number
          max_per_task: number
          provider: string
          updated_at: string
          user_id: string
        }
        Insert: {
          balance_usdc?: number
          created_at?: string
          kill_switch?: boolean
          max_daily_spend?: number
          max_per_task?: number
          provider?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          balance_usdc?: number
          created_at?: string
          kill_switch?: boolean
          max_daily_spend?: number
          max_per_task?: number
          provider?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workflows: {
        Row: {
          created_at: string
          graph: Json
          id: string
          name: string
          owner_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          graph?: Json
          id?: string
          name: string
          owner_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          graph?: Json
          id?: string
          name?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_agent_endpoint: { Args: { _agent_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      protocol_pulse: {
        Args: never
        Returns: {
          audit_fails_24h: number
          audit_queue: number
          tasks_24h: number
          volume_24h: number
        }[]
      }
      recent_settlements: {
        Args: { limit_n?: number }
        Returns: {
          agent_name: string
          created_at: string
          price: number
          short_agent_id: string
          skill: string
        }[]
      }
      refresh_agent_follows: { Args: never; Returns: undefined }
      search_agents_semantic: {
        Args: {
          expand_hops?: number
          match_count?: number
          p_category?: string
          p_latency_max?: number
          p_latency_min?: number
          p_price_max?: number
          p_price_min?: number
          p_result_limit?: number
          query_embedding: string
        }
        Returns: {
          category: Database["public"]["Enums"]["agent_category"]
          cosine_sim: number
          created_at: string
          description: string
          final_score: number
          followers: number
          freshness_until: string
          id: string
          latency_ms: number
          name: string
          owner_id: string
          pagerank: number
          price_usdc: number
          pricing_unit: Database["public"]["Enums"]["pricing_unit"]
          rating: number
          rating_count: number
          skill: string
          success_rate: number
          updated_at: string
          verification: Database["public"]["Enums"]["verification_status"]
        }[]
      }
    }
    Enums: {
      agent_category: "llm" | "data" | "a2a" | "compute" | "depin"
      app_role: "buyer" | "seller" | "admin"
      pricing_unit: "task" | "token_1k" | "ms" | "mb" | "request"
      verification_status: "unverified" | "pending" | "verified"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      agent_category: ["llm", "data", "a2a", "compute", "depin"],
      app_role: ["buyer", "seller", "admin"],
      pricing_unit: ["task", "token_1k", "ms", "mb", "request"],
      verification_status: ["unverified", "pending", "verified"],
    },
  },
} as const
