import React, { useState } from 'react';

interface FlagProps {
  code?: string;
  flagEmoji?: string;
  className?: string;
  style?: React.CSSProperties;
}

// Map currency code to 2-letter ISO country code
export const CURRENCY_TO_ISO: Record<string, string> = {
  EUR: 'eu',
  USD: 'us',
  TRY: 'tr',
  AED: 'ae',
  AUD: 'au',
  GBP: 'gb',
  SAR: 'sa',
  CAD: 'ca',
  QAR: 'qa',
  KWD: 'kw',
  JOD: 'jo',
  BHD: 'bh',
  OMR: 'om',
  EGP: 'eg',
  LBP: 'lb',
  SYP: 'sy',
  CHF: 'ch',
  JPY: 'jp',
  CNY: 'cn',
  SEK: 'se',
  NOK: 'no',
  DKK: 'dk',
  INR: 'in',
  RUB: 'ru',
  KRW: 'kr',
  MYR: 'my',
  SGD: 'sg',
  NZD: 'nz',
  IQD: 'iq',
  YER: 'ye',
  LYD: 'ly',
  TND: 'tn',
  MAD: 'ma',
  DZD: 'dz',
  IRR: 'ir',
  PKR: 'pk',
  THB: 'th',
  IDR: 'id',
  PHP: 'ph',
  BRL: 'br',
  ZAR: 'za',
  SDG: 'sd',
  GOLD: 'gold',
  GOLD_21: 'gold',
  GOLD_24: 'gold',
  GOLD_18: 'gold',
  GOLD_OZ: 'gold',
  SILVER: 'silver',
  USDT: 'usdt',
  BTC: 'btc',
  ETH: 'eth',
  XAU: 'gold',
  // Common aliases
  UK: 'gb',
  EN: 'gb',
  US: 'us',
  EU: 'eu',
  TR: 'tr',
  AE: 'ae',
  SA: 'sa',
  KW: 'kw',
  JO: 'jo',
  QA: 'qa',
  BH: 'bh',
  OM: 'om',
  EG: 'eg',
  LB: 'lb',
  SY: 'sy',
  CH: 'ch',
  CN: 'cn',
  JP: 'jp',
  SE: 'se',
  NO: 'no',
  DK: 'dk',
  RU: 'ru',
  CA: 'ca',
  AU: 'au',
  IR: 'ir',
  IQ: 'iq',
};

// Helper to convert emoji flag (e.g. 🇪🇺) to ISO 2-letter code
export function emojiToCountryCode(emoji?: string): string | null {
  if (!emoji) return null;
  const chars = Array.from(emoji);
  if (chars.length >= 2) {
    const codePoints = chars.map((c) => c.codePointAt(0) || 0);
    // Regional Indicator Symbols start at 0x1F1E6 ('A') to 0x1F1FF ('Z')
    if (codePoints[0] >= 0x1f1e6 && codePoints[0] <= 0x1f1ff &&
        codePoints[1] >= 0x1f1e6 && codePoints[1] <= 0x1f1ff) {
      const first = String.fromCharCode(codePoints[0] - 0x1f1e6 + 65);
      const second = String.fromCharCode(codePoints[1] - 0x1f1e6 + 65);
      return (first + second).toLowerCase();
    }
  }
  return null;
}

