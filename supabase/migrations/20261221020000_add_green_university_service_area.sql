begin;

insert into public.zones (
  id,
  society_id,
  name_en,
  name_bn,
  zone_type,
  center_lat,
  center_lng,
  svg_grid_x,
  svg_grid_y,
  is_active
)
values (
  '23000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'Green University of Bangladesh',
  'গ্রিন ইউনিভার্সিটি অব বাংলাদেশ',
  'AREA',
  23.8295015,
  90.5663123,
  0,
  0,
  true
)
on conflict (society_id, name_en) do update set
  name_bn = excluded.name_bn,
  zone_type = excluded.zone_type,
  center_lat = excluded.center_lat,
  center_lng = excluded.center_lng,
  svg_grid_x = excluded.svg_grid_x,
  svg_grid_y = excluded.svg_grid_y,
  is_active = excluded.is_active;

insert into public.routes (
  society_id,
  origin_zone_id,
  destination_zone_id,
  fixed_fare_bdt,
  is_active
)
select
  zone.society_id,
  zone.id,
  zone.id,
  30,
  true
from public.zones as zone
where zone.society_id = '10000000-0000-4000-8000-000000000001'
  and zone.name_en = 'Green University of Bangladesh'
  and zone.zone_type = 'AREA'
  and zone.is_active = true
  and not exists (
    select 1
    from public.routes as existing
    where existing.society_id = zone.society_id
      and existing.origin_zone_id = zone.id
      and existing.destination_zone_id = zone.id
  );

update public.societies as previous_gub_community
set is_active = false
where previous_gub_community.id = '10000000-0000-4000-8000-000000000002'
  and not exists (
    select 1
    from public.profiles
    where society_id = previous_gub_community.id
  )
  and not exists (
    select 1
    from public.vehicles
    where society_id = previous_gub_community.id
  );

commit;
