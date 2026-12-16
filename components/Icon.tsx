'use client';

import React from 'react';

const P: Record<string, React.ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></>,
  tree: <><circle cx="5" cy="6" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="5" cy="18" r="2"/><path d="M7 6h5a2 2 0 012 2v2M7 18h5a2 2 0 002-2v-2M12 10v4"/></>,
  doc: <><path d="M6 2h9l5 5v15H6z"/><path d="M15 2v5h5M9 13h8M9 17h5"/></>,
  docplus: <><path d="M6 2h9l5 5v15H6z"/><path d="M15 2v5h5M12 12v6M9 15h6"/></>,
  receive: <><circle cx="12" cy="12" r="9"/><path d="M12 7v10M8 13l4 4 4-4"/></>,
  pay: <><circle cx="12" cy="12" r="9"/><path d="M12 17V7M8 11l4-4 4 4"/></>,
  check: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h6M6 13h4M14 15l2 2 4-5"/></>,
  wallet: <><rect x="2" y="6" width="20" height="14" rx="3"/><path d="M2 10h20M16 15h3"/><circle cx="17.5" cy="15" r="1"/></>,
  box: <><path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/></>,
  users: <><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 7M15.5 14a6 6 0 016 6"/></>,
  cart: <><circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M3 3h2l3 12h11l2.5-8H7"/></>,
  chart: <><path d="M3 3v18h18"/><path d="M7 15v-4M12 15V8M17 15v-6"/></>,
  journal: <><path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
  gear: <><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8l1.2 2.6 2.8-.7 1.1 2.6 2.8.7-.7 2.8 2.6 1.2-2.6 1.2.7 2.8-2.8.7-1.1 2.6-2.8-.7L12 21.2l-1.2-2.6-2.8.7-1.1-2.6-2.8-.7.7-2.8L2.2 12l2.6-1.2-.7-2.8 2.8-.7L8 4.7l2.8.7z"/></>,
  lock: <><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 018 0v3M12 14v3"/></>,
  bell: <><path d="M6 9a6 6 0 0112 0v5l2 3H4l2-3z"/><path d="M10 20a2 2 0 004 0"/></>,
  sms: <><path d="M21 12a8 8 0 01-8 8H4l2-3a8 8 0 1115-5z"/><path d="M8 11h8M8 15h5"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14 0 18M12 3c-3 3.5-3 14 0 18"/></>,
  plug: <><path d="M9 2v6M15 2v6M7 8h10v4a5 5 0 01-10 0zM12 17v5"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/></>,
  edit: <><path d="M4 20h4l11-11-4-4L4 16v4z"/><path d="M13 6l4 4"/></>,
  save: <><path d="M5 3h11l5 5v13H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></>,
  x: <><path d="M5 5l14 14M19 5L5 19"/></>,
  minus: <><path d="M5 12h14"/></>,
  maximize: <><rect x="5" y="5" width="14" height="14" rx="2"/></>,
  restore: <><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 16V6a1 1 0 011-1h10"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M12 11v6"/></>,
  spark: <><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>,
  chevD: <><path d="M6 9l6 6 6-6"/></>,
  chevL: <><path d="M14 6l-6 6 6 6"/></>,
  chevR: <><path d="M10 6l6 6-6 6"/></>,
  layers: <><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></>,
  building: <><rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/></>,
  bank: <><path d="M3 9l9-6 9 6M4 9v11h16V9M9 20v-6M12 20v-6M15 20v-6"/></>,
  scale: <><path d="M12 3v18M5 7h14M7 7l-3 6h6zM17 7l-3 6h6z"/><path d="M8 21h8"/></>,
  download: <><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></>,
  send: <><path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/></>,
  refresh: <><path d="M21 4v6h-6M3 20v-6h6"/><path d="M21 10a9 9 0 00-15-5M3 14a9 9 0 0015 5"/></>,
  stamp: <><path d="M5 21h14M6 17h12v4H6zM12 3a3 3 0 00-3 3c0 2 1 3 1 5H8a2 2 0 00-2 2v2h12v-2a2 2 0 00-2-2h-2c0-2 1-3 1-5a3 3 0 00-3-3z"/></>,
  print: <><path d="M6 9V3h12v6M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/></>,
  warn: <><path d="M12 3L2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/></>,
  sort: <><path d="M7 4v16M7 20l-3-3M7 20l3-3"/><path d="M17 20V4M17 4l-3 3M17 4l3 3"/></>,
  undo: <><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 016 6v1"/></>,
  coins: <><circle cx="9" cy="9" r="6"/><path d="M15.5 5.5a6 6 0 010 13M12 21a9 9 0 01-9-9"/></>,
  warehouse: <><path d="M3 21V9l9-6 9 6v12"/><path d="M7 21v-8h10v8M7 17h10"/></>,
  exchange: <><path d="M17 3l4 4-4 4M21 7H8M7 21l-4-4 4-4M3 17h13"/></>,
};

export default function Icon({ name, size }: { name: string; size?: number }) {
  const node = P[name] || P.info;
  return (
    <svg
      width={size || 16} height={size || 16} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden
    >
      {node}
    </svg>
  );
}
