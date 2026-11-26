function NotFound() {

  return (
    <div className="simple">

      <div className="simple-card">

        <span className="eyebrow">
          404
        </span>

        <h1>
          Page not found
        </h1>

        <p>
          The page you're looking for doesn't exist.
        </p>

        <button
          className="primary"
          onClick={() =>
            (window.location.href =
              '/dashboard')
          }
        >
          Back to dashboard
        </button>

      </div>

    </div>
  );
}


export default NotFound;
