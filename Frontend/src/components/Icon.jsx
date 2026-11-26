function Icon({ n, s = 18 }) {
  const p = {
    width: s,
    height: s,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round'
  };

  const d = {
    dash: (
      <>
        <rect x="4" y="4" width="6" height="7" rx="1" />
        <rect x="14" y="4" width="6" height="4" rx="1" />
        <rect x="14" y="12" width="6" height="8" rx="1" />
        <rect x="4" y="15" width="6" height="5" rx="1" />
      </>
    ),

    video: (
      <>
        <rect x="3" y="6" width="14" height="12" rx="2" />
        <path d="m17 10 4-2v8l-4-2z" />
      </>
    ),

    file: (
      <>
        <path d="M6 3h9l4 4v14H6z" />
        <path d="M14 3v5h5M9 13h6M9 17h5" />
      </>
    ),

    user: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20c.7-3.1 3.1-5 7-5s6.3 1.9 7 5" />
      </>
    ),

    search: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),

    play: <path d="m9 6 9 6-9 6z" />,

    arrow: (
      <>
        <path d="M5 12h13" />
        <path d="M14 7l5 5-5 5" />
      </>
    ),

    upload: (
      <>
        <path d="M12 16V4m-5 5 5-5 5 5M5 20h14" />
      </>
    ),

    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),

    check: <path d="m5 12 4 4L19 6" />,

    eye: (
      <>
        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
        <circle cx="12" cy="12" r="2.5" />
      </>
    ),

    menu: (
      <>
        <path d="M4 7h16M4 12h16M4 17h16" />
      </>
    ),

    download: (
      <>
        <path d="M12 4v11m-5-4 5 5 5-5M5 20h14" />
      </>
    ),

    star: (
      <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z" />
    )
  };

  return <svg {...p}>{d[n]}</svg>;
}


export { Icon };
