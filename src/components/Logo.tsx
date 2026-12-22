interface LogoProps {
  className?: string;
}

export function ClassRescueLogo({ className = 'w-8 h-8' }: LogoProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#254EDB" />
      <rect x="7.5" y="9.5" width="9" height="6" rx="1.5" fill="white" fillOpacity="0.95" />
      <rect x="19.5" y="9.5" width="9" height="6" rx="1.5" fill="white" fillOpacity="0.45" />
      <rect x="7.5" y="18.5" width="9" height="6" rx="1.5" fill="white" fillOpacity="0.45" />
      <path
        d="M19.5 22L22.5 25L29 18"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
