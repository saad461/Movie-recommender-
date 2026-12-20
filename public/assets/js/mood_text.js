document.addEventListener('DOMContentLoaded', function () {
    const moodForm = document.getElementById('moodForm');
    const userTextarea = document.getElementById('userTextarea');
    const analyzeButton = document.getElementById('analyzeButton');
    const statusMessage = document.getElementById('statusMessage');

    // Function to handle the form submission
    moodForm.addEventListener('submit', function (e) {
        e.preventDefault();

        const text = userTextarea.value.trim();

        // 1. Validate text input
        if (text.length < 5) {
            userTextarea.classList.add('is-invalid');
            statusMessage.classList.remove('d-none', 'text-success');
            statusMessage.classList.add('text-danger', 'd-block');
            statusMessage.textContent = "Please write a bit more (min 5 characters).";
            return;
        }

        userTextarea.classList.remove('is-invalid');

        // Disable UI and show loading status
        analyzeButton.disabled = true;
        analyzeButton.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span> Awaiting AI...';
        statusMessage.classList.remove('d-none', 'text-danger');
        statusMessage.classList.add('text-primary', 'd-block');
        statusMessage.textContent = "Sending text to AI service for analysis...";

        // 2. Send text to backend using AJAX / Fetch API
        sendTextToBackend(text);
    });

    /**
     * Sends the user's text to the PHP backend API.
     * @param {string} text The text written by the user.
     */
    async function sendTextToBackend(text) {
        try {
            const formData = new URLSearchParams();
            formData.append('type', 'text');
            formData.append('text', text);

            // Pointing to the new API endpoint
            const response = await fetch('api/detect_mood_api.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: formData
            });

            // Parse JSON response
            const result = await response.json();

            if (response.ok && result.status === 'success') {
                // Success!
                statusMessage.classList.remove('text-primary');
                statusMessage.classList.add('text-success');
                statusMessage.innerHTML = `<i class="bi bi-check-circle-fill me-2"></i> Mood Detected: <strong>${result.mood}</strong>. Redirecting...`;

                // Redirect after a short delay to show the success message
                setTimeout(() => {
                    window.location.href = result.redirect_url || 'recommendation.php';
                }, 1000);

            } else {
                // Server returned an error (e.g., Python down, or 400 Bad Request)
                throw new Error(result.message || `Server Error (${response.status})`);
            }

        } catch (error) {
            console.error('Fetch error during text analysis:', error);

            // Re-enable UI and show error message
            analyzeButton.disabled = false;
            analyzeButton.innerHTML = '<i class="bi bi-robot me-2"></i> Analyze Mood';

            statusMessage.classList.remove('text-primary', 'text-success');
            statusMessage.classList.add('text-danger');

            // Friendly error message for common issues
            if (error.message.includes('Service Unavailable') || error.message.includes('503')) {
                statusMessage.textContent = "The AI Service is currently offline. Please try again later.";
            } else {
                statusMessage.textContent = `Error: ${error.message}`;
            }
        }
    }
});