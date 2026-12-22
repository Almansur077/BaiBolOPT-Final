export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      stores: {
        Row: {
          id: string
          subdomain: string
          name: string
          logo_url: string | null
          phone: string | null
          whatsapp: string | null
          telegram: string | null
          instagram: string | null
          video_url: string | null
          email: string | null
          address: string | null
          city: string | null
          min_order_amount: number
          kaspi_commission: number
          additional_expenses: number
          groq_api_key: string | null
          gemini_model: string | null
          low_stock_threshold: number
          currency: string | null
          country: string | null
          show_kaspi_payment: boolean
          primary_color: string | null
          tiktok: string | null
          api_token: string | null
          bin: string | null
          bank_name: string | null
          bank_account: string | null
          director_name: string | null
          accountant_name: string | null
          standard_discount: number
          standard_threshold: number
          silver_discount: number
          gold_discount: number
          silver_threshold: number
          gold_threshold: number
          auto_deduct_inventory: boolean
          wholesale_mid_min_qty: number
          wholesale_mid_discount: number
          wholesale_large_min_qty: number
          wholesale_large_discount: number
          wholesale_enabled: boolean
          restricted_price_access_enabled: boolean
          loyalty_program_enabled: boolean
          vat_number: string | null
          legal_name: string | null
          show_extra_expenses: boolean
          default_extra_expenses: number
          extra_expenses_name: string
          telegram_bot_username: string | null
          company_legal_name: string | null
          vat_enabled: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          subdomain: string
          name: string
          logo_url?: string | null
          phone?: string | null
          whatsapp?: string | null
          telegram?: string | null
          instagram?: string | null
          video_url?: string | null
          email?: string | null
          address?: string | null
          city?: string | null
          min_order_amount?: number
          kaspi_commission?: number
          additional_expenses?: number
          groq_api_key?: string | null
          gemini_model?: string | null
          low_stock_threshold?: number
          currency?: string | null
          country?: string | null
          show_kaspi_payment?: boolean
          primary_color?: string | null
          tiktok?: string | null
          api_token?: string | null
          bin?: string | null
          bank_name?: string | null
          bank_account?: string | null
          director_name?: string | null
          accountant_name?: string | null
          standard_discount?: number
          standard_threshold?: number
          silver_discount?: number
          gold_discount?: number
          silver_threshold?: number
          gold_threshold?: number
          auto_deduct_inventory?: boolean
          wholesale_mid_min_qty?: number
          wholesale_mid_discount?: number
          wholesale_large_min_qty?: number
          wholesale_large_discount?: number
          wholesale_enabled?: boolean
          restricted_price_access_enabled?: boolean
          loyalty_program_enabled?: boolean
          vat_number?: string | null
          legal_name?: string | null
          show_extra_expenses?: boolean
          default_extra_expenses?: number
          extra_expenses_name?: string
          telegram_bot_username?: string | null
          company_legal_name?: string | null
          vat_enabled?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          subdomain?: string
          name?: string
          logo_url?: string | null
          video_url?: string | null
          email?: string | null
          city?: string | null
          phone?: string | null
          whatsapp?: string | null
          telegram?: string | null
          instagram?: string | null
          address?: string | null
          min_order_amount?: number
          kaspi_commission?: number
          additional_expenses?: number
          groq_api_key?: string | null
          gemini_model?: string | null
          low_stock_threshold?: number
          currency?: string | null
          country?: string | null
          show_kaspi_payment?: boolean
          primary_color?: string | null
          tiktok?: string | null
          api_token?: string | null
          bin?: string | null
          bank_name?: string | null
          bank_account?: string | null
          director_name?: string | null
          accountant_name?: string | null
          standard_discount?: number
          standard_threshold?: number
          silver_discount?: number
          gold_discount?: number
          silver_threshold?: number
          gold_threshold?: number
          auto_deduct_inventory?: boolean
          wholesale_mid_min_qty?: number
          wholesale_mid_discount?: number
          wholesale_large_min_qty?: number
          wholesale_large_discount?: number
          wholesale_enabled?: boolean
          restricted_price_access_enabled?: boolean
          loyalty_program_enabled?: boolean
          vat_number?: string | null
          legal_name?: string | null
          show_extra_expenses?: boolean
          default_extra_expenses?: number
          extra_expenses_name?: string
          telegram_bot_username?: string | null
          company_legal_name?: string | null
          vat_enabled?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      profiles: {
        Row: {
          id: string
          store_id: string | null
          role: 'seller' | 'manager' | 'picker' | 'customer'
          full_name: string
          phone: string | null
          city: string | null
          telegram_username: string | null
          customer_status: 'STANDARD' | 'SILVER' | 'GOLD' | null
          total_purchases: number
          bonus_points: number
          is_blocked: boolean
          created_at: string
        }
        Insert: {
          id: string
          store_id?: string | null
          role: 'seller' | 'manager' | 'picker' | 'customer'
          full_name: string
          phone?: string | null
          city?: string | null
          telegram_username?: string | null
          customer_status?: 'STANDARD' | 'SILVER' | 'GOLD' | null
          total_purchases?: number
          bonus_points?: number
          is_blocked?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          store_id?: string | null
          role?: 'seller' | 'manager' | 'picker' | 'customer'
          full_name?: string
          phone?: string | null
          city?: string | null
          telegram_username?: string | null
          customer_status?: 'STANDARD' | 'SILVER' | 'GOLD' | null
          total_purchases?: number
          bonus_points?: number
          is_blocked?: boolean
          created_at?: string
        }
      }
      categories: {
        Row: {
          id: string
          store_id: string
          name: string
          prefix: string | null
          parent_id: string | null
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          store_id: string
          name: string
          prefix?: string | null
          parent_id?: string | null
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          name?: string
          prefix?: string | null
          parent_id?: string | null
          sort_order?: number
          created_at?: string
        }
      }
      brands: {
        Row: {
          id: string
          store_id: string
          name: string
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          name: string
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          name?: string
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
      }
      custom_payment_methods: {
        Row: {
          id: string
          store_id: string
          name: string
          coefficient: number | null
          is_active: boolean | null
          sort_order: number | null
          created_at: string
        }
        Insert: {
          id?: string
          store_id: string
          name: string
          coefficient?: number | null
          is_active?: boolean | null
          sort_order?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          name?: string
          coefficient?: number | null
          is_active?: boolean | null
          sort_order?: number | null
          created_at?: string
        }
      }
      products: {
        Row: {
          id: string
          store_id: string
          category_id: string | null
          brand_id: string | null
          sku: string
          name: string
          description: string | null
          price: number
          cost_price: number
          image_url: string | null
          instagram_url: string | null
          social_media_type: 'instagram' | 'youtube' | null
          package_type: 'unit' | 'package' | 'line' | 'box'
          package_quantity: number
          line_quantity: number
          box_quantity: number
          min_quantity: number
          stock_quantity: number
          reserved_quantity: number
          low_stock_threshold: number
          discount_percent: number
          badge: 'hit' | 'new' | 'sale' | null
          is_active: boolean
          has_variants: boolean
          track_inventory_by_variant: boolean
          is_sold_in_packages: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          category_id?: string | null
          brand_id?: string | null
          sku: string
          name: string
          description?: string | null
          price: number
          cost_price?: number
          image_url?: string | null
          instagram_url?: string | null
          social_media_type?: 'instagram' | 'youtube' | null
          package_type?: 'unit' | 'package' | 'line' | 'box'
          package_quantity?: number
          line_quantity?: number
          box_quantity?: number
          min_quantity?: number
          stock_quantity?: number
          reserved_quantity?: number
          low_stock_threshold?: number
          discount_percent?: number
          badge?: 'hit' | 'new' | 'sale' | null
          is_active?: boolean
          has_variants?: boolean
          track_inventory_by_variant?: boolean
          is_sold_in_packages?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          category_id?: string | null
          brand_id?: string | null
          sku?: string
          name?: string
          description?: string | null
          price?: number
          cost_price?: number
          image_url?: string | null
          instagram_url?: string | null
          social_media_type?: 'instagram' | 'youtube' | null
          package_type?: 'unit' | 'package' | 'line' | 'box'
          package_quantity?: number
          line_quantity?: number
          box_quantity?: number
          min_quantity?: number
          stock_quantity?: number
          reserved_quantity?: number
          low_stock_threshold?: number
          discount_percent?: number
          badge?: 'hit' | 'new' | 'sale' | null
          is_active?: boolean
          has_variants?: boolean
          track_inventory_by_variant?: boolean
          is_sold_in_packages?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      product_variants: {
        Row: {
          id: string
          product_id: string
          name: string
          sku: string
          price_adjustment: number
          stock_quantity: number
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          product_id: string
          name: string
          sku: string
          price_adjustment?: number
          stock_quantity?: number
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          product_id?: string
          name?: string
          sku?: string
          price_adjustment?: number
          stock_quantity?: number
          sort_order?: number
          created_at?: string
        }
      }
      product_images: {
        Row: {
          id: string
          product_id: string
          image_url: string
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          product_id: string
          image_url: string
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          product_id?: string
          image_url?: string
          sort_order?: number
          created_at?: string
        }
      }
      orders: {
        Row: {
          id: string
          store_id: string
          customer_id: string | null
          manager_id: string | null
          picker_id: string | null
          order_number: string
          status: 'new' | 'in_progress' | 'picking' | 'completed' | 'cancelled' | 'returned'
          total_amount: number
          paid_amount: number
          debt_amount: number
          payment_method: string | null
          payment_comment: string | null
          customer_name: string
          customer_phone: string
          delivery_address: string | null
          delivery_city: string | null
          delivery_method: string | null
          customer_city: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          customer_id?: string | null
          manager_id?: string | null
          picker_id?: string | null
          order_number: string
          status?: 'new' | 'awaiting_payment' | 'in_progress' | 'picking' | 'completed' | 'cancelled' | 'returned'
          total_amount?: number
          paid_amount?: number
          debt_amount?: number
          payment_method?: string | null
          payment_comment?: string | null
          customer_name: string
          customer_phone: string
          delivery_address?: string | null
          delivery_city?: string | null
          delivery_method?: string | null
          customer_city?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          customer_id?: string | null
          manager_id?: string | null
          picker_id?: string | null
          order_number?: string
          status?: 'new' | 'awaiting_payment' | 'in_progress' | 'picking' | 'completed' | 'cancelled' | 'returned'
          total_amount?: number
          paid_amount?: number
          debt_amount?: number
          payment_method?: string | null
          payment_comment?: string | null
          customer_name?: string
          customer_phone?: string
          delivery_address?: string | null
          delivery_city?: string | null
          delivery_method?: string | null
          customer_city?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      order_items: {
        Row: {
          id: string
          order_id: string
          product_id: string
          product_name: string
          product_sku: string
          product_image_url: string | null
          product_variant_id: string | null
          variant_id: string | null
          variant_name: string | null
          price: number
          quantity: number
          subtotal: number
          cost_price: number
          picker_comment: string | null
          is_picked: boolean
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          product_id?: string | null
          product_name: string
          product_sku: string
          product_image_url?: string | null
          product_variant_id?: string | null
          variant_id?: string | null
          variant_name?: string | null
          price: number
          quantity: number
          subtotal: number
          cost_price?: number
          picker_comment?: string | null
          is_picked?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          order_id?: string
          product_id?: string | null
          product_name?: string
          product_sku?: string
          product_image_url?: string | null
          product_variant_id?: string | null
          variant_id?: string | null
          variant_name?: string | null
          price?: number
          quantity?: number
          subtotal?: number
          cost_price?: number
          picker_comment?: string | null
          is_picked?: boolean
          created_at?: string
        }
      }
      order_status_history: {
        Row: {
          id: string
          order_id: string
          status: string
          changed_by: string | null
          comment: string | null
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          status: string
          changed_by?: string | null
          comment?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          order_id?: string
          status?: string
          changed_by?: string | null
          comment?: string | null
          created_at?: string
        }
      }
      payments: {
        Row: {
          id: string
          order_id: string
          amount: number
          payment_method: string
          custom_payment_method_id: string | null
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          amount: number
          payment_method: string
          custom_payment_method_id?: string | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          order_id?: string
          amount?: number
          payment_method?: string
          custom_payment_method_id?: string | null
          notes?: string | null
          created_at?: string
        }
      }
      inventory_documents: {
        Row: {
          id: string
          store_id: string
          document_type: 'receipt' | 'adjustment' | 'inventory' | 'write_off'
          document_number: string
          notes: string | null
          total_items: number | null
          created_by: string
          created_at: string
          status: 'draft' | 'in_progress' | 'completed' | 'cancelled' | null
          started_at: string | null
          paused_at: string | null
          completed_at: string | null
          related_document_id: string | null
        }
        Insert: {
          id?: string
          store_id: string
          document_type: 'receipt' | 'adjustment' | 'inventory' | 'write_off'
          document_number: string
          notes?: string | null
          total_items?: number | null
          created_by: string
          created_at?: string
          status?: 'draft' | 'in_progress' | 'completed' | 'cancelled' | null
          started_at?: string | null
          paused_at?: string | null
          completed_at?: string | null
          related_document_id?: string | null
        }
        Update: {
          id?: string
          store_id?: string
          document_type?: 'receipt' | 'adjustment' | 'inventory' | 'write_off'
          document_number?: string
          notes?: string | null
          total_items?: number | null
          created_by?: string
          created_at?: string
          status?: 'draft' | 'in_progress' | 'completed' | 'cancelled' | null
          started_at?: string | null
          paused_at?: string | null
          completed_at?: string | null
          related_document_id?: string | null
        }
      }
      order_returns: {
        Row: {
          id: string
          order_id: string
          store_id: string
          return_type: 'full' | 'partial'
          return_amount: number
          refund_amount: number
          reason: string | null
          created_by: string
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          store_id: string
          return_type: 'full' | 'partial'
          return_amount: number
          refund_amount: number
          reason?: string | null
          created_by: string
          created_at?: string
        }
        Update: {
          id?: string
          order_id?: string
          store_id?: string
          return_type?: 'full' | 'partial'
          return_amount?: number
          refund_amount?: number
          reason?: string | null
          created_by?: string
          created_at?: string
        }
      }
      order_return_items: {
        Row: {
          id: string
          return_id: string
          order_item_id: string
          product_id: string
          product_name: string
          product_sku: string
          quantity: number
          price: number
          subtotal: number
          created_at: string
        }
        Insert: {
          id?: string
          return_id: string
          order_item_id: string
          product_id: string
          product_name: string
          product_sku: string
          quantity: number
          price: number
          subtotal: number
          created_at?: string
        }
        Update: {
          id?: string
          return_id?: string
          order_item_id?: string
          product_id?: string
          product_name?: string
          product_sku?: string
          quantity?: number
          price?: number
          subtotal?: number
          created_at?: string
        }
      }
      telegram_bots: {
        Row: {
          id: string
          user_id: string
          store_id: string
          bot_token: string
          chat_id: string | null
          bot_username: string | null
          is_active: boolean
          notification_settings: any
          created_at: string
          updated_at: string
          is_store_bot: boolean
        }
        Insert: {
          id?: string
          user_id: string
          store_id: string
          bot_token: string
          chat_id?: string | null
          bot_username?: string | null
          is_active?: boolean
          notification_settings?: any
          created_at?: string
          updated_at?: string
          is_store_bot?: boolean
        }
        Update: {
          id?: string
          user_id?: string
          store_id?: string
          bot_token?: string
          chat_id?: string | null
          bot_username?: string | null
          is_active?: boolean
          notification_settings?: any
          created_at?: string
          updated_at?: string
          is_store_bot?: boolean
        }
      }
      order_picking_sessions: {
        Row: {
          id: string
          order_id: string
          picker_id: string
          status: 'active' | 'paused' | 'completed'
          started_at: string
          completed_at: string | null
          items: any
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          order_id: string
          picker_id: string
          status?: 'active' | 'paused' | 'completed'
          started_at?: string
          completed_at?: string | null
          items?: any
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          order_id?: string
          picker_id?: string
          status?: 'active' | 'paused' | 'completed'
          started_at?: string
          completed_at?: string | null
          items?: any
          created_at?: string
          updated_at?: string
        }
      }
      tasks: {
        Row: {
          id: string
          store_id: string
          created_by: string
          assigned_to: string | null
          title: string
          description: string | null
          status: 'pending' | 'in_progress' | 'completed' | 'cancelled'
          priority: 'low' | 'medium' | 'high'
          due_date: string | null
          completed_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          created_by: string
          assigned_to?: string | null
          title: string
          description?: string | null
          status?: 'pending' | 'in_progress' | 'completed' | 'cancelled'
          priority?: 'low' | 'medium' | 'high'
          due_date?: string | null
          completed_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          created_by?: string
          assigned_to?: string | null
          title?: string
          description?: string | null
          status?: 'pending' | 'in_progress' | 'completed' | 'cancelled'
          priority?: 'low' | 'medium' | 'high'
          due_date?: string | null
          completed_at?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      store_notes: {
        Row: {
          id: string
          store_id: string
          created_by: string | null
          content: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          created_by?: string | null
          content: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          created_by?: string | null
          content?: string
          created_at?: string
          updated_at?: string
        }
      }
      price_access_permissions: {
        Row: {
          id: string
          store_id: string
          profile_id: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          store_id: string
          profile_id: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          store_id?: string
          profile_id?: string
          created_at?: string
          updated_at?: string
        }
      }
    }
  }
}
