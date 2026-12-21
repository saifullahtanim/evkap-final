begin;

update public.zones
set
  name_en = 'Green University of Bangladesh',
  name_bn = 'গ্রিন ইউনিভার্সিটি অব বাংলাদেশ',
  zone_type = 'AREA',
  center_lat = 23.8295015,
  center_lng = 90.5663123,
  svg_grid_x = 0,
  svg_grid_y = 0,
  is_active = true
where id = '22000000-0000-4000-8000-000000000001'
  and society_id = '10000000-0000-4000-8000-000000000002';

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
  '22000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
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
values
  (
    '22000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000002',
    'Academic Building',
    'একাডেমিক ভবন',
    'SIMULATION_STOP',
    23.8295015,
    90.5663123,
    0,
    1,
    true
  ),
  (
    '22000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000002',
    'Green University Cafeteria',
    'গ্রিন ইউনিভার্সিটি ক্যাফেটেরিয়া',
    'SIMULATION_STOP',
    23.8282628,
    90.5656024,
    1,
    1,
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

commit;
