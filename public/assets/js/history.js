document.addEventListener('DOMContentLoaded', function() {
    const filterItems = document.querySelectorAll('.filter-item');
    const historyItems = document.querySelectorAll('.history-item');
    
    // --- Client-Side Filtering ---
    filterItems.forEach(item => {
        item.addEventListener('click', function(e) {
            e.preventDefault();
            
            // Get the filter value (e.g., 'face', 'text', 'all')
            const filterValue = this.getAttribute('data-filter');

            // Update active state in dropdown
            filterItems.forEach(link => link.classList.remove('active'));
            this.classList.add('active');

            // Apply filter to history cards
            historyItems.forEach(card => {
                const cardType = card.getAttribute('data-type');
                
                // Use CSS classes to hide/show (or simple style manipulation)
                if (filterValue === 'all' || cardType === filterValue) {
                    card.style.display = 'block'; // Show the card
                } else {
                    card.style.display = 'none'; // Hide the card
                }
            });
        });
    });
    
    // Optional: Add a simple animation delay to cards for a smooth entrance
    historyItems.forEach((card, index) => {
        card.style.animationDelay = `${0.1 * index}s`;
        card.style.opacity = '1'; // Ensure CSS visibility is handled if you rely on JS for reveal
    });
});