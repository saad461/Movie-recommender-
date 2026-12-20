document.addEventListener('DOMContentLoaded', function () {
    const startRecordButton = document.getElementById('startRecordButton');
    const stopRecordButton = document.getElementById('stopRecordButton');
    const analyzeButton = document.getElementById('analyzeButton');
    const recordingStatus = document.getElementById('recordingStatus');
    const micIcon = document.getElementById('micIcon');
    const audioVisualizer = document.getElementById('audioVisualizer');

    let mediaRecorder;
    let audioChunks = [];
    let audioBlob = null;
    let stream = null;
    let audioContext = null;
    let analyser = null;
    let dataArray = null;
    let animationFrame = null;
    let speechRecognition = null;
    let capturedTranscript = '';

    // --- Visualizer Setup ---
    function setupVisualizer() {
        if (!analyser) return;

        while (audioVisualizer.firstChild) {
            audioVisualizer.removeChild(audioVisualizer.firstChild);
        }

        const numBars = 30;
        for (let i = 0; i < numBars; i++) {
            const bar = document.createElement('div');
            audioVisualizer.appendChild(bar);
        }
        dataArray = new Uint8Array(analyser.frequencyBinCount);
    }

    function drawVisualizer() {
        if (!analyser) return;

        analyser.getByteFrequencyData(dataArray);
        const bars = audioVisualizer.children;
        const step = Math.floor(dataArray.length / bars.length);

        for (let i = 0; i < bars.length; i++) {
            const magnitude = dataArray[i * step];
            const height = 5 + (magnitude / 255) * 50;
            bars[i].style.height = `${height}px`;
        }

        animationFrame = requestAnimationFrame(drawVisualizer);
    }

    function startSpeechCapture() {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        capturedTranscript = '';
        if (!SpeechRec) return;
        try {
            speechRecognition = new SpeechRec();
            speechRecognition.continuous = true;
            speechRecognition.interimResults = false;
            speechRecognition.lang = 'en-US';
            speechRecognition.onresult = (event) => {
                let text = '';
                for (let i = 0; i < event.results.length; i++) {
                    text += event.results[i][0].transcript + ' ';
                }
                capturedTranscript = text.trim();
            };
            speechRecognition.onerror = () => {};
            speechRecognition.start();
        } catch (_err) {
            speechRecognition = null;
        }
    }

    function stopSpeechCapture() {
        if (speechRecognition) {
            try { speechRecognition.stop(); } catch (_err) {}
            speechRecognition = null;
        }
    }

    // --- 1. ACCESS MICROPHONE & START RECORDING ---
    startRecordButton.addEventListener('click', async () => {
        try {
            recordingStatus.textContent = "Requesting microphone access...";
            recordingStatus.className = "my-4 text-primary fw-bold";

            stream = await navigator.mediaDevices.getUserMedia({ audio: true });

            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            analyser = audioContext.createAnalyser();
            const source = audioContext.createMediaStreamSource(stream);
            source.connect(analyser);

            setupVisualizer();
            drawVisualizer();

            mediaRecorder = new MediaRecorder(stream);
            audioChunks = [];
            audioBlob = null;

            mediaRecorder.ondataavailable = event => {
                audioChunks.push(event.data);
            };

            mediaRecorder.onstop = () => {
                cancelAnimationFrame(animationFrame);
                stopSpeechCapture();
                const bars = audioVisualizer.children;
                for (let i = 0; i < bars.length; i++) {
                    bars[i].style.height = '5px';
                }

                audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
                audioChunks = [];
                recordingStatus.textContent = capturedTranscript
                    ? `Captured: "${capturedTranscript}". Ready to analyze.`
                    : "Recording stopped. Ready to analyze.";
                recordingStatus.className = "my-4 text-success fw-bold";

                startRecordButton.disabled = false;
                startRecordButton.innerHTML = '<i class="bi bi-arrow-counterclockwise me-2"></i> Re-Record';
                analyzeButton.disabled = false;
            };

            mediaRecorder.start();
            startSpeechCapture();

            recordingStatus.textContent = "Recording... Speak now.";
            recordingStatus.className = "my-4 text-danger fw-bold blinking-text";
            micIcon.classList.add('icon-recording');

            startRecordButton.disabled = true;
            stopRecordButton.disabled = false;
            analyzeButton.disabled = true;

        } catch (err) {
            console.error("Error accessing microphone: ", err);
            recordingStatus.textContent = "Error: Could not access microphone. Ensure permissions are granted.";
            recordingStatus.className = "my-4 text-danger fw-bold";
            startRecordButton.disabled = false;
        }
    });

    // --- STOP RECORDING ---
    stopRecordButton.addEventListener('click', () => {
        if (mediaRecorder && mediaRecorder.state === 'recording') {
            mediaRecorder.stop();
            stream.getTracks().forEach(track => track.stop());
            micIcon.classList.remove('icon-recording');
            stopRecordButton.disabled = true;
        }
    });

    // --- ANALYZE MOOD ---
    analyzeButton.addEventListener('click', () => {
        if (!audioBlob) {
            recordingStatus.textContent = "Please record your voice first.";
            return;
        }

        analyzeButton.disabled = true;
        analyzeButton.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span> Analyzing...';
        startRecordButton.disabled = true;
        recordingStatus.textContent = "Sending Audio to AI Service...";
        recordingStatus.className = "my-4 text-primary fw-bold";

        sendAudioToBackend(audioBlob);
    });

    // --- 4. SEND AUDIO FILE TO BACKEND (AJAX / Fetch API) ---
    async function sendAudioToBackend(blob) {
        const formData = new FormData();
        formData.append('type', 'voice');
        formData.append('audio_file', blob, 'mood_recording.webm');
        if (capturedTranscript) {
            formData.append('transcript', capturedTranscript);
        }

        try {
            const response = await fetch('api/detect_mood_api.php', {
                method: 'POST',
                body: formData
            });

            const result = await response.json();

            if (response.ok && result.status === 'success') {
                // Success!
                recordingStatus.textContent = `Mood Detected: ${result.mood}. Redirecting...`;
                recordingStatus.className = "my-4 text-success fw-bold";

                // Redirect to recommendation page
                setTimeout(() => {
                    window.location.href = result.redirect_url || 'recommendation.php';
                }, 1000);

            } else {
                throw new Error(result.message || `Server Error (${response.status})`);
            }

        } catch (error) {
            console.error('Fetch error during voice analysis:', error);

            // Re-enable UI and show error message
            analyzeButton.innerHTML = '<i class="bi bi-robot me-2"></i> Analyze Mood';
            analyzeButton.disabled = true; // Force re-record for clean state? Or allow retry?
            // Let's force re-record or allow retry if they didn't clear checks.
            // Simplify: Require re-record usually better UX for "failed uploads" unless it was network.
            startRecordButton.disabled = false;

            recordingStatus.className = "my-4 text-danger fw-bold";

            if (error.message.includes('Service Unavailable') || error.message.includes('503')) {
                recordingStatus.textContent = "Error: AI Service is offline. Please try again later.";
            } else {
                recordingStatus.textContent = `Analysis Failed: ${error.message}`;
            }

            micIcon.classList.remove('icon-recording');
        }
    }
});