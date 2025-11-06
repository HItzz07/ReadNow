# SQL Commands to Fix RLS Policy Issue

Run these commands in your Supabase SQL Editor (Dashboard > SQL Editor):

## 1. First, check current policies:
```sql
SELECT * FROM pg_policies WHERE tablename = 'books';
```

## 2. Drop and recreate the books table policies:
```sql
-- Drop existing policies
DROP POLICY IF EXISTS "Users can view their own books" ON public.books;
DROP POLICY IF EXISTS "Users can insert their own books" ON public.books;
DROP POLICY IF EXISTS "Users can update their own books" ON public.books;
DROP POLICY IF EXISTS "Users can delete their own books" ON public.books;

-- Create new, more permissive policies
CREATE POLICY "Users can view their own books" ON public.books
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own books" ON public.books
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own books" ON public.books
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own books" ON public.books
  FOR DELETE USING (auth.uid() = user_id);
```

## 3. If the above doesn't work, temporarily disable RLS for testing:
```sql
-- TEMPORARILY disable RLS (for testing only)
ALTER TABLE public.books DISABLE ROW LEVEL SECURITY;
```

## 4. Re-enable RLS after confirming upload works:
```sql
-- Re-enable RLS after testing
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
```

## 5. Check storage policies as well:
```sql
-- Check storage policies
SELECT * FROM storage.policies WHERE bucket_id = 'books';
```

## 6. If storage policies are also problematic:
```sql
-- Drop existing storage policies
DROP POLICY IF EXISTS "Users can upload their own books" ON storage.objects;
DROP POLICY IF EXISTS "Users can view their own books" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own books" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own books" ON storage.objects;

-- Create new storage policies
CREATE POLICY "Users can upload their own books" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'books' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can view their own books" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'books' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can update their own books" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'books' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can delete their own books" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'books' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );
```