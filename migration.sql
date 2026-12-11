begin;

alter table public.rj_issued_equipment
  add column if not exists barcode_value text not null default '';

create unique index if not exists rj_issued_equipment_department_barcode_unique
  on public.rj_issued_equipment(department_id, lower(btrim(barcode_value)))
  where barcode_value is not null and btrim(barcode_value)<>'';

create or replace function public.rj_electronics_save(d uuid,e uuid,items jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare j jsonb; x public.rj_issued_equipment%rowtype; n public.rj_issued_equipment%rowtype; cnt integer:=0; saved uuid;
begin
 if not public.rj_electronics_manage(d) then raise exception 'Not authorized'; end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 250 or (e is not null and jsonb_array_length(items)<>1) then raise exception 'Expected 1–250 items'; end if;
 perform pg_advisory_xact_lock(hashtext('rj-electronics:'||d::text));
 for j in select value from jsonb_array_elements(items) loop
  if e is not null then
   select * into x from public.rj_issued_equipment where id=e and department_id=d and public.rj_electronics_category(category) for update;
   if not found then raise exception 'Equipment unavailable'; end if;
  else
   x:=null;
  end if;
  n:=jsonb_populate_record(x,j);
  if not coalesce(public.rj_electronics_category(n.category),false) or coalesce(length(trim(n.item)),0) not between 1 and 150 then raise exception 'Valid equipment name and category required'; end if;
  if exists(
    select 1
    from public.rj_issued_equipment a
    where a.department_id=d
      and a.id is distinct from e
      and (
        (nullif(trim(n.asset_number),'') is not null and lower(trim(a.asset_number))=lower(trim(n.asset_number)))
        or (nullif(trim(n.serial_number),'') is not null and lower(trim(a.serial_number))=lower(trim(n.serial_number)) and lower(trim(a.manufacturer))=lower(trim(coalesce(n.manufacturer,''))))
        or (nullif(trim(n.barcode_value),'') is not null and lower(trim(a.barcode_value))=lower(trim(n.barcode_value)))
      )
  ) then raise exception 'Duplicate equipment number, barcode, or manufacturer/serial: %',n.item; end if;
  if e is null then
   insert into public.rj_issued_equipment(
     department_id,item,category,asset_number,barcode_value,manufacturer,model,serial_number,location,service_section,condition,
     purchased_on,replacement_on,replacement_cost,inspection_due,notes,electronic_id,programmed_on,firmware,battery_condition,
     battery_replace_on,warranty_until,verified_on
   )
   values(
     d,trim(n.item),n.category,coalesce(n.asset_number,''),coalesce(n.barcode_value,''),coalesce(n.manufacturer,''),coalesce(n.model,''),
     coalesce(n.serial_number,''),coalesce(n.location,''),coalesce(n.service_section,'unclassified'),coalesce(n.condition,'Unknown'),
     n.purchased_on,n.replacement_on,n.replacement_cost,n.inspection_due,coalesce(n.notes,''),coalesce(n.electronic_id,''),
     n.programmed_on,coalesce(n.firmware,''),coalesce(n.battery_condition,''),n.battery_replace_on,n.warranty_until,n.verified_on
   ) returning id into saved;
  else
   update public.rj_issued_equipment
      set item=trim(n.item),category=n.category,asset_number=n.asset_number,barcode_value=coalesce(n.barcode_value,''),manufacturer=n.manufacturer,
          model=n.model,serial_number=n.serial_number,location=n.location,service_section=n.service_section,condition=n.condition,
          purchased_on=n.purchased_on,replacement_on=n.replacement_on,replacement_cost=n.replacement_cost,inspection_due=n.inspection_due,
          notes=n.notes,electronic_id=n.electronic_id,programmed_on=n.programmed_on,firmware=n.firmware,
          battery_condition=n.battery_condition,battery_replace_on=n.battery_replace_on,warranty_until=n.warranty_until,
          verified_on=n.verified_on
    where id=e;
   saved:=e;
  end if;
  insert into public.rj_electronics_history(equipment_id,department_id,actor,action,detail)
  values(saved,d,auth.uid(),case when e is null then 'Added' else 'Updated' end,
    jsonb_build_object('item',n.item,'category',n.category,'condition',n.condition,'barcode_value',coalesce(n.barcode_value,'')));
  cnt:=cnt+1;
 end loop;
 return cnt;
end $$;

commit;
