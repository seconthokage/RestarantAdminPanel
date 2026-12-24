-- Development data only: two restaurants with menus, tables and a promotion. No accounts and no orders. Safe to run twice.
do $$
declare r record; rid uuid; cid uuid; c text; pro uuid := (select id from public.subscription_plans where code = 'pro');
begin
  for r in select * from (values
    ('Bella Restaurant', 'bella-restaurant', 'Italyan', '#2F855A', 'Andijon, Mustaqillik koʻchasi 90', '+998901112233'),
    ('Tandir House', 'tandir-house', 'Milliy', '#B7791F', 'Toshkent, Amir Temur koʻchasi 12', '+998901112244')) v (name, slug, category, color, address, phone)
  loop
    continue when exists (select 1 from public.restaurants where slug = r.slug);
    insert into public.restaurants (name, slug, category, primary_color, address, phone, description, plan_id, cover_image_url)
      values (r.name, r.slug, r.category, r.color, r.address, r.phone, r.name || ' taomlari', pro,
        '/food/covers/' || case r.slug when 'bella-restaurant' then 'italyan' else 'milliy' end || '.webp') returning id into rid;
    insert into public.subscriptions (restaurant_id, plan_id, current_period_end) values (rid, pro, now() + interval '30 days');
    foreach c in array array['Milliy taomlar', 'Fast food', 'Ichimliklar'] loop
      insert into public.categories (restaurant_id, name, sort_order) values (rid, c, array_position(array['Milliy taomlar', 'Fast food', 'Ichimliklar'], c)) returning id into cid;
      insert into public.products (restaurant_id, category_id, name, description, price, is_popular, image_url)
        select rid, cid, p.name, p.description, p.price, p.popular, '/food/dishes/' || p.file || '.webp' from (values
          ('Milliy taomlar', 'Osh', 'Mol goʻshti, sabzi, zira', 42000, true, 'palov'), ('Milliy taomlar', 'Manti', 'Besh dona, qatiq bilan', 35000, false, 'manti'),
          ('Fast food', 'Burger klassik', 'Mol goʻshti kotleti, pishloq, sabzavotlar', 39000, true, 'burger'), ('Fast food', 'Lavash', 'Tovuq goʻshti, maxsus sous', 32000, false, 'lavash-tovuqli'),
          ('Ichimliklar', 'Koʻk choy', 'Limon bilan', 8000, false, 'kok-choy'), ('Ichimliklar', 'Limonad', 'Uy limonadi, 0.5 l', 18000, false, 'limonad')) p (cat, name, description, price, popular, file) where p.cat = c;
    end loop;
    insert into public.tables (restaurant_id, name, capacity) select rid, 'Stol ' || n, 2 + (n % 3) * 2 from generate_series(1, 6) n;
    insert into public.promotions (restaurant_id, title, description, discount_percent, min_order, order_type) values (rid, 'Zalda 10% chegirma', 'Zaldagi buyurtmalar uchun', 10, 100000, 'dine_in');
  end loop;
end $$;
