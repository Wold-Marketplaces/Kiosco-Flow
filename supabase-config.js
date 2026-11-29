// ============================================================
// KioscoFlow - Configuración de Supabase
// IMPORTANTE: pegar acá la ANON KEY (es pública, está bien que
// viaje en el frontend). NUNCA pegar la service_role key.
//
// Dónde conseguirla:
//   Supabase Dashboard > tu proyecto > Settings (engranaje)
//   > API > "anon public" key > copiar
// ============================================================

const SUPABASE_URL = 'https://jriokaywrzwstlpramyz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_BfjP8udQs0mHGN0jZIFYEA_lm-5Qx8Q';

// WhatsApp de contacto para pagos/suscripciones (el tuyo)
const ADMIN_WHATSAPP = '5492665261144'; // ej: 5492615551234 (código país + área + número, sin + ni espacios)
const PLAN_PRICE_LABEL = '$30.000/mes'; // ajustá el precio acá, se muestra en el paywall
const TRIAL_DAYS = 14;
