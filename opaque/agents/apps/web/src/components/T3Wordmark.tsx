import type { SVGProps } from "react";

export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M92 92H360.8L512 512L663.2 92H932V360.8L512 512L932 663.2V932H663.2L512 512L360.8 932H92V663.2L512 512L92 360.8Z"
        fill="currentColor"
      />
    </svg>
  );
}
