const id = (n) => 'a0000000-0000-4000-8000-'+String(n).padStart(12,'0');
const model=id(1),draft=id(2),file=id(3),image=id(4),product=id(5),cat=id(6),image2=id(7);
const hash='a'.repeat(64);
export async function legacyFixture(db) {
  // Isolated approximation of the supported legacy schema, including old NOT NULL
  // columns and the ERP status CHECK which previously broke public checkout.
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT auth.jwt()->>'email'='marcos.patricio1998@gmail.com' $$;
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE POLICY legacy_open_storage ON storage.objects FOR ALL USING(true) WITH CHECK(true);
    GRANT USAGE ON SCHEMA public,auth,storage TO anon,authenticated,service_role;
    GRANT ALL ON storage.objects TO anon,authenticated,service_role;
    CREATE TABLE public.categories(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text,active boolean DEFAULT true);
    CREATE TABLE public.products(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text,active boolean DEFAULT true,price numeric);
    CREATE TABLE public.customers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,email text);
    CREATE TABLE public.sales(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),customer_id uuid REFERENCES public.customers(id),
      product_id uuid REFERENCES public.products(id),product_name text NOT NULL,total_price numeric NOT NULL,
      sale_status text CHECK(sale_status IN('draft','quoted','awaiting_payment','paid','in_production','shipped','completed','cancelled')));
    CREATE TABLE public.store_settings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),store_name text,pickup_address text);
    INSERT INTO public.store_settings(store_name,pickup_address) VALUES('Real store','Original address');
    CREATE TABLE public.model3d_categories(id uuid PRIMARY KEY,name text,slug text UNIQUE);
    CREATE TABLE public.model3d_models(id uuid PRIMARY KEY,name text,slug text UNIQUE,description text,status text,
      category_id uuid,material text,nozzle text,layer_height text,supports text,print_notes text,author text,credits text,
      license text,license_url text,download_count bigint,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
    CREATE TABLE public.model3d_files(id uuid PRIMARY KEY,model_id uuid,path text,name text,format text,size_bytes bigint,position integer);
    CREATE TABLE public.model3d_images(id uuid PRIMARY KEY,model_id uuid,path text,name text,size_bytes bigint,position integer);
    CREATE TABLE public.model3d_download_events(id bigint PRIMARY KEY,model_id uuid,file_id uuid,file_key uuid,
      visitor_hash text,day date,created_at timestamptz DEFAULT now());
    INSERT INTO public.model3d_categories VALUES('${cat}','Real category','real-category');
    INSERT INTO public.model3d_models(id,name,slug,description,status,category_id,material,nozzle,layer_height,supports,
      print_notes,author,credits,license,license_url,download_count) VALUES
      ('${model}','Real model','real-model','A real description','published','${cat}','PETG','0.4 mm','0.2 mm','No',
       'Original instructions','Original author','Original credits','CC BY 4.0','https://creativecommons.org/licenses/by/4.0/',1),
      ('${draft}','Private draft','private-draft','Draft description','draft',null,'','','','','','','','','',0);
    INSERT INTO public.model3d_files VALUES('${file}','${model}','${model}/${file}.stl','Real.stl','stl',100,0);
    INSERT INTO public.model3d_images VALUES('${image}','${model}','${model}/${image}.jpg','Cover.jpg',90,0),
      ('${image2}','${model}','${model}/${image2}.jpg','Second.jpg',80,1);
    INSERT INTO public.model3d_download_events(id,model_id,file_id,file_key,visitor_hash,day)
      VALUES(1,'${model}','${file}','${file}','${hash}',(now() AT TIME ZONE 'UTC')::date);
    INSERT INTO storage.buckets VALUES('images','images',true,null,null),('unrelated','unrelated',true,null,null);
    INSERT INTO storage.objects(bucket_id,name) VALUES('unrelated','untouched.jpg'),('digital-files','secret.stl'),('studio-images','draft.jpg');
  `);
}

