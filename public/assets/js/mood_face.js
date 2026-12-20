document.addEventListener('DOMContentLoaded', function () {
    const startButton = document.getElementById('startButton');
    const captureButton = document.getElementById('captureButton');
    const webcamPreview = document.getElementById('webcamPreview');
    const webcamPlaceholder = document.getElementById('webcamPlaceholder');
    const canvasCapture = document.getElementById('canvasCapture');
    // const resultCard = document.getElementById('resultCard'); // Unused in redirect flow
    const statusMessage = document.getElementById('statusMessage');

    let stream = null; // Global variable to hold the camera stream

    // --- 1. ACCESS WEBCAM ---
    startButton.addEventListener('click', async () => {
        if (stream) {
            // Stop existing stream if running
            stream.getTracks().forEach(track => track.stop());
        }

        try {
            statusMessage.textContent = "Requesting camera access...";
            statusMessage.className = "mt-3 text-primary fw-bold";

            stream = await navigator.mediaDevices.getUserMedia({ video: true });

            webcamPreview.srcObject = stream;
            webcamPreview.style.display = 'block'; // Show video
            webcamPlaceholder.style.display = 'none'; // Hide placeholder

            webcamPreview.onloadedmetadata = () => {
                webcamPreview.play();
                statusMessage.textContent = "Camera active. Position your face clearly.";
                statusMessage.className = "mt-3 text-success fw-bold";
                captureButton.disabled = false;
                startButton.textContent = "Restart Camera";
            };

        } catch (err) {
            console.error("Error accessing webcam: ", err);
            statusMessage.textContent = "Error: Could not access camera. Ensure permissions are granted.";
            statusMessage.className = "mt-3 text-danger fw-bold";
            captureButton.disabled = true;
        }
    });

    // --- 2. CAPTURE IMAGE FRAME ---
    captureButton.addEventListener('click', () => {
        if (!stream) {
            statusMessage.textContent = "Please start the camera first.";
            return;
        }

        const context = canvasCapture.getContext('2d');

        // Match canvas dimensions to video feed
        canvasCapture.width = webcamPreview.videoWidth;
        canvasCapture.height = webcamPreview.videoHeight;

        // Draw the current video frame onto the canvas
        // Apply the same horizontal flip used in CSS for consistency
        context.translate(canvasCapture.width, 0);
        context.scale(-1, 1);
        context.drawImage(webcamPreview, 0, 0, canvasCapture.width, canvasCapture.height);

        // Convert canvas image to Base64 (JPEG format for smaller size)
        // Quality set to 0.9 (90%)
        const imageDataURL = canvasCapture.toDataURL('image/jpeg', 0.9);

        // Optional: Stop camera immediately after capture to freeze frame
        stream.getTracks().forEach(track => track.stop());
        // keep preview visible but frozen

        captureButton.disabled = true;
        startButton.disabled = true;
        statusMessage.textContent = "Image captured. Analyzing mood...";
        statusMessage.className = "mt-3 text-primary fw-bold";

        // --- 3. SEND IMAGE TO BACKEND ---
        sendImageToBackend(imageDataURL);
    });

    // --- 4. AJAX / FETCH API CALL ---
    async function sendImageToBackend(imageData) {
        try {
            const formData = new URLSearchParams();
            formData.append('type', 'face');
            formData.append('image_data', imageData);

            // Point to the consolidated API Handler
            const response = await fetch('api/detect_mood_api.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: formData
            });

            const result = await response.json();

            if (response.ok && result.status === 'success') {
                // Success!
                statusMessage.textContent = `Mood Detected: ${result.mood}. Redirecting...`;
                statusMessage.className = "mt-3 text-success fw-bold";

                // Redirect to recommendations
                setTimeout(() => {
                    window.location.href = result.redirect_url || 'recommendation.php';
                }, 1000);

            } else {
                // Server returned error
                throw new Error(result.message || `Server Error (${response.status})`);
            }

        } catch (error) {
            console.error('Fetch error:', error);

            // Re-enable controls on error
            startButton.disabled = false;
            startButton.textContent = "Start Camera";

            statusMessage.textContent = `Error: ${error.message}`;
            statusMessage.className = "mt-3 text-danger fw-bold";

            if (error.message.includes('Service Unavailable')) {
                statusMessage.textContent = "Error: AI Service is offline. Check Python backend.";
            }
        }
    }
});