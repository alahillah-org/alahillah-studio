
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_kind": string,"at": string,"company_id": string,"data": NonNullable<Json>,"entity_id": string | null,"entity_type": string,"id": string
                  }
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_kind": string,"at"?: string,"company_id": string,"data"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type": string,"id"?: string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_kind"?: string,"at"?: string,"company_id"?: string,"data"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_log_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "created_at": string,"default_locale": string,"id": string,"name": NonNullable<Json>,"slug": string,"status": string,"updated_at": string
                  }
                  Insert: {
                    "created_at"?: string,"default_locale"?: string,"id"?: string,"name": NonNullable<Json>,"slug": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"default_locale"?: string,"id"?: string,"name"?: NonNullable<Json>,"slug"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"memberships": {
                  Row: {
                    "company_id": string,"created_at": string,"role": string,"user_id": string
                  }
                  Insert: {
                    "company_id": string,"created_at"?: string,"role": string,"user_id": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"photos": {
                  Row: {
                    "alt": Json | null,"company_id": string,"created_at": string,"deleted_at": string | null,"focal_x": number,"focal_y": number,"height": number | null,"id": string,"sha256": string | null,"storage_path": string,"updated_at": string,"width": number | null
                  }
                  Insert: {
                    "alt"?: Json | null,"company_id": string,"created_at"?: string,"deleted_at"?: string | null,"focal_x"?: number,"focal_y"?: number,"height"?: number | null,"id"?: string,"sha256"?: string | null,"storage_path": string,"updated_at"?: string,"width"?: number | null
                  }
                  Update: {
                    "alt"?: Json | null,"company_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"focal_x"?: number,"focal_y"?: number,"height"?: number | null,"id"?: string,"sha256"?: string | null,"storage_path"?: string,"updated_at"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "photos_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"quote_details": {
                  Row: {
                    "company_id": string,"created_at": string,"request_id": string,"service_id": string | null,"service_name": NonNullable<Json>
                  }
                  Insert: {
                    "company_id": string,"created_at"?: string,"request_id": string,"service_id"?: string | null,"service_name": NonNullable<Json>
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"request_id"?: string,"service_id"?: string | null,"service_name"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "quote_details_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quote_details_request_fkey"
      columns: ["request_id","company_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "quote_details_service_fkey"
      columns: ["service_id","company_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"request_events": {
                  Row: {
                    "actor_id": string | null,"at": string,"company_id": string,"from_status": string | null,"id": string,"note": string | null,"request_id": string,"to_status": string | null
                  }
                  Insert: {
                    "actor_id"?: string | null,"at"?: string,"company_id": string,"from_status"?: string | null,"id"?: string,"note"?: string | null,"request_id": string,"to_status"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"at"?: string,"company_id"?: string,"from_status"?: string | null,"id"?: string,"note"?: string | null,"request_id"?: string,"to_status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_events_request_fkey"
      columns: ["request_id","company_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"requests": {
                  Row: {
                    "company_id": string,"consent_at": string,"consent_text_version": string,"created_at": string,"customer_name": string,"email": string | null,"id": string,"is_test": boolean,"locale": string,"marketing_opt_in": boolean,"message": string | null,"number": number,"phone": string | null,"release_id": string | null,"site_id": string | null,"status": string,"type": string
                  }
                  Insert: {
                    "company_id": string,"consent_at": string,"consent_text_version": string,"created_at"?: string,"customer_name": string,"email"?: string | null,"id"?: string,"is_test"?: boolean,"locale": string,"marketing_opt_in"?: boolean,"message"?: string | null,"number": number,"phone"?: string | null,"release_id"?: string | null,"site_id"?: string | null,"status"?: string,"type": string
                  }
                  Update: {
                    "company_id"?: string,"consent_at"?: string,"consent_text_version"?: string,"created_at"?: string,"customer_name"?: string,"email"?: string | null,"id"?: string,"is_test"?: boolean,"locale"?: string,"marketing_opt_in"?: boolean,"message"?: string | null,"number"?: number,"phone"?: string | null,"release_id"?: string | null,"site_id"?: string | null,"status"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "requests_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_site_fkey"
      columns: ["site_id","company_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"service_categories": {
                  Row: {
                    "company_id": string,"created_at": string,"deleted_at": string | null,"id": string,"name": NonNullable<Json>,"sort": number,"updated_at": string
                  }
                  Insert: {
                    "company_id": string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name": NonNullable<Json>,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name"?: NonNullable<Json>,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_categories_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"services": {
                  Row: {
                    "body": Json | null,"category_id": string | null,"company_id": string,"created_at": string,"deleted_at": string | null,"featured": boolean,"id": string,"name": NonNullable<Json>,"photo_id": string | null,"price_label": Json | null,"short_desc": Json | null,"sort": number,"updated_at": string,"visible": boolean
                  }
                  Insert: {
                    "body"?: Json | null,"category_id"?: string | null,"company_id": string,"created_at"?: string,"deleted_at"?: string | null,"featured"?: boolean,"id"?: string,"name": NonNullable<Json>,"photo_id"?: string | null,"price_label"?: Json | null,"short_desc"?: Json | null,"sort"?: number,"updated_at"?: string,"visible"?: boolean
                  }
                  Update: {
                    "body"?: Json | null,"category_id"?: string | null,"company_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"featured"?: boolean,"id"?: string,"name"?: NonNullable<Json>,"photo_id"?: string | null,"price_label"?: Json | null,"short_desc"?: Json | null,"sort"?: number,"updated_at"?: string,"visible"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_category_fkey"
      columns: ["category_id","company_id"]
isOneToOne: false
      referencedRelation: "service_categories"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "services_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "services_photo_fkey"
      columns: ["photo_id","company_id"]
isOneToOne: false
      referencedRelation: "photos"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"sites": {
                  Row: {
                    "build_catalog_version": number | null,"build_window_started_at": string | null,"builds_in_window": number,"catalog_version": number,"changes_pending_since": string | null,"company_id": string,"consecutive_build_failures": number,"created_at": string,"hostnames": NonNullable<Json>,"id": string,"last_build_run_id": number | null,"last_build_status": string,"last_build_status_at": string,"last_change_at": string | null,"live_catalog_version": number | null,"live_commit_sha": string | null,"live_release_id": string | null,"mode": string,"modules": NonNullable<Json>,"notify_visitor": boolean,"reply_to_email": string | null,"slug": string,"turnstile_group": string | null,"updated_at": string
                  }
                  Insert: {
                    "build_catalog_version"?: number | null,"build_window_started_at"?: string | null,"builds_in_window"?: number,"catalog_version"?: number,"changes_pending_since"?: string | null,"company_id": string,"consecutive_build_failures"?: number,"created_at"?: string,"hostnames"?: NonNullable<Json>,"id"?: string,"last_build_run_id"?: number | null,"last_build_status"?: string,"last_build_status_at"?: string,"last_change_at"?: string | null,"live_catalog_version"?: number | null,"live_commit_sha"?: string | null,"live_release_id"?: string | null,"mode"?: string,"modules"?: NonNullable<Json>,"notify_visitor"?: boolean,"reply_to_email"?: string | null,"slug": string,"turnstile_group"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "build_catalog_version"?: number | null,"build_window_started_at"?: string | null,"builds_in_window"?: number,"catalog_version"?: number,"changes_pending_since"?: string | null,"company_id"?: string,"consecutive_build_failures"?: number,"created_at"?: string,"hostnames"?: NonNullable<Json>,"id"?: string,"last_build_run_id"?: number | null,"last_build_status"?: string,"last_build_status_at"?: string,"last_change_at"?: string | null,"live_catalog_version"?: number | null,"live_commit_sha"?: string | null,"live_release_id"?: string | null,"mode"?: string,"modules"?: NonNullable<Json>,"notify_visitor"?: boolean,"reply_to_email"?: string | null,"slug"?: string,"turnstile_group"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sites_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_profiles": {
                  Row: {
                    "created_at": string,"role": string,"user_id": string
                  }
                  Insert: {
                    "created_at"?: string,"role": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "catalog_update_alerts":
{ Args: { "p_min_failures"?: number }; Returns: {
              "count": number,"reason": string,"since": string,"site_id": string,"slug": string
            }[]
                           },
"catalog_update_begin":
{ Args: { "p_commit_sha": string,"p_run_id": number,"p_slug": string }; Returns: Json
                           },
"catalog_update_fail":
{ Args: { "p_run_id": number,"p_slug": string }; Returns: boolean
                           },
"catalog_update_finish":
{ Args: { "p_actor"?: string,"p_catalog_version": number,"p_commit_sha": string,"p_metrics"?: Json,"p_release_id": string,"p_run_id": number,"p_slug": string }; Returns: Json
                           },
"claim_due_catalog_updates":
{ Args: { "p_limit"?: number }; Returns: {
              "commit_sha": string,"site_id": string,"slug": string
            }[]
                           },
"claim_due_notifications":
{ Args: { "p_lease_seconds"?: number,"p_limit": number,"p_max_attempts": number }; Returns: {
              "attempts": number,"business_email": string,"company_name": Json,"customer_email": string,"customer_name": string,"customer_phone": string,"is_test": boolean,"locale": string,"message": string,"outbox_id": string,"recipient": string,"request_created_at": string,"request_id": string,"request_locale": string,"request_number": number,"request_type": string,"service_name": Json,"template": string
            }[]
                           },
"confirm_photo_files_deleted":
{ Args: { "p_paths": (string)[] }; Returns: number
                           },
"fail_catalog_update_claim":
{ Args: { "p_site_id": string }; Returns: boolean
                           },
"form_site":
{ Args: { "p_hostname"?: string,"p_slug"?: string }; Returns: {
              "mode": string,"modules": Json,"site_id": string,"slug": string,"turnstile_group": string
            }[]
                           },
"mark_notification_failed":
{ Args: { "p_count_attempt"?: boolean,"p_error": string,"p_outbox_id": string,"p_retry_at"?: string }; Returns: string
                           },
"mark_notification_sent":
{ Args: { "p_outbox_id": string,"p_provider_message_id": string }; Returns: boolean
                           },
"purge_deleted_catalog_items":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"purge_test_requests":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"record_catalog_update_dispatch":
{ Args: { "p_run_id": number,"p_site_id": string }; Returns: boolean
                           },
"record_email_bounce":
{ Args: { "p_bounce_type"?: string,"p_event_id": string,"p_kind": string,"p_provider_message_id": string }; Returns: {
              "company_slug": string,"is_test": boolean,"matched": boolean,"recorded": boolean,"template": string
            }[]
                           },
"record_release":
{ Args: { "p_actor": string,"p_catalog_version": number,"p_commit_sha": string,"p_component_manifest": Json,"p_engine_version": string,"p_kind": string,"p_metrics"?: Json,"p_note"?: string,"p_release_id": string,"p_run_id": number,"p_site"?: Json,"p_slug": string }; Returns: Json
                           },
"record_release_failure":
{ Args: { "p_actor": string,"p_kind": string,"p_note"?: string,"p_release_id"?: string,"p_run_id": number,"p_slug": string }; Returns: boolean
                           },
"record_rollback":
{ Args: { "p_actor": string,"p_note"?: string,"p_release_id": string,"p_run_id": number,"p_slug": string }; Returns: Json
                           },
"release_catalog_update_claim":
{ Args: { "p_site_id": string }; Returns: boolean
                           },
"release_history":
{ Args: { "p_limit"?: number,"p_slug": string }; Returns: {
              "catalog_version": number,"commit_sha": string,"created_at": string,"is_live": boolean,"kind": string,"publish_number": number,"release_id": string
            }[]
                           },
"release_hostname_conflicts":
{ Args: { "p_hostnames": Json,"p_slug": string }; Returns: (string)[]
                           },
"release_read":
{ Args: { "p_slug": string }; Returns: Json
                           },
"reorder_service_categories":
{ Args: { "p_company_id": string,"p_ids": (string)[] }; Returns: number
                           },
"reorder_services":
{ Args: { "p_company_id": string,"p_ids": (string)[] }; Returns: number
                           },
"request_status_transitions":
{ Args: Record<PropertyKey, never>; Returns: {
              "from_status": string,"to_status": string,"type": string
            }[]
                           },
"set_request_status":
{ Args: { "p_note"?: string,"p_request_id": string,"p_to_status": string }; Returns: string
                           },
"submit_request":
{ Args: { "p_consent_text_version": string,"p_customer_name": string,"p_email"?: string,"p_is_test"?: boolean,"p_locale": string,"p_marketing_opt_in"?: boolean,"p_message"?: string,"p_phone"?: string,"p_service_id"?: string,"p_site_id": string,"p_type": string }; Returns: {
              "request_id": string,"request_is_test": boolean,"request_number": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
