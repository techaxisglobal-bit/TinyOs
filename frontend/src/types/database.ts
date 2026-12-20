export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type DbUserRole = 'parent' | 'teacher' | 'center_admin';

export interface Database {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          timezone: string;
          country: string;
          is_personal_family: boolean;
          stripe_account_id: string | null;
          stripe_onboarding_complete: boolean;
          billing_settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          timezone?: string;
          country?: string;
          is_personal_family?: boolean;
          stripe_account_id?: string | null;
          stripe_onboarding_complete?: boolean;
          billing_settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          timezone?: string;
          country?: string;
          is_personal_family?: boolean;
          stripe_account_id?: string | null;
          stripe_onboarding_complete?: boolean;
          billing_settings?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      centers: {
        Row: {
          id: string;
          name: string;
          slug: string | null;
          country: string;
          timezone: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug?: string | null;
          country?: string;
          timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          slug?: string | null;
          country?: string;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      center_members: {
        Row: {
          id: string;
          user_id: string;
          center_id: string;
          role: DbUserRole;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          center_id: string;
          role?: DbUserRole;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          role?: DbUserRole;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'center_members_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'centers';
            referencedColumns: ['id'];
          },
        ];
      };
      users: {
        Row: {
          id: string;
          organization_id: string | null;
          email: string;
          full_name: string;
          phone: string | null;
          avatar_url: string | null;
          locale: string;
          biometric_enabled: boolean;
          quiet_hours_start: string | null;
          quiet_hours_end: string | null;
          notification_preferences: Json;
          expo_push_token: string | null;
          parent_kiosk_pin_hash: string | null;
          auto_lock_minutes: number;
          auth_provider: string;
          auth_providers: string[];
          consent_signed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          organization_id?: string | null;
          email: string;
          full_name: string;
          phone?: string | null;
          avatar_url?: string | null;
          locale?: string;
          biometric_enabled?: boolean;
          quiet_hours_start?: string | null;
          quiet_hours_end?: string | null;
          notification_preferences?: Json;
          expo_push_token?: string | null;
          parent_kiosk_pin_hash?: string | null;
          auto_lock_minutes?: number;
          auth_provider?: string;
          auth_providers?: string[];
          consent_signed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          organization_id?: string | null;
          email?: string;
          full_name?: string;
          phone?: string | null;
          avatar_url?: string | null;
          locale?: string;
          biometric_enabled?: boolean;
          quiet_hours_start?: string | null;
          quiet_hours_end?: string | null;
          notification_preferences?: Json;
          expo_push_token?: string | null;
          auto_lock_minutes?: number;
          consent_signed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          organization_id: string | null;
          center_id: string | null;
          name: string;
          full_name: string | null;
          email: string | null;
          phone: string | null;
          avatar: string | null;
          avatar_url: string | null;
          locale: string;
          role: DbUserRole;
          onboarding_completed: boolean;
          biometric_enabled: boolean;
          auto_lock_minutes: number;
          parent_kiosk_pin_hash: string | null;
          auth_provider: string;
          auth_providers: string[];
          consent_signed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          organization_id?: string | null;
          center_id?: string | null;
          name: string;
          full_name?: string | null;
          email?: string | null;
          phone?: string | null;
          avatar?: string | null;
          avatar_url?: string | null;
          locale?: string;
          role?: DbUserRole;
          onboarding_completed?: boolean;
          biometric_enabled?: boolean;
          auto_lock_minutes?: number;
          parent_kiosk_pin_hash?: string | null;
          auth_provider?: string;
          auth_providers?: string[];
          consent_signed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          full_name?: string | null;
          email?: string | null;
          phone?: string | null;
          avatar?: string | null;
          avatar_url?: string | null;
          locale?: string;
          biometric_enabled?: boolean;
          auto_lock_minutes?: number;
          consent_signed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'centers';
            referencedColumns: ['id'];
          },
        ];
      };
      roles: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: 'parent' | 'teacher' | 'director';
          status: 'active' | 'invited' | 'suspended';
          is_owner: boolean;
          site_id: string | null;
          classroom_ids: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role: 'parent' | 'teacher' | 'director';
          status?: 'active' | 'invited' | 'suspended';
          is_owner?: boolean;
          site_id?: string | null;
          classroom_ids?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: 'active' | 'invited' | 'suspended';
          site_id?: string | null;
          classroom_ids?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'roles_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      classrooms: {
        Row: {
          id: string;
          organization_id: string;
          center_id: string | null;
          site_id: string;
          name: string;
          age_group: string;
          target_ratio_children: number;
          target_ratio_staff: number;
          capacity: number;
          color_token: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          center_id?: string | null;
          site_id: string;
          name: string;
          age_group: string;
          target_ratio_children: number;
          target_ratio_staff?: number;
          capacity: number;
          color_token?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          age_group?: string;
          target_ratio_children?: number;
          target_ratio_staff?: number;
          capacity?: number;
          color_token?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      children: {
        Row: {
          id: string;
          organization_id: string;
          center_id: string | null;
          site_id: string;
          classroom_id: string | null;
          first_name: string;
          last_name: string;
          name: string | null;
          dob: string;
          date_of_birth: string | null;
          avatar_path: string | null;
          photo: string | null;
          allergies: Json;
          medical_notes: string | null;
          emergency_contacts: Json;
          enrollment_status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          center_id?: string | null;
          site_id: string;
          classroom_id?: string | null;
          first_name: string;
          last_name: string;
          name?: string | null;
          dob: string;
          date_of_birth?: string | null;
          avatar_path?: string | null;
          photo?: string | null;
          allergies?: Json;
          medical_notes?: string | null;
          emergency_contacts?: Json;
          enrollment_status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          center_id?: string | null;
          classroom_id?: string | null;
          first_name?: string;
          last_name?: string;
          name?: string | null;
          dob?: string;
          date_of_birth?: string | null;
          allergies?: Json;
          medical_notes?: string | null;
          enrollment_status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      guardians: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          child_id: string;
          relationship: string;
          is_primary: boolean;
          can_pickup: boolean;
          consent_signed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          child_id: string;
          relationship?: string;
          is_primary?: boolean;
          can_pickup?: boolean;
          consent_signed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          relationship?: string;
          is_primary?: boolean;
          can_pickup?: boolean;
          consent_signed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      child_guardians: {
        Row: {
          id: string;
          child_id: string;
          parent_id: string;
          relationship: string;
          is_primary: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          child_id: string;
          parent_id: string;
          relationship?: string;
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          relationship?: string;
          is_primary?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      authorized_pickups: {
        Row: {
          id: string;
          organization_id: string;
          child_id: string;
          full_name: string;
          name: string | null;
          relationship: string;
          phone: string;
          verification_pin_hash: string;
          qr_token: string;
          photo_path: string | null;
          photo: string | null;
          created_by: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          child_id: string;
          full_name: string;
          name?: string | null;
          relationship: string;
          phone: string;
          verification_pin_hash: string;
          qr_token?: string;
          photo_path?: string | null;
          photo?: string | null;
          created_by?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          name?: string | null;
          relationship?: string;
          phone?: string;
          photo?: string | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      teacher_assignments: {
        Row: {
          id: string;
          teacher_id: string;
          classroom_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          teacher_id: string;
          classroom_id: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          classroom_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      attendance: {
        Row: {
          id: string;
          child_id: string;
          date: string;
          status: string;
          check_in: string | null;
          check_out: string | null;
          marked_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          child_id: string;
          date?: string;
          status: string;
          check_in?: string | null;
          check_out?: string | null;
          marked_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: string;
          check_in?: string | null;
          check_out?: string | null;
          marked_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      attendance_records: {
        Row: {
          id: string;
          organization_id: string;
          site_id: string;
          classroom_id: string;
          child_id: string;
          attendance_date: string;
          status: 'checked_in' | 'checked_out' | 'absent';
          checked_in_at: string | null;
          checked_out_at: string | null;
          checked_in_by: string | null;
          checked_out_by: string | null;
          pickup_person_id: string | null;
          verification_method: string | null;
          absence_reason: string | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          site_id: string;
          classroom_id: string;
          child_id: string;
          attendance_date?: string;
          status: 'checked_in' | 'checked_out' | 'absent';
          checked_in_at?: string | null;
          checked_out_at?: string | null;
          checked_in_by?: string | null;
          checked_out_by?: string | null;
          pickup_person_id?: string | null;
          verification_method?: string | null;
          absence_reason?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: 'checked_in' | 'checked_out' | 'absent';
          checked_in_at?: string | null;
          checked_out_at?: string | null;
          checked_in_by?: string | null;
          checked_out_by?: string | null;
          pickup_person_id?: string | null;
          verification_method?: string | null;
          absence_reason?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      absences: {
        Row: {
          id: string;
          child_id: string;
          dates: string[];
          reason: string | null;
          reported_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          child_id: string;
          dates: string[];
          reason?: string | null;
          reported_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          dates?: string[];
          reason?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      activities: {
        Row: {
          id: string;
          center_id: string;
          classroom_id: string | null;
          title: string;
          description: string | null;
          category: string;
          difficulty: string;
          assigned_to_child_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          center_id: string;
          classroom_id?: string | null;
          title: string;
          description?: string | null;
          category?: string;
          difficulty?: string;
          assigned_to_child_id?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          description?: string | null;
          category?: string;
          difficulty?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      activity_completions: {
        Row: {
          id: string;
          activity_id: string;
          child_id: string;
          completed_by: string | null;
          notes: string | null;
          completed_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          activity_id: string;
          child_id: string;
          completed_by?: string | null;
          notes?: string | null;
          completed_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      activity_logs: {
        Row: {
          id: string;
          organization_id: string;
          site_id: string;
          classroom_id: string;
          child_id: string;
          author_id: string | null;
          type: string;
          title: string;
          notes: string | null;
          payload: Json;
          occurred_at: string;
          requires_parent_ack: boolean;
          acknowledged_by: string | null;
          acknowledged_at: string | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          site_id: string;
          classroom_id: string;
          child_id: string;
          author_id?: string | null;
          type: string;
          title: string;
          notes?: string | null;
          payload?: Json;
          occurred_at?: string;
          requires_parent_ack?: boolean;
          acknowledged_by?: string | null;
          acknowledged_at?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          notes?: string | null;
          payload?: Json;
          acknowledged_by?: string | null;
          acknowledged_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      observations: {
        Row: {
          id: string;
          child_id: string;
          teacher_id: string | null;
          text: string;
          media: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          child_id: string;
          teacher_id?: string | null;
          text: string;
          media?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          text?: string;
          media?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      incident_reports: {
        Row: {
          id: string;
          child_id: string;
          title: string;
          description: string;
          severity: 'low' | 'moderate' | 'high';
          reported_by: string | null;
          acknowledged_by_parent: boolean;
          acknowledged_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          child_id: string;
          title: string;
          description: string;
          severity?: 'low' | 'moderate' | 'high';
          reported_by?: string | null;
          acknowledged_by_parent?: boolean;
          acknowledged_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          description?: string;
          severity?: 'low' | 'moderate' | 'high';
          acknowledged_by_parent?: boolean;
          acknowledged_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          id: string;
          organization_id: string;
          site_id: string | null;
          classroom_id: string | null;
          type: 'direct' | 'group';
          title: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          site_id?: string | null;
          classroom_id?: string | null;
          type: 'direct' | 'group';
          title: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      conversation_participants: {
        Row: {
          id: string;
          organization_id: string;
          conversation_id: string;
          user_id: string;
          last_read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          conversation_id: string;
          user_id: string;
          last_read_at?: string | null;
          created_at?: string;
        };
        Update: {
          last_read_at?: string | null;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          organization_id: string;
          conversation_id: string;
          sender_id: string | null;
          body: string;
          media_id: string | null;
          read_by: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          conversation_id: string;
          sender_id?: string | null;
          body: string;
          media_id?: string | null;
          read_by?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          read_by?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          id: string;
          center_id: string;
          classroom_id: string | null;
          title: string;
          description: string | null;
          starts_at: string;
          ends_at: string | null;
          location: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          center_id: string;
          classroom_id?: string | null;
          title: string;
          description?: string | null;
          starts_at: string;
          ends_at?: string | null;
          location?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          description?: string | null;
          starts_at?: string;
          ends_at?: string | null;
          location?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      gallery_items: {
        Row: {
          id: string;
          center_id: string;
          classroom_id: string | null;
          child_id: string | null;
          media_url: string;
          caption: string | null;
          uploaded_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          center_id: string;
          classroom_id?: string | null;
          child_id?: string | null;
          media_url: string;
          caption?: string | null;
          uploaded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          caption?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          channel: 'push' | 'email' | 'sms';
          type: string;
          title: string;
          body: string;
          data: Json;
          payload: Json;
          status: string;
          sent_at: string | null;
          read_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          channel: 'push' | 'email' | 'sms';
          type?: string;
          title: string;
          body: string;
          data?: Json;
          payload?: Json;
          status?: string;
          sent_at?: string | null;
          read_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          read_at?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      invoices: {
        Row: {
          id: string;
          organization_id: string;
          site_id: string;
          guardian_user_id: string | null;
          parent_id: string | null;
          child_id: string;
          fee_plan_id: string | null;
          invoice_number: string;
          status: string;
          subtotal_cents: number;
          discount_cents: number;
          proration_cents: number;
          total_cents: number;
          amount: number | null;
          autopay_enabled: boolean;
          due_date: string;
          line_items: Json;
          paid_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          site_id: string;
          guardian_user_id?: string | null;
          parent_id?: string | null;
          child_id: string;
          fee_plan_id?: string | null;
          invoice_number: string;
          status?: string;
          subtotal_cents: number;
          discount_cents?: number;
          proration_cents?: number;
          total_cents: number;
          amount?: number | null;
          autopay_enabled?: boolean;
          due_date: string;
          line_items?: Json;
          paid_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: string;
          paid_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          organization_id: string;
          invoice_id: string;
          payer_user_id: string | null;
          stripe_payment_intent_id: string | null;
          method: string;
          amount_cents: number;
          amount: number | null;
          status: string;
          receipt_number: string | null;
          receipt_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          invoice_id: string;
          payer_user_id?: string | null;
          stripe_payment_intent_id?: string | null;
          method: string;
          amount_cents: number;
          amount?: number | null;
          status?: string;
          receipt_number?: string | null;
          receipt_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: string;
          receipt_number?: string | null;
          receipt_url?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          id: string;
          code: string;
          role: DbUserRole;
          center_id: string;
          email: string | null;
          expires_at: string;
          used_by: string | null;
          used_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          role: DbUserRole;
          center_id: string;
          email?: string | null;
          expires_at?: string;
          used_by?: string | null;
          used_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          used_by?: string | null;
          used_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      memberships: {
        Row: {
          id: string;
          user_id: string;
          organization_id: string;
          role: 'parent' | 'teacher' | 'director';
          is_owner: boolean;
          site_id: string | null;
          classroom_ids: string[];
          status: 'active' | 'invited' | 'suspended';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          organization_id: string;
          role: 'parent' | 'teacher' | 'director';
          is_owner?: boolean;
          site_id?: string | null;
          classroom_ids?: string[];
          status?: 'active' | 'invited' | 'suspended';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: 'active' | 'invited' | 'suspended';
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      set_parent_kiosk_pin: {
        Args: { p_pin: string };
        Returns: undefined;
      };
      redeem_invitation: {
        Args: { code: string };
        Returns: Json;
      };
      is_center_admin: {
        Args: { target_center_id: string };
        Returns: boolean;
      };
      is_teacher_of_child: {
        Args: { target_child_id: string };
        Returns: boolean;
      };
      is_guardian_of: {
        Args: { target_child_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      user_role: DbUserRole;
    };
  };
}
