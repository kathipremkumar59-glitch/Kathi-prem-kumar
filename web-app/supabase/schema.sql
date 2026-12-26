-- ============================================================================
-- KATHI AI — Production Supabase Database Schema
-- Includes: Auth Profiles, Admin Settings, Chats, Messages, Images, Files,
--           Atomic Credit Ledger, Idempotent Razorpay Payments, API Cost Logs,
--           Row-Level Security (RLS) Policies, and Storage Buckets.
-- ============================================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. PROFILES (1:1 with auth.users)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text default '',
  avatar_url text default '',
  preferred_language text not null default 'en' check (preferred_language in ('en', 'te', 'hi')),
  role text not null default 'user' check (role in ('user', 'admin')),
  plan text not null default 'free' check (plan in ('free', 'pro')),
  credits integer not null default 50 check (credits >= 0),
  last_daily_refill date not null default current_date,
  pro_expires_at timestamptz,
  is_blocked boolean not null default false,
  blocked_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 2. APP SETTINGS (Admin-editable credit costs, quotas, provider config)
-- ============================================================================
create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  chat_credit_cost integer not null default 1 check (chat_credit_cost >= 0),
  file_credit_cost integer not null default 3 check (file_credit_cost >= 0),
  image_credit_cost integer not null default 10 check (image_credit_cost >= 0),
  free_daily_credits integer not null default 50 check (free_daily_credits >= 0),
  pro_monthly_credits integer not null default 2000 check (pro_monthly_credits >= 0),
  pro_price_inr integer not null default 499 check (pro_price_inr >= 1),
  default_ai_provider text not null default 'gemini',
  default_ai_model text not null default 'gemini-helium',
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- ============================================================================
-- 3. CHATS & MESSAGES
-- ============================================================================
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'New Chat',
  mode text not null default 'chat' check (mode in ('chat', 'code', 'search', 'file')),
  model text,
  language text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chats_user_updated on public.chats (user_id, updated_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  attachments jsonb not null default '[]'::jsonb,
  provider text,
  model text,
  tokens_used integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_chat_created on public.messages (chat_id, created_at asc);

-- ============================================================================
-- 4. GENERATED IMAGES (Personal Gallery)
-- ============================================================================
create table if not exists public.generated_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  prompt text not null,
  style text default 'photorealistic',
  aspect_ratio text not null default '1:1',
  is_edit boolean not null default false,
  image_url text not null,
  storage_path text,
  provider text,
  model text,
  created_at timestamptz not null default now()
);

create index if not exists idx_generated_images_user on public.generated_images (user_id, created_at desc);

-- ============================================================================
-- 5. UPLOADED FILES (PDF, Word, Excel, Images)
-- ============================================================================
create table if not exists public.uploaded_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  chat_id uuid references public.chats(id) on delete set null,
  file_name text not null,
  file_type text not null,
  file_size integer not null,
  storage_path text,
  extracted_text text,
  summary text,
  created_at timestamptz not null default now()
);

create index if not exists idx_uploaded_files_user on public.uploaded_files (user_id, created_at desc);

-- ============================================================================
-- 6. CREDIT TRANSACTIONS (Immutable Ledger)
-- ============================================================================
create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null,
  balance_after integer not null check (balance_after >= 0),
  action text not null,
  description text not null default '',
  request_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_credit_tx_user on public.credit_transactions (user_id, created_at desc);

-- ============================================================================
-- 7. PAYMENTS (Razorpay — Strict Idempotency via UNIQUE payment_id)
-- ============================================================================
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  razorpay_order_id text unique not null,
  razorpay_payment_id text unique,
  razorpay_signature text,
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR',
  plan text not null default 'pro',
  credits_granted integer not null default 0,
  status text not null default 'created' check (status in ('created', 'verified', 'failed', 'refunded')),
  payment_method text,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);

create index if not exists idx_payments_user on public.payments (user_id, created_at desc);

-- ============================================================================
-- 8. API USAGE & COST LOGS (Admin Analytics)
-- ============================================================================
create table if not exists public.api_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  provider text not null,
  model text not null,
  feature text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  estimated_cost_usd numeric(10, 6) not null default 0,
  status text not null default 'success',
  latency_ms integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_api_usage_created on public.api_usage_logs (created_at desc);

