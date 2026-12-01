// js/supabase.js · cliente do Supabase usado por todas as telas.
// Vem da CDN (esm.sh) porque o front não tem etapa de build.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true, // continua logado ao recarregar
    detectSessionInUrl: true, // lê o retorno do Google e dos links de e-mail
  },
});
