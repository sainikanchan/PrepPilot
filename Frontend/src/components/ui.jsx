function Metric({ t, v, n, bar }) {
  return (
    <div className="metric">

      <span>{t}</span>

      <b>{v}</b>

      {bar && (
        <div className="mini">
          <i />
        </div>
      )}

      <small>{n}</small>

    </div>
  );
}


function Title({ t, d, compact }) {
  return (
    <div
      className={
        compact
          ? 'title compact'
          : 'title'
      }
    >
      <h2>{t}</h2>

      {d && <p>{d}</p>}
    </div>
  );
}


export { Metric, Title };