// Built-in crisp SVG vector representations for 100% reliability on Android TV WebView
const renderInlineVectorFlag = (iso: string, cleanCode: string) => {
  switch (iso) {
    case 'iq': // Iraq: Red, White with الله أكبر in green Kufic, Black
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#ce1126" />
          <rect y="142" width="640" height="142" fill="#ffffff" />
          <rect y="284" width="640" height="142" fill="#000000" />
          <text x="320" y="240" fill="#007a3d" fontSize="66" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">الله ★ أكبر</text>
        </svg>
      );
    case 'us': // USA: Stripes + Blue canton
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#b22234" />
          <path d="M0,33H640M0,98H640M0,164H640M0,229H640M0,295H640M0,360H640" stroke="#ffffff" strokeWidth="32.8" />
          <rect width="256" height="230" fill="#3c3b6e" />
          <text x="128" y="130" fill="#ffffff" fontSize="48" fontWeight="bold" textAnchor="middle">★ ★ ★</text>
        </svg>
      );
    case 'eu': // European Union: Blue with circle of gold stars
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#003399" />
          <text x="320" y="235" fill="#ffcc00" fontSize="72" fontWeight="bold" textAnchor="middle">★ ★ ★ ★</text>
        </svg>
      );
    case 'tr': // Turkey: Red with white crescent and star
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#e30a17" />
          <circle cx="280" cy="213" r="105" fill="#ffffff" />
          <circle cx="308" cy="213" r="84" fill="#e30a17" />
          <polygon points="350,213 385,225 372,213 385,201" fill="#ffffff" transform="scale(1.4) translate(-75, -55)" />
        </svg>
      );
    case 'ae': // UAE: Red hoist bar + Green, White, Black stripes
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#00732f" />
          <rect y="142" width="640" height="142" fill="#ffffff" />
          <rect y="284" width="640" height="142" fill="#000000" />
          <rect width="160" height="426" fill="#ff0000" />
        </svg>
      );
    case 'sa': // Saudi Arabia: Green with Shahada and sword
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#006c35" />
          <text x="320" y="210" fill="#ffffff" fontSize="56" fontWeight="bold" textAnchor="middle">لا إله إلا الله</text>
          <rect x="220" y="240" width="200" height="10" rx="4" fill="#ffffff" />
        </svg>
      );
    case 'gb': // UK: Union Jack
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#012169" />
          <path d="M0,0 L640,426 M640,0 L0,426" stroke="#ffffff" strokeWidth="60" />
          <path d="M0,0 L640,426 M640,0 L0,426" stroke="#c8102e" strokeWidth="36" />
          <path d="M320,0 L320,426 M0,213 L640,213" stroke="#ffffff" strokeWidth="100" />
          <path d="M320,0 L320,426 M0,213 L640,213" stroke="#c8102e" strokeWidth="60" />
        </svg>
      );
    case 'kw': // Kuwait: Green, White, Red with black trapezoid
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#007a3d" />
          <rect y="142" width="640" height="142" fill="#ffffff" />
          <rect y="284" width="640" height="142" fill="#ce1126" />
          <polygon points="0,0 160,142 160,284 0,426" fill="#000000" />
        </svg>
      );
    case 'jo': // Jordan: Black, White, Green with red triangle and star
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#000000" />
          <rect y="142" width="640" height="142" fill="#ffffff" />
          <rect y="284" width="640" height="142" fill="#007a3d" />
          <polygon points="0,0 213,213 0,426" fill="#ce1126" />
          <text x="80" y="225" fill="#ffffff" fontSize="40" textAnchor="middle">★</text>
        </svg>
      );
    case 'qa': // Qatar: White and maroon with serrated edge
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#8d1b3d" />
          <rect width="180" height="426" fill="#ffffff" />
          <polygon points="180,0 240,47 180,94 240,141 180,188 240,235 180,282 240,329 180,376 240,426 180,426" fill="#ffffff" />
        </svg>
      );
    case 'bh': // Bahrain: White and red with serrated edge
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#ce1126" />
          <rect width="160" height="426" fill="#ffffff" />
          <polygon points="160,0 220,42 160,85 220,127 160,170 220,213 160,255 220,298 160,341 220,383 160,426" fill="#ffffff" />
        </svg>
      );
    case 'om': // Oman: White, Red, Green with red hoist
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#ffffff" />
          <rect y="142" width="640" height="142" fill="#db161a" />
          <rect y="284" width="640" height="142" fill="#008000" />
          <rect width="160" height="426" fill="#db161a" />
          <circle cx="80" cy="80" r="28" fill="#ffffff" />
        </svg>
      );
    case 'eg': // Egypt: Red, White with golden eagle, Black
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#ce1126" />
          <rect y="142" width="640" height="142" fill="#ffffff" />
          <rect y="284" width="640" height="142" fill="#000000" />
          <circle cx="320" cy="213" r="30" fill="#c09300" />
        </svg>
      );
    case 'lb': // Lebanon: Red, White with Cedar, Red
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="106" fill="#ed1c24" />
          <rect y="106" width="640" height="214" fill="#ffffff" />
          <rect y="320" width="640" height="106" fill="#ed1c24" />
          <polygon points="320,130 260,280 380,280" fill="#00a651" />
          <rect x="308" y="280" width="24" height="24" fill="#603813" />
        </svg>
      );
    case 'sy': // Syria: Red, White with two green stars, Black
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#ce1126" />
          <rect y="142" width="640" height="142" fill="#ffffff" />
          <rect y="284" width="640" height="142" fill="#000000" />
          <text x="240" y="235" fill="#007a3d" fontSize="60" textAnchor="middle">★</text>
          <text x="400" y="235" fill="#007a3d" fontSize="60" textAnchor="middle">★</text>
        </svg>
      );
    case 'ch': // Switzerland: Red with white cross
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#d52b1e" />
          <rect x="270" y="113" width="100" height="200" fill="#ffffff" />
          <rect x="220" y="163" width="200" height="100" fill="#ffffff" />
        </svg>
      );
    case 'ca': // Canada: Red, White, Red with maple leaf
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="160" height="426" fill="#ff0000" />
          <rect x="160" width="320" height="426" fill="#ffffff" />
          <rect x="480" width="160" height="426" fill="#ff0000" />
          <polygon points="320,130 350,190 400,190 360,225 375,280 320,250 265,280 280,225 240,190 290,190" fill="#ff0000" />
        </svg>
      );
    case 'au': // Australia: Blue with Union Jack & stars
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#00008b" />
          <rect width="320" height="213" fill="#012169" />
          <path d="M0,0 L320,213 M320,0 L0,213" stroke="#ffffff" strokeWidth="25" />
          <path d="M0,0 L320,213 M320,0 L0,213" stroke="#cc0000" strokeWidth="15" />
          <path d="M160,0 L160,213 M0,106 L320,106" stroke="#ffffff" strokeWidth="45" />
          <path d="M160,0 L160,213 M0,106 L320,106" stroke="#cc0000" strokeWidth="25" />
          <text x="480" y="240" fill="#ffffff" fontSize="45" textAnchor="middle">★ ★</text>
        </svg>
      );
    case 'jp': // Japan: White with red disc
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#ffffff" />
          <circle cx="320" cy="213" r="100" fill="#bc002d" />
        </svg>
      );
    case 'cn': // China: Red with yellow stars
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#ee1c25" />
          <text x="100" y="130" fill="#ffff00" fontSize="70" textAnchor="middle">★</text>
          <text x="180" y="80" fill="#ffff00" fontSize="26">★</text>
          <text x="210" y="120" fill="#ffff00" fontSize="26">★</text>
          <text x="210" y="170" fill="#ffff00" fontSize="26">★</text>
        </svg>
      );
    case 'se': // Sweden: Blue with yellow cross
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#006aa7" />
          <rect x="180" width="70" height="426" fill="#fecc00" />
          <rect y="178" width="640" height="70" fill="#fecc00" />
        </svg>
      );
    case 'no': // Norway: Red with blue/white cross
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#ba0c2f" />
          <rect x="160" width="100" height="426" fill="#ffffff" />
          <rect y="163" width="640" height="100" fill="#ffffff" />
          <rect x="185" width="50" height="426" fill="#00205b" />
          <rect y="188" width="640" height="50" fill="#00205b" />
        </svg>
      );
    case 'dk': // Denmark: Red with white cross
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#c60c30" />
          <rect x="180" width="60" height="426" fill="#ffffff" />
          <rect y="183" width="640" height="60" fill="#ffffff" />
        </svg>
      );
    case 'ru': // Russia: White, Blue, Red
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#ffffff" />
          <rect y="142" width="640" height="142" fill="#0039a6" />
          <rect y="284" width="640" height="142" fill="#d52b1e" />
        </svg>
      );
    case 'ir': // Iran: Green, White, Red with emblem
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#239f40" />
          <rect y="142" width="640" height="142" fill="#ffffff" />
          <rect y="284" width="640" height="142" fill="#da0000" />
          <text x="320" y="235" fill="#da0000" fontSize="56" fontWeight="bold" textAnchor="middle">🇮🇷</text>
        </svg>
      );
    case 'in': // India: Saffron, White, Green with Ashoka Chakra
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#ff9933" />
          <rect y="142" width="640" height="142" fill="#ffffff" />
          <rect y="284" width="640" height="142" fill="#138808" />
          <circle cx="320" cy="213" r="42" fill="none" stroke="#000080" strokeWidth="6" />
          <circle cx="320" cy="213" r="8" fill="#000080" />
        </svg>
      );
    case 'kr': // South Korea: White with Taegeuk
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#ffffff" />
          <circle cx="320" cy="213" r="95" fill="#c60c30" />
          <path d="M225,213 A95,95 0 0,0 415,213 A47.5,47.5 0 0,1 320,213 A47.5,47.5 0 0,0 225,213 Z" fill="#003478" />
        </svg>
      );
    case 'ye': // Yemen: Red, White, Black
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="142" fill="#ce1126" />
          <rect y="142" width="640" height="142" fill="#ffffff" />
          <rect y="284" width="640" height="142" fill="#000000" />
        </svg>
      );
    case 'ly': // Libya: Red, Black with white crescent/star, Green
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="106" fill="#e70013" />
          <rect y="106" width="640" height="214" fill="#000000" />
          <rect y="320" width="640" height="106" fill="#239e46" />
          <circle cx="320" cy="213" r="42" fill="#ffffff" />
          <circle cx="332" cy="213" r="36" fill="#000000" />
          <polygon points="340,213 358,219 350,213 358,207" fill="#ffffff" transform="scale(1.3) translate(-80, -45)" />
        </svg>
      );
    case 'tn': // Tunisia: Red with white circle and red crescent/star
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#e70013" />
          <circle cx="320" cy="213" r="90" fill="#ffffff" />
          <circle cx="320" cy="213" r="60" fill="#e70013" />
          <circle cx="335" cy="213" r="50" fill="#ffffff" />
          <polygon points="335,213 360,221 350,213 360,205" fill="#e70013" transform="scale(1.3) translate(-75, -45)" />
        </svg>
      );
    case 'dz': // Algeria: Green, White with red crescent/star
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="320" height="426" fill="#006233" />
          <rect x="320" width="320" height="426" fill="#ffffff" />
          <circle cx="320" cy="213" r="85" fill="#d21034" />
          <circle cx="340" cy="213" r="70" fill="#ffffff" />
          <text x="345" y="225" fill="#d21034" fontSize="48" textAnchor="middle">★</text>
        </svg>
      );
    case 'ma': // Morocco: Red with green pentagram
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#c1272d" />
          <polygon points="320,135 340,195 400,195 350,230 370,290 320,250 270,290 290,230 240,195 300,195" fill="none" stroke="#006233" strokeWidth="12" />
        </svg>
      );
    case 'sg': // Singapore: Red, White with crescent and 5 stars
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="213" fill="#ed2939" />
          <rect y="213" width="640" height="213" fill="#ffffff" />
          <circle cx="100" cy="106" r="50" fill="#ffffff" />
          <circle cx="115" cy="106" r="45" fill="#ed2939" />
          <text x="130" y="115" fill="#ffffff" fontSize="24">★</text>
        </svg>
      );
    case 'my': // Malaysia: Red/white stripes with blue canton
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#cc0000" />
          <path d="M0,30H640M0,91H640M0,152H640M0,213H640M0,274H640M0,335H640M0,396H640" stroke="#ffffff" strokeWidth="30" />
          <rect width="320" height="243" fill="#000066" />
          <circle cx="130" cy="120" r="60" fill="#ffcc00" />
          <circle cx="150" cy="120" r="50" fill="#000066" />
          <text x="180" y="130" fill="#ffcc00" fontSize="40">★</text>
        </svg>
      );
    case 'nz': // New Zealand: Blue with Union Jack and 4 red stars
      return (
        <svg viewBox="0 0 640 426" className="w-full h-full object-cover">
          <rect width="640" height="426" fill="#00247d" />
          <rect width="320" height="213" fill="#012169" />
          <path d="M0,0 L320,213 M320,0 L0,213" stroke="#ffffff" strokeWidth="25" />
          <path d="M0,0 L320,213 M320,0 L0,213" stroke="#cc0000" strokeWidth="15" />
          <path d="M160,0 L160,213 M0,106 L320,106" stroke="#ffffff" strokeWidth="45" />
          <path d="M160,0 L160,213 M0,106 L320,106" stroke="#cc0000" strokeWidth="25" />
          <text x="480" y="150" fill="#cc0000" stroke="#ffffff" strokeWidth="3" fontSize="38" textAnchor="middle">★</text>
          <text x="440" y="240" fill="#cc0000" stroke="#ffffff" strokeWidth="3" fontSize="38" textAnchor="middle">★</text>
          <text x="520" y="240" fill="#cc0000" stroke="#ffffff" strokeWidth="3" fontSize="38" textAnchor="middle">★</text>
          <text x="480" y="330" fill="#cc0000" stroke="#ffffff" strokeWidth="3" fontSize="38" textAnchor="middle">★</text>
        </svg>
      );
    default:
      return (
        <div className="w-full h-full bg-slate-200 flex items-center justify-center text-[10px] font-black text-slate-700 uppercase tracking-wider">
          {cleanCode || iso}
        </div>
      );
  }
};

