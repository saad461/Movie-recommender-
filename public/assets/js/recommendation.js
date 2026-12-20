document.addEventListener('DOMContentLoaded', function () {
    const movieGrid = document.getElementById('movieGrid');
    const toastContainer = document.getElementById('toastContainer');
    const searchInput = document.getElementById('movieSearchInput');
    const sortSelect = document.getElementById('movieSortSelect');
    const visibleCountEl = document.getElementById('visibleCount');

    const detailModalEl = document.getElementById('movieDetailModal');
    const detailModal = detailModalEl && typeof bootstrap !== 'undefined' ? new bootstrap.Modal(detailModalEl) : null;
    const detailTitle = document.getElementById('detailModalTitle');
    const detailPoster = document.getElementById('detailModalPoster');
    const detailRating = document.getElementById('detailModalRating');
    const detailYear = document.getElementById('detailModalYear');
    const detailGenre = document.getElementById('detailModalGenre');
    const detailOverview = document.getElementById('detailModalOverview');
    const detailFavBtn = document.getElementById('detailModalFavBtn');

    // Track already-favorited movies rendered from server
    const localFavorites = new Set();
    document.querySelectorAll('.favorite-btn.added').forEach((btn) => {
        localFavorites.add(btn.getAttribute('data-movie-id'));
    });

    let activeModalMovie = null;

    // --- 1. Click Handling (Favorites + Details Modal) ---
    document.addEventListener('click', function (e) {
        const favoriteButton = e.target.closest('.favorite-btn, .favorite-btn-direct');
        if (favoriteButton) {
            const payload = extractPayloadFromBtn(favoriteButton);
            if (localFavorites.has(payload.movieId)) {
                showToast('Already Saved', `${payload.movieTitle} is already in your favorites!`, 'info');
                return;
            }
            addFavorite(payload, favoriteButton);
            return;
        }

        const trigger = e.target.closest('.movie-details-trigger');
        if (trigger && detailModal) {
            const cardCol = trigger.closest('.movie-card-col');
            if (!cardCol) return;
            const favBtn = cardCol.querySelector('.favorite-btn');
            const payload = extractPayloadFromBtn(favBtn);
            activeModalMovie = { payload, favBtn };

            detailTitle.textContent = payload.movieTitle;
            detailPoster.src = payload.moviePoster;
            detailRating.textContent = payload.movieRating || '0.0';
            detailYear.textContent = payload.movieYear && payload.movieYear !== '0' ? `Year: ${payload.movieYear}` : '';
            detailGenre.textContent = cardCol.getAttribute('data-genre') || '';
            detailOverview.textContent = payload.movieOverview || 'No synopsis available.';
            syncModalFavButton(payload.movieId);
            detailModal.show();
        }
    });

    if (detailFavBtn) {
        detailFavBtn.addEventListener('click', function () {
            if (!activeModalMovie) return;
            const { payload, favBtn } = activeModalMovie;
            if (localFavorites.has(payload.movieId)) {
                showToast('Already Saved', `${payload.movieTitle} is already in your favorites!`, 'info');
                return;
            }
            addFavorite(payload, favBtn, true);
        });
    }

    function extractPayloadFromBtn(btn) {
        return {
            movieId: btn.getAttribute('data-movie-id'),
            movieTitle: btn.getAttribute('data-movie-title'),
            moviePoster: btn.getAttribute('data-movie-poster'),
            movieOverview: btn.getAttribute('data-movie-overview') || '',
            movieYear: btn.getAttribute('data-movie-year') || '',
            movieRating: btn.getAttribute('data-movie-rating') || '',
        };
    }

    function syncModalFavButton(movieId) {
        if (!detailFavBtn) return;
        if (localFavorites.has(movieId)) {
            detailFavBtn.classList.remove('btn-outline-danger');
            detailFavBtn.classList.add('btn-success');
            detailFavBtn.innerHTML = '<i class="bi bi-heart-fill me-1"></i> Favorited!';
        } else {
            detailFavBtn.classList.remove('btn-success');
            detailFavBtn.classList.add('btn-outline-danger');
            detailFavBtn.innerHTML = '<i class="bi bi-heart me-1"></i> Add to Favorites';
        }
    }

    // --- 2. Search & Sort ---
    function applyFilterAndSort() {
        if (!movieGrid) return;
        const query = (searchInput?.value || '').trim().toLowerCase();
        const sortBy = sortSelect?.value || 'default';
        const cards = Array.from(movieGrid.querySelectorAll('.movie-card-col'));

        cards.sort((a, b) => {
            if (sortBy === 'rating') return Number(b.dataset.rating) - Number(a.dataset.rating);
            if (sortBy === 'year') return Number(b.dataset.year) - Number(a.dataset.year);
            if (sortBy === 'title') return (a.dataset.title || '').localeCompare(b.dataset.title || '');
            return 0;
        });

        let visible = 0;
        cards.forEach((card) => {
            const matches = !query || (card.dataset.title || '').includes(query);
            card.style.display = matches ? '' : 'none';
            if (matches) visible++;
            movieGrid.appendChild(card);
        });

        if (visibleCountEl) visibleCountEl.textContent = String(visible);
    }

    searchInput?.addEventListener('input', applyFilterAndSort);
    sortSelect?.addEventListener('change', applyFilterAndSort);

    // Initial staggered fade-in
    if (movieGrid) {
        document.querySelectorAll('.movie-card-col').forEach((card, index) => {
            card.style.animationDelay = `${0.04 * index}s`;
            card.style.opacity = '1';
        });
    }

    // --- 3. Add to Favorites ---
    async function addFavorite(payload, button, fromModal = false) {
        const originalText = button ? button.innerHTML : '';
        if (button) {
            button.disabled = true;
            button.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Adding...';
        }
        if (fromModal && detailFavBtn) {
            detailFavBtn.disabled = true;
        }

        try {
            const formData = new URLSearchParams();
            formData.append('movie_id', payload.movieId);
            formData.append('title', payload.movieTitle);
            formData.append('poster', payload.moviePoster);
            formData.append('overview', payload.movieOverview);
            formData.append('year', payload.movieYear);
            formData.append('vote_average', payload.movieRating);

            const response = await fetch('api/save_favorite.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: formData,
            });
            const result = await response.json();

            if (response.ok && (result.status === 'success' || result.status === 'info')) {
                localFavorites.add(payload.movieId);
                document.querySelectorAll(`.favorite-btn[data-movie-id="${CSS.escape(payload.movieId)}"]`).forEach((btn) => {
                    btn.classList.remove('btn-outline-danger');
                    btn.classList.add('added');
                    btn.disabled = false;
                    btn.innerHTML = '<i class="bi bi-heart-fill me-1"></i> Favorited!';
                });
                if (button && button.classList.contains('favorite-btn-direct')) {
                    button.classList.remove('btn-outline-light');
                    button.classList.add('btn-success');
                    button.disabled = false;
                    button.innerHTML = '<i class="bi bi-heart-fill me-1"></i> Saved!';
                }
                syncModalFavButton(payload.movieId);
                showToast(result.status === 'success' ? 'Success!' : 'Already Saved', result.message, result.status === 'success' ? 'success' : 'info');
            } else {
                throw new Error(result.message || 'Server response failed.');
            }
        } catch (error) {
            console.error('Error adding favorite:', error);
            if (button) {
                button.innerHTML = originalText;
                button.disabled = false;
            }
            showToast('Error', `Failed to add ${payload.movieTitle}: ${error.message}`, 'danger');
        } finally {
            if (detailFavBtn) detailFavBtn.disabled = false;
        }
    }

    function showToast(title, message, type = 'primary') {
        if (!toastContainer) return;
        const toastId = `toast-${Date.now()}`;
        const toastHtml = `
            <div id="${toastId}" class="toast align-items-center text-white bg-${type} border-0" role="alert" aria-live="assertive" aria-atomic="true" data-bs-delay="3500">
                <div class="d-flex">
                    <div class="toast-body"><strong>${title}:</strong> ${message}</div>
                    <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
                </div>
            </div>`;
        toastContainer.insertAdjacentHTML('beforeend', toastHtml);
        const toastEl = document.getElementById(toastId);
        if (typeof bootstrap !== 'undefined' && bootstrap.Toast) {
            new bootstrap.Toast(toastEl).show();
        }
    }
});