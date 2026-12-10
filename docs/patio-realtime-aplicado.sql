-- Aplicado no Supabase oficial pela migration add_patio_inventory_realtime_signal.
-- Registro para auditoria; não reaplicar.

create table public.yard_stock_changes (id integer primary key check (id=1), changed_at timestamptz not null default now());
revoke all on public.yard_stock_changes from public, anon, authenticated;
grant select on public.yard_stock_changes to authenticated;
insert into public.yard_stock_changes(id) values (1);
alter table public.yard_stock_changes enable row level security;
create policy yard_signal_read on public.yard_stock_changes for select to authenticated
using ((select private.is_patio_account()) and (select private.is_active(auth.uid())));
create function private.emit_yard_stock_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.yard_stock_changes set changed_at=clock_timestamp() where id=1;
  return null;
end;
$$;
revoke all on function private.emit_yard_stock_change() from public, anon, authenticated;
create trigger yard_signal_inventory after insert or update or delete on public.inventory_items for each statement execute function private.emit_yard_stock_change();
create trigger yard_signal_truck_ins_del after insert or delete on public.trucks for each statement execute function private.emit_yard_stock_change();
create trigger yard_signal_truck_update after update of plate, brand, model, status on public.trucks for each statement execute function private.emit_yard_stock_change();
alter publication supabase_realtime add table public.yard_stock_changes;
