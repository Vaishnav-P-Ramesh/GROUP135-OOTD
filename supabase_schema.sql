-- ============================================================
-- OOTD Virtual Try-On — Supabase PostgreSQL Schema
-- Run this script in your Supabase SQL Editor:
-- Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================

-- 1. Create Profiles table (automatically linked to Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  name TEXT,
  email TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security (RLS) on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Profiles security policies
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT 
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE 
  USING (auth.uid() = id);

-- 2. Create Saved Looks (Wardrobe) Table
CREATE TABLE IF NOT EXISTS public.saved_looks (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  category TEXT DEFAULT 'tops',
  image_data TEXT NOT NULL,
  score TEXT,
  critique TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on saved_looks
ALTER TABLE public.saved_looks ENABLE ROW LEVEL SECURITY;

-- Saved looks security policies (Users can only see and manage their own looks)
DROP POLICY IF EXISTS "Users can view own saved looks" ON public.saved_looks;
CREATE POLICY "Users can view own saved looks"
  ON public.saved_looks FOR SELECT 
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own saved looks" ON public.saved_looks;
CREATE POLICY "Users can insert own saved looks"
  ON public.saved_looks FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own saved looks" ON public.saved_looks;
CREATE POLICY "Users can delete own saved looks"
  ON public.saved_looks FOR DELETE 
  USING (auth.uid() = user_id);

-- 3. Automatic Trigger to create a profile entry whenever a new user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.email
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE public.saved_looks ADD COLUMN IF NOT EXISTS product_url TEXT;
