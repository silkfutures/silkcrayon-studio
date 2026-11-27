begin;

alter table public.bookings
 add column original_amount_pence integer,
 add column price_revision_id uuid;

alter table public.bookings drop constraint bookings_amount_paid_pence_check;
alter table public.bookings add constraint bookings_amount_paid_pence_check check (amount_paid_pence >= 0);

create unique index bookings_price_revision_id_key on public.bookings (price_revision_id) where price_revision_id is not null;
create unique index studio_payments_pending_revised_balance
 on public.studio_payments (booking_id) where status = 'pending' and payment_category = 'price_adjustment';

create function public.adjust_session_price(
 p_booking_id uuid, p_actor uuid, p_expected_updated_at timestamptz, p_price integer,
 p_reason text, p_revision uuid, p_balance_url text, p_expired_payments uuid[], p_notify boolean
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 b public.bookings;
 staff public.staff_profiles;
 gross integer;
begin
 select * into staff from public.staff_profiles where user_id = p_actor and active and role = 'owner';
 if not found then raise exception 'owner_required' using errcode = '42501'; end if;
 select * into strict b from public.bookings where id = p_booking_id for update;
 if b.updated_at is distinct from p_expected_updated_at then raise exception 'booking_changed' using errcode = '40001'; end if;
 if p_price is null or p_price < 0 or p_price > 99999999 or p_price = b.amount_pence
   or length(p_reason) > 500 or p_revision is null then
  raise exception 'invalid_price' using errcode = '22023';
 end if;

 -- All outstanding session Checkout Sessions must have been expired by Stripe.
 if exists (
  select 1 from public.studio_payments
  where booking_id = b.id and kind = 'session' and status = 'pending'
    and payment_category is distinct from 'extra_time' and payment_category is distinct from 'deposit'
    and not (id = any(coalesce(p_expired_payments, '{}'::uuid[])))
 ) then raise exception 'checkout_changed' using errcode = '40001'; end if;

 update public.studio_payments set status = 'expired', updated_at = now()
 where booking_id = b.id and status = 'pending' and id = any(p_expired_payments)
  and payment_category is distinct from 'extra_time' and payment_category is distinct from 'deposit';

 gross := coalesce(nullif(b.amount_paid_pence, 0), case when b.payment_status in ('paid','refunded','part_refunded') then b.amount_pence else 0 end);
 insert into public.booking_events (booking_id, customer_id, event_type, note, actor_user_id, actor_name, actor_role, snapshot)
 values (b.id, b.customer_id, 'session_price_adjusted', nullif(trim(p_reason), ''), staff.user_id, staff.full_name, staff.role,
  jsonb_build_object('previous_amount_pence', b.amount_pence, 'revised_amount_pence', p_price,
   'amount_paid_pence', gross, 'refunded_amount_pence', coalesce(b.refunded_amount_pence, 0),
   'revision_id', p_revision, 'notification_requested', p_notify));

 update public.bookings set
  original_amount_pence = coalesce(b.original_amount_pence, b.amount_pence),
  amount_pence = p_price,
  amount_paid_pence = gross,
  price_revision_id = p_revision,
  balance_payment_url = p_balance_url,
  balance_payment_provider = case when p_balance_url is not null then 'stripe' end,
  updated_at = now()
 where id = b.id returning * into b;
 return to_jsonb(b);
end;
$$;

-- Serialise new legacy payment links against a price adjustment.
create function public.guard_session_payment_request()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare revised uuid;
begin
 if new.booking_id is not null and new.kind = 'session' and new.status = 'pending'
  and new.payment_category is distinct from 'extra_time' and new.payment_category is distinct from 'price_adjustment' then
  select price_revision_id into revised from public.bookings where id = new.booking_id for update;
  if revised is not null then raise exception 'use_revised_balance_link' using errcode = '40001'; end if;
 end if;
 return new;
end;
$$;
create trigger guard_session_payment_request before insert on public.studio_payments
 for each row execute function public.guard_session_payment_request();
revoke all on function public.guard_session_payment_request() from public, anon, authenticated;

create function public.reserve_revised_session_balance(p_revision uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 b public.bookings;
 p public.studio_payments;
 due integer;
begin
 select * into b from public.bookings where price_revision_id = p_revision for update;
 if not found or b.balance_payment_provider is distinct from 'stripe' or b.project_id is not null
  or b.payment_method = 'credits' or b.status in ('cancelled','no_show') or b.payment_status = 'refunded'
  or (b.status = 'pending' and b.hold_expires_at is not null and b.hold_expires_at <= now())
  or exists (select 1 from public.invoices where id=b.invoice_id and status in ('draft','sent')) then return null; end if;
 due := b.amount_pence - greatest(0, coalesce(b.amount_paid_pence, 0) - coalesce(b.refunded_amount_pence, 0));
 if due < 30 then return null; end if;
 select * into p from public.studio_payments where booking_id = b.id and status = 'pending' and payment_category = 'price_adjustment';
 if found then
  if p.amount_pence = due then return to_jsonb(p); end if;
  return null;
 end if;

 insert into public.studio_payments (booking_id, customer_id, kind, description, amount_pence, list_amount_pence,
  hours_credit, status, payment_category, payment_method)
 values (b.id, b.customer_id, 'session', 'Revised session balance · ' || b.service_name || ' · ' || b.booking_date,
  due, due, 0, 'pending', 'price_adjustment', 'stripe') returning * into p;
 return to_jsonb(p);
end;
$$;

create function public.record_revised_session_balance(
 p_payment uuid, p_checkout text, p_intent text, p_amount integer, p_invoice jsonb
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
 b public.bookings;
 p public.studio_payments;
 gross integer;
begin
 select * into strict p from public.studio_payments where id = p_payment;
 select * into strict b from public.bookings where id = p.booking_id for update;
 select * into strict p from public.studio_payments where id = p_payment for update;
 if p.payment_category is distinct from 'price_adjustment' or p.stripe_checkout_session_id is distinct from p_checkout
  or p_amount is distinct from p.amount_pence or p_intent is null then
  raise exception 'invalid_balance_payment' using errcode = '22023';
 end if;
 if p.paid_at is not null then return false; end if;

 update public.studio_payments set status = 'paid', paid_at = now(), updated_at = now(),
  stripe_payment_intent_id = p_intent, stripe_invoice_id = p_invoice->>'stripe_invoice_id',
  stripe_invoice_url = p_invoice->>'stripe_invoice_url', stripe_invoice_number = p_invoice->>'stripe_invoice_number',
  stripe_invoice_pdf = p_invoice->>'stripe_invoice_pdf'
 where id = p.id;
 gross := coalesce(b.amount_paid_pence, 0) + p_amount;
 update public.bookings set amount_paid_pence = gross, paid_at = case when coalesce(b.amount_paid_pence, 0) = 0 then coalesce(b.paid_at, now()) else b.paid_at end, updated_at = now(),
  payment_status = case when payment_status in ('refunded','part_refunded') then 'part_refunded'
   when gross - coalesce(refunded_amount_pence, 0) >= amount_pence then 'paid' else payment_status end,
  status = case when status = 'pending' then 'confirmed' else status end,
  hold_expires_at = case when status = 'pending' then null else hold_expires_at end,
  balance_reminder_sent_at = case when gross - coalesce(refunded_amount_pence, 0) >= amount_pence then now() else balance_reminder_sent_at end
 where id = b.id;
 return true;
end;
$$;

create function public.record_manual_revised_balance(
 p_booking_id uuid, p_actor uuid, p_expected_updated_at timestamptz, p_method text, p_expired_payment uuid
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 b public.bookings;
 staff public.staff_profiles;
 due integer;
begin
 select * into staff from public.staff_profiles where user_id = p_actor and active and role = 'owner';
 if not found then raise exception 'owner_required' using errcode = '42501'; end if;
 if p_method is null or p_method not in ('bank_transfer','cash','other') then raise exception 'invalid_method' using errcode = '22023'; end if;
 select * into strict b from public.bookings where id = p_booking_id for update;
 if b.updated_at is distinct from p_expected_updated_at or exists (
  select 1 from public.studio_payments where booking_id=b.id and status='pending' and payment_category='price_adjustment'
    and (id is distinct from p_expired_payment or stripe_checkout_session_id is null)
 ) then raise exception 'booking_changed' using errcode = '40001'; end if;
 due := b.amount_pence - greatest(0, coalesce(b.amount_paid_pence,0) - coalesce(b.refunded_amount_pence,0));
 if b.price_revision_id is null or b.project_id is not null or b.payment_method='credits'
  or b.status in ('cancelled','no_show') or b.payment_status='refunded' or due <= 0
  or exists (select 1 from public.invoices where id=b.invoice_id and status in ('draft','sent')) then
  raise exception 'no_payable_balance' using errcode = '22023';
 end if;
 update public.studio_payments set status='expired',updated_at=now()
 where booking_id=b.id and id=p_expired_payment and status='pending' and payment_category='price_adjustment';
 insert into public.studio_payments (booking_id,customer_id,created_by_user_id,created_by_name,kind,description,
  amount_pence,list_amount_pence,hours_credit,status,paid_at,payment_category,payment_method)
 values (b.id,b.customer_id,staff.user_id,staff.full_name,'session','Revised session balance · '||b.service_name||' · '||b.booking_date,
  due,due,0,'paid',now(),'price_adjustment',p_method);
 insert into public.booking_events (booking_id,customer_id,event_type,reason_code,actor_user_id,actor_name,actor_role,snapshot)
 values (b.id,b.customer_id,'payment_marked_paid',p_method,staff.user_id,staff.full_name,staff.role,jsonb_build_object('amount_pence',due));
 update public.bookings set amount_paid_pence=coalesce(b.amount_paid_pence,0)+due,
  paid_at=case when coalesce(b.amount_paid_pence,0)=0 then coalesce(b.paid_at,now()) else b.paid_at end,
  payment_status=case when b.payment_status='part_refunded' then 'part_refunded' else 'paid' end,
  balance_reminder_sent_at=now(),updated_at=now()
 where id=b.id returning * into b;
 return to_jsonb(b);
end;
$$;
revoke all on function public.record_manual_revised_balance(uuid, uuid, timestamptz, text, uuid) from public, anon, authenticated;
grant execute on function public.record_manual_revised_balance(uuid, uuid, timestamptz, text, uuid) to service_role;

revoke all on function public.adjust_session_price(uuid, uuid, timestamptz, integer, text, uuid, text, uuid[], boolean) from public, anon, authenticated;
revoke all on function public.reserve_revised_session_balance(uuid) from public, anon, authenticated;
revoke all on function public.record_revised_session_balance(uuid, text, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.adjust_session_price(uuid, uuid, timestamptz, integer, text, uuid, text, uuid[], boolean) to service_role;
grant execute on function public.reserve_revised_session_balance(uuid) to service_role;
grant execute on function public.record_revised_session_balance(uuid, text, text, integer, jsonb) to service_role;
create or replace function public.apply_booking_refund(
  p_booking_id uuid,
  p_stripe_refund_id text,
  p_amount_pence integer
) returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  b public.bookings%rowtype;
  v_total integer;
  v_full boolean;
  v_received integer;
begin
  if p_amount_pence is null or p_amount_pence < 1 then raise exception 'invalid_refund_amount'; end if;

  select * into b from public.bookings where id=p_booking_id for update;
  if not found then raise exception 'booking_not_found'; end if;

  -- A Stripe refund already recorded is a successful idempotent retry.
  if exists(select 1 from public.refund_operations where stripe_refund_id=p_stripe_refund_id) then
    return jsonb_build_object('ok',true,'duplicate',true,'refunded_amount_pence',coalesce(b.refunded_amount_pence,0));
  end if;

  v_received:=case when b.price_revision_id is null then b.amount_pence else b.amount_paid_pence end;
  if coalesce(b.refunded_amount_pence,0)+p_amount_pence > coalesce(v_received,0) then
    raise exception 'refund_exceeds_remaining';
  end if;

  insert into public.refund_operations(booking_id,stripe_refund_id,amount_pence)
  values(p_booking_id,p_stripe_refund_id,p_amount_pence);

  v_total:=coalesce(b.refunded_amount_pence,0)+p_amount_pence;
  v_full:=v_total>=coalesce(v_received,0);

  update public.bookings set
    stripe_refund_id=p_stripe_refund_id,
    refunded_amount_pence=v_total,
    refunded_at=now(),
    payment_status=case when v_full then 'refunded' else 'part_refunded' end,
    status=case when v_full then 'cancelled' else status end,
    updated_at=now()
  where id=p_booking_id;

  return jsonb_build_object('ok',true,'duplicate',false,'refunded_amount_pence',v_total,'full',v_full);
end;
$$;

commit;
