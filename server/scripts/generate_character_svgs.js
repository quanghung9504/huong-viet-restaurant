const fs = require('fs');
const path = require('path');

const baseDir = path.resolve(__dirname, '../../client/public/images/characters');

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

// 1. WAITER MALE (White shirt, Navy vest, Burgundy bow tie, serving cloche)
const waiterMaleWalkSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 100" width="80" height="100">
  <defs>
    <radialGradient id="wm_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <linearGradient id="wm_hair" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#451a03"/>
      <stop offset="100%" stop-color="#1c1917"/>
    </linearGradient>
    <linearGradient id="wm_vest" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="60%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
    <linearGradient id="wm_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fef08a"/>
      <stop offset="100%" stop-color="#ca8a04"/>
    </linearGradient>
    <linearGradient id="silver_tray" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="40%" stop-color="#e2e8f0"/>
      <stop offset="100%" stop-color="#94a3b8"/>
    </linearGradient>
    <filter id="wm_shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.35"/>
    </filter>
  </defs>
  
  <!-- Soft ground shadow -->
  <ellipse cx="40" cy="94" rx="22" ry="5" fill="#000000" opacity="0.3" filter="blur(2px)"/>
  
  <g filter="url(#wm_shadow)">
    <!-- Legs (walking pose) -->
    <path d="M33 70 L30 90 L26 91" stroke="#0f172a" stroke-width="7" stroke-linecap="round"/>
    <path d="M47 70 L51 88 L56 89" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>
    <!-- Shoes -->
    <ellipse cx="26" cy="92" rx="5" ry="3" fill="#090d16"/>
    <ellipse cx="56" cy="90" rx="5" ry="3" fill="#090d16"/>
    
    <!-- Torso / White shirt -->
    <path d="M26 42 Q40 38 54 42 L52 72 Q40 75 28 72 Z" fill="#f8fafc"/>
    
    <!-- Dark Vest -->
    <path d="M27 44 Q35 43 38 58 L32 71 L28 71 Z" fill="url(#wm_vest)"/>
    <path d="M53 44 Q45 43 42 58 L48 71 L52 71 Z" fill="url(#wm_vest)"/>
    <circle cx="40" cy="56" r="1.5" fill="url(#wm_gold)"/>
    <circle cx="40" cy="62" r="1.5" fill="url(#wm_gold)"/>
    <circle cx="40" cy="68" r="1.5" fill="url(#wm_gold)"/>
    
    <!-- Collar & Red Bow tie -->
    <polygon points="36,43 40,46 37,48" fill="#ffffff"/>
    <polygon points="44,43 40,46 43,48" fill="#ffffff"/>
    <path d="M37 46 L43 46 L42 49 L38 49 Z" fill="#991b1b"/>
    <polygon points="35,44 40,47 35,50" fill="#dc2626"/>
    <polygon points="45,44 40,47 45,50" fill="#dc2626"/>
    <circle cx="40" cy="47" r="1.8" fill="#991b1b"/>
    
    <!-- Left Arm swinging -->
    <path d="M28 46 Q20 56 22 66" stroke="#f8fafc" stroke-width="6" stroke-linecap="round"/>
    <circle cx="22" cy="67" r="3.5" fill="url(#wm_skin)"/>

    <!-- Right Arm holding Tray -->
    <path d="M52 46 Q62 50 58 60 L65 57" stroke="#f8fafc" stroke-width="6" stroke-linecap="round"/>
    <circle cx="65" cy="57" r="3.5" fill="url(#wm_skin)"/>

    <!-- Silver Serving Tray with Cloche -->
    <ellipse cx="66" cy="54" rx="13" ry="3.5" fill="url(#silver_tray)"/>
    <path d="M58 53 Q66 38 74 53 Z" fill="url(#silver_tray)"/>
    <circle cx="66" cy="38" r="2" fill="url(#wm_gold)"/>
    <!-- Steam wisps -->
    <path d="M64 34 Q66 30 63 26" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" fill="none" opacity="0.75"/>
    <path d="M68 33 Q66 28 69 24" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" fill="none" opacity="0.75"/>

    <!-- Neck -->
    <rect x="36" y="36" width="8" height="8" rx="3" fill="url(#wm_skin)"/>

    <!-- Head -->
    <ellipse cx="40" cy="27" rx="14" ry="15" fill="url(#wm_skin)"/>
    <!-- Ears -->
    <ellipse cx="26" cy="27" rx="2.5" ry="4" fill="url(#wm_skin)"/>
    <ellipse cx="54" cy="27" rx="2.5" ry="4" fill="url(#wm_skin)"/>

    <!-- Stylish 3D Hair -->
    <path d="M26 24 C26 13 32 10 40 10 C48 10 54 13 54 24 C54 20 49 17 40 18 C33 19 28 22 26 24 Z" fill="url(#wm_hair)"/>
    <!-- Hair quiff highlight -->
    <path d="M33 13 Q41 12 47 16" stroke="#78350f" stroke-width="2" stroke-linecap="round" fill="none"/>

    <!-- Expressive Eyes (Pixar style large cute eyes) -->
    <ellipse cx="35" cy="26" rx="3" ry="4" fill="#ffffff"/>
    <ellipse cx="45" cy="26" rx="3" ry="4" fill="#ffffff"/>
    <circle cx="36" cy="26" r="2" fill="#1c1917"/>
    <circle cx="46" cy="26" r="2" fill="#1c1917"/>
    <circle cx="35.2" cy="24.8" r="0.8" fill="#ffffff"/>
    <circle cx="45.2" cy="24.8" r="0.8" fill="#ffffff"/>

    <!-- Eyebrows & Smile -->
    <path d="M32 21 Q35 19 38 21" stroke="#451a03" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    <path d="M42 21 Q45 19 48 21" stroke="#451a03" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    <!-- Cute friendly smile -->
    <path d="M36 33 Q40 37 44 33" stroke="#b91c1c" stroke-width="1.8" stroke-linecap="round" fill="none"/>
    <ellipse cx="32" cy="30" rx="2" ry="1.2" fill="#f43f5e" opacity="0.35"/>
    <ellipse cx="48" cy="30" rx="2" ry="1.2" fill="#f43f5e" opacity="0.35"/>
  </g>