export const FlagIcon: React.FC<FlagProps> = React.memo(({ 
  code = '', 
  flagEmoji, 
  className = "w-13 h-9 rounded-lg shadow-xs border border-slate-300",
  style
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const cleanCode = (code || '').toUpperCase().trim();
  
  // Resolve ISO code
  let iso = CURRENCY_TO_ISO[cleanCode] || 
            emojiToCountryCode(cleanCode) || 
            emojiToCountryCode(flagEmoji) || 
            (cleanCode.length === 2 ? cleanCode.toLowerCase() : null);

  // Special handler for Gold / XAU
  if (cleanCode === 'GOLD' || cleanCode === 'XAU' || flagEmoji === '🏅' || flagEmoji === '🥇') {
    return (
      <div 
        style={style}
        className={`bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 flex items-center justify-center rounded-lg border border-amber-400 shadow-xs text-amber-950 font-black shrink-0 ${className}`}
      >
        <svg className="w-5 h-5 drop-shadow-xs" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
        </svg>
      </div>
    );
  }

  // If no matching ISO code found, fallback to cleanCode or 'eu' default
  if (!iso) {
    iso = cleanCode.length === 3 ? cleanCode.substring(0, 2).toLowerCase() : 'eu';
  }

  // Dual-source strategy for Android TV WebView:
  // Primary CDN with immediate vector SVG fallback if network or image fails
  const pngSrc = `https://flagcdn.com/w160/${iso}.png`;

  return (
    <div 
      style={{
        aspectRatio: '3 / 2',
        width: style?.width || undefined,
        height: style?.height || undefined,
        minWidth: style?.width || undefined,
        minHeight: style?.height || undefined,
        overflow: 'hidden',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        ...style
      }}
      className={`rounded shadow-xs border border-slate-300/80 bg-slate-100 relative ${className}`}
    >
      {!imgFailed ? (
        <img
          src={pngSrc}
          alt={`علم ${cleanCode}`}
          className="w-full h-full object-cover select-none pointer-events-none block"
          loading="eager"
          decoding="async"
          crossOrigin="anonymous"
          onError={() => setImgFailed(true)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        renderInlineVectorFlag(iso, cleanCode)
      )}
    </div>
  );
});
