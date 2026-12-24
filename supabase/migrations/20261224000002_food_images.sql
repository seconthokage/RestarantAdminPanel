-- Dish photos and covers that ship with the app (public/food/...) may be stored next to bucket paths. External URLs stay rejected.
-- Then the development restaurants (bella-restaurant, tandir-house) get their photos. Safe to paste once or twice; absent rows are skipped.

-- The old checks have generated names (restaurants_check, products_check, ...), so find them by the column they test.
do $$
declare c record;
begin
  for c in select conrelid::regclass as tbl, conname from pg_constraint
    where contype = 'c' and conrelid in ('public.restaurants'::regclass, 'public.products'::regclass)
      and pg_get_constraintdef(oid) ~ '(logo_url|cover_image_url|image_url)'
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

alter table public.restaurants
  add constraint restaurants_logo_url_check check (logo_url ~ ('^restaurants/' || id || '/logo\.webp(\?v=\d+)?$') or logo_url ~ '^/food/(dishes|covers)/[a-z0-9-]+\.webp$'),
  add constraint restaurants_cover_image_url_check check (cover_image_url ~ ('^restaurants/' || id || '/cover\.webp(\?v=\d+)?$') or cover_image_url ~ '^/food/(dishes|covers)/[a-z0-9-]+\.webp$');
alter table public.products
  add constraint products_image_url_check check (image_url ~ ('^restaurants/' || restaurant_id || '/products/[a-z0-9-]{8,64}\.webp(\?v=\d+)?$') or image_url ~ '^/food/(dishes|covers)/[a-z0-9-]+\.webp$');

-- Only fill empty fields: an uploaded photo is never overwritten.
update public.products p set image_url = '/food/dishes/' || v.file || '.webp'
  from public.restaurants r, (values
    ('Osh', 'palov'), ('Manti', 'manti'), ('Burger klassik', 'burger'), ('Lavash', 'lavash-tovuqli'), ('Koʻk choy', 'kok-choy'), ('Limonad', 'limonad')) v (name, file)
  where p.restaurant_id = r.id and r.slug in ('bella-restaurant', 'tandir-house') and p.name = v.name and p.image_url is null;

update public.restaurants r set cover_image_url = '/food/covers/' || v.file || '.webp'
  from (values ('bella-restaurant', 'italyan'), ('tandir-house', 'milliy')) v (slug, file)
  where r.slug = v.slug and r.cover_image_url is null;
