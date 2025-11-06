-- Drop existing storage policies
DROP POLICY IF EXISTS "Users can upload their own books" ON storage.objects;
DROP POLICY IF EXISTS "Users can view their own books" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own books" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own books" ON storage.objects;

-- Create new storage policies that allow guest uploads
CREATE POLICY "Users can upload their own books or guests can upload"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'books' AND (
      auth.uid()::text = (storage.foldername(name))[1] OR
      (storage.foldername(name))[1] = 'guest'
    )
  );

CREATE POLICY "Users can view their own books or guest books"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'books' AND (
      auth.uid()::text = (storage.foldername(name))[1] OR
      (storage.foldername(name))[1] = 'guest'
    )
  );

CREATE POLICY "Users can update their own books"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'books' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can delete their own books"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'books' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

-- Update books table policies to allow guest access
DROP POLICY IF EXISTS "Users can view their own books" ON public.books;
DROP POLICY IF EXISTS "Users can insert their own books" ON public.books;
DROP POLICY IF EXISTS "Users can update their own books" ON public.books;
DROP POLICY IF EXISTS "Users can delete their own books" ON public.books;

CREATE POLICY "Users can view their own books or guest books"
  ON public.books FOR SELECT
  USING (
    auth.uid() = user_id OR 
    user_id = '00000000-0000-0000-0000-000000000000'::uuid
  );

CREATE POLICY "Users can insert their own books or guest books"
  ON public.books FOR INSERT
  WITH CHECK (
    auth.uid() = user_id OR 
    user_id = '00000000-0000-0000-0000-000000000000'::uuid
  );

CREATE POLICY "Users can update their own books"
  ON public.books FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own books"
  ON public.books FOR DELETE
  USING (auth.uid() = user_id);

-- Make the books bucket public for easier access to cover images
UPDATE storage.buckets 
SET public = true 
WHERE id = 'books';