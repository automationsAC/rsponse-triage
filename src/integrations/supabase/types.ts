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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      action_logs: {
        Row: {
          action_type: string
          additional_data: Json | null
          created_at: string
          id: string
          organization_id: string | null
          performed_at: string
          performed_by: string | null
          reply_id: string | null
        }
        Insert: {
          action_type: string
          additional_data?: Json | null
          created_at?: string
          id?: string
          organization_id?: string | null
          performed_at?: string
          performed_by?: string | null
          reply_id?: string | null
        }
        Update: {
          action_type?: string
          additional_data?: Json | null
          created_at?: string
          id?: string
          organization_id?: string | null
          performed_at?: string
          performed_by?: string | null
          reply_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "action_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_logs_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: false
            referencedRelation: "replies"
            referencedColumns: ["id"]
          },
        ]
      }
      airtable_import_tracking: {
        Row: {
          airtable_record_id: string | null
          booking_id: string
          created_at: string | null
          error_message: string | null
          id: number
          processed_at: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          airtable_record_id?: string | null
          booking_id: string
          created_at?: string | null
          error_message?: string | null
          id?: number
          processed_at?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          airtable_record_id?: string | null
          booking_id?: string
          created_at?: string | null
          error_message?: string | null
          id?: number
          processed_at?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      assignments: {
        Row: {
          assigned_by: string | null
          assigned_to: string | null
          assignment_type: string | null
          created_at: string | null
          hubspot_contact_id: string | null
          hubspot_deal_id: string | null
          id: string
          notes: string | null
          reply_id: string | null
        }
        Insert: {
          assigned_by?: string | null
          assigned_to?: string | null
          assignment_type?: string | null
          created_at?: string | null
          hubspot_contact_id?: string | null
          hubspot_deal_id?: string | null
          id?: string
          notes?: string | null
          reply_id?: string | null
        }
        Update: {
          assigned_by?: string | null
          assigned_to?: string | null
          assignment_type?: string | null
          created_at?: string | null
          hubspot_contact_id?: string | null
          hubspot_deal_id?: string | null
          id?: string
          notes?: string | null
          reply_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: false
            referencedRelation: "replies"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_leads: {
        Row: {
          campaign_id: string
          created_at: string | null
          id: string
          lead_data: Json | null
          lead_email: string
          organization_id: string
          property_name: string | null
          updated_at: string | null
        }
        Insert: {
          campaign_id: string
          created_at?: string | null
          id?: string
          lead_data?: Json | null
          lead_email: string
          organization_id: string
          property_name?: string | null
          updated_at?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string | null
          id?: string
          lead_data?: Json | null
          lead_email?: string
          organization_id?: string
          property_name?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          campaign_name: string
          created_at: string | null
          id: string
          instantly_campaign_id: string
          is_tracked: boolean | null
          organization_id: string | null
          updated_at: string | null
        }
        Insert: {
          campaign_name: string
          created_at?: string | null
          id?: string
          instantly_campaign_id: string
          is_tracked?: boolean | null
          organization_id?: string | null
          updated_at?: string | null
        }
        Update: {
          campaign_name?: string
          created_at?: string | null
          id?: string
          instantly_campaign_id?: string
          is_tracked?: boolean | null
          organization_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      "do_not_mail Domains": {
        Row: {
          Decision: string | null
          Name: string | null
          Type: string | null
          UUID: string
        }
        Insert: {
          Decision?: string | null
          Name?: string | null
          Type?: string | null
          UUID?: string
        }
        Update: {
          Decision?: string | null
          Name?: string | null
          Type?: string | null
          UUID?: string
        }
        Relationships: []
      }
      handled_leads: {
        Row: {
          country_override: string | null
          created_at: string
          email_override: string | null
          first_mail_at: string | null
          followup_1_at: string | null
          followup_2_at: string | null
          followup_3_at: string | null
          id: string
          is_live: boolean
          is_not_interested: boolean
          is_self_registered: boolean
          not_interested_at: string | null
          organization_id: string
          owner_override: string | null
          property_id: string | null
          property_name: string | null
          reply_id: string | null
          top_property_override: boolean | null
          updated_at: string
          went_live_at: string | null
        }
        Insert: {
          country_override?: string | null
          created_at?: string
          email_override?: string | null
          first_mail_at?: string | null
          followup_1_at?: string | null
          followup_2_at?: string | null
          followup_3_at?: string | null
          id?: string
          is_live?: boolean
          is_not_interested?: boolean
          is_self_registered?: boolean
          not_interested_at?: string | null
          organization_id: string
          owner_override?: string | null
          property_id?: string | null
          property_name?: string | null
          reply_id?: string | null
          top_property_override?: boolean | null
          updated_at?: string
          went_live_at?: string | null
        }
        Update: {
          country_override?: string | null
          created_at?: string
          email_override?: string | null
          first_mail_at?: string | null
          followup_1_at?: string | null
          followup_2_at?: string | null
          followup_3_at?: string | null
          id?: string
          is_live?: boolean
          is_not_interested?: boolean
          is_self_registered?: boolean
          not_interested_at?: string | null
          organization_id?: string
          owner_override?: string | null
          property_id?: string | null
          property_name?: string | null
          reply_id?: string | null
          top_property_override?: boolean | null
          updated_at?: string
          went_live_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "handled_leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handled_leads_owner_override_fkey"
            columns: ["owner_override"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handled_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "Properties"
            referencedColumns: ["Property UUID"]
          },
          {
            foreignKeyName: "handled_leads_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: true
            referencedRelation: "replies"
            referencedColumns: ["id"]
          },
        ]
      }
      Hosts: {
        Row: {
          Created: string | null
          "Customer Link": string | null
          "Has Active Properties": string | null
          "Host Account Type": string | null
          "Host Currency": string | null
          "Host Email": string | null
          "Host First Name": string | null
          "Host Last Name": string | null
          "Host Locale": string | null
          "Host Phone": string | null
          "Host Registration Date": string | null
          "Host Self Registered": string | null
          "Host UUID": string
          "Last Modified": string | null
          organization_id: string | null
        }
        Insert: {
          Created?: string | null
          "Customer Link"?: string | null
          "Has Active Properties"?: string | null
          "Host Account Type"?: string | null
          "Host Currency"?: string | null
          "Host Email"?: string | null
          "Host First Name"?: string | null
          "Host Last Name"?: string | null
          "Host Locale"?: string | null
          "Host Phone"?: string | null
          "Host Registration Date"?: string | null
          "Host Self Registered"?: string | null
          "Host UUID"?: string
          "Last Modified"?: string | null
          organization_id?: string | null
        }
        Update: {
          Created?: string | null
          "Customer Link"?: string | null
          "Has Active Properties"?: string | null
          "Host Account Type"?: string | null
          "Host Currency"?: string | null
          "Host Email"?: string | null
          "Host First Name"?: string | null
          "Host Last Name"?: string | null
          "Host Locale"?: string | null
          "Host Phone"?: string | null
          "Host Registration Date"?: string | null
          "Host Self Registered"?: string | null
          "Host UUID"?: string
          "Last Modified"?: string | null
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "Hosts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          created_at: string | null
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          token: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          invited_by?: string | null
          organization_id: string
          role?: Database["public"]["Enums"]["app_role"]
          token: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_candidate_batches: {
        Row: {
          accepted_count: number | null
          created_at: string | null
          file_name: string | null
          id: string
          organization_id: string
          pending_count: number | null
          rejected_count: number | null
          status: string | null
          total_count: number | null
          updated_at: string | null
          uploaded_by: string | null
        }
        Insert: {
          accepted_count?: number | null
          created_at?: string | null
          file_name?: string | null
          id?: string
          organization_id: string
          pending_count?: number | null
          rejected_count?: number | null
          status?: string | null
          total_count?: number | null
          updated_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          accepted_count?: number | null
          created_at?: string | null
          file_name?: string | null
          id?: string
          organization_id?: string
          pending_count?: number | null
          rejected_count?: number | null
          status?: string | null
          total_count?: number | null
          updated_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_candidate_batches_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_candidates: {
        Row: {
          batch_id: string
          booking_url: string | null
          created_at: string | null
          decision_at: string | null
          decision_by: string | null
          enriched_data: Json | null
          enrichment_source: string | null
          error_message: string | null
          host_email: string | null
          host_name: string | null
          host_phone: string | null
          host_uuid: string
          hubspot_checked_at: string | null
          hubspot_match_confidence: number | null
          hubspot_match_details: Json | null
          hubspot_match_found: boolean | null
          hubspot_match_type: string | null
          id: string
          images: Json | null
          latitude: number | null
          longitude: number | null
          organization_id: string
          property_country: string | null
          property_name: string | null
          property_type: string | null
          property_uuid: string
          status: string | null
          updated_at: string | null
          webhook_sent_at: string | null
        }
        Insert: {
          batch_id: string
          booking_url?: string | null
          created_at?: string | null
          decision_at?: string | null
          decision_by?: string | null
          enriched_data?: Json | null
          enrichment_source?: string | null
          error_message?: string | null
          host_email?: string | null
          host_name?: string | null
          host_phone?: string | null
          host_uuid: string
          hubspot_checked_at?: string | null
          hubspot_match_confidence?: number | null
          hubspot_match_details?: Json | null
          hubspot_match_found?: boolean | null
          hubspot_match_type?: string | null
          id?: string
          images?: Json | null
          latitude?: number | null
          longitude?: number | null
          organization_id: string
          property_country?: string | null
          property_name?: string | null
          property_type?: string | null
          property_uuid: string
          status?: string | null
          updated_at?: string | null
          webhook_sent_at?: string | null
        }
        Update: {
          batch_id?: string
          booking_url?: string | null
          created_at?: string | null
          decision_at?: string | null
          decision_by?: string | null
          enriched_data?: Json | null
          enrichment_source?: string | null
          error_message?: string | null
          host_email?: string | null
          host_name?: string | null
          host_phone?: string | null
          host_uuid?: string
          hubspot_checked_at?: string | null
          hubspot_match_confidence?: number | null
          hubspot_match_details?: Json | null
          hubspot_match_found?: boolean | null
          hubspot_match_type?: string | null
          id?: string
          images?: Json | null
          latitude?: number | null
          longitude?: number | null
          organization_id?: string
          property_country?: string | null
          property_name?: string | null
          property_type?: string | null
          property_uuid?: string
          status?: string | null
          updated_at?: string | null
          webhook_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_candidates_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "lead_candidate_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_candidates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          api_keys_in_vault: boolean | null
          created_at: string | null
          hubspot_access_token: string | null
          hubspot_deal_stage: string | null
          hubspot_pipeline_id: string | null
          hubspot_portal_id: string | null
          hubspot_refresh_token: string | null
          id: string
          instantly_api_key: string | null
          name: string
          settings: Json | null
        }
        Insert: {
          api_keys_in_vault?: boolean | null
          created_at?: string | null
          hubspot_access_token?: string | null
          hubspot_deal_stage?: string | null
          hubspot_pipeline_id?: string | null
          hubspot_portal_id?: string | null
          hubspot_refresh_token?: string | null
          id?: string
          instantly_api_key?: string | null
          name: string
          settings?: Json | null
        }
        Update: {
          api_keys_in_vault?: boolean | null
          created_at?: string | null
          hubspot_access_token?: string | null
          hubspot_deal_stage?: string | null
          hubspot_pipeline_id?: string | null
          hubspot_portal_id?: string | null
          hubspot_refresh_token?: string | null
          id?: string
          instantly_api_key?: string | null
          name?: string
          settings?: Json | null
        }
        Relationships: []
      }
      Places: {
        Row: {
          "All Year Round Open": boolean | null
          "Auto Payments Enabled": boolean | null
          Created: string | null
          "Max People": number | null
          organization_id: string | null
          "Place Country": string | null
          "Place Name": string | null
          "Place Type": string | null
          "Place UUID": string
          "Property ID": number | null
          "Property Name": string | null
          "Property UUID": string | null
          "Slot Count": number | null
          Status: string | null
        }
        Insert: {
          "All Year Round Open"?: boolean | null
          "Auto Payments Enabled"?: boolean | null
          Created?: string | null
          "Max People"?: number | null
          organization_id?: string | null
          "Place Country"?: string | null
          "Place Name"?: string | null
          "Place Type"?: string | null
          "Place UUID"?: string
          "Property ID"?: number | null
          "Property Name"?: string | null
          "Property UUID"?: string | null
          "Slot Count"?: number | null
          Status?: string | null
        }
        Update: {
          "All Year Round Open"?: boolean | null
          "Auto Payments Enabled"?: boolean | null
          Created?: string | null
          "Max People"?: number | null
          organization_id?: string | null
          "Place Country"?: string | null
          "Place Name"?: string | null
          "Place Type"?: string | null
          "Place UUID"?: string
          "Property ID"?: number | null
          "Property Name"?: string | null
          "Property UUID"?: string | null
          "Slot Count"?: number | null
          Status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "Places_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "places_property_fk"
            columns: ["Property UUID"]
            isOneToOne: false
            referencedRelation: "Properties"
            referencedColumns: ["Property UUID"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string | null
          email: string
          first_name: string | null
          forwarding_email: string | null
          full_name: string | null
          hubspot_owner_id: string | null
          id: string
          is_active: boolean | null
          is_sales_rep: boolean | null
          last_name: string | null
          organization_id: string | null
          role: string | null
          sales_region: string | null
          sales_rep_order: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          email: string
          first_name?: string | null
          forwarding_email?: string | null
          full_name?: string | null
          hubspot_owner_id?: string | null
          id: string
          is_active?: boolean | null
          is_sales_rep?: boolean | null
          last_name?: string | null
          organization_id?: string | null
          role?: string | null
          sales_region?: string | null
          sales_rep_order?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          first_name?: string | null
          forwarding_email?: string | null
          full_name?: string | null
          hubspot_owner_id?: string | null
          id?: string
          is_active?: boolean | null
          is_sales_rep?: boolean | null
          last_name?: string | null
          organization_id?: string | null
          role?: string | null
          sales_region?: string | null
          sales_rep_order?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      Properties: {
        Row: {
          company_name: string | null
          converted_at: string | null
          converted_from_reply_id: string | null
          Created: string | null
          "Deactivated By": string | null
          "Deactivation Other Reason": string | null
          "Deactivation Reason": string | null
          "First Published Date": string | null
          followup_1_at: string | null
          followup_2_at: string | null
          followup_3_at: string | null
          "Has Any Penalty": boolean | null
          "Has Low Quality Photos": boolean | null
          higher_commission_slider_percent: number | null
          "Host UUID": string | null
          host_registered_at: string | null
          is_live_on_alohacamp: boolean | null
          is_top_property: boolean | null
          "Last Status Change": string | null
          latitude_y: number | null
          lead_email: string | null
          lead_name: string | null
          link_sent_at: string | null
          longitude_x: number | null
          organization_id: string | null
          "Photo URL 1": string | null
          "Photo URL 2": string | null
          "Photo URL 3": string | null
          "Places Count": number | null
          Postcode: string | null
          "Promotion Ban": string | null
          "Property Country": string | null
          "Property Created Date": string | null
          "Property ID": number | null
          "Property Name": string | null
          "Property URL": string | null
          "Property UUID": string
          Province: string | null
          "Published Date": string | null
          "Ready for Verification": string | null
          "Ready to Publish": string | null
          sales_pipeline_status:
            | Database["public"]["Enums"]["sales_pipeline_status"]
            | null
          sales_pipeline_updated_at: string | null
          sales_pipeline_updated_by: string | null
          Status: string | null
          updated_at: string | null
          "Was Ever Active": string | null
        }
        Insert: {
          company_name?: string | null
          converted_at?: string | null
          converted_from_reply_id?: string | null
          Created?: string | null
          "Deactivated By"?: string | null
          "Deactivation Other Reason"?: string | null
          "Deactivation Reason"?: string | null
          "First Published Date"?: string | null
          followup_1_at?: string | null
          followup_2_at?: string | null
          followup_3_at?: string | null
          "Has Any Penalty"?: boolean | null
          "Has Low Quality Photos"?: boolean | null
          higher_commission_slider_percent?: number | null
          "Host UUID"?: string | null
          host_registered_at?: string | null
          is_live_on_alohacamp?: boolean | null
          is_top_property?: boolean | null
          "Last Status Change"?: string | null
          latitude_y?: number | null
          lead_email?: string | null
          lead_name?: string | null
          link_sent_at?: string | null
          longitude_x?: number | null
          organization_id?: string | null
          "Photo URL 1"?: string | null
          "Photo URL 2"?: string | null
          "Photo URL 3"?: string | null
          "Places Count"?: number | null
          Postcode?: string | null
          "Promotion Ban"?: string | null
          "Property Country"?: string | null
          "Property Created Date"?: string | null
          "Property ID"?: number | null
          "Property Name"?: string | null
          "Property URL"?: string | null
          "Property UUID"?: string
          Province?: string | null
          "Published Date"?: string | null
          "Ready for Verification"?: string | null
          "Ready to Publish"?: string | null
          sales_pipeline_status?:
            | Database["public"]["Enums"]["sales_pipeline_status"]
            | null
          sales_pipeline_updated_at?: string | null
          sales_pipeline_updated_by?: string | null
          Status?: string | null
          updated_at?: string | null
          "Was Ever Active"?: string | null
        }
        Update: {
          company_name?: string | null
          converted_at?: string | null
          converted_from_reply_id?: string | null
          Created?: string | null
          "Deactivated By"?: string | null
          "Deactivation Other Reason"?: string | null
          "Deactivation Reason"?: string | null
          "First Published Date"?: string | null
          followup_1_at?: string | null
          followup_2_at?: string | null
          followup_3_at?: string | null
          "Has Any Penalty"?: boolean | null
          "Has Low Quality Photos"?: boolean | null
          higher_commission_slider_percent?: number | null
          "Host UUID"?: string | null
          host_registered_at?: string | null
          is_live_on_alohacamp?: boolean | null
          is_top_property?: boolean | null
          "Last Status Change"?: string | null
          latitude_y?: number | null
          lead_email?: string | null
          lead_name?: string | null
          link_sent_at?: string | null
          longitude_x?: number | null
          organization_id?: string | null
          "Photo URL 1"?: string | null
          "Photo URL 2"?: string | null
          "Photo URL 3"?: string | null
          "Places Count"?: number | null
          Postcode?: string | null
          "Promotion Ban"?: string | null
          "Property Country"?: string | null
          "Property Created Date"?: string | null
          "Property ID"?: number | null
          "Property Name"?: string | null
          "Property URL"?: string | null
          "Property UUID"?: string
          Province?: string | null
          "Published Date"?: string | null
          "Ready for Verification"?: string | null
          "Ready to Publish"?: string | null
          sales_pipeline_status?:
            | Database["public"]["Enums"]["sales_pipeline_status"]
            | null
          sales_pipeline_updated_at?: string | null
          sales_pipeline_updated_by?: string | null
          Status?: string | null
          updated_at?: string | null
          "Was Ever Active"?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "Properties_converted_from_reply_id_fkey"
            columns: ["converted_from_reply_id"]
            isOneToOne: false
            referencedRelation: "replies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_host_fk"
            columns: ["Host UUID"]
            isOneToOne: false
            referencedRelation: "Hosts"
            referencedColumns: ["Host UUID"]
          },
          {
            foreignKeyName: "Properties_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "Properties_sales_pipeline_updated_by_fkey"
            columns: ["sales_pipeline_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      property_added_to_fav: {
        Row: {
          added_to_fav_count: number | null
          created_at: string
          property_uuid: string
          updated_at: string | null
        }
        Insert: {
          added_to_fav_count?: number | null
          created_at?: string
          property_uuid?: string
          updated_at?: string | null
        }
        Update: {
          added_to_fav_count?: number | null
          created_at?: string
          property_uuid?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_added_to_fav_property_uuid_fkey"
            columns: ["property_uuid"]
            isOneToOne: true
            referencedRelation: "reviews"
            referencedColumns: ["property_uuid"]
          },
        ]
      }
      property_discounts: {
        Row: {
          base_currency: string | null
          base_price: number | null
          country: string | null
          days_count_before_arrival: number | null
          discount_percent: number | null
          end_date: string | null
          has_discount: string | null
          host_uuid: string
          last_modified: string
          over_14_nights_discount: number | null
          over_14_nights_sale_price: number | null
          over_28_nights_discount: number | null
          over_28_nights_sale_price: number | null
          over_4_nights_discount: number | null
          over_4_nights_sale_price: number | null
          over_7_nights_discount: number | null
          over_7_nights_sale_price: number | null
          place_name: string | null
          place_uuid: string | null
          property_id: number | null
          property_name: string | null
          property_uuid: string | null
          "sale_currencyResults per page: 50 1 – 50 of 7438     Job hist":
            | string
            | null
          sale_price: number | null
          short_discount_type: string | null
          start_date: string | null
          status: string | null
          type: string | null
          uuid: string
        }
        Insert: {
          base_currency?: string | null
          base_price?: number | null
          country?: string | null
          days_count_before_arrival?: number | null
          discount_percent?: number | null
          end_date?: string | null
          has_discount?: string | null
          host_uuid?: string
          last_modified?: string
          over_14_nights_discount?: number | null
          over_14_nights_sale_price?: number | null
          over_28_nights_discount?: number | null
          over_28_nights_sale_price?: number | null
          over_4_nights_discount?: number | null
          over_4_nights_sale_price?: number | null
          over_7_nights_discount?: number | null
          over_7_nights_sale_price?: number | null
          place_name?: string | null
          place_uuid?: string | null
          property_id?: number | null
          property_name?: string | null
          property_uuid?: string | null
          "sale_currencyResults per page: 50 1 – 50 of 7438     Job hist"?:
            | string
            | null
          sale_price?: number | null
          short_discount_type?: string | null
          start_date?: string | null
          status?: string | null
          type?: string | null
          uuid?: string
        }
        Update: {
          base_currency?: string | null
          base_price?: number | null
          country?: string | null
          days_count_before_arrival?: number | null
          discount_percent?: number | null
          end_date?: string | null
          has_discount?: string | null
          host_uuid?: string
          last_modified?: string
          over_14_nights_discount?: number | null
          over_14_nights_sale_price?: number | null
          over_28_nights_discount?: number | null
          over_28_nights_sale_price?: number | null
          over_4_nights_discount?: number | null
          over_4_nights_sale_price?: number | null
          over_7_nights_discount?: number | null
          over_7_nights_sale_price?: number | null
          place_name?: string | null
          place_uuid?: string | null
          property_id?: number | null
          property_name?: string | null
          property_uuid?: string | null
          "sale_currencyResults per page: 50 1 – 50 of 7438     Job hist"?:
            | string
            | null
          sale_price?: number | null
          short_discount_type?: string | null
          start_date?: string | null
          status?: string | null
          type?: string | null
          uuid?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_discounts_host_uuid_fkey"
            columns: ["host_uuid"]
            isOneToOne: false
            referencedRelation: "Hosts"
            referencedColumns: ["Host UUID"]
          },
          {
            foreignKeyName: "property_discounts_place_uuid_fkey"
            columns: ["place_uuid"]
            isOneToOne: false
            referencedRelation: "Places"
            referencedColumns: ["Place UUID"]
          },
          {
            foreignKeyName: "property_discounts_property_uuid_fkey"
            columns: ["property_uuid"]
            isOneToOne: false
            referencedRelation: "Properties"
            referencedColumns: ["Property UUID"]
          },
        ]
      }
      property_prices: {
        Row: {
          base_currency: string | null
          base_price: number | null
          property_id: number
          property_uuid: string
          sale_currency: string | null
          sale_price: number | null
        }
        Insert: {
          base_currency?: string | null
          base_price?: number | null
          property_id: number
          property_uuid: string
          sale_currency?: string | null
          sale_price?: number | null
        }
        Update: {
          base_currency?: string | null
          base_price?: number | null
          property_id?: number
          property_uuid?: string
          sale_currency?: string | null
          sale_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "property_prices_property_uuid_fkey"
            columns: ["property_uuid"]
            isOneToOne: true
            referencedRelation: "Properties"
            referencedColumns: ["Property UUID"]
          },
        ]
      }
      replies: {
        Row: {
          assigned_at: string | null
          assigned_sales_rep_id: string | null
          assigned_to: string | null
          body: string | null
          campaign_id: string | null
          campaign_name: string | null
          company_domain: string | null
          company_name: string | null
          corrected_contact_name: string | null
          corrected_contact_phone: string | null
          country: string | null
          created_at: string | null
          detected_region: string | null
          email_timestamp: string | null
          external_property_uuid: string | null
          extracted_contact_name: string | null
          id: string
          instantly_data: Json | null
          instantly_email_id: string | null
          is_read: boolean | null
          lead_email: string
          lead_name: string | null
          notes: string | null
          organization_id: string | null
          property_id: string | null
          property_name: string | null
          status: string | null
          subject: string | null
          thread_id: string | null
          updated_at: string | null
        }
        Insert: {
          assigned_at?: string | null
          assigned_sales_rep_id?: string | null
          assigned_to?: string | null
          body?: string | null
          campaign_id?: string | null
          campaign_name?: string | null
          company_domain?: string | null
          company_name?: string | null
          corrected_contact_name?: string | null
          corrected_contact_phone?: string | null
          country?: string | null
          created_at?: string | null
          detected_region?: string | null
          email_timestamp?: string | null
          external_property_uuid?: string | null
          extracted_contact_name?: string | null
          id?: string
          instantly_data?: Json | null
          instantly_email_id?: string | null
          is_read?: boolean | null
          lead_email: string
          lead_name?: string | null
          notes?: string | null
          organization_id?: string | null
          property_id?: string | null
          property_name?: string | null
          status?: string | null
          subject?: string | null
          thread_id?: string | null
          updated_at?: string | null
        }
        Update: {
          assigned_at?: string | null
          assigned_sales_rep_id?: string | null
          assigned_to?: string | null
          body?: string | null
          campaign_id?: string | null
          campaign_name?: string | null
          company_domain?: string | null
          company_name?: string | null
          corrected_contact_name?: string | null
          corrected_contact_phone?: string | null
          country?: string | null
          created_at?: string | null
          detected_region?: string | null
          email_timestamp?: string | null
          external_property_uuid?: string | null
          extracted_contact_name?: string | null
          id?: string
          instantly_data?: Json | null
          instantly_email_id?: string | null
          is_read?: boolean | null
          lead_email?: string
          lead_name?: string | null
          notes?: string | null
          organization_id?: string | null
          property_id?: string | null
          property_name?: string | null
          status?: string | null
          subject?: string | null
          thread_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "replies_assigned_sales_rep_id_fkey"
            columns: ["assigned_sales_rep_id"]
            isOneToOne: false
            referencedRelation: "sales_reps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "replies_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "replies_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "replies_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "Properties"
            referencedColumns: ["Property UUID"]
          },
        ]
      }
      reply_status_audit: {
        Row: {
          change_source: string | null
          changed_at: string | null
          changed_by: string | null
          id: string
          new_status: string | null
          old_status: string | null
          organization_id: string | null
          reply_id: string
        }
        Insert: {
          change_source?: string | null
          changed_at?: string | null
          changed_by?: string | null
          id?: string
          new_status?: string | null
          old_status?: string | null
          organization_id?: string | null
          reply_id: string
        }
        Update: {
          change_source?: string | null
          changed_at?: string | null
          changed_by?: string | null
          id?: string
          new_status?: string | null
          old_status?: string | null
          organization_id?: string | null
          reply_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reply_status_audit_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reply_status_audit_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reply_status_audit_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: false
            referencedRelation: "replies"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          average_property_rating: number | null
          created_at: string | null
          is_guests_favorite: boolean | null
          property_id: number
          property_uuid: string
          reviews_count: number | null
          url: string | null
        }
        Insert: {
          average_property_rating?: number | null
          created_at?: string | null
          is_guests_favorite?: boolean | null
          property_id?: number
          property_uuid: string
          reviews_count?: number | null
          url?: string | null
        }
        Update: {
          average_property_rating?: number | null
          created_at?: string | null
          is_guests_favorite?: boolean | null
          property_id?: number
          property_uuid?: string
          reviews_count?: number | null
          url?: string | null
        }
        Relationships: []
      }
      round_robin_state: {
        Row: {
          id: string
          last_assigned_at: string | null
          last_assigned_user_id: string | null
          organization_id: string | null
          region: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          last_assigned_at?: string | null
          last_assigned_user_id?: string | null
          organization_id?: string | null
          region?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          last_assigned_at?: string | null
          last_assigned_user_id?: string | null
          organization_id?: string | null
          region?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "round_robin_state_last_assigned_user_id_fkey"
            columns: ["last_assigned_user_id"]
            isOneToOne: false
            referencedRelation: "sales_reps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_state_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_reps: {
        Row: {
          created_at: string
          email: string
          full_name: string
          hubspot_owner_id: string | null
          id: string
          is_active: boolean
          organization_id: string
          rep_order: number | null
          sales_region: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name: string
          hubspot_owner_id?: string | null
          id?: string
          is_active?: boolean
          organization_id: string
          rep_order?: number | null
          sales_region?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          hubspot_owner_id?: string | null
          id?: string
          is_active?: boolean
          organization_id?: string
          rep_order?: number | null
          sales_region?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sending_accounts: {
        Row: {
          created_at: string | null
          display_name: string | null
          email: string
          first_name: string | null
          id: string
          instantly_account_data: Json | null
          last_name: string | null
          organization_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          display_name?: string | null
          email: string
          first_name?: string | null
          id?: string
          instantly_account_data?: Json | null
          last_name?: string | null
          organization_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          display_name?: string | null
          email?: string
          first_name?: string | null
          id?: string
          instantly_account_data?: Json | null
          last_name?: string | null
          organization_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sending_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      supplementary_lead_data: {
        Row: {
          booking_url: string | null
          campaign_id: string | null
          campaign_name: string
          created_at: string | null
          host_email: string
          host_name: string
          host_phone: string | null
          id: string
          latitude: number | null
          longitude: number | null
          metadata: Json | null
          notes: string | null
          organization_id: string
          photos: string[] | null
          property_address: string | null
          property_city: string | null
          property_country: string | null
          property_name: string
          property_type: string | null
          updated_at: string | null
        }
        Insert: {
          booking_url?: string | null
          campaign_id?: string | null
          campaign_name: string
          created_at?: string | null
          host_email: string
          host_name: string
          host_phone?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          metadata?: Json | null
          notes?: string | null
          organization_id: string
          photos?: string[] | null
          property_address?: string | null
          property_city?: string | null
          property_country?: string | null
          property_name: string
          property_type?: string | null
          updated_at?: string | null
        }
        Update: {
          booking_url?: string | null
          campaign_id?: string | null
          campaign_name?: string
          created_at?: string | null
          host_email?: string
          host_name?: string
          host_phone?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          metadata?: Json | null
          notes?: string | null
          organization_id?: string
          photos?: string[] | null
          property_address?: string | null
          property_city?: string | null
          property_country?: string | null
          property_name?: string
          property_type?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplementary_lead_data_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplementary_lead_data_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      supplementary_lead_uploads: {
        Row: {
          campaign_name: string
          created_at: string | null
          file_name: string
          id: string
          organization_id: string
          total_count: number | null
          uploaded_by: string | null
        }
        Insert: {
          campaign_name: string
          created_at?: string | null
          file_name: string
          id?: string
          organization_id: string
          total_count?: number | null
          uploaded_by?: string | null
        }
        Update: {
          campaign_name?: string
          created_at?: string | null
          file_name?: string
          id?: string
          organization_id?: string
          total_count?: number | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplementary_lead_uploads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplementary_lead_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_jobs: {
        Row: {
          completed_at: string | null
          created_at: string | null
          error_message: string | null
          id: string
          job_type: string
          organization_id: string
          progress: Json | null
          started_at: string | null
          status: string
          updated_at: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          job_type?: string
          organization_id: string
          progress?: Json | null
          started_at?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          job_type?: string
          organization_id?: string
          progress?: Json | null
          started_at?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          created_at: string | null
          id: string
          key: string
          updated_at: string | null
          updated_by: string | null
          value: Json
        }
        Insert: {
          created_at?: string | null
          id?: string
          key: string
          updated_at?: string | null
          updated_by?: string | null
          value: Json
        }
        Update: {
          created_at?: string | null
          id?: string
          key?: string
          updated_at?: string | null
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_org_secret: {
        Args: { p_organization_id: string; p_secret_type: string }
        Returns: string
      }
      get_organization_safe_data: {
        Args: { _org_id: string }
        Returns: {
          created_at: string
          hubspot_deal_stage: string
          hubspot_pipeline_id: string
          hubspot_portal_id: string
          id: string
          name: string
          settings: Json
        }[]
      }
      get_user_org_id: { Args: { _user_id: string }; Returns: string }
      get_user_organization_id: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      store_org_secret: {
        Args: {
          p_description?: string
          p_organization_id: string
          p_secret_type: string
          p_secret_value: string
        }
        Returns: undefined
      }
      upsert_round_robin_state: {
        Args: {
          p_last_assigned_user_id: string
          p_organization_id: string
          p_region: string
        }
        Returns: {
          last_assigned_at: string
          last_assigned_user_id: string
          organization_id: string
          region: string
        }[]
      }
      user_in_organization: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "analyst"
      sales_pipeline_status:
        | "not_started"
        | "link_sent"
        | "followup_1"
        | "followup_2"
        | "followup_3"
        | "host_registered"
        | "property_live"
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
      app_role: ["admin", "analyst"],
      sales_pipeline_status: [
        "not_started",
        "link_sent",
        "followup_1",
        "followup_2",
        "followup_3",
        "host_registered",
        "property_live",
      ],
    },
  },
} as const