</svg>`;

// 2. WAITER FEMALE (White blouse, Navy vest, Red bow tie, cute updo, serving tray)
const waiterFemaleWalkSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 100" width="80" height="100">
  <defs>
    <radialGradient id="wf_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <linearGradient id="wf_hair" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#713f12"/>
      <stop offset="100%" stop-color="#292524"/>
    </linearGradient>
    <linearGradient id="wf_vest" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="70%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
    <linearGradient id="silver_tray_f" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="40%" stop-color="#e2e8f0"/>
      <stop offset="100%" stop-color="#94a3b8"/>
    </linearGradient>
    <filter id="wf_shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.35"/>
    </filter>
  </defs>
  
  <ellipse cx="40" cy="94" rx="20" ry="5" fill="#000000" opacity="0.3" filter="blur(2px)"/>
  
  <g filter="url(#wf_shadow)">
    <!-- Hair Bun behind head -->
    <ellipse cx="40" cy="11" rx="8" ry="7" fill="url(#wf_hair)"/>
    <ellipse cx="40" cy="11" rx="9" ry="2" fill="#ca8a04" opacity="0.75"/>

    <!-- Legs with tailored black skirt / pants -->
    <path d="M34 70 L32 90 L28 91" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/>
    <path d="M46 70 L48 88 L52 89" stroke="#1e293b" stroke-width="6" stroke-linecap="round"/>
    <!-- Shoes with slight heel -->
    <ellipse cx="28" cy="91" rx="4" ry="2.5" fill="#090d16"/>
    <ellipse cx="52" cy="89" rx="4" ry="2.5" fill="#090d16"/>
    
    <!-- Torso / White Blouse -->
    <path d="M28 42 Q40 39 52 42 L50 72 Q40 74 30 72 Z" fill="#f8fafc"/>
    
    <!-- Fitted Vest with gold buttons -->
    <path d="M29 44 Q36 43 38 56 L33 71 L30 71 Z" fill="url(#wf_vest)"/>
    <path d="M51 44 Q44 43 42 56 L47 71 L50 71 Z" fill="url(#wf_vest)"/>
    <circle cx="40" cy="55" r="1.3" fill="#eab308"/>
    <circle cx="40" cy="61" r="1.3" fill="#eab308"/>
    <circle cx="40" cy="67" r="1.3" fill="#eab308"/>
    
    <!-- Collar & Red Bow tie -->
    <polygon points="36,43 40,46 37,48" fill="#ffffff"/>
    <polygon points="44,43 40,46 43,48" fill="#ffffff"/>
    <polygon points="35,45 40,47 35,49" fill="#dc2626"/>
    <polygon points="45,45 40,47 45,49" fill="#dc2626"/>
    <circle cx="40" cy="47" r="1.5" fill="#991b1b"/>
    
    <!-- Left Arm swinging -->
    <path d="M29 46 Q23 56 24 65" stroke="#f8fafc" stroke-width="5" stroke-linecap="round"/>
    <circle cx="24" cy="66" r="3" fill="url(#wf_skin)"/>

    <!-- Right Arm holding Tray with drink & food -->
    <path d="M51 46 Q60 50 56 59 L63 56" stroke="#f8fafc" stroke-width="5" stroke-linecap="round"/>
    <circle cx="63" cy="56" r="3" fill="url(#wf_skin)"/>

    <!-- Serving Tray -->
    <ellipse cx="64" cy="53" rx="12" ry="3.5" fill="url(#silver_tray_f)"/>
    <!-- Drink cup / bowl on tray -->
    <rect x="58" y="47" width="5" height="6" rx="1" fill="#38bdf8" opacity="0.8"/>
    <ellipse cx="68" cy="50" rx="3.5" ry="2" fill="#e2e8f0"/>
    <path d="M68 48 Q67 44 69 40" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" fill="none" opacity="0.75"/>

    <!-- Neck -->
    <rect x="37" y="36" width="6" height="8" rx="2" fill="url(#wf_skin)"/>

    <!-- Head -->
    <ellipse cx="40" cy="27" rx="13" ry="14" fill="url(#wf_skin)"/>
    <!-- Cute side earrings -->
    <circle cx="27" cy="30" r="1.5" fill="#eab308"/>
    <circle cx="53" cy="30" r="1.5" fill="#eab308"/>

    <!-- Sleek Female Hair Style with bangs -->
    <path d="M27 26 C26 14 32 12 40 12 C48 12 54 14 53 26 C52 20 48 18 40 18 C33 18 28 20 27 26 Z" fill="url(#wf_hair)"/>
    <path d="M28 22 Q34 26 40 21 Q46 26 52 22" fill="none" stroke="url(#wf_hair)" stroke-width="3"/>

    <!-- Big Expressive Pixar Eyes -->
    <ellipse cx="35" cy="26" rx="3.2" ry="4.2" fill="#ffffff"/>
    <ellipse cx="45" cy="26" rx="3.2" ry="4.2" fill="#ffffff"/>
    <circle cx="35.5" cy="26" r="2.2" fill="#854d0e"/>
    <circle cx="45.5" cy="26" r="2.2" fill="#854d0e"/>
    <circle cx="34.8" cy="24.8" r="0.9" fill="#ffffff"/>
    <circle cx="44.8" cy="24.8" r="0.9" fill="#ffffff"/>

    <!-- Eyelashes & Brows -->
    <path d="M32 23 Q35 20 38 22" stroke="#451a03" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    <path d="M42 22 Q45 20 48 23" stroke="#451a03" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    <path d="M37 23 L39 22" stroke="#1c1917" stroke-width="1" stroke-linecap="round"/>
    <path d="M47 23 L49 22" stroke="#1c1917" stroke-width="1" stroke-linecap="round"/>

    <!-- Rosy Cheeks & Sweet Smile -->
    <ellipse cx="32" cy="30" rx="2.5" ry="1.5" fill="#fb7185" opacity="0.5"/>
    <ellipse cx="48" cy="30" rx="2.5" ry="1.5" fill="#fb7185" opacity="0.5"/>
    <path d="M37 32 Q40 36 43 32" stroke="#e11d48" stroke-width="1.8" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;

// 3. EXECUTIVE CHEF MALE (White double-breasted coat, tall chef toque, frying pan with sizzle)
const chefMaleCookSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 100" width="80" height="100">
  <defs>
    <radialGradient id="cm_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <linearGradient id="cm_coat" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="85%" stop-color="#f1f5f9"/>
      <stop offset="100%" stop-color="#cbd5e1"/>
    </linearGradient>
    <linearGradient id="cm_hat" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="80%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#e2e8f0"/>
    </linearGradient>
    <linearGradient id="pan_grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#475569"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <filter id="cm_shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.35"/>
    </filter>
  </defs>

  <ellipse cx="40" cy="94" rx="22" ry="5" fill="#000000" opacity="0.3" filter="blur(2px)"/>

  <g filter="url(#cm_shadow)">
    <!-- Legs (checkered kitchen pants) -->
    <path d="M34 72 L32 90 L27 91" stroke="#334155" stroke-width="7" stroke-linecap="round"/>
    <path d="M46 72 L48 90 L53 91" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>
    <!-- Clogs shoes -->
    <ellipse cx="27" cy="92" rx="5" ry="3" fill="#0f172a"/>
    <ellipse cx="53" cy="92" rx="5" ry="3" fill="#0f172a"/>

    <!-- Double-breasted Chef Jacket -->
    <path d="M26 44 Q40 40 54 44 L53 73 Q40 76 27 73 Z" fill="url(#cm_coat)"/>
    <path d="M37 44 L39 74" stroke="#cbd5e1" stroke-width="1.5"/>
    <!-- Chef buttons (2 rows) -->
    <circle cx="34" cy="50" r="1.5" fill="#0f172a"/>
    <circle cx="44" cy="50" r="1.5" fill="#0f172a"/>
    <circle cx="34" cy="57" r="1.5" fill="#0f172a"/>
    <circle cx="44" cy="57" r="1.5" fill="#0f172a"/>
    <circle cx="34" cy="64" r="1.5" fill="#0f172a"/>
    <circle cx="44" cy="64" r="1.5" fill="#0f172a"/>

    <!-- Black or Orange Apron Tie -->
    <path d="M27 68 Q40 71 53 68 L53 76 Q40 78 27 76 Z" fill="#ea580c"/>

    <!-- Left Arm holding Frying Pan -->
    <path d="M27 48 Q15 52 17 62 L26 62" stroke="url(#cm_coat)" stroke-width="6" stroke-linecap="round"/>
    <circle cx="26" cy="62" r="3" fill="url(#cm_skin)"/>
    <!-- Pan handle & body -->
    <rect x="25" y="60" width="10" height="3" rx="1" fill="#1e293b"/>
    <ellipse cx="40" cy="61" rx="8" ry="4" fill="url(#pan_grad)"/>
    <!-- Stir-fried Food & Steam / flame -->
    <ellipse cx="40" cy="60" rx="6" ry="2.5" fill="#ea580c"/>
    <circle cx="38" cy="59.5" r="1" fill="#84cc16"/>
    <circle cx="42" cy="60.5" r="1" fill="#fef08a"/>
    <!-- Steam rising -->
    <path d="M38 56 Q36 51 39 46" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.8"/>
    <path d="M42 55 Q45 50 42 45" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.8"/>

    <!-- Right Arm holding Wooden Spoon / Whisk -->
    <path d="M53 48 Q64 52 58 60 L46 59" stroke="url(#cm_coat)" stroke-width="6" stroke-linecap="round"/>
    <circle cx="48" cy="59" r="3" fill="url(#cm_skin)"/>
    <line x1="49" y1="56" x2="42" y2="60" stroke="#b45309" stroke-width="2.5" stroke-linecap="round"/>

    <!-- Neck & Red Neckerchief -->
    <rect x="36" y="38" width="8" height="7" rx="2" fill="url(#cm_skin)"/>
    <path d="M35 43 Q40 46 45 43 L42 48 L38 48 Z" fill="#dc2626"/>

    <!-- Head -->
    <ellipse cx="40" cy="29" rx="14" ry="14" fill="url(#cm_skin)"/>
    <ellipse cx="26" cy="30" rx="2.5" ry="3.5" fill="url(#cm_skin)"/>
    <ellipse cx="54" cy="30" rx="2.5" ry="3.5" fill="url(#cm_skin)"/>

    <!-- Hair sideburns -->
    <path d="M26 27 L28 32 L30 27" fill="#451a03"/>
    <path d="M54 27 L52 32 L50 27" fill="#451a03"/>

    <!-- TALL CHEF TOQUE (Mũ đầu bếp xếp nếp 3D) -->
    <path d="M27 21 C26 7 30 2 40 2 C50 2 54 7 53 21 Z" fill="url(#cm_hat)"/>
    <!-- Toque puffs / folds -->
    <path d="M30 18 Q33 6 36 18" stroke="#cbd5e1" stroke-width="1.5" fill="none"/>
    <path d="M40 16 Q40 4 40 18" stroke="#cbd5e1" stroke-width="1.5" fill="none"/>
    <path d="M44 18 Q47 6 50 18" stroke="#cbd5e1" stroke-width="1.5" fill="none"/>
    <!-- Hat band -->
    <rect x="27" y="19" width="26" height="5" rx="1" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.8"/>

    <!-- Friendly Focused Eyes & Chef Moustache -->
    <ellipse cx="35" cy="29" rx="2.8" ry="3.5" fill="#ffffff"/>
    <ellipse cx="45" cy="29" rx="2.8" ry="3.5" fill="#ffffff"/>
    <circle cx="36" cy="29" r="1.8" fill="#1c1917"/>
    <circle cx="46" cy="29" r="1.8" fill="#1c1917"/>
    <circle cx="35.3" cy="28" r="0.7" fill="#ffffff"/>
    <circle cx="45.3" cy="28" r="0.7" fill="#ffffff"/>

    <!-- French chef cute moustache -->
    <path d="M35 34 Q39 33 40 35 Q41 33 45 34 Q48 35 47 37 Q42 35 40 37 Q38 35 33 37 Q32 35 35 34 Z" fill="#451a03"/>
    <!-- Smile under moustache -->
    <path d="M38 38 Q40 40 42 38" stroke="#dc2626" stroke-width="1.2" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;

// 4. EXPEDITER / PREP CHEF (Female or male with cutting board / plating tray at pass)
const chefPrepPassSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 100" width="80" height="100">
  <defs>
    <radialGradient id="cp_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <linearGradient id="cp_coat" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#e2e8f0"/>
    </linearGradient>
    <filter id="cp_shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.35"/>
    </filter>
  </defs>

  <ellipse cx="40" cy="94" rx="20" ry="5" fill="#000000" opacity="0.3" filter="blur(2px)"/>

  <g filter="url(#cp_shadow)">
    <!-- Legs in black kitchen pants -->
    <path d="M33 72 L31 90 L26 91" stroke="#1e293b" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M47 72 L49 90 L54 91" stroke="#0f172a" stroke-width="6.5" stroke-linecap="round"/>
    <ellipse cx="26" cy="92" rx="4.5" ry="3" fill="#020617"/>
    <ellipse cx="54" cy="92" rx="4.5" ry="3" fill="#020617"/>

    <!-- Chef Coat & Orange neck scarf -->
    <path d="M27 44 Q40 40 53 44 L51 73 Q40 76 29 73 Z" fill="url(#cp_coat)"/>
    <circle cx="35" cy="50" r="1.3" fill="#0f172a"/>
    <circle cx="45" cy="50" r="1.3" fill="#0f172a"/>
    <circle cx="35" cy="58" r="1.3" fill="#0f172a"/>
    <circle cx="45" cy="58" r="1.3" fill="#0f172a"/>
    <path d="M37 42 Q40 45 43 42 L41 47 L39 47 Z" fill="#ea580c"/>

    <!-- Arms holding gourmet hot plate to pass counter -->
    <path d="M28 47 Q22 55 26 62 L34 60" stroke="url(#cp_coat)" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M52 47 Q58 55 54 62 L46 60" stroke="url(#cp_coat)" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="32" cy="61" r="3" fill="url(#cp_skin)"/>
    <circle cx="48" cy="61" r="3" fill="url(#cp_skin)"/>

    <!-- Gourmet Dish on White Porcelain Platter -->
    <ellipse cx="40" cy="62" rx="13" ry="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
    <ellipse cx="40" cy="61" rx="8" ry="2.5" fill="#b45309"/>
    <circle cx="38" cy="60.5" r="1.2" fill="#22c55e"/>
    <circle cx="43" cy="60.5" r="1.2" fill="#ef4444"/>
    <!-- Fresh steam -->
    <path d="M39 57 Q37 52 40 48" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" fill="none" opacity="0.8"/>
    <path d="M42 56 Q44 51 41 47" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" fill="none" opacity="0.8"/>

    <!-- Head & Cap -->
    <ellipse cx="40" cy="28" rx="13" ry="14" fill="url(#cp_skin)"/>
    <!-- Skull cap toque -->
    <path d="M28 22 C28 12 33 8 40 8 C47 8 52 12 52 22 Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
    <rect x="28" y="20" width="24" height="4" rx="1" fill="#ea580c"/>

    <!-- Eyes & Focused Expression -->
    <ellipse cx="36" cy="28" rx="2.8" ry="3.5" fill="#ffffff"/>
    <ellipse cx="44" cy="28" rx="2.8" ry="3.5" fill="#ffffff"/>
    <circle cx="36" cy="28" r="1.8" fill="#1c1917"/>
    <circle cx="44" cy="28" r="1.8" fill="#1c1917"/>
    <path d="M37 34 Q40 37 43 34" stroke="#dc2626" stroke-width="1.5" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;

// 5. HOST / RECEPTIONIST FEMALE (Elegant Royal Red / Gold Áo Dài, warm greeting bow)
const hostFemaleGreetSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 100" width="80" height="100">
  <defs>
    <radialGradient id="hf_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <linearGradient id="hf_aodai" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#991b1b"/>
      <stop offset="50%" stop-color="#a3481e"/>
      <stop offset="100%" stop-color="#7c2d12"/>
    </linearGradient>
    <linearGradient id="hf_hair" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#292524"/>
      <stop offset="100%" stop-color="#0c0a09"/>
    </linearGradient>
    <filter id="hf_shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.35"/>
    </filter>
  </defs>

  <ellipse cx="40" cy="94" rx="18" ry="5" fill="#000000" opacity="0.3" filter="blur(2px)"/>

  <g filter="url(#hf_shadow)">
    <!-- Silk White Trousers flowing under Áo Dài -->
    <path d="M34 68 L32 90 L28 91" stroke="#f8fafc" stroke-width="5" stroke-linecap="round"/>
    <path d="M46 68 L48 90 L52 91" stroke="#f1f5f9" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="28" cy="91" rx="3.5" ry="2" fill="#ca8a04"/>
    <ellipse cx="52" cy="91" rx="3.5" ry="2" fill="#ca8a04"/>

    <!-- Áo Dài Tunic Body (Burgundy & Gold Lotus Motifs) -->
    <path d="M30 40 Q40 37 50 40 L48 80 Q40 82 32 80 Z" fill="url(#hf_aodai)"/>
    <!-- Gold embroidery down collar -->
    <path d="M40 38 Q46 43 42 58" stroke="#fde047" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    <circle cx="43" cy="46" r="1.2" fill="#fde047"/>
    <circle cx="42" cy="52" r="1.2" fill="#fde047"/>

    <!-- Left hand resting in graceful greeting fold -->
    <path d="M31 43 Q24 53 32 62" stroke="url(#hf_aodai)" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="33" cy="62" r="3" fill="url(#hf_skin)"/>

    <!-- Right hand raised in welcoming / greeting gesture -->
    <path d="M49 43 Q58 50 56 60" stroke="url(#hf_aodai)" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="56" cy="61" r="3" fill="url(#hf_skin)"/>
    <!-- Guest Welcome Tablet / Folder -->
    <rect x="52" y="55" width="8" height="12" rx="1.5" fill="#0f172a" stroke="#eab308" stroke-width="0.8"/>
    <line x1="54" y1="58" x2="58" y2="58" stroke="#ffffff" stroke-width="0.8"/>
    <line x1="54" y1="61" x2="57" y2="61" stroke="#ffffff" stroke-width="0.8"/>

    <!-- Mandarin Collar -->
    <path d="M37 36 L43 36 L42 40 L38 40 Z" fill="#991b1b" stroke="#eab308" stroke-width="0.8"/>

    <!-- Head & Elegant Bun -->
    <ellipse cx="40" cy="11" rx="9" ry="7" fill="url(#hf_hair)"/>
    <!-- Gold Hairpin / Mấn -->
    <path d="M31 14 Q40 10 49 14" stroke="#eab308" stroke-width="2.5" stroke-linecap="round" fill="none"/>

    <ellipse cx="40" cy="25" rx="12" ry="13" fill="url(#hf_skin)"/>
    <ellipse cx="28" cy="27" rx="2" ry="3" fill="url(#hf_skin)"/>
    <ellipse cx="52" cy="27" rx="2" ry="3" fill="url(#hf_skin)"/>
    <!-- Gold dangling pearl earrings -->
    <circle cx="28" cy="30" r="1.5" fill="#fef08a"/>
    <circle cx="52" cy="30" r="1.5" fill="#fef08a"/>

    <!-- Flowing Hair Frame -->
    <path d="M28 24 C28 13 33 11 40 11 C47 11 52 13 52 24 C51 18 47 16 40 16 C33 16 29 18 28 24 Z" fill="url(#hf_hair)"/>

    <!-- Beautiful Welcoming Eyes -->
    <ellipse cx="36" cy="25" rx="2.8" ry="3.5" fill="#ffffff"/>
    <ellipse cx="44" cy="25" rx="2.8" ry="3.5" fill="#ffffff"/>
    <circle cx="36.5" cy="25" r="1.9" fill="#292524"/>
    <circle cx="44.5" cy="25" r="1.9" fill="#292524"/>
    <circle cx="35.8" cy="24" r="0.8" fill="#ffffff"/>
    <circle cx="43.8" cy="24" r="0.8" fill="#ffffff"/>
    <!-- Eyelashes -->
    <path d="M33 22 Q36 20 39 22" stroke="#1c1917" stroke-width="1.2" stroke-linecap="round" fill="none"/>
    <path d="M41 22 Q44 20 47 22" stroke="#1c1917" stroke-width="1.2" stroke-linecap="round" fill="none"/>

    <!-- Pink blush & warm welcoming smile -->
    <ellipse cx="33" cy="29" rx="2" ry="1.2" fill="#fb7185" opacity="0.6"/>
    <ellipse cx="47" cy="29" rx="2" ry="1.2" fill="#fb7185" opacity="0.6"/>
    <path d="M37 31 Q40 34 43 31" stroke="#be123c" stroke-width="1.8" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;

// 6. CLEANER / BUSSER (Apron, spray bottle, microfiber wipe cloth)
const cleanerWipeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 100" width="80" height="100">
  <defs>
    <radialGradient id="cl_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <linearGradient id="cl_apron" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#9333ea"/>
      <stop offset="100%" stop-color="#581c87"/>
    </linearGradient>
    <filter id="cl_shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.35"/>
    </filter>
  </defs>

  <ellipse cx="40" cy="94" rx="20" ry="5" fill="#000000" opacity="0.3" filter="blur(2px)"/>

  <g filter="url(#cl_shadow)">
    <!-- Legs -->
    <path d="M33 72 L31 90 L26 91" stroke="#334155" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M47 72 L49 90 L54 91" stroke="#1e293b" stroke-width="6.5" stroke-linecap="round"/>
    <ellipse cx="26" cy="92" rx="4.5" ry="3" fill="#0f172a"/>
    <ellipse cx="54" cy="92" rx="4.5" ry="3" fill="#0f172a"/>

    <!-- Shirt (Heather grey) -->
    <path d="M27 44 Q40 40 53 44 L51 72 Q40 75 29 72 Z" fill="#e2e8f0"/>

    <!-- Purple Housekeeping Apron with Pockets -->
    <path d="M32 46 L48 46 L47 73 L33 73 Z" fill="url(#cl_apron)"/>
    <rect x="35" y="60" width="10" height="8" rx="1" fill="#7e22ce" stroke="#c084fc" stroke-width="0.8"/>

    <!-- Left Arm holding Spray Bottle -->
    <path d="M28 47 Q20 54 24 64" stroke="#e2e8f0" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="24" cy="65" r="3" fill="url(#cl_skin)"/>
    <!-- Sanitation Spray bottle -->
    <rect x="22" y="62" width="4" height="8" rx="1" fill="#38bdf8"/>
    <path d="M24 60 L24 62 M24 60 L22 59" stroke="#0284c7" stroke-width="1.5"/>

    <!-- Right Arm in Wiping Motion with Microfiber Cloth -->
    <path d="M52 47 Q62 55 52 64 L46 64" stroke="#e2e8f0" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="46" cy="64" r="3" fill="url(#cl_skin)"/>
    <!-- Yellow cleaning cloth with shine sparkles -->
    <ellipse cx="44" cy="65" rx="5" ry="3" fill="#facc15" stroke="#eab308" stroke-width="0.8"/>
    <!-- Sparkle clean stars -->
    <path d="M52 58 L54 60 L52 62 L50 60 Z" fill="#38bdf8"/>
    <path d="M38 56 L39 57.5 L38 59 L37 57.5 Z" fill="#38bdf8"/>

    <!-- Head & Cap -->
    <ellipse cx="40" cy="27" rx="13" ry="14" fill="url(#cl_skin)"/>
    <!-- Purple Visor / Cap -->
    <path d="M27 22 C27 12 32 9 40 9 C48 9 53 12 53 22 Z" fill="url(#cl_apron)"/>
    <path d="M27 22 Q40 25 53 22" stroke="#a855f7" stroke-width="2.5" fill="none"/>

    <!-- Eyes & Cheerful diligence -->
    <ellipse cx="36" cy="27" rx="2.8" ry="3.5" fill="#ffffff"/>
    <ellipse cx="44" cy="27" rx="2.8" ry="3.5" fill="#ffffff"/>
    <circle cx="36" cy="27" r="1.8" fill="#1c1917"/>
    <circle cx="44" cy="27" r="1.8" fill="#1c1917"/>
    <circle cx="35.3" cy="26" r="0.7" fill="#ffffff"/>
    <circle cx="43.3" cy="26" r="0.7" fill="#ffffff"/>
    <path d="M37 33 Q40 36 43 33" stroke="#b91c1c" stroke-width="1.6" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;

// 7. GUEST 1: Young Male Seated (Navy Polo, holding chopsticks & food)
const guestMaleEatSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 85" width="70" height="85">
  <defs>
    <radialGradient id="gm1_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <filter id="g_sh" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.3"/>
    </filter>
  </defs>
  <ellipse cx="35" cy="80" rx="18" ry="4" fill="#000000" opacity="0.25" filter="blur(2px)"/>
  <g filter="url(#g_sh)">
    <!-- Seated chair back hint -->
    <rect x="22" y="38" width="26" height="34" rx="4" fill="#451a03" opacity="0.6"/>
    
    <!-- Torso: Cobalt Blue Polo shirt -->
    <path d="M23 44 Q35 41 47 44 L45 74 Q35 76 25 74 Z" fill="#1d4ed8"/>
    <!-- Collar & buttons -->
    <polygon points="31,43 35,49 35,43" fill="#1e40af"/>
    <polygon points="39,43 35,49 35,43" fill="#1e40af"/>
    <circle cx="35" cy="53" r="1.2" fill="#ffffff"/>

    <!-- Left hand on table holding bowl -->
    <path d="M24 48 Q18 56 25 64" stroke="#1d4ed8" stroke-width="5" stroke-linecap="round"/>
    <circle cx="26" cy="64" r="3" fill="url(#gm1_skin)"/>
    <ellipse cx="28" cy="65" rx="5" ry="3" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.8"/>

    <!-- Right hand holding chopsticks lifting food -->
    <path d="M46 48 Q52 54 44 60" stroke="#1d4ed8" stroke-width="5" stroke-linecap="round"/>
    <circle cx="43" cy="60" r="3" fill="url(#gm1_skin)"/>
    <line x1="43" y1="60" x2="33" y2="56" stroke="#b45309" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="43" y1="62" x2="34" y2="58" stroke="#b45309" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="33" cy="56" r="1.8" fill="#ea580c"/> <!-- tasty bite -->

    <!-- Head & Hair -->
    <ellipse cx="35" cy="26" rx="12" ry="13" fill="url(#gm1_skin)"/>
    <path d="M23 23 C23 12 28 9 35 9 C42 9 47 12 47 23 C46 18 42 16 35 16 C29 16 25 18 23 23 Z" fill="#1c1917"/>
    <!-- Cute Eyes looking happy at food -->
    <ellipse cx="31" cy="26" rx="2.5" ry="3.2" fill="#ffffff"/>
    <ellipse cx="39" cy="26" rx="2.5" ry="3.2" fill="#ffffff"/>
    <circle cx="31" cy="27" r="1.6" fill="#1c1917"/>
    <circle cx="39" cy="27" r="1.6" fill="#1c1917"/>
    <circle cx="30.5" cy="26" r="0.6" fill="#ffffff"/>
    <circle cx="38.5" cy="26" r="0.6" fill="#ffffff"/>
    <!-- Cheerful Eating smile -->
    <path d="M32 32 Q35 36 38 32" stroke="#dc2626" stroke-width="1.6" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;

// 8. GUEST 2: Young Female Seated (Coral Top, laughing / conversing)
const guestFemaleChatSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 85" width="70" height="85">
  <defs>
    <radialGradient id="gf1_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <filter id="gf_sh" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.3"/>
    </filter>
  </defs>
  <ellipse cx="35" cy="80" rx="18" ry="4" fill="#000000" opacity="0.25" filter="blur(2px)"/>
  <g filter="url(#gf_sh)">
    <rect x="22" y="38" width="26" height="34" rx="4" fill="#451a03" opacity="0.6"/>
    
    <!-- Torso: Elegant Coral blouse -->
    <path d="M24 44 Q35 41 46 44 L44 74 Q35 76 26 74 Z" fill="#f43f5e"/>
    <path d="M31 43 Q35 48 39 43" stroke="#fecdd3" stroke-width="2" fill="none"/>

    <!-- Left hand gesturing conversationally -->
    <path d="M24 47 Q17 53 23 60" stroke="#f43f5e" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="24" cy="61" r="2.8" fill="url(#gf1_skin)"/>

    <!-- Right hand resting on table holding tea cup -->
    <path d="M46 47 Q52 54 45 62" stroke="#f43f5e" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="44" cy="62" r="2.8" fill="url(#gf1_skin)"/>
    <ellipse cx="44" cy="64" rx="3.5" ry="2.2" fill="#38bdf8"/>

    <!-- Head & Lovely Brunette Hair with Hairpin -->
    <ellipse cx="35" cy="25" rx="11.5" ry="12.5" fill="url(#gf1_skin)"/>
    <path d="M23 23 C22 10 28 8 35 8 C42 8 48 10 47 23 C46 16 41 14 35 14 C28 14 24 16 23 23 Z" fill="#78350f"/>
    <!-- Side hair waves -->
    <path d="M23 24 Q20 34 22 42" stroke="#78350f" stroke-width="3" stroke-linecap="round" fill="none"/>
    <path d="M47 24 Q50 34 48 42" stroke="#78350f" stroke-width="3" stroke-linecap="round" fill="none"/>

    <circle cx="23" cy="27" r="1.3" fill="#eab308"/>
    <circle cx="47" cy="27" r="1.3" fill="#eab308"/>

    <!-- Happy Laughing Eyes & Blush -->
    <path d="M29 24 Q32 21 34 24" stroke="#1c1917" stroke-width="1.8" stroke-linecap="round" fill="none"/>
    <path d="M36 24 Q38 21 41 24" stroke="#1c1917" stroke-width="1.8" stroke-linecap="round" fill="none"/>
    <ellipse cx="28" cy="28" rx="2" ry="1.2" fill="#fb7185" opacity="0.6"/>
    <ellipse cx="42" cy="28" rx="2" ry="1.2" fill="#fb7185" opacity="0.6"/>
    <path d="M31 29 Q35 34 39 29 Z" fill="#e11d48"/>
  </g>
</svg>`;

