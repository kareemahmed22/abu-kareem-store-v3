// Mirrors `supabase/migrations`. Written by hand: the CLI generates types from a
// database that has the migrations applied, so regenerate with
// `supabase gen types typescript` once Phase 04A is applied to the project.
// tests/product-catalog-schema.test.ts fails if this file and the SQL drift apart.
import type { UserRole } from "@/features/auth/roles";
import type { ProductAvailability } from "@/features/products/types";

/** What every owner account RPC returns, linked technician record included. */
type AccountFunctionReturns = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  technician_id: string | null;
  technician_name: string | null;
}[];

export type Database = {
  public: {
    Tables: {
      categories: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string | null;
          display_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          name: string;
          slug: string;
          description?: string | null;
          display_order?: number;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          slug?: string;
          description?: string | null;
          display_order?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          category_id: string;
          name: string;
          slug: string;
          description: string | null;
          /** Integer piasters (1 EGP = 100). `null` when no price is published. */
          price: number | null;
          availability_status: ProductAvailability;
          is_published: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          category_id: string;
          name: string;
          slug: string;
          description?: string | null;
          price?: number | null;
          availability_status?: ProductAvailability;
          is_published?: boolean;
        };
        Update: {
          category_id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          price?: number | null;
          availability_status?: ProductAvailability;
          is_published?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      product_images: {
        Row: {
          id: string;
          product_id: string;
          storage_path: string;
          alt_text: string;
          display_order: number;
          created_at: string;
        };
        Insert: {
          product_id: string;
          storage_path: string;
          alt_text: string;
          display_order?: number;
        };
        Update: {
          storage_path?: string;
          alt_text?: string;
          display_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      technicians: {
        Row: {
          id: string;
          name: string;
          slug: string;
          phone: string;
          whatsapp: string | null;
          description: string | null;
          specialties: string[];
          service_areas: string[];
          is_active: boolean;
          is_published: boolean;
          sort_order: number;
          photo_path: string | null;
          /** The login account linked to this technician, or null. Written only by the guarded RPCs. */
          profile_id: string | null;
          /** Email waiting to be claimed on registration, or null. No API grant; admins read it via list_technician_account_links. */
          pending_email: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          name: string;
          slug: string;
          phone: string;
          whatsapp?: string | null;
          description?: string | null;
          specialties: string[];
          service_areas: string[];
          is_active?: boolean;
          is_published?: boolean;
          sort_order?: number;
        };
        Update: {
          name?: string;
          slug?: string;
          phone?: string;
          whatsapp?: string | null;
          description?: string | null;
          specialties?: string[];
          service_areas?: string[];
          is_active?: boolean;
          is_published?: boolean;
          sort_order?: number;
          photo_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "technicians_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          role: UserRole;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: { full_name?: string | null };
        Relationships: [];
      };
      technician_change_requests: {
        Row: {
          id: string;
          technician_id: string;
          requested_by: string;
          status: "pending" | "approved" | "rejected";
          description_changed: boolean;
          new_description: string | null;
          phone_changed: boolean;
          new_phone: string | null;
          photo_change: "none" | "replace" | "remove";
          new_photo_path: string | null;
          created_at: string;
          updated_at: string;
          reviewed_by: string | null;
          reviewed_at: string | null;
        };
        Insert: {
          technician_id: string;
          requested_by: string;
          description_changed?: boolean;
          new_description?: string | null;
          phone_changed?: boolean;
          new_phone?: string | null;
          photo_change?: "none" | "replace" | "remove";
          new_photo_path?: string | null;
        };
        Update: {
          description_changed?: boolean;
          new_description?: string | null;
          phone_changed?: boolean;
          new_phone?: string | null;
          photo_change?: "none" | "replace" | "remove";
          new_photo_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "technician_change_requests_technician_id_fkey";
            columns: ["technician_id"];
            isOneToOne: false;
            referencedRelation: "technicians";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "technician_change_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      page_views: {
        Row: {
          id: number;
          visitor_id: string;
          path: string;
          created_at: string;
        };
        Insert: {
          visitor_id: string;
          path: string;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      list_accounts: {
        Args: Record<never, never>;
        Returns: AccountFunctionReturns;
      };
      grant_admin_by_email: {
        Args: { target_email: string };
        Returns: AccountFunctionReturns;
      };
      grant_technician_by_email: {
        Args: { target_email: string; target_technician_id: string };
        Returns: AccountFunctionReturns;
      };
      create_technician_with_account_link: {
        Args: {
          p_name: string;
          p_slug: string;
          p_phone: string;
          p_whatsapp: string | null;
          p_description: string | null;
          p_specialties: string[];
          p_service_areas: string[];
          p_is_published: boolean;
          p_email: string | null;
        };
        Returns: { technician_id: string; link_status: "linked" | "pending" | "none" }[];
      };
      set_technician_account_email: {
        Args: { p_technician_id: string; p_email: string | null };
        Returns: { technician_id: string; link_status: "linked" | "pending" | "none" }[];
      };
      list_technician_account_links: {
        Args: Record<never, never>;
        Returns: {
          technician_id: string;
          link_status: "linked" | "pending";
          email: string | null;
        }[];
      };
      set_account_access: {
        Args: { target_id: string; new_role: UserRole; new_is_active: boolean };
        Returns: AccountFunctionReturns;
      };
      approve_technician_change: {
        Args: { request_id: string };
        Returns: { technician_id: string; obsolete_photo_path: string | null }[];
      };
      reject_technician_change: {
        Args: { request_id: string };
        Returns: { technician_id: string; obsolete_photo_path: string | null }[];
      };
      owner_stats: {
        Args: Record<never, never>;
        Returns: {
          registered_count: number;
          registered_last_7_days: number;
          unique_visitors: number;
          visits_today: number;
          unique_visitors_today: number;
          visits_last_7_days: number;
          unique_visitors_last_7_days: number;
        }[];
      };
      recent_registrations: {
        Args: { max_rows?: number };
        Returns: {
          email: string | null;
          full_name: string | null;
          role: UserRole;
          is_active: boolean;
          created_at: string;
        }[];
      };
    };
    Enums: { app_role: UserRole; product_availability: ProductAvailability };
    CompositeTypes: Record<never, never>;
  };
};
