function Privacy() {
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow">PRIVACY &amp; DATA</span>
          <h1>How PrepPilot handles your data.</h1>
        </div>
      </div>

      <section className="panel" style={{ lineHeight: 1.8 }}>
        <h3>Why camera access is requested</h3>
        <p>During an active interview, your camera feed is analyzed in the browser (MediaPipe Face Landmarker) to produce face-presence, framing, and engagement estimates for practice feedback. The raw video stream is not uploaded to the PrepPilot backend.</p>

        <h3>Why microphone access is requested</h3>
        <p>Your microphone captures your spoken answers so they can be transcribed (browser speech recognition where supported) and evaluated. Raw audio is kept in memory during the session and is not stored on the server.</p>

        <h3>What is recorded and saved</h3>
        <ul>
          <li>Your answer transcripts and their NLP evaluation scores, concept coverage, and feedback.</li>
          <li>Delivery metrics derived from your speech and camera analysis (speech rate, pauses, face presence, eye-contact estimate).</li>
          <li>Monitoring events (face missing, tab switched) with timestamps, stored on your interview session.</li>
          <li>Your profile details you choose to save, and any feedback you submit about the app.</li>
        </ul>

        <h3>What is shared</h3>
        <p>Answer text is evaluated server-side by the PrepPilot backend. Browser speech recognition may use your browser vendor's services depending on your browser. PrepPilot does not sell or share your account data as a product feature.</p>

        <h3>Your control</h3>
        <p>You can log out at any time, deny camera/microphone permission, type your answer instead of speaking, and choose not to submit app feedback. To request deletion of saved data, contact the project maintainer.</p>
      </section>
    </div>
  );
}


export default Privacy;