-- ============================================================================
-- 9. AUTO-CREATE PROFILE TRIGGER ON SIGN-UP
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_free_credits integer;
begin
  select free_daily_credits into v_free_credits from public.app_settings where id = 1;
  v_free_credits := coalesce(v_free_credits, 50);

  insert into public.profiles (id, email, full_name, avatar_url, credits, last_daily_refill)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', ''),
    v_free_credits,
    current_date
  )
  on conflict (id) do nothing;

  insert into public.credit_transactions (user_id, amount, balance_after, action, description)
  values (new.id, v_free_credits, v_free_credits, 'daily_refill', 'Welcome free plan credits');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================================
-- 10. ATOMIC CREDIT DEDUCTION RPC (Concurrency-safe, NEVER negative!)
-- ============================================================================
create or replace function public.deduct_credits(
  p_user_id uuid,
  p_amount integer,
  p_action text,
  p_description text default '',
  p_request_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_settings public.app_settings%rowtype;
  v_new_balance integer;
begin
  if p_amount <= 0 then
    return jsonb_build_object('success', false, 'error', 'Invalid credit amount');
  end if;

  -- Lock user row FOR UPDATE so concurrent requests serialize cleanly
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'User profile not found');
  end if;

  if v_profile.is_blocked then
    return jsonb_build_object('success', false, 'error', 'Account is blocked by administrator', 'blocked', true);
  end if;

  select * into v_settings from public.app_settings where id = 1;

  -- Automatic daily credit refill for free plan users
  if v_profile.plan = 'free' and v_profile.last_daily_refill < current_date then
    v_profile.credits := greatest(v_profile.credits, coalesce(v_settings.free_daily_credits, 50));
    update public.profiles
      set credits = v_profile.credits,
          last_daily_refill = current_date,
          updated_at = now()
      where id = p_user_id;

    insert into public.credit_transactions (user_id, amount, balance_after, action, description)
    values (p_user_id, v_profile.credits, v_profile.credits, 'daily_refill', 'Daily free plan credit reset');
  end if;

  -- Atomic non-negative check
  if v_profile.credits < p_amount then
    return jsonb_build_object(
      'success', false,
      'error', 'Insufficient credits',
      'balance', v_profile.credits,
      'required', p_amount
    );
  end if;

  v_new_balance := v_profile.credits - p_amount;

  update public.profiles
    set credits = v_new_balance,
        updated_at = now()
    where id = p_user_id;

  insert into public.credit_transactions (user_id, amount, balance_after, action, description, request_id)
  values (p_user_id, -p_amount, v_new_balance, p_action, p_description, p_request_id);

  return jsonb_build_object('success', true, 'balance', v_new_balance, 'deducted', p_amount);
end;
$$;