// 9. GUEST 3: Senior / Mature Gentleman (Olive linen shirt, raising wine/water glass)
const guestMaleDrinkSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 85" width="70" height="85">
  <defs>
    <radialGradient id="gm2_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <filter id="gm2_sh" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.3"/>
    </filter>
  </defs>
  <ellipse cx="35" cy="80" rx="18" ry="4" fill="#000000" opacity="0.25" filter="blur(2px)"/>
  <g filter="url(#gm2_sh)">
    <rect x="22" y="38" width="26" height="34" rx="4" fill="#451a03" opacity="0.6"/>

    <!-- Torso: Olive Green Linen shirt -->
    <path d="M23 44 Q35 41 47 44 L45 74 Q35 76 25 74 Z" fill="#15803d"/>
    <circle cx="35" cy="51" r="1.2" fill="#bbf7d0"/>
    <circle cx="35" cy="58" r="1.2" fill="#bbf7d0"/>

    <!-- Left hand resting gently -->
    <path d="M24 47 Q18 55 25 63" stroke="#15803d" stroke-width="5" stroke-linecap="round"/>
    <circle cx="26" cy="63" r="3" fill="url(#gm2_skin)"/>

    <!-- Right hand raising a wine goblet -->
    <path d="M46 47 Q54 52 48 58 L46 54" stroke="#15803d" stroke-width="5" stroke-linecap="round"/>
    <circle cx="47" cy="55" r="3" fill="url(#gm2_skin)"/>
    <!-- Wine glass with burgundy wine -->
    <ellipse cx="48" cy="48" rx="3.5" ry="4.5" fill="#e0e7ff" opacity="0.8"/>
    <ellipse cx="48" cy="49" rx="3" ry="3" fill="#991b1b"/>
    <line x1="48" y1="52" x2="48" y2="57" stroke="#cbd5e1" stroke-width="1.2"/>
    <ellipse cx="48" cy="57" rx="2.5" ry="1" fill="#cbd5e1"/>

    <!-- Head & Distinguished Grey-trimmed Hair -->
    <ellipse cx="35" cy="26" rx="12" ry="13" fill="url(#gm2_skin)"/>
    <path d="M23 23 C23 12 28 9 35 9 C42 9 47 12 47 23 C46 17 41 15 35 15 C29 15 25 17 23 23 Z" fill="#475569"/>
    <!-- Eyeglasses (Sophisticated look) -->
    <rect x="28" y="24" width="6" height="4.5" rx="1.5" fill="none" stroke="#ca8a04" stroke-width="1.2"/>
    <rect x="36" y="24" width="6" height="4.5" rx="1.5" fill="none" stroke="#ca8a04" stroke-width="1.2"/>
    <line x1="34" y1="26" x2="36" y2="26" stroke="#ca8a04" stroke-width="1.2"/>
    <circle cx="31" cy="26.5" r="1.3" fill="#1c1917"/>
    <circle cx="39" cy="26.5" r="1.3" fill="#1c1917"/>

    <path d="M32 33 Q35 36 38 33" stroke="#b91c1c" stroke-width="1.5" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;

