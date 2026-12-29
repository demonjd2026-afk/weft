export function Crash() {
  return (
    <main className="empty tall">
      <h1>This page stopped working</h1>
      <p>Saved notes are safe on the server. Reload to continue.</p>
      <button type="button" className="button primary" onClick={() => window.location.assign('/')}>
        Reload Weft
      </button>
    </main>
  );
}
