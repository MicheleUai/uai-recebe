-- Initial schema only. Financial mutations remain denied to API roles until
-- transactional RPCs implement RN-02/RN-04/RN-05/RN-09/RN-10.
begin;

-- Unscaled NUMERIC rejects fractional cents instead of rounding them on assignment.
-- The bound preserves exact conversion to JavaScript safe integers.
create domain public.cents as numeric
  check (value >= 0 and value <= 9007199254740991 and value = trunc(value));

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  price_cents public.cents not null check (price_cents > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  customer_id uuid not null,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 200),
  customer_phone text not null check (customer_phone ~ '^\+[1-9][0-9]{7,14}$'),
  kind text not null check (kind in ('cash', 'installment')),
  total_cents public.cents not null check (total_cents > 0),
  down_payment_cents public.cents not null default 0,
  sold_on date not null default (now() at time zone 'America/Sao_Paulo')::date,
  created_at timestamptz not null default now(),
  unique (owner_id, id),
  foreign key (owner_id, customer_id) references public.customers(owner_id, id) on delete restrict,
  check ((kind = 'cash' and down_payment_cents = 0)
      or (kind = 'installment' and down_payment_cents < total_cents)),
  check (sold_on between date '0001-01-01' and date '9999-12-31')
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  sale_id uuid not null,
  product_id uuid not null,
  product_name text not null check (char_length(btrim(product_name)) between 1 and 200),
  quantity numeric not null check (quantity > 0 and quantity <= 2147483647 and quantity = trunc(quantity)),
  unit_price_cents public.cents not null check (unit_price_cents > 0),
  unique (owner_id, id),
  foreign key (owner_id, sale_id) references public.sales(owner_id, id) on delete restrict,
  foreign key (owner_id, product_id) references public.products(owner_id, id) on delete restrict,
  check (quantity * unit_price_cents <= 9007199254740991)
);

create table public.installments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  sale_id uuid not null,
  number integer not null check (number > 0),
  original_amount_cents public.cents not null check (original_amount_cents > 0),
  amount_cents public.cents not null check (amount_cents > 0),
  original_due_on date not null check (original_due_on between date '0001-01-01' and date '9999-12-31'),
  due_on date not null check (due_on between date '0001-01-01' and date '9999-12-31'),
  unique (owner_id, id),
  unique (owner_id, sale_id, id),
  unique (owner_id, sale_id, number),
  foreign key (owner_id, sale_id) references public.sales(owner_id, id) on delete restrict
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  sale_id uuid not null,
  installment_id uuid,
  kind text not null check (kind in ('cash', 'down_payment', 'installment')),
  amount_cents public.cents not null check (amount_cents > 0),
  paid_on date not null check (paid_on between date '0001-01-01' and date '9999-12-31'),
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (owner_id, id),
  unique (owner_id, idempotency_key),
  foreign key (owner_id, sale_id) references public.sales(owner_id, id) on delete restrict,
  foreign key (owner_id, sale_id, installment_id) references public.installments(owner_id, sale_id, id) on delete restrict,
  check ((kind = 'installment' and installment_id is not null)
      or (kind in ('cash', 'down_payment') and installment_id is null))
);
create unique index payments_one_initial_receipt on public.payments(owner_id, sale_id, kind)
  where kind in ('cash', 'down_payment');

create table public.financial_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  sale_id uuid not null,
  actor_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  event_type text not null check (event_type in ('sale_confirmed', 'installments_changed', 'payment_recorded')),
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now(),
  unique (owner_id, id),
  foreign key (owner_id, sale_id) references public.sales(owner_id, id) on delete restrict,
  check (actor_id = owner_id)
);

create index customers_active on public.customers(owner_id, active);
create index products_active on public.products(owner_id, active);
create index sales_customer_date on public.sales(owner_id, customer_id, sold_on);
create index sales_period on public.sales(owner_id, sold_on);
create index sale_items_sale on public.sale_items(owner_id, sale_id);
create index sale_items_product on public.sale_items(owner_id, product_id);
create index installments_due on public.installments(owner_id, due_on);
create index payments_installment on public.payments(owner_id, sale_id, installment_id);
create index payments_period on public.payments(owner_id, paid_on);
create index financial_events_sale on public.financial_events(owner_id, sale_id, created_at);

-- Explicit grants override Supabase default privileges for newly created tables.
-- No DELETE, TRUNCATE, REFERENCES or financial write access for API roles.
do $policies$
declare
  table_name text;
begin
  foreach table_name in array array['customers', 'products', 'sales', 'sale_items', 'installments', 'payments', 'financial_events']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select on public.%I to authenticated', table_name);
    execute format('create policy owner_read on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', table_name);
  end loop;
  foreach table_name in array array['customers', 'products']
  loop
    execute format('create policy owner_insert on public.%I for insert to authenticated with check ((select auth.uid()) = owner_id)', table_name);
    execute format('create policy owner_update on public.%I for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)', table_name);
  end loop;
end
$policies$;

grant usage on schema public to authenticated;
grant insert (name, phone, active), update (name, phone, active) on public.customers to authenticated;
grant insert (name, price_cents, active), update (name, price_cents, active) on public.products to authenticated;

comment on domain public.cents is 'Exact integer cents in the JavaScript safe range; no decimal rounding.';
comment on table public.sales is 'Confirmed financial snapshots. API writes intentionally denied until transactional RPCs exist.';
comment on table public.payments is 'Append-only receipts via future transactional RPC. Unique idempotency key alone does not validate concurrent balance.';
commit;
