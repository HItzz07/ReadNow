import { supabase } from '@/integrations/supabase/client';
import { localSupabase } from './simple-local-db';

// Configuration - set to true to use local localStorage, false to use Supabase
const USE_LOCAL_DB = true;

// Export the appropriate client based on configuration
export const dbClient = USE_LOCAL_DB ? localSupabase : supabase;
export const isLocalDB = USE_LOCAL_DB;