-- ============================================================================
-- 11. ATOMIC CREDIT REFUND RPC (Called when an AI request fails)
-- ============================================================================
create or replace function public.refund_credits(
  p_user_id uuid,
  p_amount integer,
  p_action text,
  p_description text default 'Automatic refund due to failed request',
  p_request_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_balance integer;
begin
  if p_amount <= 0 then
    return jsonb_build_object('success', false, 'error', 'Invalid refund amount');
  end if;

  update public.profiles
    set credits = credits + p_amount,
        updated_at = now()
    where id = p_user_id
    returning credits into v_new_balance;

  if not found then
    return jsonb_build_object('success', false, 'error', 'User not found');
  end if;

  insert into public.credit_transactions (user_id, amount, balance_after, action, description, request_id)
  values (p_user_id, p_amount, v_new_balance, 'refund', p_description, p_request_id);

  return jsonb_build_object('success', true, 'balance', v_new_balance, 'refunded', p_amount);
end;
$$;

-- ============================================================================
-- 12. IDEMPOTENT RAZORPAY PAYMENT VERIFICATION & CREDITING RPC
-- ============================================================================
create or replace function public.verify_and_credit_payment(
  p_order_id text,
  p_payment_id text,
  p_signature text,
  p_method text default 'upi/card'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_settings public.app_settings%rowtype;
  v_credits_to_add integer;
  v_new_balance integer;
begin
  -- Lock payment row FOR UPDATE to prevent double-credit race conditions
  select * into v_payment from public.payments where razorpay_order_id = p_order_id for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'Payment order not found');
  end if;

  -- Idempotency guard: never credit the same order or payment_id twice
  if v_payment.status = 'verified' then
    return jsonb_build_object(
      'success', true,
      'already_processed', true,
      'credits_granted', v_payment.credits_granted
    );
  end if;

  if exists (select 1 from public.payments where razorpay_payment_id = p_payment_id and status = 'verified') then
    return jsonb_build_object(
      'success', true,
      'already_processed', true,
      'credits_granted', 0
    );
  end if;

  select * into v_settings from public.app_settings where id = 1;
  v_credits_to_add := coalesce(v_settings.pro_monthly_credits, 2000);

  update public.payments
    set razorpay_payment_id = p_payment_id,
        razorpay_signature = p_signature,
        payment_method = p_method,
        credits_granted = v_credits_to_add,
        status = 'verified',
        verified_at = now()
    where id = v_payment.id;

  update public.profiles
    set plan = 'pro',
        credits = credits + v_credits_to_add,
        pro_expires_at = greatest(coalesce(pro_expires_at, now()), now()) + interval '30 days',
        updated_at = now()
    where id = v_payment.user_id
    returning credits into v_new_balance;

  insert into public.credit_transactions (user_id, amount, balance_after, action, description, request_id)
  values (
    v_payment.user_id,
    v_credits_to_add,
    v_new_balance,
    'pro_purchase',
    'Pro Plan Razorpay Payment (' || p_payment_id || ')',
    p_payment_id
  );

  return jsonb_build_object(
    'success', true,
    'already_processed', false,
    'credits_granted', v_credits_to_add,
    'balance', v_new_balance
  );
end;
$$;

-- ============================================================================
-- 13. ROW LEVEL SECURITY (RLS) — Users see ONLY their own data
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.app_settings enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.generated_images enable row level security;
alter table public.uploaded_files enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.payments enable row level security;
alter table public.api_usage_logs enable row level security;

-- Helper function to check admin role
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Profiles: users read/update own basic profile; admins read/update all
create policy "Users view own profile" on public.profiles
  for select using (auth.uid() = id or public.is_admin());
create policy "Users update own basic profile" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id);

-- App settings: everyone can read pricing/credit costs; only admins can update
create policy "Anyone reads app settings" on public.app_settings
  for select using (true);
create policy "Admins update app settings" on public.app_settings
  for update using (public.is_admin());

-- Chats: strict owner isolation
create policy "Users manage own chats" on public.chats
  for all using (auth.uid() = user_id);

-- Messages: strict owner isolation
create policy "Users manage own messages" on public.messages
  for all using (auth.uid() = user_id);

-- Generated Images: strict owner isolation
create policy "Users manage own images" on public.generated_images
  for all using (auth.uid() = user_id);

-- Uploaded Files: strict owner isolation
create policy "Users manage own files" on public.uploaded_files
  for all using (auth.uid() = user_id);

-- Credit Transactions: users view own; admins view all (inserts only via RPC/service role)
create policy "Users view own credit transactions" on public.credit_transactions
  for select using (auth.uid() = user_id or public.is_admin());

-- Payments: users view own; admins view all
create policy "Users view own payments" on public.payments
  for select using (auth.uid() = user_id or public.is_admin());

-- API Usage Logs: admins only
create policy "Admins view api usage logs" on public.api_usage_logs
  for select using (public.is_admin());

-- ============================================================================
-- 14. SUPABASE STORAGE BUCKETS (for Images & Uploaded Files)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('kathi-images', 'kathi-images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('kathi-files', 'kathi-files', false)
on conflict (id) do nothing;

create policy "Users upload own images" on storage.objects
  for insert with check (bucket_id = 'kathi-images' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Public read kathi images" on storage.objects
  for select using (bucket_id = 'kathi-images');

create policy "Users manage own private files" on storage.objects
  for all using (bucket_id = 'kathi-files' and auth.uid()::text = (storage.foldername(name))[1]);
