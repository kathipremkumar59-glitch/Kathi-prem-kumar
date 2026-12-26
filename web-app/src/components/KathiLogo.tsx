"use client";

interface KathiLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
}

/**
 * Original Kathi AI geometric prism-K emblem.
 */
export function KathiLogo({
  size = 34,
  showWordmark = true,
  subtitle,
}: KathiLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Kathi AI logo"
        className="shrink-0"
      >
        <rect
          width="40"
          height="40"
          rx="11"
          fill="url(#kathi-bg)"
        />
        {/* Left vertical pillar of K */}
        <path
          d="M12.5 10.5C12.5 9.67 13.17 9 14 9H16C16.83 9 17.5 9.67 17.5 10.5V29.5C17.5 30.33 16.83 31 16 31H14C13.17 31 12.5 30.33 12.5 29.5V10.5Z"
          fill="#FFFFFF"
        />
        {/* Upper diagonal prism arm */}
        <path
          d="M18.6 19.6L26.8 10.2C27.3 9.63 28.15 9.54 28.75 10.02L29.6 10.7C30.22 11.19 30.31 12.1 29.79 12.7L22.2 21.3L18.6 19.6Z"
          fill="#CCFBF1"
        />
        {/* Lower diagonal prism arm */}
        <path
          d="M18.6 20.4L22.4 18.8L29.9 28.2C30.38 28.8 30.28 29.68 29.67 30.16L28.8 30.84C28.18 31.32 27.3 31.21 26.82 30.6L18.6 20.4Z"
          fill="#FFFFFF"
        />
        {/* Origin spark diamond */}
        <path
          d="M29.5 6.5L30.6 8.9L33 10L30.6 11.1L29.5 13.5L28.4 11.1L26 10L28.4 8.9L29.5 6.5Z"
          fill="#FDE68A"
        />
        <defs>
          <linearGradient
            id="kathi-bg"
            x1="0"
            y1="0"
            x2="40"
            y2="40"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#0F766E" />
            <stop offset="1" stopColor="#0D9488" />
          </linearGradient>
        </defs>
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-tight">
          <span className="font-bold tracking-tight text-[15px] text-[var(--text-primary)]">
            Kathi <span className="text-[var(--accent)]">AI</span>
          </span>
          {subtitle && (
            <span className="text-[11px] text-[var(--text-muted)]">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
