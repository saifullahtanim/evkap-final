create or replace function public.require_single_service_area_trip()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.pickup_zone_id <> new.dropoff_zone_id then
    raise exception 'Pickup and destination must stay within the same selected service area';
  end if;
  return new;
end
$$;

create trigger require_single_service_area_ride_before_insert
before insert on public.rides
for each row execute function public.require_single_service_area_trip();

create trigger require_single_service_area_schedule_before_insert
before insert on public.recurring_schedules
for each row execute function public.require_single_service_area_trip();

create trigger require_single_service_area_schedule_before_update
before update of pickup_zone_id, dropoff_zone_id on public.recurring_schedules
for each row execute function public.require_single_service_area_trip();

create or replace function public.require_driver_in_ride_service_area()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_vehicle public.vehicles;
begin
  if new.status = 'ACCEPTED'
     and (new.driver_id is distinct from old.driver_id or new.vehicle_id is distinct from old.vehicle_id) then
    if new.pickup_zone_id <> new.dropoff_zone_id then
      raise exception 'A ride must stay within one selected service area';
    end if;

    select vehicle.* into assigned_vehicle
    from public.vehicles as vehicle
    where vehicle.id = new.vehicle_id
      and vehicle.society_id = new.society_id
      and vehicle.assigned_driver_id = new.driver_id;

    if assigned_vehicle.id is null
       or assigned_vehicle.duty_zone_id is distinct from new.pickup_zone_id then
      raise exception 'Drivers can only accept rides in their selected service area';
    end if;
  end if;
  return new;
end
$$;

create trigger require_driver_in_ride_service_area_before_update
before update of driver_id, vehicle_id, status on public.rides
for each row execute function public.require_driver_in_ride_service_area();
