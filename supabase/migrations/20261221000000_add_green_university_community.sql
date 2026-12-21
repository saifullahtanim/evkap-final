begin;

insert into public.societies (
  id,
  name,
  tenant_type,
  zone_color_code,
  center_lat,
  center_lng,
  svg_layout_config,
  is_active
)
values (
  '10000000-0000-4000-8000-000000000002',
  'Green University of Bangladesh',
  'CAMPUS',
  'GREEN',
  23.8295015,
  90.5663123,
  '{"columns": 2, "rows": 1, "layout": "gub-campus-demo-v1"}'::jsonb,
  true
)
on conflict (id) do update set
  name = excluded.name,
  tenant_type = excluded.tenant_type,
  zone_color_code = excluded.zone_color_code,
  center_lat = excluded.center_lat,
  center_lng = excluded.center_lng,
  svg_layout_config = excluded.svg_layout_config,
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
    '22000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
    'Academic Building',
    'একাডেমিক ভবন',
    'AREA',
    23.8295015,
    90.5663123,
    0,
    0,
    true
  ),
  (
    '22000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000002',
    'Green University Cafeteria',
    'গ্রিন ইউনিভার্সিটি ক্যাফেটেরিয়া',
    'AREA',
    23.8282628,
    90.5656024,
    1,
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

commit;
