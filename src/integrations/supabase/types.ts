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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          label: string | null
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          label?: string | null
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          label?: string | null
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      attachments: {
        Row: {
          bucket: string
          created_at: string
          file_name: string
          id: string
          mime_type: string | null
          path: string
          size_bytes: number | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          bucket?: string
          created_at?: string
          file_name: string
          id?: string
          mime_type?: string | null
          path: string
          size_bytes?: number | null
          uploaded_by?: string | null
        }
        Update: {
          bucket?: string
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string | null
          path?: string
          size_bytes?: number | null
          uploaded_by?: string | null
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          new_values: Json | null
          old_values: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          new_values?: Json | null
          old_values?: Json | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          new_values?: Json | null
          old_values?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      backup_ormindo_overrides_20261022: {
        Row: {
          absence_quantity: number | null
          allowance_minutes: number | null
          certificate_minutes: number | null
          created_at: string | null
          debit_minutes: number | null
          declaration_minutes: number | null
          employee_id: string | null
          expected_minutes: number | null
          he_100_minutes: number | null
          he_20_minutes: number | null
          he_60_minutes: number | null
          he_60_night_minutes: number | null
          id: string | null
          interjornada_minutes: number | null
          justification: string | null
          period_id: string | null
          updated_at: string | null
          worked_minutes: number | null
        }
        ComputedFields: never
        Insert: {
          absence_quantity?: number | null
          allowance_minutes?: number | null
          certificate_minutes?: number | null
          created_at?: string | null
          debit_minutes?: number | null
          declaration_minutes?: number | null
          employee_id?: string | null
          expected_minutes?: number | null
          he_100_minutes?: number | null
          he_20_minutes?: number | null
          he_60_minutes?: number | null
          he_60_night_minutes?: number | null
          id?: string | null
          interjornada_minutes?: number | null
          justification?: string | null
          period_id?: string | null
          updated_at?: string | null
          worked_minutes?: number | null
        }
        Update: {
          absence_quantity?: number | null
          allowance_minutes?: number | null
          certificate_minutes?: number | null
          created_at?: string | null
          debit_minutes?: number | null
          declaration_minutes?: number | null
          employee_id?: string | null
          expected_minutes?: number | null
          he_100_minutes?: number | null
          he_20_minutes?: number | null
          he_60_minutes?: number | null
          he_60_night_minutes?: number | null
          id?: string | null
          interjornada_minutes?: number | null
          justification?: string | null
          period_id?: string | null
          updated_at?: string | null
          worked_minutes?: number | null
        }
        Relationships: []
      }
      bank_hours: {
        Row: {
          adjustment_direction: string | null
          adjustment_reason: string | null
          balance_minutes: number
          created_at: string
          created_by: string | null
          employee_id: string
          entry_date: string
          id: string
          is_demo: boolean
          justification: string | null
          kind: Database["public"]["Enums"]["bank_hours_kind"]
          launch_group_id: string | null
          minutes: number
          period_id: string | null
          previous_balance_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adjustment_direction?: string | null
          adjustment_reason?: string | null
          balance_minutes?: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          entry_date: string
          id?: string
          is_demo?: boolean
          justification?: string | null
          kind: Database["public"]["Enums"]["bank_hours_kind"]
          launch_group_id?: string | null
          minutes: number
          period_id?: string | null
          previous_balance_minutes?: number
          updated_at?: string
        }
        Update: {
          adjustment_direction?: string | null
          adjustment_reason?: string | null
          balance_minutes?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          entry_date?: string
          id?: string
          is_demo?: boolean
          justification?: string | null
          kind?: Database["public"]["Enums"]["bank_hours_kind"]
          launch_group_id?: string | null
          minutes?: number
          period_id?: string | null
          previous_balance_minutes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_hours_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_hours_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "time_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          cnpj: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cnpj: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          cnpj?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      company_settings: {
        Row: {
          address: string
          cnpj: string
          company_name: string
          email: string
          id: string
          logo_url: string | null
          phone: string
          primary_color: string | null
          trade_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          cnpj?: string
          company_name?: string
          email?: string
          id?: string
          logo_url?: string | null
          phone?: string
          primary_color?: string | null
          trade_name?: string
          updated_at?: string
        }
        Update: {
          address?: string
          cnpj?: string
          company_name?: string
          email?: string
          id?: string
          logo_url?: string | null
          phone?: string
          primary_color?: string | null
          trade_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      dashboard_competence_notes: {
        Row: {
          completed: boolean
          created_at: string
          id: string
          items: NonNullable<Json>
          note: string
          period_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          note?: string
          period_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          completed?: boolean
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          note?: string
          period_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_competence_notes_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "time_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dashboard_competence_notes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_divergences: {
        Row: {
          actual_value: string
          company: string
          competence: string
          created_at: string
          created_by: string
          created_by_name: string
          details: string
          employee: string
          expected_value: string
          id: string
          screen: string
        }
        ComputedFields: never
        Insert: {
          actual_value?: string
          company?: string
          competence?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          details: string
          employee?: string
          expected_value?: string
          id?: string
          screen: string
        }
        Update: {
          actual_value?: string
          company?: string
          competence?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          details?: string
          employee?: string
          expected_value?: string
          id?: string
          screen?: string
        }
        Relationships: []
      }
      departments: {
        Row: {
          active: boolean
          code: string | null
          created_at: string
          id: string
          is_demo: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      employee_asset_access: {
        Row: {
          created_at: string
          created_by: string | null
          delivered_on: string | null
          employee_id: string
          id: string
          identifier: string | null
          item_name: string
          kind: string
          notes: string | null
          quantity: number
          returned_on: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          delivered_on?: string | null
          employee_id: string
          id?: string
          identifier?: string | null
          item_name: string
          kind: string
          notes?: string | null
          quantity?: number
          returned_on?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          delivered_on?: string | null
          employee_id?: string
          id?: string
          identifier?: string | null
          item_name?: string
          kind?: string
          notes?: string | null
          quantity?: number
          returned_on?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_asset_access_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_audit_history: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          employee_id: string
          event_date: string | null
          id: string
          original_data: Json | null
          source: string
          source_reference: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id: string
          event_date?: string | null
          id?: string
          original_data?: Json | null
          source?: string
          source_reference?: string | null
          title: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id?: string
          event_date?: string | null
          id?: string
          original_data?: Json | null
          source?: string
          source_reference?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_audit_history_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_career_history: {
        Row: {
          applied_at: string | null
          created_at: string
          created_by: string | null
          effective_date: string
          employee_id: string
          id: string
          movement_type: string
          new_department_id: string | null
          new_position_id: string | null
          new_salary: number | null
          notes: string | null
          previous_department_id: string | null
          previous_position_id: string | null
          previous_salary: number | null
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          created_at?: string
          created_by?: string | null
          effective_date: string
          employee_id: string
          id?: string
          movement_type: string
          new_department_id?: string | null
          new_position_id?: string | null
          new_salary?: number | null
          notes?: string | null
          previous_department_id?: string | null
          previous_position_id?: string | null
          previous_salary?: number | null
        }
        Update: {
          applied_at?: string | null
          created_at?: string
          created_by?: string | null
          effective_date?: string
          employee_id?: string
          id?: string
          movement_type?: string
          new_department_id?: string | null
          new_position_id?: string | null
          new_salary?: number | null
          notes?: string | null
          previous_department_id?: string | null
          previous_position_id?: string | null
          previous_salary?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_career_history_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_career_history_new_department_id_fkey"
            columns: ["new_department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_career_history_new_position_id_fkey"
            columns: ["new_position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_career_history_previous_department_id_fkey"
            columns: ["previous_department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_career_history_previous_position_id_fkey"
            columns: ["previous_position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_checklist_instances: {
        Row: {
          completed_at: string | null
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          process_type: string
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          process_type: string
          started_at?: string
          status?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          process_type?: string
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_checklist_instances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_checklist_steps: {
        Row: {
          completed_at: string | null
          created_at: string
          due_date: string | null
          id: string
          instance_id: string
          notes: string | null
          position: number
          status: string
          template_id: string | null
          title_snapshot: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          instance_id: string
          notes?: string | null
          position?: number
          status?: string
          template_id?: string | null
          title_snapshot: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          instance_id?: string
          notes?: string | null
          position?: number
          status?: string
          template_id?: string | null
          title_snapshot?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_checklist_steps_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "employee_checklist_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_checklist_steps_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "employee_checklist_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_checklist_templates: {
        Row: {
          active: boolean
          created_at: string
          id: string
          position: number
          process_type: string
          title: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          position?: number
          process_type: string
          title: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          position?: number
          process_type?: string
          title?: string
        }
        Relationships: []
      }
      employee_document_catalog: {
        Row: {
          active: boolean
          alert_days: number
          category: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          alert_days?: number
          category?: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          alert_days?: number
          category?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      employee_document_records: {
        Row: {
          catalog_id: string | null
          category: string | null
          created_at: string
          created_by: string | null
          delivery_status: string
          document_name: string
          due_date: string | null
          employee_id: string
          has_documentation: boolean
          id: string
          is_custom: boolean
          is_standard: boolean
          last_completed_on: string | null
          no_due_date: boolean
          notes: string | null
          signature_status: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catalog_id?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          delivery_status?: string
          document_name: string
          due_date?: string | null
          employee_id: string
          has_documentation?: boolean
          id?: string
          is_custom?: boolean
          is_standard?: boolean
          last_completed_on?: string | null
          no_due_date?: boolean
          notes?: string | null
          signature_status?: string
          status?: string
          updated_at?: string
        }
        Update: {
          catalog_id?: string | null
          category?: string | null
          created_at?: string
          created_by?: string | null
          delivery_status?: string
          document_name?: string
          due_date?: string | null
          employee_id?: string
          has_documentation?: boolean
          id?: string
          is_custom?: boolean
          is_standard?: boolean
          last_completed_on?: string | null
          no_due_date?: boolean
          notes?: string | null
          signature_status?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_document_records_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "employee_document_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_document_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_document_requirements: {
        Row: {
          catalog_id: string
          created_at: string
          employee_id: string
          id: string
          is_applicable: boolean
          is_required: boolean
          requires_signature: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catalog_id: string
          created_at?: string
          employee_id: string
          id?: string
          is_applicable?: boolean
          is_required?: boolean
          requires_signature?: boolean
          updated_at?: string
        }
        Update: {
          catalog_id?: string
          created_at?: string
          employee_id?: string
          id?: string
          is_applicable?: boolean
          is_required?: boolean
          requires_signature?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_document_requirements_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "employee_document_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_document_requirements_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_life_events: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          direction: string
          employee_id: string
          event_date: string
          id: string
          is_star: boolean
          period_id: string | null
          score: number
          source: string
          source_reference: string | null
          status: string
          title: string
          updated_at: string
          void_reason: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          direction?: string
          employee_id: string
          event_date?: string
          id?: string
          is_star?: boolean
          period_id?: string | null
          score?: number
          source?: string
          source_reference?: string | null
          status?: string
          title: string
          updated_at?: string
          void_reason?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          direction?: string
          employee_id?: string
          event_date?: string
          id?: string
          is_star?: boolean
          period_id?: string | null
          score?: number
          source?: string
          source_reference?: string | null
          status?: string
          title?: string
          updated_at?: string
          void_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_life_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_life_events_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "time_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          birth_date: string | null
          company_id: string | null
          cpf: string | null
          created_at: string
          department_id: string | null
          email: string | null
          full_name: string
          gender: string | null
          hire_date: string | null
          id: string
          is_demo: boolean
          manager_id: string | null
          notes: string | null
          pension_amount: number
          phone: string | null
          position_id: string | null
          registration: string | null
          salary: number | null
          status: Database["public"]["Enums"]["employee_status"]
          termination_date: string | null
          updated_at: string
          work_schedule_id: string | null
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          company_id?: string | null
          cpf?: string | null
          created_at?: string
          department_id?: string | null
          email?: string | null
          full_name: string
          gender?: string | null
          hire_date?: string | null
          id?: string
          is_demo?: boolean
          manager_id?: string | null
          notes?: string | null
          pension_amount?: number
          phone?: string | null
          position_id?: string | null
          registration?: string | null
          salary?: number | null
          status?: Database["public"]["Enums"]["employee_status"]
          termination_date?: string | null
          updated_at?: string
          work_schedule_id?: string | null
        }
        Update: {
          birth_date?: string | null
          company_id?: string | null
          cpf?: string | null
          created_at?: string
          department_id?: string | null
          email?: string | null
          full_name?: string
          gender?: string | null
          hire_date?: string | null
          id?: string
          is_demo?: boolean
          manager_id?: string | null
          notes?: string | null
          pension_amount?: number
          phone?: string | null
          position_id?: string | null
          registration?: string | null
          salary?: number | null
          status?: Database["public"]["Enums"]["employee_status"]
          termination_date?: string | null
          updated_at?: string
          work_schedule_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_work_schedule_id_fkey"
            columns: ["work_schedule_id"]
            isOneToOne: false
            referencedRelation: "work_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_import_batches: {
        Row: {
          created_at: string
          file_name: string
          id: string
          imported_by: string | null
          row_count: number
          source_sheet: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          imported_by?: string | null
          row_count?: number
          source_sheet?: string
          status?: string
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          imported_by?: string | null
          row_count?: number
          source_sheet?: string
          status?: string
        }
        Relationships: []
      }
      historical_kpi_annotations: {
        Row: {
          absence_display_date: string | null
          absence_display_end_date: string | null
          absence_display_justification: string | null
          absence_display_notes: string | null
          absence_display_quantity: number | null
          absence_display_type: string | null
          certificate_cid: string | null
          certificate_details: Json | null
          certificate_display_days: number | null
          certificate_display_end: string | null
          certificate_display_notes: string | null
          certificate_display_start: string | null
          certificate_end_date: string | null
          certificate_start_date: string | null
          certificate_type: string | null
          declaration_date: string | null
          declaration_details: Json | null
          declaration_display_end: string | null
          declaration_display_minutes: number | null
          declaration_display_reason: string | null
          declaration_display_start: string | null
          declaration_observation: string | null
          historical_kpi_data_id: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          absence_display_date?: string | null
          absence_display_end_date?: string | null
          absence_display_justification?: string | null
          absence_display_notes?: string | null
          absence_display_quantity?: number | null
          absence_display_type?: string | null
          certificate_cid?: string | null
          certificate_details?: Json | null
          certificate_display_days?: number | null
          certificate_display_end?: string | null
          certificate_display_notes?: string | null
          certificate_display_start?: string | null
          certificate_end_date?: string | null
          certificate_start_date?: string | null
          certificate_type?: string | null
          declaration_date?: string | null
          declaration_details?: Json | null
          declaration_display_end?: string | null
          declaration_display_minutes?: number | null
          declaration_display_reason?: string | null
          declaration_display_start?: string | null
          declaration_observation?: string | null
          historical_kpi_data_id: string
          id?: string
          updated_at?: string
        }
        Update: {
          absence_display_date?: string | null
          absence_display_end_date?: string | null
          absence_display_justification?: string | null
          absence_display_notes?: string | null
          absence_display_quantity?: number | null
          absence_display_type?: string | null
          certificate_cid?: string | null
          certificate_details?: Json | null
          certificate_display_days?: number | null
          certificate_display_end?: string | null
          certificate_display_notes?: string | null
          certificate_display_start?: string | null
          certificate_end_date?: string | null
          certificate_start_date?: string | null
          certificate_type?: string | null
          declaration_date?: string | null
          declaration_details?: Json | null
          declaration_display_end?: string | null
          declaration_display_minutes?: number | null
          declaration_display_reason?: string | null
          declaration_display_start?: string | null
          declaration_observation?: string | null
          historical_kpi_data_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "historical_kpi_annotations_historical_kpi_data_id_fkey"
            columns: ["historical_kpi_data_id"]
            isOneToOne: true
            referencedRelation: "historical_kpi_data"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_kpi_data: {
        Row: {
          absence_quantity: number
          allowance_minutes: number
          certificate_minutes: number
          created_at: string
          debit_minutes: number
          declaration_minutes: number
          department_name: string | null
          employee_id: string | null
          employee_name: string
          expected_minutes: number
          he_100_minutes: number
          he_20_minutes: number
          he_60_minutes: number
          he_60_night_minutes: number
          id: string
          import_batch_id: string | null
          interjornada_minutes: number
          period_end: string
          period_id: string | null
          period_start: string
          position_name: string | null
          reference_month: number
          reference_year: number
          registration: string | null
          source: string
          updated_at: string
          worked_minutes: number
        }
        ComputedFields: never
        Insert: {
          absence_quantity?: number
          allowance_minutes?: number
          certificate_minutes?: number
          created_at?: string
          debit_minutes?: number
          declaration_minutes?: number
          department_name?: string | null
          employee_id?: string | null
          employee_name: string
          expected_minutes?: number
          he_100_minutes?: number
          he_20_minutes?: number
          he_60_minutes?: number
          he_60_night_minutes?: number
          id?: string
          import_batch_id?: string | null
          interjornada_minutes?: number
          period_end: string
          period_id?: string | null
          period_start: string
          position_name?: string | null
          reference_month: number
          reference_year: number
          registration?: string | null
          source?: string
          updated_at?: string
          worked_minutes?: number
        }
        Update: {
          absence_quantity?: number
          allowance_minutes?: number
          certificate_minutes?: number
          created_at?: string
          debit_minutes?: number
          declaration_minutes?: number
          department_name?: string | null
          employee_id?: string | null
          employee_name?: string
          expected_minutes?: number
          he_100_minutes?: number
          he_20_minutes?: number
          he_60_minutes?: number
          he_60_night_minutes?: number
          id?: string
          import_batch_id?: string | null
          interjornada_minutes?: number
          period_end?: string
          period_id?: string | null
          period_start?: string
          position_name?: string | null
          reference_month?: number
          reference_year?: number
          registration?: string | null
          source?: string
          updated_at?: string
          worked_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "historical_kpi_data_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_kpi_data_import_batch_fk"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "historical_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historical_kpi_data_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "time_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      holidays: {
        Row: {
          created_at: string
          holiday_date: string
          id: string
          is_demo: boolean
          name: string
          scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          holiday_date: string
          id?: string
          is_demo?: boolean
          name: string
          scope?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          holiday_date?: string
          id?: string
          is_demo?: boolean
          name?: string
          scope?: string
          updated_at?: string
        }
        Relationships: []
      }
      manual_time_cards: {
        Row: {
          created_at: string
          end_date: string
          entries: NonNullable<Json>
          id: string
          kind: string
          person_name: string
          revision: number
          start_date: string
          weekday_minutes: number[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          entries?: NonNullable<Json>
          id?: string
          kind: string
          person_name: string
          revision?: number
          start_date: string
          weekday_minutes?: number[]
        }
        Update: {
          created_at?: string
          end_date?: string
          entries?: NonNullable<Json>
          id?: string
          kind?: string
          person_name?: string
          revision?: number
          start_date?: string
          weekday_minutes?: number[]
        }
        Relationships: []
      }
      medical_certificates: {
        Row: {
          attachment_id: string | null
          certificate_type: string
          cid: string | null
          created_at: string
          created_by: string | null
          days: number
          employee_id: string
          end_date: string
          id: string
          is_demo: boolean
          notes: string | null
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachment_id?: string | null
          certificate_type?: string
          cid?: string | null
          created_at?: string
          created_by?: string | null
          days?: number
          employee_id: string
          end_date: string
          id?: string
          is_demo?: boolean
          notes?: string | null
          start_date: string
          updated_at?: string
        }
        Update: {
          attachment_id?: string | null
          certificate_type?: string
          cid?: string | null
          created_at?: string
          created_by?: string | null
          days?: number
          employee_id?: string
          end_date?: string
          id?: string
          is_demo?: boolean
          notes?: string | null
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_certificates_attachment_id_fkey"
            columns: ["attachment_id"]
            isOneToOne: false
            referencedRelation: "attachments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_certificates_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      occurrence_types: {
        Row: {
          active: boolean
          affects_balance: boolean
          code: string
          created_at: string
          id: string
          name: string
          requires_justification: boolean
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          affects_balance?: boolean
          code: string
          created_at?: string
          id?: string
          name: string
          requires_justification?: boolean
          unit?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          affects_balance?: boolean
          code?: string
          created_at?: string
          id?: string
          name?: string
          requires_justification?: boolean
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      occurrences: {
        Row: {
          attachment_id: string | null
          cid: string | null
          created_at: string
          created_by: string | null
          employee_id: string
          end_date: string | null
          id: string
          is_demo: boolean
          justification: string | null
          notes: string | null
          occurrence_date: string
          occurrence_type_id: string
          period_id: string | null
          quantity: number | null
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachment_id?: string | null
          cid?: string | null
          created_at?: string
          created_by?: string | null
          employee_id: string
          end_date?: string | null
          id?: string
          is_demo?: boolean
          justification?: string | null
          notes?: string | null
          occurrence_date: string
          occurrence_type_id: string
          period_id?: string | null
          quantity?: number | null
          unit?: string
          updated_at?: string
        }
        Update: {
          attachment_id?: string | null
          cid?: string | null
          created_at?: string
          created_by?: string | null
          employee_id?: string
          end_date?: string | null
          id?: string
          is_demo?: boolean
          justification?: string | null
          notes?: string | null
          occurrence_date?: string
          occurrence_type_id?: string
          period_id?: string | null
          quantity?: number | null
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "occurrences_attachment_id_fkey"
            columns: ["attachment_id"]
            isOneToOne: false
            referencedRelation: "attachments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "occurrences_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "occurrences_occurrence_type_id_fkey"
            columns: ["occurrence_type_id"]
            isOneToOne: false
            referencedRelation: "occurrence_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "occurrences_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "time_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      overtime_records: {
        Row: {
          created_at: string
          employee_id: string
          estimated_value: number | null
          id: string
          is_demo: boolean
          launch_group_id: string | null
          launch_type: string
          minutes: number
          notes: string | null
          period_id: string | null
          rate_percent: number | null
          reference_date: string
          time_record_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          estimated_value?: number | null
          id?: string
          is_demo?: boolean
          launch_group_id?: string | null
          launch_type?: string
          minutes?: number
          notes?: string | null
          period_id?: string | null
          rate_percent?: number | null
          reference_date: string
          time_record_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          estimated_value?: number | null
          id?: string
          is_demo?: boolean
          launch_group_id?: string | null
          launch_type?: string
          minutes?: number
          notes?: string | null
          period_id?: string | null
          rate_percent?: number | null
          reference_date?: string
          time_record_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "overtime_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overtime_records_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "time_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overtime_records_time_record_id_fkey"
            columns: ["time_record_id"]
            isOneToOne: false
            referencedRelation: "time_records"
            referencedColumns: ["id"]
          },
        ]
      }
      pj_contract_amounts: {
        Row: {
          monthly_amount: number | null
          person_id: string
        }
        ComputedFields: never
        Insert: {
          monthly_amount?: number | null
          person_id: string
        }
        Update: {
          monthly_amount?: number | null
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pj_contract_amounts_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "pj_people"
            referencedColumns: ["id"]
          },
        ]
      }
      pj_document_catalog: {
        Row: {
          active: boolean
          category: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          category?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      pj_document_requirements: {
        Row: {
          catalog_id: string
          id: string
          is_applicable: boolean
          person_id: string
        }
        ComputedFields: never
        Insert: {
          catalog_id: string
          id?: string
          is_applicable?: boolean
          person_id: string
        }
        Update: {
          catalog_id?: string
          id?: string
          is_applicable?: boolean
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pj_document_requirements_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "pj_document_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pj_document_requirements_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "pj_people"
            referencedColumns: ["id"]
          },
        ]
      }
      pj_documents: {
        Row: {
          category: string
          completed_on: string | null
          document_name: string
          due_date: string | null
          id: string
          imported_from_audit: boolean
          is_standard: boolean
          no_due_date: boolean
          notes: string | null
          person_id: string
          signature_status: string
        }
        ComputedFields: never
        Insert: {
          category: string
          completed_on?: string | null
          document_name: string
          due_date?: string | null
          id?: string
          imported_from_audit?: boolean
          is_standard?: boolean
          no_due_date?: boolean
          notes?: string | null
          person_id: string
          signature_status?: string
        }
        Update: {
          category?: string
          completed_on?: string | null
          document_name?: string
          due_date?: string | null
          id?: string
          imported_from_audit?: boolean
          is_standard?: boolean
          no_due_date?: boolean
          notes?: string | null
          person_id?: string
          signature_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pj_documents_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "pj_people"
            referencedColumns: ["id"]
          },
        ]
      }
      pj_people: {
        Row: {
          activity: string | null
          birth_date: string | null
          cnpj: string | null
          company_id: string | null
          cpf: string | null
          end_date: string | null
          full_name: string
          gender: string | null
          id: string
          start_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          activity?: string | null
          birth_date?: string | null
          cnpj?: string | null
          company_id?: string | null
          cpf?: string | null
          end_date?: string | null
          full_name: string
          gender?: string | null
          id?: string
          start_date: string
          status?: string
        }
        Update: {
          activity?: string | null
          birth_date?: string | null
          cnpj?: string | null
          company_id?: string | null
          cpf?: string | null
          end_date?: string | null
          full_name?: string
          gender?: string | null
          id?: string
          start_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pj_people_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      pj_recesses: {
        Row: {
          acquisition_end_date: string | null
          acquisition_start_date: string | null
          completed: boolean
          completed_at: string | null
          concession_end_date: string | null
          concession_start_date: string | null
          created_at: string
          days_quantity: number | null
          end_date: string | null
          entitled_days: number | null
          id: string
          leave_type: string
          notes: string | null
          person_id: string
          start_date: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          acquisition_end_date?: string | null
          acquisition_start_date?: string | null
          completed?: boolean
          completed_at?: string | null
          concession_end_date?: string | null
          concession_start_date?: string | null
          created_at?: string
          days_quantity?: number | null
          end_date?: string | null
          entitled_days?: number | null
          id?: string
          leave_type?: string
          notes?: string | null
          person_id: string
          start_date?: string | null
          title?: string | null
        }
        Update: {
          acquisition_end_date?: string | null
          acquisition_start_date?: string | null
          completed?: boolean
          completed_at?: string | null
          concession_end_date?: string | null
          concession_start_date?: string | null
          created_at?: string
          days_quantity?: number | null
          end_date?: string | null
          entitled_days?: number | null
          id?: string
          leave_type?: string
          notes?: string | null
          person_id?: string
          start_date?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pj_recesses_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "pj_people"
            referencedColumns: ["id"]
          },
        ]
      }
      planning_events: {
        Row: {
          created_at: string
          created_by: string | null
          detail: string
          end_date: string
          id: string
          kind: string
          start_date: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          detail?: string
          end_date: string
          id?: string
          kind: string
          start_date: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          detail?: string
          end_date?: string
          id?: string
          kind?: string
          start_date?: string
          title?: string
        }
        Relationships: []
      }
      point_closing_overrides: {
        Row: {
          absence_quantity: number
          allowance_minutes: number
          certificate_minutes: number
          created_at: string
          debit_minutes: number
          declaration_minutes: number
          employee_id: string
          expected_minutes: number
          he_100_minutes: number
          he_20_minutes: number
          he_60_minutes: number
          he_60_night_minutes: number
          id: string
          interjornada_minutes: number
          justification: string | null
          period_id: string
          updated_at: string
          worked_minutes: number
        }
        ComputedFields: never
        Insert: {
          absence_quantity?: number
          allowance_minutes?: number
          certificate_minutes?: number
          created_at?: string
          debit_minutes?: number
          declaration_minutes?: number
          employee_id: string
          expected_minutes?: number
          he_100_minutes?: number
          he_20_minutes?: number
          he_60_minutes?: number
          he_60_night_minutes?: number
          id?: string
          interjornada_minutes?: number
          justification?: string | null
          period_id: string
          updated_at?: string
          worked_minutes?: number
        }
        Update: {
          absence_quantity?: number
          allowance_minutes?: number
          certificate_minutes?: number
          created_at?: string
          debit_minutes?: number
          declaration_minutes?: number
          employee_id?: string
          expected_minutes?: number
          he_100_minutes?: number
          he_20_minutes?: number
          he_60_minutes?: number
          he_60_night_minutes?: number
          id?: string
          interjornada_minutes?: number
          justification?: string | null
          period_id?: string
          updated_at?: string
          worked_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "point_closing_overrides_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_closing_overrides_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "time_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      positions: {
        Row: {
          active: boolean
          created_at: string
          department_id: string | null
          id: string
          is_demo: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          department_id?: string | null
          id?: string
          is_demo?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          department_id?: string | null
          id?: string
          is_demo?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "positions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          allowed_screens: string[]
          created_at: string
          email: string | null
          full_name: string | null
          guest_tier: string
          id: string
          is_protected_account: boolean
          permissions: NonNullable<Json>
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          allowed_screens?: string[]
          created_at?: string
          email?: string | null
          full_name?: string | null
          guest_tier?: string
          id: string
          is_protected_account?: boolean
          permissions?: NonNullable<Json>
          role?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          allowed_screens?: string[]
          created_at?: string
          email?: string | null
          full_name?: string | null
          guest_tier?: string
          id?: string
          is_protected_account?: boolean
          permissions?: NonNullable<Json>
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          description: string | null
          id: string
          label: string
          setting_group: string
          setting_key: string
          setting_value: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          id?: string
          label?: string
          setting_group: string
          setting_key: string
          setting_value?: string
          updated_at?: string
        }
        Update: {
          description?: string | null
          id?: string
          label?: string
          setting_group?: string
          setting_key?: string
          setting_value?: string
          updated_at?: string
        }
        Relationships: []
      }
      task_checklist_items: {
        Row: {
          completed: boolean
          created_at: string
          id: string
          position: number
          task_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          id?: string
          position?: number
          task_id: string
          title: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          id?: string
          position?: number
          task_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_checklist_items_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_reminders: {
        Row: {
          completed: boolean
          created_at: string
          id: string
          reminder_at: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          id?: string
          reminder_at: string
          task_id: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          id?: string
          reminder_at?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_reminders_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assignee_id: string | null
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          due_time: string | null
          employee_id: string | null
          id: string
          priority: string
          recurrence: string
          recurrence_until: string | null
          reminder_at: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          due_time?: string | null
          employee_id?: string | null
          id?: string
          priority?: string
          recurrence?: string
          recurrence_until?: string | null
          reminder_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          due_time?: string | null
          employee_id?: string | null
          id?: string
          priority?: string
          recurrence?: string
          recurrence_until?: string | null
          reminder_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      time_adjustments: {
        Row: {
          created_at: string
          created_by: string | null
          employee_id: string
          field_name: string
          id: string
          new_value: string | null
          old_value: string | null
          reason: string | null
          time_record_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          employee_id: string
          field_name: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          reason?: string | null
          time_record_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          employee_id?: string
          field_name?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          reason?: string | null
          time_record_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_adjustments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_adjustments_time_record_id_fkey"
            columns: ["time_record_id"]
            isOneToOne: false
            referencedRelation: "time_records"
            referencedColumns: ["id"]
          },
        ]
      }
      time_periods: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          end_date: string
          id: string
          notes: string | null
          reference_month: number
          reference_year: number
          reopened_at: string | null
          reopened_by: string | null
          start_date: string
          status: Database["public"]["Enums"]["period_status"]
          updated_at: string
          weekly_minutes: number | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          end_date: string
          id?: string
          notes?: string | null
          reference_month: number
          reference_year: number
          reopened_at?: string | null
          reopened_by?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["period_status"]
          updated_at?: string
          weekly_minutes?: number | null
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          end_date?: string
          id?: string
          notes?: string | null
          reference_month?: number
          reference_year?: number
          reopened_at?: string | null
          reopened_by?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["period_status"]
          updated_at?: string
          weekly_minutes?: number | null
        }
        Relationships: []
      }
      time_records: {
        Row: {
          balance_minutes: number
          break_in_at: string | null
          break_out_at: string | null
          created_at: string
          employee_id: string
          entry_at: string | null
          exit_at: string | null
          expected_minutes: number
          id: string
          import_batch_id: string | null
          is_demo: boolean
          negative_minutes: number
          notes: string | null
          overtime_minutes: number
          period_id: string | null
          source: string
          status: Database["public"]["Enums"]["time_record_status"]
          updated_at: string
          work_date: string
          worked_minutes: number
        }
        ComputedFields: never
        Insert: {
          balance_minutes?: number
          break_in_at?: string | null
          break_out_at?: string | null
          created_at?: string
          employee_id: string
          entry_at?: string | null
          exit_at?: string | null
          expected_minutes?: number
          id?: string
          import_batch_id?: string | null
          is_demo?: boolean
          negative_minutes?: number
          notes?: string | null
          overtime_minutes?: number
          period_id?: string | null
          source?: string
          status?: Database["public"]["Enums"]["time_record_status"]
          updated_at?: string
          work_date: string
          worked_minutes?: number
        }
        Update: {
          balance_minutes?: number
          break_in_at?: string | null
          break_out_at?: string | null
          created_at?: string
          employee_id?: string
          entry_at?: string | null
          exit_at?: string | null
          expected_minutes?: number
          id?: string
          import_batch_id?: string | null
          is_demo?: boolean
          negative_minutes?: number
          notes?: string | null
          overtime_minutes?: number
          period_id?: string | null
          source?: string
          status?: Database["public"]["Enums"]["time_record_status"]
          updated_at?: string
          work_date?: string
          worked_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "time_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_records_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "time_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      user_invites: {
        Row: {
          allowed_screens: string[]
          canceled_at: string | null
          created_at: string
          created_by: string
          expires_at: string
          guest_tier: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          token: string
          used_at: string | null
          used_by: string | null
          used_email: string | null
        }
        ComputedFields: never
        Insert: {
          allowed_screens?: string[]
          canceled_at?: string | null
          created_at?: string
          created_by: string
          expires_at: string
          guest_tier?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          token: string
          used_at?: string | null
          used_by?: string | null
          used_email?: string | null
        }
        Update: {
          allowed_screens?: string[]
          canceled_at?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          guest_tier?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
          used_at?: string | null
          used_by?: string | null
          used_email?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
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
      vacation_periods: {
        Row: {
          acquisition_end_date: string | null
          acquisition_start_date: string | null
          completed: boolean
          completed_at: string | null
          concession_end_date: string | null
          concession_start_date: string | null
          created_at: string
          created_by: string | null
          days_quantity: number | null
          employee_id: string
          end_date: string | null
          entitled_days: number | null
          id: string
          leave_type: string
          notes: string | null
          official_gozo_end_date: string | null
          official_gozo_start_date: string | null
          start_date: string | null
          termination_paid: boolean
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acquisition_end_date?: string | null
          acquisition_start_date?: string | null
          completed?: boolean
          completed_at?: string | null
          concession_end_date?: string | null
          concession_start_date?: string | null
          created_at?: string
          created_by?: string | null
          days_quantity?: number | null
          employee_id: string
          end_date?: string | null
          entitled_days?: number | null
          id?: string
          leave_type?: string
          notes?: string | null
          official_gozo_end_date?: string | null
          official_gozo_start_date?: string | null
          start_date?: string | null
          termination_paid?: boolean
          title?: string | null
          updated_at?: string
        }
        Update: {
          acquisition_end_date?: string | null
          acquisition_start_date?: string | null
          completed?: boolean
          completed_at?: string | null
          concession_end_date?: string | null
          concession_start_date?: string | null
          created_at?: string
          created_by?: string | null
          days_quantity?: number | null
          employee_id?: string
          end_date?: string | null
          entitled_days?: number | null
          id?: string
          leave_type?: string
          notes?: string | null
          official_gozo_end_date?: string | null
          official_gozo_start_date?: string | null
          start_date?: string | null
          termination_paid?: boolean
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vacation_periods_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      work_schedules: {
        Row: {
          active: boolean
          break_end: string | null
          break_start: string | null
          created_at: string
          daily_minutes: number
          entry_time: string | null
          exit_time: string | null
          id: string
          is_demo: boolean
          name: string
          schedule_type: string
          updated_at: string
          weekly_minutes: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          break_end?: string | null
          break_start?: string | null
          created_at?: string
          daily_minutes?: number
          entry_time?: string | null
          exit_time?: string | null
          id?: string
          is_demo?: boolean
          name: string
          schedule_type?: string
          updated_at?: string
          weekly_minutes?: number
        }
        Update: {
          active?: boolean
          break_end?: string | null
          break_start?: string | null
          created_at?: string
          daily_minutes?: number
          entry_time?: string | null
          exit_time?: string | null
          id?: string
          is_demo?: boolean
          name?: string
          schedule_type?: string
          updated_at?: string
          weekly_minutes?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_update_user_name: {
        Args: { _full_name: string; _user_id: string }
        Returns: undefined
      }
      apply_career_movement: { Args: { p_id: string }; Returns: undefined }
      attendance_certificate_indicators: {
        Args: { range_end: string; range_start: string }
        Returns: {
          days: number
          employee_id: string
          end_date: string
          id: string
          start_date: string
        }[]
      }
      can_manage: { Args: { _user_id: string }; Returns: boolean }
      cancel_invite: { Args: { _invite_id: string }; Returns: undefined }
      certificate_cid: { Args: { _certificate_id: string }; Returns: string }
      create_invite: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _valid_days?: number
        }
        Returns: {
          allowed_screens: string[]
          canceled_at: string | null
          created_at: string
          created_by: string
          expires_at: string
          guest_tier: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          token: string
          used_at: string | null
          used_by: string | null
          used_email: string | null
        }
        SetofOptions: {
          from: "*"
          to: "user_invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_scoped_invite: {
        Args: { _screens: string[]; _tier: string }
        Returns: {
          allowed_screens: string[]
          canceled_at: string | null
          created_at: string
          created_by: string
          expires_at: string
          guest_tier: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          token: string
          used_at: string | null
          used_by: string | null
          used_email: string | null
        }
        SetofOptions: {
          from: "*"
          to: "user_invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_roles: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      delete_launch_group: {
        Args: {
          _credit_ids: string[]
          _date: string
          _debit_ids: string[]
          _employee_id: string
          _group_id: string
          _legacy_token: string
        }
        Returns: undefined
      }
      delete_launch_group_rows: {
        Args: { _credit_ids: string[]; _debit_ids: string[] }
        Returns: undefined
      }
      employee_compensation: {
        Args: { p_employee_id?: string }
        Returns: {
          employee_id: string
          salary: number
        }[]
      }
      ensure_user_setup: {
        Args: { _email?: string; _full_name?: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_app_access: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_point_card_pdf: {
        Args: { entries: Json; fingerprint: string }
        Returns: Json
      }
      invite_info: {
        Args: { _token: string }
        Returns: {
          expires_at: string
          role: Database["public"]["Enums"]["app_role"]
          status: string
        }[]
      }
      lock_launch_group: {
        Args: {
          _credit_ids: string[]
          _date: string
          _debit_ids: string[]
          _employee_id: string
          _group_id: string
          _legacy_token: string
        }
        Returns: undefined
      }
      save_guest_access: {
        Args: { _id: string; _screens: string[]; _tier: string }
        Returns: undefined
      }
      save_launch_group: {
        Args: {
          _credit_ids: string[]
          _date: string
          _debit_ids: string[]
          _employee_id: string
          _group_id: string
          _legacy_token: string
          _new: Json
        }
        Returns: string
      }
      save_pj_registration: {
        Args: {
          p_monthly_amount: number
          p_person: Json
          p_person_id: string
          p_update_monthly_amount: boolean
        }
        Returns: string
      }
      scoped_invite_info: {
        Args: { _token: string }
        Returns: {
          role: string
          status: string
        }[]
      }
    }
    Enums: {
      app_role: "administrador" | "rh" | "gestor" | "consulta" | "convidado"
      bank_hours_kind:
        | "credito"
        | "debito"
        | "compensacao"
        | "ajuste"
        | "pagamento_he"
      employee_status: "ativo" | "inativo"
      period_status: "aberto" | "em_conferencia" | "fechado"
      time_record_status:
        | "normal"
        | "incompleto"
        | "falta"
        | "atraso"
        | "saida_antecipada"
        | "folga"
        | "feriado"
        | "ferias"
        | "atestado"
        | "ajustado"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["administrador", "rh", "gestor", "consulta", "convidado"],
      bank_hours_kind: [
        "credito",
        "debito",
        "compensacao",
        "ajuste",
        "pagamento_he",
      ],
      employee_status: ["ativo", "inativo"],
      period_status: ["aberto", "em_conferencia", "fechado"],
      time_record_status: [
        "normal",
        "incompleto",
        "falta",
        "atraso",
        "saida_antecipada",
        "folga",
        "feriado",
        "ferias",
        "atestado",
        "ajustado",
      ],
    },
  },
} as const
