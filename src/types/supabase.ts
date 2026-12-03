export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      academic_terms: {
        Row: {
          created_at: string;
          id: string;
          is_current: boolean;
          name: string;
          start_date: string;
          wrapped_closes_on: string | null;
          wrapped_opens_on: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          is_current?: boolean;
          name: string;
          start_date: string;
          wrapped_closes_on?: string | null;
          wrapped_opens_on?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_current?: boolean;
          name?: string;
          start_date?: string;
          wrapped_closes_on?: string | null;
          wrapped_opens_on?: string | null;
        };
        Relationships: [];
      };
      app_feedback: {
        Row: {
          category: string;
          created_at: string;
          id: string;
          message: string;
          metadata: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          created_at?: string;
          id?: string;
          message: string;
          metadata?: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          category?: string;
          created_at?: string;
          id?: string;
          message?: string;
          metadata?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'app_feedback_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      app_settings: {
        Row: {
          key: string;
          value: string;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          value: string;
        };
        Update: {
          key?: string;
          value?: string;
        };
        Relationships: [];
      };
      check_ins: {
        Row: {
          attended_this_year: boolean | null;
          checked_in_at: string;
          event_id: string;
          form_submit_error: string | null;
          form_submitted_at: string | null;
          id: string;
          method: Database['public']['Enums']['checkin_method'];
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          attended_this_year?: boolean | null;
          checked_in_at?: string;
          event_id: string;
          form_submit_error?: string | null;
          form_submitted_at?: string | null;
          id?: string;
          method?: Database['public']['Enums']['checkin_method'];
          user_id?: string | null;
        };
        Update: {
          attended_this_year?: boolean | null;
          checked_in_at?: string;
          event_id?: string;
          form_submit_error?: string | null;
          form_submitted_at?: string | null;
          id?: string;
          method?: Database['public']['Enums']['checkin_method'];
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'check_ins_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'check_ins_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      event_links: {
        Row: {
          created_at: string;
          display_order: number;
          event_id: string;
          id: string;
          title: string;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_order?: number;
          event_id: string;
          id?: string;
          title: string;
          url: string;
        };
        Update: {
          created_at?: string;
          display_order?: number;
          event_id?: string;
          id?: string;
          title?: string;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'event_links_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      event_photos: {
        Row: {
          created_at: string;
          display_order: number;
          event_id: string;
          id: string;
          source_id: string | null;
          source_path: string;
          storage_path: string;
          thumb_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_order?: number;
          event_id: string;
          id?: string;
          source_id?: string | null;
          source_path: string;
          storage_path: string;
          thumb_path?: string | null;
        };
        Update: {
          created_at?: string;
          display_order?: number;
          event_id?: string;
          id?: string;
          source_id?: string | null;
          source_path?: string;
          storage_path?: string;
          thumb_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'event_photos_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'event_photos_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: false;
            referencedRelation: 'photo_sources';
            referencedColumns: ['id'];
          },
        ];
      };
      event_rsvps: {
        Row: {
          created_at: string;
          event_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'event_rsvps_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'event_rsvps_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      events: {
        Row: {
          address: string | null;
          checkin_closes_at: string | null;
          checkin_code: string;
          checkin_opens_at: string | null;
          created_at: string;
          description: string | null;
          ends_at: string;
          flyer_url: string | null;
          id: string;
          lat: number | null;
          lng: number | null;
          location_name: string;
          points_value: number;
          program_id: string | null;
          rsvp: string | null;
          signup_closes_at: string | null;
          starts_at: string;
          title: string;
          type: Database['public']['Enums']['event_type'];
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          checkin_closes_at?: string | null;
          checkin_code?: string;
          checkin_opens_at?: string | null;
          created_at?: string;
          description?: string | null;
          ends_at: string;
          flyer_url?: string | null;
          id?: string;
          lat?: number | null;
          lng?: number | null;
          location_name: string;
          points_value?: number;
          program_id?: string | null;
          rsvp?: string | null;
          signup_closes_at?: string | null;
          starts_at: string;
          title: string;
          type?: Database['public']['Enums']['event_type'];
        };
        Update: {
          address?: string | null;
          checkin_closes_at?: string | null;
          checkin_code?: string;
          checkin_opens_at?: string | null;
          created_at?: string;
          description?: string | null;
          ends_at?: string;
          flyer_url?: string | null;
          id?: string;
          lat?: number | null;
          lng?: number | null;
          location_name?: string;
          points_value?: number;
          program_id?: string | null;
          rsvp?: string | null;
          signup_closes_at?: string | null;
          starts_at?: string;
          title?: string;
          type?: Database['public']['Enums']['event_type'];
        };
        Relationships: [
          {
            foreignKeyName: 'events_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'events_rsvp_fkey';
            columns: ['rsvp'];
            isOneToOne: false;
            referencedRelation: 'event_links';
            referencedColumns: ['id'];
          },
        ];
      };
      form_check_ins: {
        Row: {
          created_at: string;
          event_id: string | null;
          event_label: string;
          id: string;
          submitted_at: string;
          ufid: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id?: string | null;
          event_label: string;
          id?: string;
          submitted_at: string;
          ufid: string;
        };
        Update: {
          created_at?: string;
          event_id?: string | null;
          event_label?: string;
          id?: string;
          submitted_at?: string;
          ufid?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'form_check_ins_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      pending_program_members: {
        Row: {
          academic_term: string;
          created_at: string;
          display_name: string;
          id: string;
          is_poc: boolean;
          program_id: string;
          ufid: string;
        };
        ComputedFields: never;
        Insert: {
          academic_term: string;
          created_at?: string;
          display_name: string;
          id?: string;
          is_poc?: boolean;
          program_id: string;
          ufid: string;
        };
        Update: {
          academic_term?: string;
          created_at?: string;
          display_name?: string;
          id?: string;
          is_poc?: boolean;
          program_id?: string;
          ufid?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'pending_program_members_academic_term_fkey';
            columns: ['academic_term'];
            isOneToOne: false;
            referencedRelation: 'academic_terms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pending_program_members_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      photo_sources: {
        Row: {
          added_by: string | null;
          created_at: string;
          event_id: string | null;
          id: string;
          last_result: string | null;
          last_synced_at: string | null;
          status: Database['public']['Enums']['photo_source_status'];
          url: string;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          created_at?: string;
          event_id?: string | null;
          id?: string;
          last_result?: string | null;
          last_synced_at?: string | null;
          status?: Database['public']['Enums']['photo_source_status'];
          url: string;
        };
        Update: {
          added_by?: string | null;
          created_at?: string;
          event_id?: string | null;
          id?: string;
          last_result?: string | null;
          last_synced_at?: string | null;
          status?: Database['public']['Enums']['photo_source_status'];
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'photo_sources_added_by_fkey';
            columns: ['added_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'photo_sources_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      profile_blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id?: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profile_blocks_blocked_id_fkey';
            columns: ['blocked_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'profile_blocks_blocker_id_fkey';
            columns: ['blocker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profile_private: {
        Row: {
          created_at: string;
          gender: string | null;
          uf_email: string | null;
          ufid: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          gender?: string | null;
          uf_email?: string | null;
          ufid: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          gender?: string | null;
          uf_email?: string | null;
          ufid?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profile_private_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profile_reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          reason: Database['public']['Enums']['report_reason'];
          reported_id: string;
          reporter_id: string | null;
          resolved_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason: Database['public']['Enums']['report_reason'];
          reported_id: string;
          reporter_id?: string | null;
          resolved_at?: string | null;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason?: Database['public']['Enums']['report_reason'];
          reported_id?: string;
          reporter_id?: string | null;
          resolved_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'profile_reports_reported_id_fkey';
            columns: ['reported_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'profile_reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          bio: string | null;
          created_at: string;
          discord_handle: string | null;
          full_name: string;
          grad_time: string | null;
          id: string;
          instagram_handle: string | null;
          linkedin_url: string | null;
          majors: string[];
          minors: string[];
          pronouns: string | null;
          role: Database['public']['Enums']['user_role'];
          updated_at: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          discord_handle?: string | null;
          full_name: string;
          grad_time?: string | null;
          id: string;
          instagram_handle?: string | null;
          linkedin_url?: string | null;
          majors?: string[];
          minors?: string[];
          pronouns?: string | null;
          role?: Database['public']['Enums']['user_role'];
          updated_at?: string;
          username: string;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          discord_handle?: string | null;
          full_name?: string;
          grad_time?: string | null;
          id?: string;
          instagram_handle?: string | null;
          linkedin_url?: string | null;
          majors?: string[];
          minors?: string[];
          pronouns?: string | null;
          role?: Database['public']['Enums']['user_role'];
          updated_at?: string;
          username?: string;
        };
        Relationships: [];
      };
      program_members: {
        Row: {
          academic_term: string;
          created_at: string;
          display_name: string;
          id: string;
          is_poc: boolean;
          program_id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          academic_term: string;
          created_at?: string;
          display_name: string;
          id?: string;
          is_poc?: boolean;
          program_id: string;
          user_id?: string | null;
        };
        Update: {
          academic_term?: string;
          created_at?: string;
          display_name?: string;
          id?: string;
          is_poc?: boolean;
          program_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'program_members_academic_term_fkey';
            columns: ['academic_term'];
            isOneToOne: false;
            referencedRelation: 'academic_terms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'program_members_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'program_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      programs: {
        Row: {
          application_url: string | null;
          category: Database['public']['Enums']['program_category'] | null;
          closes_at: string | null;
          created_at: string;
          description: string | null;
          display_order: number;
          id: string;
          image_url: string | null;
          is_active: boolean;
          name: string;
          opens_at: string | null;
          parent_id: string | null;
          short_description: string | null;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          application_url?: string | null;
          category?: Database['public']['Enums']['program_category'] | null;
          closes_at?: string | null;
          created_at?: string;
          description?: string | null;
          display_order?: number;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          name: string;
          opens_at?: string | null;
          parent_id?: string | null;
          short_description?: string | null;
          slug: string;
          updated_at?: string;
        };
        Update: {
          application_url?: string | null;
          category?: Database['public']['Enums']['program_category'] | null;
          closes_at?: string | null;
          created_at?: string;
          description?: string | null;
          display_order?: number;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          name?: string;
          opens_at?: string | null;
          parent_id?: string | null;
          short_description?: string | null;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'programs_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      quiz_answers: {
        Row: {
          answered_at: string;
          is_correct: boolean;
          points: number;
          question_position: number;
          response_ms: number;
          selected_option: number;
          session_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answered_at?: string;
          is_correct: boolean;
          points: number;
          question_position: number;
          response_ms: number;
          selected_option: number;
          session_id: string;
          user_id: string;
        };
        Update: {
          answered_at?: string;
          is_correct?: boolean;
          points?: number;
          question_position?: number;
          response_ms?: number;
          selected_option?: number;
          session_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'quiz_answers_session_id_user_id_fkey';
            columns: ['session_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'quiz_participants';
            referencedColumns: ['session_id', 'user_id'];
          },
        ];
      };
      quiz_host_pairings: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          claimed_at: string | null;
          code: string;
          created_at: string;
          expires_at: string;
          id: string;
          secret_hash: string;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          claimed_at?: string | null;
          code: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          secret_hash: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          claimed_at?: string | null;
          code?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          secret_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'quiz_host_pairings_approved_by_fkey';
            columns: ['approved_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      quiz_participants: {
        Row: {
          correct_count: number;
          correct_ms: number;
          joined_at: string;
          member_rank: number | null;
          score: number;
          session_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          correct_count?: number;
          correct_ms?: number;
          joined_at?: string;
          member_rank?: number | null;
          score?: number;
          session_id: string;
          user_id: string;
        };
        Update: {
          correct_count?: number;
          correct_ms?: number;
          joined_at?: string;
          member_rank?: number | null;
          score?: number;
          session_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'quiz_participants_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'quiz_sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_participants_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      quiz_questions: {
        Row: {
          correct_option: number;
          explanation: string | null;
          id: string;
          options: string[];
          position: number;
          prompt: string;
          quiz_id: string;
          time_limit_seconds: number;
        };
        ComputedFields: never;
        Insert: {
          correct_option: number;
          explanation?: string | null;
          id?: string;
          options: string[];
          position: number;
          prompt: string;
          quiz_id: string;
          time_limit_seconds?: number;
        };
        Update: {
          correct_option?: number;
          explanation?: string | null;
          id?: string;
          options?: string[];
          position?: number;
          prompt?: string;
          quiz_id?: string;
          time_limit_seconds?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'quiz_questions_quiz_id_fkey';
            columns: ['quiz_id'];
            isOneToOne: false;
            referencedRelation: 'quizzes';
            referencedColumns: ['id'];
          },
        ];
      };
      quiz_sessions: {
        Row: {
          created_at: string;
          current_position: number | null;
          ended_at: string | null;
          event_id: string | null;
          host_id: string | null;
          id: string;
          join_code: string | null;
          option_counts: number[] | null;
          participant_count: number;
          question_count: number;
          question_ends_at: string | null;
          question_started_at: string | null;
          questions: NonNullable<Json>;
          quiz_id: string | null;
          status: Database['public']['Enums']['quiz_session_status'];
          title: string;
          quiz_public_state: Json | null;
        };
        ComputedFields: 'quiz_public_state';
        Insert: {
          created_at?: string;
          current_position?: number | null;
          ended_at?: string | null;
          event_id?: string | null;
          host_id?: string | null;
          id?: string;
          join_code?: string | null;
          option_counts?: number[] | null;
          participant_count?: number;
          question_count: number;
          question_ends_at?: string | null;
          question_started_at?: string | null;
          questions: NonNullable<Json>;
          quiz_id?: string | null;
          status?: Database['public']['Enums']['quiz_session_status'];
          title: string;
        };
        Update: {
          created_at?: string;
          current_position?: number | null;
          ended_at?: string | null;
          event_id?: string | null;
          host_id?: string | null;
          id?: string;
          join_code?: string | null;
          option_counts?: number[] | null;
          participant_count?: number;
          question_count?: number;
          question_ends_at?: string | null;
          question_started_at?: string | null;
          questions?: NonNullable<Json>;
          quiz_id?: string | null;
          status?: Database['public']['Enums']['quiz_session_status'];
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'quiz_sessions_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_sessions_host_id_fkey';
            columns: ['host_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_sessions_quiz_id_fkey';
            columns: ['quiz_id'];
            isOneToOne: false;
            referencedRelation: 'quizzes';
            referencedColumns: ['id'];
          },
        ];
      };
      quizzes: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          event_id: string | null;
          id: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          event_id?: string | null;
          id?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          event_id?: string | null;
          id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'quizzes_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quizzes_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: true;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
        ];
      };
      resources: {
        Row: {
          category: Database['public']['Enums']['resource_category'] | null;
          created_at: string;
          id: string;
          image_url: string | null;
          is_top: boolean;
          name: string;
          updated_at: string;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          category?: Database['public']['Enums']['resource_category'] | null;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          is_top?: boolean;
          name: string;
          updated_at?: string;
          url: string;
        };
        Update: {
          category?: Database['public']['Enums']['resource_category'] | null;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          is_top?: boolean;
          name?: string;
          updated_at?: string;
          url?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_program_member_by_ufid: {
        Args: {
          p_academic_term: string;
          p_display_name: string;
          p_is_poc?: boolean;
          p_program_slug: string;
          p_ufid: string;
        };
        Returns: string;
      };
      advance_quiz_session: {
        Args: {
          p_expected_position?: number;
          p_expected_status: Database['public']['Enums']['quiz_session_status'];
          p_session_id: string;
        };
        Returns: Json;
      };
      approve_quiz_host_pairing: { Args: { p_code: string }; Returns: boolean };
      check_in: {
        Args: {
          p_attended_this_year?: boolean;
          p_event_id: string;
          p_method: Database['public']['Enums']['checkin_method'];
          p_payload: string;
        };
        Returns: {
          attended_this_year: boolean | null;
          checked_in_at: string;
          event_id: string;
          form_submit_error: string | null;
          form_submitted_at: string | null;
          id: string;
          method: Database['public']['Enums']['checkin_method'];
          user_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'check_ins';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      check_username_available: { Args: { input_username: string }; Returns: boolean };
      claim_quiz_host_pairing: { Args: { p_pairing_id: string; p_secret: string }; Returns: Json };
      create_quiz_host_pairing: { Args: Record<PropertyKey, never>; Returns: Json };
      current_term_window: {
        Args: Record<PropertyKey, never>;
        Returns: {
          ends_at: string;
          starts_at: string;
          term_id: string;
          term_name: string;
        }[];
      };
      delete_library_quiz: { Args: { p_quiz_id: string }; Returns: undefined };
      delete_quiz: { Args: { p_event_id: string }; Returns: undefined };
      delete_user_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      discard_unverified_signup: { Args: { p_email: string }; Returns: undefined };
      end_quiz_session: { Args: { p_session_id: string }; Returns: Json };
      get_email_from_username: { Args: { p_username: string }; Returns: string };
      get_event_attendance: {
        Args: { p_event_id: string };
        Returns: {
          avatar_url: string;
          check_in_id: string;
          checked_in_at: string;
          form_status: string;
          form_submit_error: string;
          full_name: string;
          method: Database['public']['Enums']['checkin_method'];
          user_id: string;
          username: string;
        }[];
      };
      get_event_checkin_code: { Args: { p_event_id: string }; Returns: string };
      get_event_quiz: { Args: { p_event_id: string }; Returns: Json };
      get_library_quiz: { Args: { p_quiz_id: string }; Returns: Json };
      get_library_quiz_live_session: { Args: { p_quiz_id: string }; Returns: string };
      get_live_quiz_sessions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          event_id: string;
          session_id: string;
          status: Database['public']['Enums']['quiz_session_status'];
          title: string;
        }[];
      };
      get_my_quiz_result: { Args: { p_session_id: string }; Returns: Json };
      get_points_leaderboard: {
        Args: { p_limit?: number };
        Returns: {
          avatar_url: string;
          full_name: string;
          is_me: boolean;
          member_rank: number;
          points: number;
          user_id: string;
          username: string;
        }[];
      };
      get_points_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          ranked_members: number;
          semester_points: number;
          semester_rank: number;
          term_name: string;
          total_points: number;
        }[];
      };
      get_quiz_host_state: { Args: { p_session_id: string }; Returns: Json };
      get_quiz_leaderboard: {
        Args: { p_limit?: number; p_session_id: string };
        Returns: {
          avatar_url: string;
          full_name: string;
          is_me: boolean;
          member_rank: number;
          points: number;
          user_id: string;
          username: string;
        }[];
      };
      get_quiz_tick: { Args: { p_session_id: string }; Returns: Json };
      get_wrapped: {
        Args: Record<PropertyKey, never>;
        Returns: {
          attendance_rank: number;
          attendees: number;
          events_attended: number;
          events_held: number;
          first_event_at: string;
          first_event_photo: string;
          first_event_title: string;
          highlights: Json;
          points: number;
          programs: Json;
          term_name: string;
          top_type: Database['public']['Enums']['event_type'];
          type_counts: Json;
        }[];
      };
      get_wrapped_season: {
        Args: Record<PropertyKey, never>;
        Returns: {
          closes_at: string;
          term_name: string;
        }[];
      };
      has_checked_in_this_school_year: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_officer: { Args: Record<PropertyKey, never>; Returns: boolean };
      join_quiz_by_code: { Args: { p_code: string }; Returns: Json };
      join_quiz_session: { Args: { p_session_id: string }; Returns: Json };
      list_library_quizzes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_by_name: string;
          description: string;
          question_count: number;
          quiz_id: string;
          title: string;
          updated_at: string;
        }[];
      };
      officer_check_in: {
        Args: { p_event_id: string; p_user_id: string };
        Returns: {
          attended_this_year: boolean | null;
          checked_in_at: string;
          event_id: string;
          form_submit_error: string | null;
          form_submitted_at: string | null;
          id: string;
          method: Database['public']['Enums']['checkin_method'];
          user_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'check_ins';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      queue_check_in_form_sync: { Args: { p_check_in_id: string }; Returns: boolean };
      quiz_as_json: { Args: { p_quiz_id: string }; Returns: Json };
      quiz_poll_ms: { Args: Record<PropertyKey, never>; Returns: number };
      quiz_public_state: {
        Args: {
          p_session: Omit<
            Database['public']['Tables']['quiz_sessions']['Row'],
            Database['public']['Tables']['quiz_sessions']['ComputedFields']
          >;
        };
        Returns: Json;
      };
      quiz_replace_questions: {
        Args: { p_questions: Json; p_quiz_id: string };
        Returns: undefined;
      };
      resend_check_in_form: { Args: { p_check_in_id: string }; Returns: boolean };
      save_library_quiz: {
        Args: { p_description: string; p_questions: Json; p_quiz_id: string; p_title: string };
        Returns: string;
      };
      save_quiz: {
        Args: { p_event_id: string; p_questions: Json; p_title: string };
        Returns: string;
      };
      school_year_start: { Args: { p_at?: string }; Returns: string };
      semester_points_ranked: {
        Args: Record<PropertyKey, never>;
        Returns: {
          member_rank: number;
          points: number;
          user_id: string;
        }[];
      };
      set_program_application: {
        Args: {
          p_application_url: string;
          p_closes_at: string;
          p_opens_at: string;
          p_program_id: string;
        };
        Returns: undefined;
      };
      start_library_quiz_session: { Args: { p_quiz_id: string }; Returns: Json };
      start_quiz_session: { Args: { p_event_id: string }; Returns: Json };
      submit_quiz_answer: {
        Args: { p_option: number; p_position: number; p_session_id: string };
        Returns: Json;
      };
      suggest_username: { Args: { p_separator?: string }; Returns: string };
      term_attendance: {
        Args: { p_ends_at: string; p_starts_at: string };
        Returns: {
          attendee: string;
          event_id: string;
        }[];
      };
      toggle_event_rsvp: { Args: { p_event_id: string }; Returns: boolean };
      use_library_quiz: { Args: { p_event_id: string; p_quiz_id: string }; Returns: Json };
      wrapped_term: {
        Args: Record<PropertyKey, never>;
        Returns: {
          closes_at: string;
          ends_at: string;
          opens_at: string;
          starts_at: string;
          term_id: string;
          term_name: string;
        }[];
      };
    };
    Enums: {
      checkin_method: 'code' | 'qr' | 'manual';
      event_type: 'gbm' | 'career' | 'social' | 'team' | 'other' | 'service' | 'sports';
      photo_source_status: 'pending' | 'synced' | 'failed';
      program_category: 'events_and_committees' | 'technical_and_research' | 'community';
      quiz_session_status: 'lobby' | 'question' | 'reveal' | 'leaderboard' | 'ended';
      report_reason: 'harassment' | 'inappropriate' | 'impersonation' | 'spam' | 'other';
      resource_category: 'general' | 'sase' | 'academic' | 'professional';
      user_role: 'member' | 'officer' | 'alumni';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      checkin_method: ['code', 'qr', 'manual'],
      event_type: ['gbm', 'career', 'social', 'team', 'other', 'service', 'sports'],
      photo_source_status: ['pending', 'synced', 'failed'],
      program_category: ['events_and_committees', 'technical_and_research', 'community'],
      quiz_session_status: ['lobby', 'question', 'reveal', 'leaderboard', 'ended'],
      report_reason: ['harassment', 'inappropriate', 'impersonation', 'spam', 'other'],
      resource_category: ['general', 'sase', 'academic', 'professional'],
      user_role: ['member', 'officer', 'alumni'],
    },
  },
} as const;