// 10. GUEST 4: Elegant Lady Seated (Teal Silk dress, pearl necklace, enjoying dessert)
const guestFemaleDineSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 85" width="70" height="85">
  <defs>
    <radialGradient id="gf2_skin" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#fed7aa"/>
      <stop offset="70%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </radialGradient>
    <filter id="gf2_sh" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.3"/>
    </filter>
  </defs>
  <ellipse cx="35" cy="80" rx="18" ry="4" fill="#000000" opacity="0.25" filter="blur(2px)"/>
  <g filter="url(#gf2_sh)">
    <rect x="22" y="38" width="26" height="34" rx="4" fill="#451a03" opacity="0.6"/>

    <!-- Torso: Elegant Teal dress -->
    <path d="M24 44 Q35 41 46 44 L44 74 Q35 76 26 74 Z" fill="#0d9488"/>
    <!-- Pearl necklace -->
    <path d="M30 44 Q35 49 40 44" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="2,2" fill="none"/>

    <!-- Hands on table with dessert bowl & spoon -->
    <path d="M24 47 Q18 55 26 62" stroke="#0d9488" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="27" cy="63" r="2.8" fill="url(#gf2_skin)"/>
    <path d="M46 47 Q52 55 44 62" stroke="#0d9488" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="43" cy="63" r="2.8" fill="url(#gf2_skin)"/>
    <!-- Dessert bowl & spoon -->
    <ellipse cx="35" cy="65" rx="6" ry="3.5" fill="#fef08a"/>
    <circle cx="35" cy="64" r="2" fill="#ef4444"/> <!-- cherry -->
    <line x1="43" y1="62" x2="37" y2="64" stroke="#cbd5e1" stroke-width="1.5" stroke-linecap="round"/>

    <!-- Head & Chignon Hair with Comb -->
    <ellipse cx="35" cy="11" rx="7" ry="5.5" fill="#1c1917"/>
    <ellipse cx="35" cy="25" rx="11.5" ry="12.5" fill="url(#gf2_skin)"/>
    <path d="M23 23 C22 11 28 9 35 9 C42 9 48 11 47 23 C46 16 41 15 35 15 C28 15 24 16 23 23 Z" fill="#1c1917"/>

    <!-- Pearl earrings -->
    <circle cx="23" cy="28" r="1.5" fill="#ffffff"/>
    <circle cx="47" cy="28" r="1.5" fill="#ffffff"/>

    <!-- Content Smiling Expression -->
    <ellipse cx="31" cy="25" rx="2.5" ry="3.2" fill="#ffffff"/>
    <ellipse cx="39" cy="25" rx="2.5" ry="3.2" fill="#ffffff"/>
    <circle cx="31" cy="25.5" r="1.6" fill="#1c1917"/>
    <circle cx="39" cy="25.5" r="1.6" fill="#1c1917"/>
    <circle cx="30.5" cy="24.5" r="0.6" fill="#ffffff"/>
    <circle cx="38.5" cy="24.5" r="0.6" fill="#ffffff"/>
    <ellipse cx="28" cy="28.5" rx="1.8" ry="1" fill="#fb7185" opacity="0.6"/>
    <ellipse cx="42" cy="28.5" rx="1.8" ry="1" fill="#fb7185" opacity="0.6"/>
    <path d="M32 30 Q35 34 38 30" stroke="#be123c" stroke-width="1.6" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;

