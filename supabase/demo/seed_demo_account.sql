-- Seed the public read-only demo account, then lock it.
--
-- Order (see README "Public demo account"):
--   1. Apply supabase/migrations/20261218000000_read_only_demo_account.sql
--   2. Deploy the Edge Function (npm run deploy:functions)
--   3. Create the user through the app's sign-up endpoint:
--        curl -X POST https://<ref>.supabase.co/functions/v1/make-server-09284421/auth/signup \
--          -H "Content-Type: application/json" \
--          -d '{"name":"Demo","email":"demo@fitz.example","password":"fitz-demo-closet-2026"}'
--   4. Run this file in the SQL editor. It writes sample data while the user
--      is not yet flagged, then sets app_metadata.demo = true as the last step.
--      From then on the triggers refuse every write to its rows.
--
-- Images are existing files in this project's public Clothes bucket.

do $$
declare
  uid uuid;
  base text := 'https://aparlrlekvlgturuoxyl.supabase.co/storage/v1/object/public/Clothes/Clothes-select/';
  item record;
  jam_id uuid := gen_random_uuid();
begin
  select id into uid from auth.users where email = 'demo@fitz.example';
  if uid is null then
    raise exception 'Create demo@fitz.example through /auth/signup first';
  end if;
  if public.is_demo_user(uid) then
    raise exception 'Demo account is already locked; unlock it first to reseed';
  end if;

  delete from public.kv_store_09284421
  where key like 'wardrobe:' || uid || ':%' or key like 'jam-member:' || uid || ':%';

  for item in
    select * from (values
      ('Grey basic tee',            '',              'tops',    'Grey',      'All seasons',     'Women/Top-Select/Basic Short Tee - L _ Grey.jpg'),
      ('Box-cut pocket tee',        'Everlane',      'tops',    'Blue',      'Spring / Summer', 'Women/Top-Select/Everlane Box-Cut Tshirt, Essential Cotton _ Pocket, Imperial Blue, Size Small.jpg'),
      ('Striped knit sweater',      'Roberto Collina','tops',   'White',     'Autumn / Winter', 'Women/Top-Select/Roberto Collina striped sweater - White.jpg'),
      ('Striped poplin shirt',      '',              'tops',    'Blue',      'All seasons',     'Women/Top-Select/Zingj New Multi-Color Loose Casual Version Of Poplin Long-Sleeved Shirt Blue Stripes-M.jpg'),
      ('Plaid oversized shirt',     '',              'tops',    'Red',       'Autumn / Winter', 'Women/Top-Select/Retro Classic Plaid Design Women Baggy Shirt Turn-down Collar Long Sleeve Female Blouses Spring.jpg'),
      ('Oak henley',                'Saltaire',      'tops',    'Brown',     'All seasons',     'Men/Top-Select/Saltaire Henley _ Oak.jpg'),
      ('Black tailored trousers',   '',              'bottoms', 'Black',     'All seasons',     'Women/Bottom-Select/black pant.jpg'),
      ('Straight blue jeans',       '',              'bottoms', 'Blue',      'All seasons',     'Women/Bottom-Select/jeans under 750.jpg'),
      ('Wide-leg denim shorts',     'Kenzo',         'bottoms', 'Blue',      'Spring / Summer', 'Women/Bottom-Select/Kenzo wide-leg denim shorts - Blue.jpg'),
      ('Corduroy trousers',         '',              'bottoms', 'Brown',     'Autumn / Winter', 'Men/Bottom-Select/The Best Corduroy Pants Swaddle Your Legs in Pure Bliss.jpg'),
      ('Green chino shorts',        'Polo Ralph Lauren','bottoms','Green',   'Spring / Summer', 'Men/Bottom-Select/Polo Ralph Lauren Classic Chino Bermuda Shorts - Green.jpg')
    ) as t(name, brand, category, colour, season, path)
  loop
    declare
      id uuid := gen_random_uuid();
      url text := base || replace(replace(item.path, ' ', '%20'), ',', '%2C');
    begin
      insert into public.kv_store_09284421 (key, value) values (
        'wardrobe:' || uid || ':' || id,
        jsonb_build_object(
          'id', id, 'userId', uid, 'name', item.name, 'brand', item.brand,
          'category', item.category, 'colour', item.colour, 'season', item.season,
          'notes', '', 'price', 0, 'worn', 0,
          'img', url, 'image_url', url, 'createdAt', now()
        )
      );
    end;
  end loop;

  update public.kv_store_09284421
  set value = value || jsonb_build_object(
    'name', 'Demo',
    'undertone', 'Warm',
    'season', 'Autumn',
    'skinTone', 'Medium',
    'bodyShape', 'Rectangle',
    'palette', jsonb_build_array(
      jsonb_build_object('name', 'Olive', 'hex', '#708238'),
      jsonb_build_object('name', 'Camel', 'hex', '#C19A6B'),
      jsonb_build_object('name', 'Rust', 'hex', '#B7410E'),
      jsonb_build_object('name', 'Cream', 'hex', '#FFFDD0'),
      jsonb_build_object('name', 'Denim blue', 'hex', '#4F6D8F')
    ),
    'avoidColours', jsonb_build_array(
      jsonb_build_object('name', 'Icy pink', 'hex', '#F6D6E3'),
      jsonb_build_object('name', 'Neon green', 'hex', '#39FF14')
    ),
    'styleAdvice', 'Earthy, warm mid-tones flatter you most. Pair a light top with a darker bottom for easy contrast, and reach for denim and corduroy textures.',
    'updatedAt', now()
  )
  where key = 'profile:' || uid;

  insert into public.kv_store_09284421 (key, value) values (
    'jam:' || jam_id,
    jsonb_build_object(
      'id', jam_id, 'code', 'STYLE-2026',
      'eventName', 'Weekend brunch', 'date', 'Saturday 11am', 'location', 'Tiong Bahru',
      'prompt', 'Relaxed, warm tones, nothing too formal', 'vibe', 'Casual',
      'hostId', uid, 'hostName', 'Demo',
      'members', jsonb_build_array(jsonb_build_object(
        'userId', uid, 'name', 'Demo', 'avatar', null, 'items', 0, 'status', 'host')),
      'createdAt', now()
    )
  );
  insert into public.kv_store_09284421 (key, value)
  values ('jam-member:' || uid || ':' || jam_id, jsonb_build_object('jamId', jam_id, 'code', 'STYLE-2026'));

  -- Lock it: from here on, nothing can write the demo rows.
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"demo": true}'::jsonb
  where id = uid;
end $$;
