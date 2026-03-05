import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  "https://clqeoiqbpquozqgrqmvu.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNscWVvaXFicHF1b3pxZ3JxbXZ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI1MzM4NjgsImV4cCI6MjA4ODEwOTg2OH0.ineTwfPJAKjCijtB2I0zfo1SxTNFV5y69wCioYOjaAs"
);