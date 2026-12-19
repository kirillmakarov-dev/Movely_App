import type { ReactNode, SVGProps } from "react";

type IconName = "arrow" | "house" | "box" | "shield" | "check" | "truck" | "menu" | "close" | "help" | "pin" | "info" | "user" | "globe"
  | "sofa" | "fridge" | "washer" | "save" | "download" | "open" | "skip" | "clock" | "plus" | "trash"
  | "edit" | "copy" | "send" | "reload" | "logout" | "phone" | "list" | "calendar" | "resume";
const paths: Record<IconName, ReactNode> = {
  save: <path d="M4 3h12l5 5v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm3 0v6h9V3M7 21v-8h10v8" />,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />,
  open: <path d="M3 19V6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v2M3 19l3-8h16l-3 9H4Z" />,
  skip: <path d="m5 5 9 7-9 7V5ZM19 5v14" />,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7" />,
  edit: <path d="m4 16 12-12a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1Zm10-10 4 4" />,
  copy: <><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2" /></>,
  send: <path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3" />,
  reload: <path d="M20 10a8 8 0 1 0 0 5M20 4v6h-6" />,
  logout: <path d="M10 3H4v18h6m0-9h11m-5-5 5 5-5 5" />,
  phone: <><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2" /></>,
  list: <path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M8 15h2" /></>,
  resume: <path d="M3 4v6h6M3 10a9 9 0 1 1 1.3 7M12 8v5l3 2" />,
  sofa: <path d="M4 10V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3m-14 4h12v-2a2 2 0 0 1 4 0v4a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-4a2 2 0 0 1 4 0v2Zm-1 5v2m14-2v2" />,
  fridge: <><rect x="5" y="2" width="14" height="20" rx="3"/><path d="M5 10h14m-10-5v2m0 6v3" /></>,
  washer: <><rect x="4" y="2" width="16" height="20" rx="3"/><circle cx="12" cy="14" r="5"/><path d="M8 6h3m5 0h.1M8 14q1.5-1.5 4 0t4 0" /></>,
  pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3" /></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2" /></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" /></>,
  arrow: <path d="M19 12H5m6-6-6 6 6 6" />,
  house: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" /><path d="M9 21v-8h6v8M2 11l10-8 10 8" /></>,
  box: <><path d="m12 3 9 5v9l-9 5-9-5V8Z" /><path d="m3 8 9 5 9-5M12 13v9M7.5 5.5l9 5v4" /></>,
  shield: <><path d="m12 3 8 3v6c0 5-8 10-8 10S4 17 4 12V6Z" /><path d="m8 12 3 3 5-6" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  truck: <><path d="M1 4h13v13H1Zm13 5h4l4 4v4h-8" /><circle cx="5" cy="18" r="3" /><circle cx="18" cy="18" r="3" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 17h.01" /></>,
};

export default function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg data-icon={name} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>{paths[name]}</svg>;
}
