import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icon';

function Interview() {
  const nav = useNavigate();
  const { user } = useAuth();

  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);

  const [i, setI] = useState(0);
  const [sec, setSec] = useState(900);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  // Shown when the server rejects an answer after the time limit (408).
  const [answerError, setAnswerError] = useState('');

  // Voice analysis state
  const [recording, setRecording] = useState(false);
  const [speechActive, setSpeechActive] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('Microphone not started');

  // Webcam / visual analysis state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('Camera not started');
  const [visualMetrics, setVisualMetrics] = useState({
    faceDetected: false,
    facePresentPercent: 0,
    centeredPercent: 0,
    cameraFacingPercent: 0,
    eyeContactEstimatePercent: 0,
    smileSignalPercent: 0,
    neutralExpressionPercent: 0,
    expressionSamples: 0,
    samples: 0
  });

  const [speechMetrics, setSpeechMetrics] = useState({
    durationSeconds: 0,
    wordCount: 0,
    wordsPerMinute: 0,
    pauseCount: 0
  });

  const [confidenceAnalysis, setConfidenceAnalysis] = useState({
    score: 0,
    label: 'Waiting for analysis',
    eyeContact: 0,
    speechPace: 0,
    pauseControl: 0,
    facePresence: 0,
    expressionEngagement: 0
  });

  const recorderRef = React.useRef(null);
  const chunksRef = React.useRef([]);
  const recordingStartRef = React.useRef(0);
  const lastSpeechRef = React.useRef(0);
  const pauseCountRef = React.useRef(0);
  const recognitionRef = React.useRef(null);
  const finalTranscriptRef = React.useRef('');
  const recognitionEvidenceRef = React.useRef(false);

  const videoRef = React.useRef(null);
  const cameraStreamRef = React.useRef(null);
  const faceLandmarkerRef = React.useRef(null);
  const visualSampleTimerRef = React.useRef(null);
  const lastVideoTimeRef = React.useRef(-1);
  const lastFaceSeenRef = React.useRef(0);
  const faceWarningActiveRef = React.useRef(false);
  const faceRecoveredTimerRef = React.useRef(null);
  const [faceMissing, setFaceMissing] = React.useState(false);
  const [faceRecovered, setFaceRecovered] = React.useState(false);
  const [completedReport, setCompletedReport] = React.useState(null);
  const [feedbackRating, setFeedbackRating] = React.useState(0);
  const [feedbackComment, setFeedbackComment] = React.useState('');
  const [feedbackState, setFeedbackState] = React.useState('idle'); // idle | submitting | thanks | error
  const [feedbackError, setFeedbackError] = React.useState('');
  const [terminated, setTerminated] = React.useState(false);
  const [terminating, setTerminating] = React.useState(false);
  const [terminationConfirmed, setTerminationConfirmed] = React.useState(null);
  const terminatedRef = React.useRef(false);
  const visualStatsRef = React.useRef({
    samples: 0,
    facePresent: 0,
    centered: 0,
    cameraFacing: 0,
    smile: 0,
    neutral: 0,
    expressionSamples: 0
  });

  const startCameraAnalysis = async () => {
    if (cameraActive || busy) return;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('Camera and microphone access is not supported in this browser.');
        return;
      }
      setCameraStatus('Requesting camera and microphone permission…');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
      });
      const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
        .find((type) => window.MediaRecorder?.isTypeSupported(type));
      if (!window.MediaRecorder || !mimeType) {
        stream.getTracks().forEach((track) => track.stop());
        setCameraStatus('This browser cannot record combined audio and video in a supported format. Try current Chrome or Edge.');
        return;
      }
      cameraStreamRef.current = stream;
      chunksRef.current = [];
      recognitionEvidenceRef.current = false;
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onerror = () => setCameraStatus('Recording failed. Retry camera and microphone access.');
      recorder.start(1000);
      recorderRef.current = recorder;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      visualStatsRef.current = { samples: 0, facePresent: 0, centered: 0, cameraFacing: 0, smile: 0, neutral: 0, expressionSamples: 0 };
      lastFaceSeenRef.current = Date.now();
      faceWarningActiveRef.current = false;
      lastVideoTimeRef.current = -1;
      setCameraActive(true);
      setRecording(true);
      setCameraStatus('Camera, microphone, and combined recording are active. Raw media stays in memory.');
      startVoiceAnalysis();
      try {
        const vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm');
        faceLandmarkerRef.current = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', delegate: 'GPU' },
          runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5, outputFaceBlendshapes: true
        });
      } catch {
        faceLandmarkerRef.current = null;
        setVisualMetrics({
          faceDetected: false, facePresentPercent: 0, centeredPercent: 0,
          cameraFacingPercent: 0, eyeContactEstimatePercent: 0,
          smileSignalPercent: 0, neutralExpressionPercent: 0,
          expressionSamples: 0, samples: 0
        });
        setCameraStatus('Camera, microphone, and recording are active, but face analysis could not start (model or WASM loading failed). Metrics remain unavailable rather than showing false 0% values.');
      }
    } catch (e) {
      setCameraStatus(e.name === 'NotAllowedError'
        ? 'Camera or microphone permission was denied. Allow both and retry.'
        : e.name === 'NotFoundError'
        ? 'Camera or microphone not found. Connect devices and retry.'
        : 'Could not start camera and microphone. Check device access and retry.');
    }
  };

  const stopCameraAnalysis = () => {
    if (visualSampleTimerRef.current) {
      clearInterval(visualSampleTimerRef.current);
      visualSampleTimerRef.current = null;
    }
    if (faceRecoveredTimerRef.current) {
      clearTimeout(faceRecoveredTimerRef.current);
      faceRecoveredTimerRef.current = null;
    }
    faceWarningActiveRef.current = false;
    setFaceMissing(false);
    setFaceRecovered(false);

    if (cameraStreamRef.current) {
      if (recorderRef.current) {
        try {
          recorderRef.current.onstop = () => { chunksRef.current = []; };
          if (recorderRef.current.state !== 'inactive') recorderRef.current.stop();
        } catch { /* best-effort: ignore */ }
        recorderRef.current = null;
      }
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    if (faceLandmarkerRef.current) {
      try {
        faceLandmarkerRef.current.close();
      } catch { /* best-effort: ignore */ }
      faceLandmarkerRef.current = null;
    }

    lastVideoTimeRef.current = -1;

    setCameraActive(false);
    setCameraStatus('Camera stopped');
  };

  React.useEffect(() => {
    if (session?.status === 'active') startCameraAnalysis();
  }, [session?.sessionId]);

  React.useEffect(() => {
    if (!cameraActive) return;

    const sample = () => {
      const stats = visualStatsRef.current;
      const landmarker = faceLandmarkerRef.current;
      const video = videoRef.current;

      if (!landmarker || !video || video.readyState < 2) {
        return;
      }

      const now = performance.now();

      if (video.currentTime === lastVideoTimeRef.current) {
        return;
      }

      lastVideoTimeRef.current = video.currentTime;
      stats.samples += 1;

      try {
        const result = landmarker.detectForVideo(video, now);
        const faces = result.faceLandmarks || [];
        const blendshapes = result.faceBlendshapes?.[0]?.categories || [];

        // Face-visibility monitoring: only flag after a continuous grace
        // period so single missed frames do not spam warnings.
        if (faces.length > 0) {
          lastFaceSeenRef.current = Date.now();
          if (faceWarningActiveRef.current) {
            faceWarningActiveRef.current = false;
            setFaceMissing(false);
            setFaceRecovered(true);
            api('/interviews/monitoring-event', { method: 'POST', body: JSON.stringify({ type: 'face_restored' }) }).catch(() => {});
            if (faceRecoveredTimerRef.current) clearTimeout(faceRecoveredTimerRef.current);
            faceRecoveredTimerRef.current = setTimeout(() => setFaceRecovered(false), 2500);
          }
        } else if (!faceWarningActiveRef.current && lastFaceSeenRef.current && Date.now() - lastFaceSeenRef.current >= 3000) {
          faceWarningActiveRef.current = true;
          setFaceMissing(true);
          setFaceRecovered(false);
          api('/interviews/monitoring-event', { method: 'POST', body: JSON.stringify({ type: 'face_missing' }) }).catch(() => {});
        }

        if (faces.length > 0) {
          stats.facePresent += 1;

          const landmarks = faces[0];

          const xs = landmarks.map((point) => point.x);
          const ys = landmarks.map((point) => point.y);

          const minX = Math.min(...xs);
          const maxX = Math.max(...xs);
          const minY = Math.min(...ys);
          const maxY = Math.max(...ys);

          const faceCenterX = (minX + maxX) / 2;
          const faceCenterY = (minY + maxY) / 2;

          const horizontallyCentered =
            faceCenterX >= 0.30 && faceCenterX <= 0.70;

          const verticallyCentered =
            faceCenterY >= 0.25 && faceCenterY <= 0.75;

          if (horizontallyCentered) {
            stats.centered += 1;
          }

          // Estimate camera-facing gaze using iris position.
          const leftEyeOuter = landmarks[33];
          const leftEyeInner = landmarks[133];
          const rightEyeInner = landmarks[362];
          const rightEyeOuter = landmarks[263];

          const leftIris = [468, 469, 470, 471, 472]
            .map((index) => landmarks[index])
            .filter(Boolean);

          const rightIris = [473, 474, 475, 476, 477]
            .map((index) => landmarks[index])
            .filter(Boolean);

          const averagePoint = (points) => {
            if (!points.length) return null;

            return points.reduce(
              (sum, point) => ({
                x: sum.x + point.x,
                y: sum.y + point.y
              }),
              { x: 0, y: 0 }
            );
          };

          const leftSum = averagePoint(leftIris);
          const rightSum = averagePoint(rightIris);

          const leftIrisCenter = leftSum
            ? {
                x: leftSum.x / leftIris.length,
                y: leftSum.y / leftIris.length
              }
            : null;

          const rightIrisCenter = rightSum
            ? {
                x: rightSum.x / rightIris.length,
                y: rightSum.y / rightIris.length
              }
            : null;

          const eyeRatio = (iris, outer, inner) => {
            if (!iris || !outer || !inner) return null;

            const width = Math.abs(inner.x - outer.x);

            if (width < 0.001) return null;

            return (
              (iris.x - Math.min(outer.x, inner.x)) /
              width
            );
          };

          const leftRatio = eyeRatio(
            leftIrisCenter,
            leftEyeOuter,
            leftEyeInner
          );

          const rightRatio = eyeRatio(
            rightIrisCenter,
            rightEyeOuter,
            rightEyeInner
          );

          const gazeValues = [leftRatio, rightRatio].filter(
            (value) => value !== null && Number.isFinite(value)
          );

          let gazeLooksCentered = false;

          if (gazeValues.length === 2) {
            const averageGaze =
              (gazeValues[0] + gazeValues[1]) / 2;

            gazeLooksCentered =
              averageGaze >= 0.35 &&
              averageGaze <= 0.65;
          }

          if (
            horizontallyCentered &&
            verticallyCentered &&
            gazeLooksCentered
          ) {
            stats.cameraFacing += 1;
          }

          // Observable facial-movement signals from MediaPipe blendshapes.
          const blendshapeScore = (name) =>
            blendshapes.find(
              (item) => item.categoryName === name
            )?.score || 0;

          const smileScore =
            (
              blendshapeScore('mouthSmileLeft') +
              blendshapeScore('mouthSmileRight')
            ) / 2;

          const frownScore =
            (
              blendshapeScore('mouthFrownLeft') +
              blendshapeScore('mouthFrownRight')
            ) / 2;

          const browDownScore =
            (
              blendshapeScore('browDownLeft') +
              blendshapeScore('browDownRight')
            ) / 2;

          const jawOpenScore =
            blendshapeScore('jawOpen');

          stats.expressionSamples += 1;

          if (smileScore >= 0.35) {
            stats.smile += 1;
          }

          const expressionMovement = Math.max(
            smileScore,
            frownScore,
            browDownScore,
            jawOpenScore
          );

          if (expressionMovement < 0.25) {
            stats.neutral += 1;
          }
        }

        const facePresentPercent = Math.round(
          (stats.facePresent / stats.samples) * 100
        );

        const centeredPercent = Math.round(
          (stats.centered / stats.samples) * 100
        );

        const eyeContactEstimatePercent = Math.round(
          (stats.cameraFacing / stats.samples) * 100
        );

        const smileSignalPercent = stats.expressionSamples
          ? Math.round(
              (stats.smile / stats.expressionSamples) * 100
            )
          : 0;

        const neutralExpressionPercent = stats.expressionSamples
          ? Math.round(
              (stats.neutral / stats.expressionSamples) * 100
            )
          : 0;

        setVisualMetrics({
          faceDetected: faces.length > 0,
          facePresentPercent,
          centeredPercent,
          cameraFacingPercent: eyeContactEstimatePercent,
          eyeContactEstimatePercent,
          smileSignalPercent,
          neutralExpressionPercent,
          expressionSamples: stats.expressionSamples,
          samples: stats.samples
        });
      } catch {
        setCameraStatus(
          'Camera active · face analysis temporarily unavailable'
        );
      }
    };

    const timer = setInterval(sample, 250);
    visualSampleTimerRef.current = timer;

    return () => {
      clearInterval(timer);

      if (visualSampleTimerRef.current === timer) {
        visualSampleTimerRef.current = null;
      }
    };
  }, [cameraActive]);

  const calculateConfidence = () => {
    /*
      This is an interview-delivery estimate, not a psychological
      measurement of a person's true confidence.

      We normalize observable signals into 0–100 components and combine
      them into one coaching score.
    */

    const eyeContact = visualMetrics.eyeContactEstimatePercent;

    const facePresence = visualMetrics.facePresentPercent;

    const expressionEngagement = Math.min(
      100,
      Math.round(
        visualMetrics.smileSignalPercent +
        visualMetrics.neutralExpressionPercent * 0.6
      )
    );

    // Comfortable conversational speaking pace is treated as the target.
    const liveWords = notes.trim().split(/\s+/).filter(Boolean).length;
    const liveDuration = Math.max(1, (Date.now() - recordingStartRef.current) / 1000);
    const hasSpeechData = recognitionEvidenceRef.current && liveWords > 0;
    const wpm = hasSpeechData ? (speechMetrics.wordsPerMinute || Math.round((liveWords / liveDuration) * 60)) : 0;
    let speechPace;

    if (wpm === 0) {
      speechPace = 0;
    } else if (wpm >= 120 && wpm <= 165) {
      speechPace = 100;
    } else if (wpm >= 100 && wpm < 120) {
      speechPace = 85;
    } else if (wpm > 165 && wpm <= 190) {
      speechPace = 80;
    } else if (wpm >= 80 && wpm < 100) {
      speechPace = 65;
    } else if (wpm > 190 && wpm <= 220) {
      speechPace = 60;
    } else {
      speechPace = 45;
    }

    // Fewer pauses is not automatically "better"; this rewards moderate
    // pauses while avoiding a zero score when pauses are present.
    const pauseCount = hasSpeechData ? (speechMetrics.pauseCount || pauseCountRef.current) : 0;
    const pauseControl =
      pauseCount === 0
        ? 75
        : pauseCount <= 2
        ? 100
        : pauseCount <= 4
        ? 85
        : pauseCount <= 6
        ? 70
        : 55;

    const score = Math.round(
      eyeContact * 0.25 +
      speechPace * 0.20 +
      pauseControl * 0.15 +
      facePresence * 0.15 +
      expressionEngagement * 0.15 +
      50 * 0.10
    );

    const safeScore = Math.max(
      0,
      Math.min(100, score)
    );

    const hasDeliveryData = visualMetrics.samples > 0 || hasSpeechData;
    const deliveryScore = hasDeliveryData ? safeScore : 0;

    const label =
      !hasDeliveryData
        ? 'No delivery data available'
        : safeScore >= 85
        ? 'Strong delivery'
        : safeScore >= 70
        ? 'Good delivery'
        : safeScore >= 55
        ? 'Developing delivery'
        : 'Needs practice';
    const signals = hasDeliveryData
      ? { eyeContact, speechPace, pauseControl, facePresence, expressionEngagement }
      : { eyeContact: 0, speechPace: 0, pauseControl: 0, facePresence: 0, expressionEngagement: 0 };

    setConfidenceAnalysis({
      score: deliveryScore,
      label,
      ...signals
    });

    return {
      score: deliveryScore,
      label,
      ...signals
    };
  };

  // Declared as a hoisted function so startCameraAnalysis (defined above)
  // can call it without hitting the temporal dead zone.
  async function startVoiceAnalysis() {
    if (recognitionRef.current) return;

    try {
      if (!cameraStreamRef.current) {
        setVoiceStatus('Start camera and microphone recording before speaking.');
        return;
      }

      pauseCountRef.current = 0;
      recordingStartRef.current = Date.now();
      lastSpeechRef.current = recordingStartRef.current;

      const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();

        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event) => {
          // SpeechRecognition can send the same phrase several times while
          // changing an interim result into a final result. Never append an
          // interim result directly to the answer box, otherwise words can
          // appear twice (for example: "hello hello").
          let interimTranscript = '';
          let hasFinalSpeech = false;

          for (let x = event.resultIndex; x < event.results.length; x++) {
            const text = event.results[x][0].transcript.trim();

            if (!text) continue;

            if (event.results[x].isFinal) {
              finalTranscriptRef.current =
                `${finalTranscriptRef.current} ${text}`.trim();
              hasFinalSpeech = true;
            } else {
              interimTranscript =
                `${interimTranscript} ${text}`.trim();
            }
          }

          const now = Date.now();

          if (
            hasFinalSpeech &&
            lastSpeechRef.current &&
            now - lastSpeechRef.current > 1200
          ) {
            pauseCountRef.current += 1;
          }

          if (hasFinalSpeech || interimTranscript) {
            lastSpeechRef.current = now;
          }

          const combinedTranscript = [
            finalTranscriptRef.current,
            interimTranscript
          ]
            .filter(Boolean)
            .join(' ')
            .trim();

          if (combinedTranscript) {
            recognitionEvidenceRef.current = true;
            setNotes(combinedTranscript);
          }
        };

        recognition.onerror = (event) => {
          if (event.error === 'not-allowed') {
            setVoiceStatus('Microphone permission was denied');
          } else {
            setVoiceStatus('Voice transcription unavailable');
          }
          recognitionRef.current = null;
          setSpeechActive(false);
          try { recognition.stop(); } catch { /* best-effort: ignore */ }
        };

        recognition.onend = () => {
          if (recognitionRef.current === recognition) {
            window.setTimeout(() => {
              if (recognitionRef.current === recognition) {
                try { recognition.start(); } catch { /* best-effort: ignore */ }
              }
            }, 150);
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
        setSpeechActive(true);
        setVoiceStatus('Listening and recording…');
      } else {
        setSpeechActive(false);
        setVoiceStatus('Recording… transcription is not supported in this browser');
      }
    } catch (e) {
      setVoiceStatus(
        e.name === 'NotAllowedError'
          ? 'Microphone permission was denied'
          : 'Could not access microphone'
      );
    }
  }

  const stopVoiceAnalysis = () => {
    if (!speechActive) return;

    const durationSeconds = Math.max(
      1,
      Math.round(
        (Date.now() - recordingStartRef.current) / 1000
      )
    );

    const wordCount = notes
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .length;

    const wordsPerMinute = Math.round(
      (wordCount / durationSeconds) * 60
    );

    const nextSpeechMetrics = {
      durationSeconds,
      wordCount,
      wordsPerMinute,
      pauseCount: pauseCountRef.current
    };

    setSpeechMetrics(nextSpeechMetrics);

    setTimeout(() => {
      calculateConfidence();
    }, 0);

    setSpeechActive(false);
    setVoiceStatus('Speech recognition paused; camera and combined recording continue.');

    try {
      recognitionRef.current?.stop();
    } catch { /* best-effort: ignore */ }

    recognitionRef.current = null;


  };

  React.useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch { /* best-effort: ignore */ }

      if (recorderRef.current) {
        try {
          recorderRef.current.stop();
        } catch { /* best-effort: ignore */ }

        recorderRef.current.stream
          .getTracks()
          .forEach((track) => track.stop());
      }

      if (visualSampleTimerRef.current) {
        clearInterval(visualSampleTimerRef.current);
      }

      if (faceRecoveredTimerRef.current) {
        clearTimeout(faceRecoveredTimerRef.current);
      }

      if (cameraStreamRef.current) {
        cameraStreamRef.current
          .getTracks()
          .forEach((track) => track.stop());
      }
    };
  }, []);

  React.useEffect(() => {
    if (
      !cameraActive &&
      speechMetrics.durationSeconds === 0 &&
      visualMetrics.samples === 0
    ) {
      return;
    }

    calculateConfidence();
  }, [
    cameraActive,
    speechMetrics.durationSeconds,
    speechMetrics.wordCount,
    speechMetrics.wordsPerMinute,
    speechMetrics.pauseCount,
    visualMetrics.facePresentPercent,
    visualMetrics.eyeContactEstimatePercent,
    visualMetrics.smileSignalPercent,
    visualMetrics.neutralExpressionPercent
  ]);

  React.useEffect(() => {
    if (session?.status !== 'active') return undefined;

    let terminationStarted = false;

    const terminateOnce = async () => {
      if (terminationStarted || terminatedRef.current) return;
      terminationStarted = true;
      setTerminating(true);
      try {
        await api('/interviews/terminate', {
          method: 'POST',
          body: JSON.stringify({ reason: 'tab_switch', occurredAt: new Date().toISOString() })
        });
        setTerminationConfirmed(true);
        setSession((current) => current ? { ...current, status: 'terminated' } : current);
      } catch {
        // Server persistence failed — block interaction and tell the user.
        setTerminationConfirmed(false);
      }
      setTerminated(true);
      terminatedRef.current = true;
      try { stopVoiceAnalysis(); } catch { /* best-effort: ignore */ }
      try { stopCameraAnalysis(); } catch { /* best-effort: ignore */ }
      setTerminating(false);
    };

    const onVisibility = () => {
      if (document.hidden) terminateOnce();
    };

    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [session?.status, session?.sessionId]);

  React.useEffect(() => {
    api('/interviews/current')
      .then((d) => {
        setSession(d.session);
        if (d.session) {
          if (d.session.status === 'terminated') {
            setTerminated(true);
            terminatedRef.current = true;
            setTerminationConfirmed(true);
          }
          setI(d.session.currentQuestionIndex);
          setSec(d.session.timerSeconds);
        } else {
          localStorage.removeItem(`pp_session_${user?.id || 'guest'}`);
        }
        setSessionLoading(false);
      })
      .catch(() => setSessionLoading(false));
  }, [user?.id]);


  React.useEffect(() => {

    if (sec <= 0) return;

    const x = setInterval(
      () =>
        setSec((v) =>
          Math.max(0, v - 1)
        ),
      1000
    );

    return () =>
      clearInterval(x);

  }, [sec]);


  const advance = async (skip = false) => {

    if (busy || terminated || terminating) return;

    setBusy(true);
    setAnswerError('');

    try {

      if (!skip) {
        if (!notes.trim()) throw new Error('Please speak or type an answer before continuing, or choose Skip question explicitly.');

        // Calculate from the latest live metrics immediately before
        // sending the answer, so the backend receives the current values.
        const confidence = calculateConfidence();
        const answerText = notes.trim();
        const durationSeconds = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
        const wordCount = answerText.split(/\s+/).filter(Boolean).length;
        const speechRate = recognitionEvidenceRef.current ? Math.round((wordCount / durationSeconds) * 60) : 0;

        await api(
          '/interviews/answer',
          {
            method: 'POST',
            body: JSON.stringify({
              answer: answerText,
              durationSeconds,
              wordCount,
              speechRate,
              pauseCount: pauseCountRef.current,

              // Confidence-analysis metrics
              confidenceScore: confidence.score,
              eyeContactScore: confidence.eyeContact,
              speechPaceScore: confidence.speechPace,
              pauseControlScore: confidence.pauseControl,
              facePresenceScore: confidence.facePresence,
              expressionEngagementScore:
                confidence.expressionEngagement
            })
          }
        );
      } else {
        await api('/interviews/skip', { method: 'POST' });
      }


      if (
        i >=
        session.questions.length - 1
      ) {

        const done = await api(
          '/interviews/complete',
          {
            method: 'POST'
          }
        );

        stopVoiceAnalysis();
        stopCameraAnalysis();

        setCompletedReport(done);

        return;
      }


      const d = await api(
        '/interviews/next',
        {
          method: 'POST'
        }
      );

      setSession(d.session);
      setI(
        d.session.currentQuestionIndex
      );
      setSec(
        d.session.timerSeconds
      );
      setNotes('');
      finalTranscriptRef.current = '';
      recognitionEvidenceRef.current = false;
      recordingStartRef.current = Date.now();
      pauseCountRef.current = 0;
      setSpeechMetrics({
        durationSeconds: 0,
        wordCount: 0,
        wordsPerMinute: 0,
        pauseCount: 0
      });
      setConfidenceAnalysis({
        score: 0,
        label: 'Waiting for analysis',
        eyeContact: 0,
        speechPace: 0,
        pauseControl: 0,
        facePresence: 0,
        expressionEngagement: 0
      });
      visualStatsRef.current = {
        samples: 0,
        facePresent: 0,
        centered: 0,
        cameraFacing: 0,
        smile: 0,
        neutral: 0,
        expressionSamples: 0
      };
      lastVideoTimeRef.current = -1;
      setVisualMetrics({
        faceDetected: false,
        facePresentPercent: 0,
        centeredPercent: 0,
        cameraFacingPercent: 0,
        eyeContactEstimatePercent: 0,
        smileSignalPercent: 0,
        neutralExpressionPercent: 0,
        expressionSamples: 0,
        samples: 0
      });
      setVoiceStatus('Ready for the next answer. Camera and recording remain active.');
      try { recognitionRef.current?.stop(); } catch { /* best-effort: ignore */ }
      recognitionRef.current = null;
      setSpeechActive(false);
      window.setTimeout(() => startVoiceAnalysis(), 0);
      faceWarningActiveRef.current = false;
      lastFaceSeenRef.current = Date.now();
      setFaceMissing(false);
      setFaceRecovered(false);
      if (faceRecoveredTimerRef.current) clearTimeout(faceRecoveredTimerRef.current);

    } catch (e) {

      if (e.status === 408) {
        // Server-side deadline passed: the answer was rejected, not saved.
        setAnswerError(
          'Time limit reached — your answer was not accepted. Skip the question to move on, or start a new session if the timer keeps expiring.'
        );
      } else {
        alert(e.message);
      }

    } finally {

      setBusy(false);

    }
  };

  const exitInterview = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api('/interviews/exit', { method: 'POST' });
      stopVoiceAnalysis();
      stopCameraAnalysis();
      localStorage.removeItem(`pp_session_${user?.id || 'guest'}`);
      nav('/dashboard');
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  };


  if (terminated) {

    return (

      <div className="page">

        <section className="panel" style={{ maxWidth: '620px', margin: '40px auto' }}>

          <span className="eyebrow">SESSION ENDED</span>

          <h2>Interview Terminated</h2>

          <p>
            Your interview session has been automatically ended because you switched away from the
            interview tab. You cannot continue this session. Please start a new interview if you
            wish to try again.
          </p>

          {terminationConfirmed === false && (
            <p className="error">Termination could not be confirmed by the server. Further interview interaction is disabled; please reload and contact support if the session still appears active.</p>
          )}

          <button className="primary" onClick={() => nav('/dashboard')} style={{ marginTop: '14px' }}>
            Back to dashboard
          </button>

        </section>

      </div>

    );
  }

  if (completedReport) {

    const submitFeedback = async () => {
      if (feedbackRating < 1 || feedbackRating > 5) {
        setFeedbackError('Please select a rating from 1 to 5 stars.');
        return;
      }
      setFeedbackState('submitting');
      setFeedbackError('');
      try {
        await api('/feedback', {
          method: 'POST',
          body: JSON.stringify({
            sessionId: completedReport.sessionId,
            rating: feedbackRating,
            comment: feedbackComment.trim()
          })
        });
        setFeedbackState('thanks');
      } catch (e) {
        setFeedbackState('error');
        setFeedbackError(e.message);
      }
    };

    return (
      <div className="page">
        <section className="panel" style={{ maxWidth: '620px', margin: '40px auto' }}>
          <span className="eyebrow">INTERVIEW COMPLETE</span>
          <h2>How was your interview experience?</h2>
          <p>Your answer feedback and delivery analysis are ready in your report. Separately, please share how the practice session felt.</p>

          {feedbackState === 'thanks' ? (
            <>
              <div className="success" style={{ margin: '14px 0' }}>Thank you! Your feedback was saved.</div>
              <button className="primary" onClick={() => nav('/report')}>View your report</button>
            </>
          ) : (
            <>
              <div role="radiogroup" aria-label="Rating" style={{ display: 'flex', gap: '6px', margin: '14px 0' }}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-pressed={feedbackRating >= star}
                    onClick={() => setFeedbackRating(star)}
                    style={{ fontSize: '26px', background: 'none', border: 'none', cursor: 'pointer', color: feedbackRating >= star ? '#e8a13a' : '#cbd5e1' }}
                  >
                    ★
                  </button>
                ))}
              </div>

              <label>
                Comment (optional)
                <textarea
                  className="answer-box"
                  rows="4"
                  maxLength={2000}
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                  placeholder="What went well or what should we improve?"
                />
              </label>

              {feedbackError && <p className="error">{feedbackError}</p>}

              <div style={{ display: 'flex', gap: '10px', marginTop: '14px' }}>
                <button className="primary" disabled={feedbackState === 'submitting'} onClick={submitFeedback}>
                  {feedbackState === 'submitting' ? 'Submitting…' : 'Submit feedback'}
                </button>
                <button className="secondary" onClick={() => nav('/report')}>Skip</button>
              </div>
            </>
          )}
        </section>
      </div>
    );
  }

  if (!session) {

    if (sessionLoading) return <div className="page"><section className="panel">Loading your active interview…</section></div>;

    return (
      <div className="page">

        <section className="panel">

          <h2>
            No active interview session
          </h2>

          <p>
            Start an interview from setup.
          </p>

          <button
            className="primary"
            onClick={() =>
              nav('/interview-setup')
            }
          >
            Go to setup
          </button>

        </section>

      </div>
    );
  }


  const qs = session.questions;


  return (
    <div className="interview">

      <div className="int-top">

        <button
          className="circle"
          onClick={exitInterview}
        >
          ←
        </button>

        <div>

          <b>
            Interview Workspace
            <span>● LIVE</span>
          </b>

          <small>
            Stay focused and answer naturally.
          </small>

        </div>

        <div
          className="timer"
          style={
            sec <= 0
              ? { color: '#e5484d' }
              : undefined
          }
        >

          <Icon n="clock" />

          {String(
            Math.floor(sec / 60)
          ).padStart(2, '0')}

          :

          {String(
            sec % 60
          ).padStart(2, '0')}

          {sec <= 0 && (
            <small
              style={{
                marginLeft: '8px',
                fontWeight: 600
              }}
            >
              TIME UP
            </small>
          )}

        </div>

        <button
          className="secondary"
          disabled={busy}
          onClick={exitInterview}
        >
          End session
        </button>

      </div>


      <div className="int-progress">

        <span>
          QUESTION {i + 1} OF {qs.length}
        </span>

        <div className="bar">

          <i
            style={{
              width: `${
                ((i + 1) / qs.length) * 100
              }%`
            }}
          />

        </div>

        <b>
          {Math.round(
            ((i + 1) / qs.length) * 100
          )}
          %
        </b>

      </div>

      {faceMissing && (
        <div role="alert" style={{ margin: '12px 0', padding: '12px 14px', borderRadius: '10px', background: '#fdecea', color: '#b42318', border: '1px solid #f5c6c0', fontWeight: 700 }}>
          Face not detected. Please return to the camera frame.
        </div>
      )}

      {!faceMissing && faceRecovered && (
        <div role="status" style={{ margin: '12px 0', padding: '12px 14px', borderRadius: '10px', background: '#e7f6ef', color: '#067647', border: '1px solid #b7e4cf', fontWeight: 700 }}>
          Face detected. You may continue.
        </div>
      )}

      <div className="int-grid">

        <main>

          <section className="panel question">

            <span className="eyebrow">
              CURRENT QUESTION
            </span>

            <h1>
              Take your time and think through your answer.
            </h1>

            <p>
              Structure your answer clearly,
              cite specific impact, and keep
              your response focused.
            </p>

            <small>
              Question {i + 1} of {qs.length}
            </small>

            <h2>
              {qs[i]}
            </h2>

          </section>


          <section className="panel answer">

            <div>

              <span className="tile purple">
                <Icon n="star" />
              </span>

              <div>

                <b>
                  Structure your response
                </b>

                <small>
                  Keep your answer clear,
                  specific, and outcome-focused.
                </small>

              </div>

            </div>


            <textarea
              className="answer-box"
              value={notes}
              onChange={(e) => {
                finalTranscriptRef.current = e.target.value;
                setNotes(e.target.value);
              }}
              placeholder="Type your answer or notes here..."
            />

            <div
              style={{
                display: 'flex',
                gap: '10px',
                alignItems: 'center',
                flexWrap: 'wrap',
                marginTop: '12px'
              }}
            >
              {!speechActive ? (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={startVoiceAnalysis}
                >
                  🎙 Start or resume speech recognition
                </button>
              ) : (
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={stopVoiceAnalysis}
                >
                  ⏸ Pause speech recognition
                </button>
              )}

              <small>
                {speechActive ? '● Listening — ' : ''}{voiceStatus}
              </small>
            </div>
            <small>Speech recognition support varies by browser and may use browser services. Edit the transcript or type your answer if it is unavailable.</small>

            {(speechMetrics.durationSeconds > 0 ||
              speechMetrics.wordCount > 0) && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                  gap: '10px',
                  marginTop: '14px'
                }}
              >
                <div>
                  <small>Duration</small>
                  <b>{speechMetrics.durationSeconds}s</b>
                </div>

                <div>
                  <small>Words</small>
                  <b>{speechMetrics.wordCount}</b>
                </div>

                <div>
                  <small>Speech rate</small>
                  <b>{speechMetrics.wordsPerMinute} WPM</b>
                </div>

                <div>
                  <small>Pauses</small>
                  <b>{speechMetrics.pauseCount}</b>
                </div>
              </div>
            )}


            <div className="guides">

              <span>
                <b>1 · Context</b>
                Briefly explain the situation,
                problem, or goal.
              </span>

              <span>
                <b>2 · Impact</b>
                Finish with measurable results,
                tradeoffs, or learning.
              </span>

            </div>


            {answerError && (
              <p
                className="error"
                role="alert"
                style={{ marginTop: '12px' }}
              >
                {answerError}
              </p>
            )}


            <div className="controls">

              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  advance(true)
                }
              >
                Skip question
              </button>

              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  advance(false)
                }
              >

                {busy
                  ? 'Submitting and analyzing…'
                  : i === qs.length - 1
                  ? 'Finish interview'
                  : 'Next question'}

                <Icon n="arrow" />

              </button>

            </div>

            {busy && <small style={{ display: 'block', marginTop: '8px' }}>Submitting your answer and running NLP evaluation…</small>}

          </section>

        </main>


        <aside>

          <section className="panel camera">

            <div
              className="cam"
              style={{
                position: 'relative',
                overflow: 'hidden',
                minHeight: '220px'
              }}
            >
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                style={{
                  width: '100%',
                  height: '220px',
                  objectFit: 'cover',
                  display: cameraActive ? 'block' : 'none',
                  borderRadius: '12px'
                }}
              />

              {!cameraActive && (
                <>
                  <Icon n="video" s={34} />
                  <span>Camera preview</span>
                </>
              )}

              {cameraActive && (
                <span
                  style={{
                    position: 'absolute',
                    left: '12px',
                    bottom: '12px',
                    padding: '5px 8px',
                    borderRadius: '999px',
                    background: 'rgba(0,0,0,.65)',
                    color: '#fff',
                    fontSize: '12px'
                  }}
                >
                  {visualMetrics.faceDetected
                    ? '● Face detected'
                    : '○ Looking for face'}
                </span>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                gap: '8px',
                alignItems: 'center',
                marginTop: '10px',
                flexWrap: 'wrap'
              }}
            >
              {!cameraActive ? (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={startCameraAnalysis}
                >
                  📷 Retry camera and microphone
                </button>
              ) : (
                <small>Camera and microphone stay active through the session.</small>
              )}

              <small>{cameraStatus}</small>
            </div>

            {cameraActive && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '8px',
                  marginTop: '12px'
                }}
              >
                <div>
                  <small>Face present</small>
                  <b>{visualMetrics.facePresentPercent}%</b>
                </div>
                <div>
                  <small>Centered</small>
                  <b>{visualMetrics.centeredPercent}%</b>
                </div>
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '10px',
                marginTop: '14px'
              }}
            >
              <div>
                <small>Face present</small>
                <b>{visualMetrics.facePresentPercent}%</b>
              </div>

              <div>
                <small>Eye-contact estimate</small>
                <b>{visualMetrics.eyeContactEstimatePercent}%</b>
              </div>

              <div>
                <small>Smile signal</small>
                <b>{visualMetrics.smileSignalPercent}%</b>
              </div>

              <div>
                <small>Neutral expression</small>
                <b>{visualMetrics.neutralExpressionPercent}%</b>
              </div>
            </div>

            <small style={{ display: 'block', marginTop: '8px' }}>
              Estimated from facial landmarks and iris position; not clinical eye tracking.
            </small>

            <div
              style={{
                marginTop: '14px',
                padding: '12px',
                borderRadius: '12px',
                border: '1px solid rgba(0,0,0,.08)'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px'
                }}
              >
                <div>
                  <small>Interview delivery confidence</small>
                  <b style={{ display: 'block', fontSize: '24px' }}>
                    {confidenceAnalysis.score || '—'}/100
                  </b>
                </div>

                <strong>
                  {confidenceAnalysis.label}
                </strong>
              </div>

              <div style={{ marginTop: '10px' }}>
                <small>Eye contact · {confidenceAnalysis.eyeContact}%</small>
                <div className="bar">
                  <i style={{ width: `${confidenceAnalysis.eyeContact}%` }} />
                </div>
              </div>

              <div style={{ marginTop: '8px' }}>
                <small>Speech pace · {confidenceAnalysis.speechPace}%</small>
                <div className="bar">
                  <i style={{ width: `${confidenceAnalysis.speechPace}%` }} />
                </div>
              </div>

              <div style={{ marginTop: '8px' }}>
                <small>Pause control · {confidenceAnalysis.pauseControl}%</small>
                <div className="bar">
                  <i style={{ width: `${confidenceAnalysis.pauseControl}%` }} />
                </div>
              </div>

              <div style={{ marginTop: '8px' }}>
                <small>Facial engagement · {confidenceAnalysis.expressionEngagement}%</small>
                <div className="bar">
                  <i style={{ width: `${confidenceAnalysis.expressionEngagement}%` }} />
                </div>
              </div>

              <small style={{ display: 'block', marginTop: '10px' }}>
                AI-derived interview delivery estimate — not a psychological diagnosis.
              </small>
            </div>

            <div className="mic">

              <b>Microphone</b>

              <span>
                {recording
                  ? 'Camera and microphone active · combined recording is in memory only'
                  : voiceStatus}

              </span>

            </div>

            <div className="bar">
              <i
                style={{
                  width: recording
                    ? '85%'
                    : '20%'
                }}
              />
            </div>

          </section>


          <section className="panel signals">

            <h3>
              Session guidance
            </h3>

            <p>
              ✓ Speak naturally rather than
              memorizing a script.
            </p>

            <p>
              ✓ Use concrete examples whenever possible.
            </p>

            <p>
              ✓ Mention measurable impact and tradeoffs.
            </p>

          </section>

        </aside>

      </div>

    </div>
  );
}


export default Interview;