// Write all files
const files = [
  { path: 'waiter/waiter_male_walking.svg', content: waiterMaleWalkSvg },
  { path: 'waiter/waiter_male_idle.svg', content: waiterMaleWalkSvg }, // used with alternate anim
  { path: 'waiter/waiter_female_walking.svg', content: waiterFemaleWalkSvg },
  { path: 'waiter/waiter_female_idle.svg', content: waiterFemaleWalkSvg },
  { path: 'chef/chef_male_cook.svg', content: chefMaleCookSvg },
  { path: 'chef/chef_prep_pass.svg', content: chefPrepPassSvg },
  { path: 'host/host_female_greet.svg', content: hostFemaleGreetSvg },
  { path: 'cleaner/cleaner_wipe.svg', content: cleanerWipeSvg },
  { path: 'guest/guest_male_eat.svg', content: guestMaleEatSvg },
  { path: 'guest/guest_female_chat.svg', content: guestFemaleChatSvg },
  { path: 'guest/guest_male_drink.svg', content: guestMaleDrinkSvg },
  { path: 'guest/guest_female_dine.svg', content: guestFemaleDineSvg },
];

files.forEach(f => {
  const fullPath = path.join(baseDir, f.path);
  ensureDir(path.dirname(fullPath));
  fs.writeFileSync(fullPath, f.content, 'utf8');
  console.log('Created:', f.path, `(${f.content.length} bytes)`);
});
console.log('All 12 Character SVG Assets successfully generated!');
