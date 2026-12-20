document.addEventListener('DOMContentLoaded', function() {
    const favoritesGrid = document.getElementById('favoritesGrid');

    // --- 1. Event Listener for Remove Button ---
    favoritesGrid.addEventListener('click', function(e) {
        // Check if the clicked element is the 'Remove' button or its child
        const removeButton = e.target.closest('.remove-btn');
        if (removeButton) {
            const movieId = removeButton.getAttribute('data-movie-id');
            removeFavorite(movieId, removeButton);
        }
    });

    // --- 2. Handle Remove Favorite (AJAX/Fetch) ---
    async function removeFavorite(movieId, button) {
        const originalText = button.innerHTML;
        const movieCardCol = button.closest('.movie-card-col');

        button.disabled = true;
        button.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Removing...';

        try {
            const response = await fetch('api/remove_favorite.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: `action=remove&movie_id=${encodeURIComponent(movieId)}`
            });

            if (response.ok) {
                movieCardCol.classList.add('removing-success');
                movieCardCol.style.opacity = '0';
                movieCardCol.style.transform = 'scale(0.8)';

                setTimeout(() => {
                    movieCardCol.remove();
                    updateMovieCount();
                    checkEmptyState();
                }, 500);
            } else {
                button.innerHTML = originalText;
                button.disabled = false;
            }
        } catch (error) {
            console.error('Error removing favorite:', error);
            button.innerHTML = originalText;
            button.disabled = false;
        }
    }

    // --- 3. Empty State and Count Management ---
    function updateMovieCount() {
        const count = document.querySelectorAll('.movie-card-col').length;
        const heading = document.querySelector('.section-heading');
        if (heading) {
            heading.textContent = `Your Saved Picks (${count})`;
        }
    }

    function checkEmptyState() {
        const count = document.querySelectorAll('.movie-card-col').length;
        const grid = document.getElementById('favoritesGrid');
        
        if (count === 0) {
            // Create and insert the empty state message
            const emptyHtml = `
                <div class="col-12">
                    <div class="alert alert-light text-center py-5 border rounded-4 shadow-lg">
                        <i class="bi bi-film display-4 text-muted mb-3"></i>
                        <h4 class="alert-heading">Your Favorites List is Empty</h4>
                        <p class="mb-0">Go to the Dashboard, detect your mood, and save some awesome recommendations!</p>
                    </div>
                </div>
            `;
            grid.innerHTML = emptyHtml;
        }
    }
    
    // Initial staggered fade-in
    document.querySelectorAll('.movie-card-col').forEach((card, index) => {
        card.style.animationDelay = `${0.05 * index}s`;
        card.style.opacity = '1';
    });
});