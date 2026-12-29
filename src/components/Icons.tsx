const shapes = {
  plane: <><path fill="#1377dd" stroke="none" d="M1 11 23 1 16 23 10 15 5 19 6 13Z"/><path stroke="#fff" strokeWidth="1.4" d="M6 13 20 4 10 15"/></>,
  play: <path d="M8 5v14l11-7Z" fill="currentColor"/>,
  arrow: <path d="M3 12h18m-7-7 7 7-7 7"/>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/></>,
  shield: <path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5Zm-4 9 3 3 5-5"/>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3v.2"/></>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
  share: <><path d="M14 5h6v6M20 5 10 15m8-1v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></>,
  mail: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 7 9-7"/></>,
};
export function Icon({ name, size = 20 }: { name: keyof typeof shapes; size?: number }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;
}

export function Brand() {
  return <span className="year-brand"><Icon name="plane" size={31} />未完待续</span>;
}
